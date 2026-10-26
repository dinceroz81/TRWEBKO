import { MonsterDef, MonsterSpawn, PlayerPublicState, SHOP_NPC, ServerPacket, xpModifier } from "@trwebko/shared";
import type { CombatState } from "./combat.js";
import { inventoryPacket, type PlayerInventory } from "./inventory.js";
import { LootManager } from "./loot.js";
import { MonsterDeath, MonsterManager } from "./monsters.js";
import { Progress, applyProgress, grantXp, progressPacket } from "./progression.js";
import { buyItem, sellItem, shopListPacket } from "./shop.js";
import { isPveType, parsePvePacket } from "./validate.js";
import { PlayerStats, onLevelUpStats, calculateStatBonuses } from "./stats.js";

/**
 * M3 - Oynanış döngüsü yapıştırıcısı: yaratıklar + XP/seviye + ganimet + dükkân.
 * `index.ts` yalnızca `update`, `entities`, `hooks`, `handlePacket` ve oyuncu giriş/çıkışını çağırır.
 */

export interface PvePlayer {
  state: PlayerPublicState;
  inventory: PlayerInventory;
  combat: CombatState;
  progress: Progress;
  stats?: PlayerStats;
}

export interface PveHost {
  getPlayer(id: string): PvePlayer | undefined;
  players(): PvePlayer[];
  send(playerId: string, packet: ServerPacket): void;
  broadcast(packet: ServerPacket): void;
  killPlayer(victim: PlayerPublicState, killerId: string): void;
}

export interface PveOptions {
  defs?: MonsterDef[];
  spawns?: readonly MonsterSpawn[];
  clock?: () => number;
  rng?: () => number;
  maxPacketsPerSec?: number;
}

export class Pve {
  public readonly monsters: MonsterManager;
  public readonly loot: LootManager;
  private readonly clock: () => number;
  private readonly rate = new Map<string, { start: number; count: number }>();
  private readonly maxPerSec: number;

  constructor(private readonly host: PveHost, opts: PveOptions = {}) {
    this.clock = opts.clock ?? Date.now;
    this.maxPerSec = opts.maxPacketsPerSec ?? 10;
    this.loot = new LootManager(this.clock, opts.rng);
    this.monsters = new MonsterManager(
      {
        players: () => this.host.players().map((p) => p.state),
        broadcast: (p) => this.host.broadcast(p),
        killPlayer: (v, k) => this.host.killPlayer(v, k),
        onMonsterDeath: (d) => this.onMonsterDeath(d),
      },
      { defs: opts.defs, spawns: opts.spawns, clock: this.clock, rng: opts.rng }
    );
  }

  /** combat.ts `CombatHost` alanlarına yayılır: `{ ...base, ...pve.hooks }`. */
  public get hooks() {
    return { defenseOf: this.monsters.defenseOf, onDamage: this.monsters.onDamage, onKill: this.monsters.onKill };
  }

  public entities(): PlayerPublicState[] {
    return this.monsters.entities();
  }

  public update(dt: number): void {
    this.monsters.update(dt);
    if (this.loot.update()) this.host.broadcast({ type: "LOOT_STATE", loot: this.loot.view() });
  }

  public onPlayerJoin(player: PvePlayer): void {
    applyProgress(player.state, player.combat, player.progress);
    const id = player.state.id;
    this.host.send(id, progressPacket(player.progress));
    this.host.send(id, { type: "LOOT_STATE", loot: this.loot.view() });
  }

  public onPlayerLeave(playerId: string): void {
    this.rate.delete(playerId);
  }

  private onMonsterDeath(d: MonsterDeath): void {
    // Yalnızca hâlâ bağlı katılımcılar pay alır; en çok hasar veren ganimetin sahibi olur
    const present = [...d.contributions].filter(([id]) => this.host.getPlayer(id));
    const total = present.reduce((s, [, dmg]) => s + dmg, 0);
    if (total <= 0) {
      this.drop(d, null);
      return;
    }
    const top = present.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    for (const [id, dmg] of present) {
      const p = this.host.getPlayer(id)!;
      const xp = d.def.xp * xpModifier(p.progress.level, d.def.level) * (dmg / total);
      const res = grantXp(p.state, p.combat, p.progress, xp);
      if (res.gained > 0) this.host.send(id, progressPacket(p.progress, res.gained));
      if (res.levelsGained > 0) {
        this.host.broadcast({ type: "LEVEL_UP", entityId: id, level: p.progress.level });
        if (p.stats) {
          onLevelUpStats(p.stats, res.levelsGained);
          const bonuses = calculateStatBonuses(p.stats, p.state.charClass);
          this.host.send(id, {
            type: "STAT_UPDATE",
            stats: {
              ...p.stats,
              ...bonuses,
            },
            message: `Tebrikler! Seviye ${p.progress.level} oldun (+${3 * res.levelsGained} Stat, +${2 * res.levelsGained} Skill Puanı)!`,
          });
        }
      }
    }
    this.drop(d, top);
  }

