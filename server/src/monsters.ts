import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  CharacterClass,
  GAME_CONFIG,
  MONSTER_SPAWNS,
  MonsterDef,
  MonsterSpawn,
  Nation,
  PlayerPublicState,
  ServerPacket,
  WORLD,
  getWorldHeight,
  isInsideCity,
} from "@trwebko/shared";
import { DEFENSE_AC } from "./combat.js";
import { koDatabase } from "./db/koDatabase.js";

/** Moradon kompakt şehir surlarının (r = 50m) dışındaki yaratıklar */
export function isOutdoorMob(spawnX: number, spawnZ: number): boolean {
  return !isInsideCity(spawnX, spawnZ) && Math.hypot(spawnX, spawnZ) >= WORLD.CITY_RADIUS;
}

/** Moradon şehir içi güvenli alan sınırı (surların içi ve kapı girişleri tam güvenli) */
export function isCitySafeZone(x: number, z: number): boolean {
  return isInsideCity(x, z) || Math.hypot(x, z) <= WORLD.CITY_RADIUS + 1.0;
}

/**
 * M3 - Sunucu yetkili yaratıklar: veri tablosu, doğma noktaları ve basit yapay zekâ durum makinesi.
 * Yaratıklar dünya durumunda `isNpc` varlık olarak görünür (ulus: Nation.MONSTER, her iki tarafa düşman).
 * Konum, hasar, aggro ve yeniden doğma tamamen burada hesaplanır; istemci yalnızca sonucu görür.
 */

export type MonsterAiState = "IDLE" | "WANDER" | "CHASE" | "ATTACK" | "RETURN";

const CORPSE_MS = 4000; // Ceset bu kadar süre dünya durumunda kalır (ölüm animasyonu)
const ARRIVE_DIST = 0.4;
const ATTACK_HYSTERESIS = 1.25; // Saldırı menzilini bu kadar aşınca yeniden kovalar
const RETURN_SPEED_MULT = 1.6;
const WANDER_SPEED_MULT = 0.5;

// ---------------------------------------------------------------------------
// Veri tablosu (server/data/monsters.json) - yükleme sırasında doğrulanır
// ---------------------------------------------------------------------------
function num(v: unknown, id: string, key: string, min: number, max = 1e9): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
    throw new Error(`monsters.json: ${id}.${key} geçersiz (${String(v)})`);
  }
  return v;
}

export function parseMonsterDefs(raw: unknown): MonsterDef[] {
  const list = (raw as { monsters?: unknown })?.monsters;
  if (!Array.isArray(list) || list.length === 0) throw new Error("monsters.json: 'monsters' dizisi boş");
  const seen = new Set<string>();
  return list.map((m: any): MonsterDef => {
    const id = String(m?.id ?? "");
    if (!/^[a-z0-9_]{1,24}$/.test(id) || seen.has(id)) throw new Error(`monsters.json: geçersiz/yinelenen id '${id}'`);
    seen.add(id);
    const noahMin = num(m.noah?.min, id, "noah.min", 0);
    const noahMax = num(m.noah?.max, id, "noah.max", noahMin);
    const loot = (Array.isArray(m.loot) ? m.loot : []).map((l: any) => {
      const itemNum = num(l?.itemNum, id, "loot.itemNum", 1);
      if (!koDatabase.getItem(itemNum)) throw new Error(`monsters.json: ${id} bilinmeyen eşya ${itemNum}`);
      return { itemNum, chancePct: num(l?.chancePct, id, "loot.chancePct", 0, 100) };
    });
    return {
      id,
      name: String(m.name ?? id).slice(0, 32),
      level: num(m.level, id, "level", 1, 100),
      hp: num(m.hp, id, "hp", 1),
      ap: num(m.ap, id, "ap", 0),
      defense: num(m.defense, id, "defense", 0, 5000),
      moveSpeed: num(m.moveSpeed, id, "moveSpeed", 0.1, 20),
      aggroRange: num(m.aggroRange, id, "aggroRange", 0, 60),
      attackRange: num(m.attackRange, id, "attackRange", 0.5, 30),
      attackCooldownMs: num(m.attackCooldownMs, id, "attackCooldownMs", 200, 60_000),
      leashRange: num(m.leashRange, id, "leashRange", 1, 200),
      wanderRadius: num(m.wanderRadius, id, "wanderRadius", 0, 50),
      respawnMs: num(m.respawnMs, id, "respawnMs", 1000, 3_600_000),
      xp: num(m.xp, id, "xp", 0),
      noah: { min: noahMin, max: noahMax },
      loot,
    };
  });
}

