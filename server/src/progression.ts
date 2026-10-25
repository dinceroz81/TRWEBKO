import { MAX_LEVEL, PlayerPublicState, ServerPacket, statsForLevel, xpToNext } from "@trwebko/shared";
import type { CombatState } from "./combat.js";

/** M3 - XP ve seviye. İstemci hiçbir sayı bildiremez; XP yalnızca yaratık ölümünden gelir. */

export interface Progress {
  level: number;
  xp: number;
}

export function createProgress(): Progress {
  return { level: 1, xp: 0 };
}

/** Seviyeye bağlı maxHP/maxMP/AP'yi herkese görünen duruma ve savaş durumuna yansıtır. */
export function applyProgress(state: PlayerPublicState, cs: CombatState, p: Progress): void {
  const s = statsForLevel(p.level);
  state.maxHp = s.maxHp;
  state.maxMp = s.maxMp;
  state.hp = Math.min(state.hp, s.maxHp);
  state.mp = Math.min(state.mp, s.maxMp);
  state.level = p.level;
  state.xp = p.xp;
  cs.levelAp = s.apBonus;
}

export interface GrantResult {
  gained: number;
  levelsGained: number;
}

export function grantXp(state: PlayerPublicState, cs: CombatState, p: Progress, amount: number): GrantResult {
  if (!Number.isFinite(amount) || amount <= 0 || p.level >= MAX_LEVEL) return { gained: 0, levelsGained: 0 };
  const gained = Math.floor(amount);
  p.xp += gained;
  let levels = 0;
  while (p.level < MAX_LEVEL && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level++;
    levels++;
  }
  if (p.level >= MAX_LEVEL) p.xp = 0;
  applyProgress(state, cs, p);
  if (levels > 0) {
    state.hp = state.maxHp; // Seviye atlayınca tam doluluk
    state.mp = state.maxMp;
  }
  return { gained, levelsGained: levels };
}

export function progressPacket(p: Progress, gained = 0): ServerPacket {
  return { type: "PLAYER_PROGRESS", level: p.level, xp: p.xp, xpToNext: xpToNext(p.level), gained };
}
