/** M3 - Seviye eğrisi. XP ve istatistikler sunucuda hesaplanır; istemci yalnızca çubuk için okur. */

export const MAX_LEVEL = 60;

/** Bir sonraki seviye için gereken XP. */
export function xpToNext(level: number): number {
  return Math.round(120 * Math.pow(Math.max(1, level), 1.9));
}

export interface LevelStats {
  maxHp: number;
  maxMp: number;
  apBonus: number; // Temel AP'ye eklenir
}

export function statsForLevel(level: number): LevelStats {
  const l = Math.max(1, Math.min(MAX_LEVEL, level)) - 1;
  return { maxHp: 2450 + l * 120, maxMp: 1200 + l * 50, apBonus: l * 6 };
}

/** Yaratık/oyuncu seviye farkına göre XP çarpanı (çok düşük seviye yaratık az XP verir). */
export function xpModifier(playerLevel: number, monsterLevel: number): number {
  return Math.max(0.1, Math.min(1.5, 1 + (monsterLevel - playerLevel) * 0.1));
}