export function loadMonsterDefs(): MonsterDef[] {
  const file = fileURLToPath(new URL("../data/monsters.json", import.meta.url));
  return parseMonsterDefs(JSON.parse(readFileSync(file, "utf8")));
}

// ---------------------------------------------------------------------------
// Yönetici
// ---------------------------------------------------------------------------
export interface MonsterDeath {
  monster: PlayerPublicState;
  def: MonsterDef;
  killerId: string;
  contributions: Map<string, number>; // oyuncu id -> verdiği hasar
}

export interface MonsterWorld {
  players(): PlayerPublicState[];
  broadcast(packet: ServerPacket): void;
  /** Oyuncuyu öldürür (combat.kill üzerinden; yeniden doğma orada yönetilir). */
  killPlayer(victim: PlayerPublicState, killerId: string): void;
  onMonsterDeath(death: MonsterDeath): void;
}

export interface MonsterOptions {
  defs?: MonsterDef[];
  spawns?: readonly MonsterSpawn[];
  clock?: () => number;
  rng?: () => number;
}

interface Monster {
  state: PlayerPublicState;
  def: MonsterDef;
  spawnX: number;
  spawnZ: number;
  ai: MonsterAiState;
  targetId: string | null;
  nextAttackAt: number;
  idleUntil: number;
  wanderX: number;
  wanderZ: number;
  wanderUntil: number;
  patrolStep: number;
  diedAt: number;
  respawnAt: number;
  threat: Map<string, number>;
}

export class MonsterManager {
  private readonly monsters = new Map<string, Monster>();
  private readonly defs = new Map<string, MonsterDef>();
  private readonly clock: () => number;
  private readonly rng: () => number;
  private nextNum = 1;

  constructor(private readonly world: MonsterWorld, opts: MonsterOptions = {}) {
    this.clock = opts.clock ?? Date.now;
    this.rng = opts.rng ?? Math.random;
    for (const d of opts.defs ?? loadMonsterDefs()) this.defs.set(d.id, d);
    for (const sp of opts.spawns ?? MONSTER_SPAWNS) this.spawnGroup(sp);
  }

  private spawnGroup(sp: MonsterSpawn): void {
    const def = this.defs.get(sp.monsterId);
    if (!def) throw new Error(`Bilinmeyen yaratık türü: ${sp.monsterId}`);
    for (let i = 0; i < sp.count; i++) {
      const a = (i / Math.max(1, sp.count)) * Math.PI * 2;
      const r = sp.count > 1 ? 2.5 : 0;
      this.spawnOne(def, sp.x + Math.cos(a) * r, sp.z + Math.sin(a) * r);
    }
  }

  /** Test ve olay amaçlı tekil doğurma. */
  public spawnOne(def: MonsterDef, x: number, z: number): PlayerPublicState {
    const id = `mob_${this.nextNum++}`;
    const state: PlayerPublicState = {
      id,
      name: def.name,
      nation: Nation.MONSTER,
      charClass: CharacterClass.WARRIOR,
      position: { x: round(x), y: 0, z: round(z) },
      rotationY: 0,
      hp: def.hp,
      maxHp: def.hp,
      mp: 0,
      maxMp: 0,
      isNpc: true,
      dead: false,
      targetId: null,
      level: def.level,
      monsterType: def.id,
    };
    this.monsters.set(id, {
      state, def, spawnX: state.position.x, spawnZ: state.position.z, ai: "IDLE", targetId: null,
      nextAttackAt: 0, idleUntil: this.clock() + this.idleTime(), wanderX: x, wanderZ: z,
      wanderUntil: 0, patrolStep: Math.floor(this.rng() * 4),
      diedAt: 0, respawnAt: 0, threat: new Map(),
    });
    return state;
  }

  private idleTime(): number {
    return 3000 + this.rng() * 3500;
  }

  /** Dünya durumuna girecek yaratıklar (cesetler kısa süre sonra düşer). */
  public entities(): PlayerPublicState[] {
    const now = this.clock();
    const out: PlayerPublicState[] = [];
    for (const m of this.monsters.values()) {
      if (m.state.dead && now - m.diedAt > CORPSE_MS) continue;
      out.push(m.state);
    }
    return out;
  }

  public aiStateOf(id: string): MonsterAiState | undefined {
    return this.monsters.get(id)?.ai;
  }

  public isMonster(id: string): boolean {
    return this.monsters.has(id);
  }

  // --- combat.ts bağlantısı -------------------------------------------------
  public defenseOf = (e: PlayerPublicState): number => this.monsters.get(e.id)?.def.defense ?? DEFENSE_AC;