  private drop(d: MonsterDeath, ownerId: string | null): void {
    const dropped = this.loot.dropFrom(d.def, d.monster.position.x, d.monster.position.z, ownerId);
    this.host.broadcast({ type: "LOOT_STATE", loot: this.loot.view() });

    // Nadir ganimet düştüğünde sistem sohbet duyurusu (Shard, Raptor, Iron Bow, BUS, Trina)
    for (const item of dropped) {
      if (item.kind === "ITEM" && item.itemNum) {
        const isRare =
          item.itemNum === 379021000 || // BUS
          item.itemNum === 700002000 || // Trina
          item.name.includes("Shard") ||
          item.name.includes("Raptor") ||
          item.name.includes("Iron Bow");
        if (isRare) {
          const owner = ownerId ? this.host.getPlayer(ownerId)?.state.name : null;
          const msg = owner
            ? `[Ganimet]: 🌟 ${owner}, ${d.def.name} yaratığından [${item.name}] düşürdü!`
            : `[Ganimet]: 🌟 ${d.def.name} katledildi ve yere [${item.name}] düştü!`;
          this.host.broadcast({
            type: "CHAT_MESSAGE",
            senderId: "SERVER",
            senderName: "Sistem",
            text: msg,
            channel: "SYSTEM",
          });
        }
      }
    }
  }

  /** Bağımsız hız sınırı + şema doğrulaması. Geçersiz/aşırı paket sessizce düşer (O6/O7). */
  public handlePacket(playerId: string, raw: unknown): void {
    const type = (raw as { type?: unknown } | null)?.type;
    if (!isPveType(type)) return;
    const player = this.host.getPlayer(playerId);
    if (!player || !this.allow(playerId)) return;
    const packet = parsePvePacket(raw);
    if (!packet) return;

    switch (packet.type) {
      case "PICKUP_LOOT": {
        const res = this.loot.pickup(player, packet.lootId);
        this.host.send(playerId, { type: "LOOT_RESULT", ...res });
        if (res.success) {
          this.host.send(playerId, inventoryPacket(player.inventory));
          this.host.broadcast({ type: "LOOT_STATE", loot: this.loot.view() });
        }
        return;
      }
      case "NPC_SHOP_LIST": {
        const near = this.nearMerchant(player);
        if (near) return this.host.send(playerId, { type: "SHOP_RESULT", op: "BUY", success: false, message: near });
        const list = shopListPacket(packet.npcId, player.state.charClass);
        if (list) this.host.send(playerId, list);
        return;
      }
      case "BUY_ITEM":
      case "SELL_ITEM": {
        const op = packet.type === "BUY_ITEM" ? "BUY" : "SELL";
        const near = this.nearMerchant(player);
        const res = near
          ? { success: false, message: near }
          : op === "BUY"
            ? buyItem(player.inventory, player.state.charClass, packet.npcId, packet.itemNum, packet.qty)
            : sellItem(player.inventory, packet.npcId, packet.itemNum, packet.qty);
        this.host.send(playerId, { type: "SHOP_RESULT", op, ...res });
        this.host.send(playerId, inventoryPacket(player.inventory));
        return;
      }
    }
  }

  private nearMerchant(p: PvePlayer): string | null {
    if (p.state.dead || p.state.hp <= 0) return "Ölüyken alışveriş yapamazsın.";
    const d = Math.hypot(p.state.position.x - SHOP_NPC.x, p.state.position.z - SHOP_NPC.z);
    return d <= SHOP_NPC.range ? null : `${SHOP_NPC.name} çok uzakta (x:${SHOP_NPC.x}, z:${SHOP_NPC.z}).`;
  }

  private allow(playerId: string): boolean {
    const now = this.clock();
    const r = this.rate.get(playerId);
    if (!r || now - r.start >= 1000) {
      this.rate.set(playerId, { start: now, count: 1 });
      return true;
    }
    return ++r.count <= this.maxPerSec;
  }
}
