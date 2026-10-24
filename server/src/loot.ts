import { LOOT_CONFIG, LootView, MonsterDef, PlayerPublicState } from "@trwebko/shared";
import { koDatabase } from "./db/koDatabase.js";
import type { PlayerInventory } from "./inventory.js";
import { addItem, canAddItem } from "./itemOps.js";

/**
 * M3 - Yerdeki ganimet. Düşme, sahiplik (ilk 30 sn en çok hasar veren), herkese açılma ve 60 sn sonra
 * kaybolma sunucuda yönetilir. İstemci yalnızca `PICKUP_LOOT { lootId }` ister; mesafe ve sahiplik burada doğrulanır.
 */

const RANGE_TOLERANCE = 0.5;
const MAX_NOAH = 2_000_000_000;

interface LootEntity {
  view: LootView;
  ownerUntil: number;
  expireAt: number;
}

export interface LootPicker {
  state: PlayerPublicState;
  inventory: PlayerInventory;
}

export interface PickupResult {
  success: boolean;
  message: string;
}

export class LootManager {
  private readonly loot = new Map<string, LootEntity>();
  private nextNum = 1;

  constructor(
    private readonly clock: () => number = Date.now,
    private readonly rng: () => number = Math.random
  ) {}

  /** Yaratık ölünce: Noah her zaman, eşyalar tablodaki şansla düşer. */
  public dropFrom(def: MonsterDef, x: number, z: number, ownerId: string | null): LootView[] {
    const dropped: LootView[] = [];
    const noah = Math.floor(def.noah.min + this.rng() * (def.noah.max - def.noah.min + 1));
    if (noah > 0) dropped.push(this.add("NOAH", x, z, noah, null, `${noah.toLocaleString("tr-TR")} Noah`, ownerId));
    for (const entry of def.loot) {
      if (this.rng() * 100 < entry.chancePct) {
        const row = koDatabase.getItem(entry.itemNum);
        if (row) dropped.push(this.add("ITEM", x, z, 1, entry.itemNum, row.strName, ownerId));
      }
    }
    return dropped;
  }

  private add(kind: "NOAH" | "ITEM", x: number, z: number, amount: number, itemNum: number | null, name: string, ownerId: string | null): LootView {
    const now = this.clock();
    const id = `loot_${this.nextNum++}`;
    const view: LootView = {
      id, kind, amount, itemNum, name, ownerId,
      x: Number((x + (this.rng() - 0.5) * 2).toFixed(2)),
      z: Number((z + (this.rng() - 0.5) * 2).toFixed(2)),
    };
    this.loot.set(id, {
      view,
      ownerUntil: ownerId ? now + LOOT_CONFIG.OWNER_ONLY_MS : 0,
      expireAt: now + LOOT_CONFIG.EXPIRE_MS,
    });
    while (this.loot.size > LOOT_CONFIG.MAX_ON_GROUND) {
      this.loot.delete(this.loot.keys().next().value as string); // en eski silinir
    }
    return view;
  }

  public view(): LootView[] {
    return Array.from(this.loot.values(), (l) => l.view);
  }

  public get size(): number {
    return this.loot.size;
  }

  /** Süresi dolanı siler, sahiplik süresi bitenleri herkese açar. Değişiklik olduysa true. */
  public update(): boolean {
    const now = this.clock();
    let changed = false;
    for (const [id, l] of this.loot) {
      if (now >= l.expireAt) {
        this.loot.delete(id);
        changed = true;
      } else if (l.view.ownerId && now >= l.ownerUntil) {
        l.view.ownerId = null;
        changed = true;
      }
    }
    return changed;
  }

  public pickup(player: LootPicker, lootId: string): PickupResult {
    const deny = (message: string): PickupResult => ({ success: false, message });
    const l = this.loot.get(lootId);
    if (!l) return deny("Ganimet artık yok.");
    const now = this.clock();
    if (now >= l.expireAt) {
      this.loot.delete(lootId);
      return deny("Ganimet artık yok.");
    }
    if (player.state.dead || player.state.hp <= 0) return deny("Ölüyken ganimet alamazsın.");
    const dist = Math.hypot(l.view.x - player.state.position.x, l.view.z - player.state.position.z);
    if (dist > LOOT_CONFIG.PICKUP_RANGE + RANGE_TOLERANCE) return deny("Ganimet çok uzakta.");
    if (l.view.ownerId && l.view.ownerId !== player.state.id && now < l.ownerUntil) {
      return deny(`Bu ganimet başkasına ait (${Math.ceil((l.ownerUntil - now) / 1000)} sn).`);
    }

    if (l.view.kind === "NOAH") {
      if (player.inventory.gold >= MAX_NOAH) return deny("Noah sınırına ulaştın.");
      player.inventory.gold = Math.min(MAX_NOAH, player.inventory.gold + l.view.amount);
    } else {
      const num = l.view.itemNum as number;
      if (!canAddItem(player.inventory, num, l.view.amount)) return deny("Envanterin dolu.");
      addItem(player.inventory, num, l.view.amount);
    }
    this.loot.delete(lootId);
    return { success: true, message: `${l.view.name} alındı.` };
  }
}