  public onDamage = (attacker: PlayerPublicState, target: PlayerPublicState, amount: number): void => {
    const m = this.monsters.get(target.id);
    if (!m || m.state.dead) return;
    m.threat.set(attacker.id, (m.threat.get(attacker.id) ?? 0) + amount);
    // Güvenli alandaki saldırgan için kovalama başlatılmaz
    if (isOutdoorMob(m.spawnX, m.spawnZ) && isCitySafeZone(attacker.position.x, attacker.position.z)) {
      return;
    }
    // Vurulan yaratık, aggro menzili dışından bile olsa saldırgana döner (dönüş sırasında değil)
    if (m.ai === "IDLE" || m.ai === "WANDER") {
      m.targetId = attacker.id;
      m.ai = "CHASE";
    }
  };

  public onKill = (victim: PlayerPublicState, killerId: string): boolean => {
    const m = this.monsters.get(victim.id);
    if (!m) return false;
    const now = this.clock();
    m.diedAt = now;
    m.respawnAt = now + m.def.respawnMs;
    m.targetId = null;
    m.state.targetId = null;
    const contributions = m.threat;
    m.threat = new Map();
    this.world.onMonsterDeath({ monster: victim, def: m.def, killerId, contributions });
    return true;
  };

  // --- Tick ------------------------------------------------------------------
  public update(dt: number): void {
    const now = this.clock();
    const players = this.world.players();
    for (const m of this.monsters.values()) {
      if (m.state.dead) {
        if (now >= m.respawnAt) this.respawn(m, now);
        continue;
      }
      this.think(m, players, dt, now);
    }
  }

  private respawn(m: Monster, now: number): void {
    m.state.hp = m.state.maxHp;
    m.state.dead = false;
    m.state.position.x = m.spawnX;
    m.state.position.z = m.spawnZ;
    m.ai = "IDLE";
    m.targetId = null;
    m.idleUntil = now + this.idleTime();
    this.world.broadcast({ type: "ENTITY_RESPAWN", entityId: m.state.id });
  }

  private think(m: Monster, players: PlayerPublicState[], dt: number, now: number): void {
    const pos = m.state.position;
    const alive = (p: PlayerPublicState | undefined): p is PlayerPublicState => !!p && !p.dead && p.hp > 0;
    const dist = (p: PlayerPublicState) => Math.hypot(p.position.x - pos.x, p.position.z - pos.z);

    switch (m.ai) {
      case "IDLE":
      case "WANDER": {
        const prey = this.nearestInRange(m, players);
        if (prey) {
          m.targetId = prey.id;
          m.ai = "CHASE";
          return;
        }
        if (m.ai === "IDLE") {
          if (now >= m.idleUntil && m.def.wanderRadius > 0) {
            // Doğma noktası etrafında 4 adımlı yumuşak devriye rotası
            m.patrolStep = (m.patrolStep + 1) % 4;
            const baseAngle = (m.patrolStep / 4) * Math.PI * 2;
            const variance = (this.rng() - 0.5) * 0.9;
            const a = baseAngle + variance;
            const r = 1.2 + this.rng() * (m.def.wanderRadius - 1.2);
            let wx = m.spawnX + Math.cos(a) * r;
            let wz = m.spawnZ + Math.sin(a) * r;
            if (isOutdoorMob(m.spawnX, m.spawnZ)) {
              const wr = Math.hypot(wx, wz);
              const minR = WORLD.CITY_RADIUS + 2.0;
              if (wr < minR && wr > 1e-4) {
                wx *= minR / wr;
                wz *= minR / wr;
              }
            }
            m.wanderX = wx;
            m.wanderZ = wz;
            m.wanderUntil = now + 7000; // En fazla 7 sn devriye adımı sürsün
            m.ai = "WANDER";
          }
        } else if (
          now >= m.wanderUntil ||
          this.moveToward(m, m.wanderX, m.wanderZ, m.def.moveSpeed * WANDER_SPEED_MULT, dt) <= ARRIVE_DIST
        ) {
          m.ai = "IDLE";
          m.idleUntil = now + this.idleTime();
        }
        return;
      }

      case "CHASE":
      case "ATTACK": {
        let target = players.find((p) => p.id === m.targetId);
        if (!alive(target)) target = this.nextThreat(m, players);
        const outdoor = isOutdoorMob(m.spawnX, m.spawnZ);
        const targetInSafeZone = outdoor && target && isCitySafeZone(target.position.x, target.position.z);
        if (!target || targetInSafeZone || Math.hypot(pos.x - m.spawnX, pos.z - m.spawnZ) > m.def.leashRange) {
          this.startReturn(m);
          return;
        }
        m.targetId = target.id;
        m.state.targetId = target.id;
        const d = dist(target);
        if (m.ai === "CHASE") {
          if (d <= m.def.attackRange) m.ai = "ATTACK";
          else this.moveToward(m, target.position.x, target.position.z, m.def.moveSpeed, dt);
        }
        if (m.ai === "ATTACK") {
          if (d > m.def.attackRange * ATTACK_HYSTERESIS) {
            m.ai = "CHASE";
            return;
          }
          m.state.rotationY = round(Math.atan2(target.position.x - pos.x, target.position.z - pos.z));
          if (now >= m.nextAttackAt) {
            m.nextAttackAt = now + m.def.attackCooldownMs;
            this.attack(m, target);
          }
        }
        return;
      }

      case "RETURN": {
        if (this.moveToward(m, m.spawnX, m.spawnZ, m.def.moveSpeed * RETURN_SPEED_MULT, dt) <= ARRIVE_DIST) {
          m.ai = "IDLE";
          m.idleUntil = now + this.idleTime();
          m.state.hp = m.state.maxHp; // Eve dönen yaratık iyileşir (kite/farm sömürüsünü önler)
          m.threat.clear();
        }
        return;
      }
    }
  }

  private startReturn(m: Monster): void {
    m.ai = "RETURN";
    m.targetId = null;
    m.state.targetId = null;
  }

  private nearestInRange(m: Monster, players: PlayerPublicState[]): PlayerPublicState | undefined {
    const outdoor = isOutdoorMob(m.spawnX, m.spawnZ);
    let best: PlayerPublicState | undefined;
    let bestD = m.def.aggroRange;
    for (const p of players) {
      if (p.dead || p.hp <= 0) continue;
      if (outdoor && isCitySafeZone(p.position.x, p.position.z)) continue;
      const d = Math.hypot(p.position.x - m.state.position.x, p.position.z - m.state.position.z);
      if (d <= bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  /** Hedef öldüyse/gittiyse hâlâ geçerli en yüksek tehditli oyuncuyu seçer. */
  private nextThreat(m: Monster, players: PlayerPublicState[]): PlayerPublicState | undefined {
    const outdoor = isOutdoorMob(m.spawnX, m.spawnZ);
    let best: PlayerPublicState | undefined;
    let bestThreat = 0;
    for (const p of players) {
      if (p.dead || p.hp <= 0) continue;
      if (outdoor && isCitySafeZone(p.position.x, p.position.z)) continue;
      const t = m.threat.get(p.id) ?? 0;
      const d = Math.hypot(p.position.x - m.state.position.x, p.position.z - m.state.position.z);
      if (t > bestThreat && d <= m.def.aggroRange * 2) {
        best = p;
        bestThreat = t;
      }
    }
    return best;
  }

  /** Hedefe doğru adım atar (arena sınırında ve şehir surlarında kırpılır); kalan mesafeyi döner. */
  private moveToward(m: Monster, tx: number, tz: number, speed: number, dt: number): number {
    const pos = m.state.position;
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) return 0;
    const step = Math.min(d, speed * dt);
    let nx = pos.x + (dx / d) * step;
    let nz = pos.z + (dz / d) * step;
    const maxR = GAME_CONFIG.ARENA_RADIUS - 1.5;
    const r = Math.hypot(nx, nz);
    if (r > maxR) {
      nx *= maxR / r;
      nz *= maxR / r;
    }
    // Dış yaratıklar şehrin surlarının (güvenli alanın) içine ASLA adım atamaz
    if (isOutdoorMob(m.spawnX, m.spawnZ)) {
      const minR = WORLD.CITY_RADIUS + 0.5;
      const curR = Math.hypot(nx, nz);
      if (curR < minR && curR > 1e-4) {
        nx *= minR / curR;
        nz *= minR / curR;
      }
    }
    pos.x = round(nx);
    pos.z = round(nz);
    pos.y = round(getWorldHeight(pos.x, pos.z));
    m.state.rotationY = round(Math.atan2(dx, dz));
    return d - step;
  }

  private attack(m: Monster, target: PlayerPublicState): void {
    const variance = 0.9 + this.rng() * 0.2;
    const amount = Math.max(1, Math.round(m.def.ap * variance * (100 / (100 + DEFENSE_AC * 0.35))));
    target.hp = Math.max(0, target.hp - amount);
    this.world.broadcast({
      type: "ACTION", entityId: m.state.id, skillId: 0, animMs: Math.min(700, m.def.attackCooldownMs), cooldownMs: m.def.attackCooldownMs, combo: 0,
    });
    this.world.broadcast({
      type: "DAMAGE", attackerId: m.state.id, targetId: target.id, amount, crit: false, skillId: 0, targetHp: target.hp,
    });
    if (target.hp === 0) {
      m.threat.delete(target.id);
      this.world.killPlayer(target, m.state.id);
    }
  }
}

function round(v: number): number {
  return Number(v.toFixed(3));
}
