import { CharacterClass } from "@trwebko/shared";


export interface PlayerStats {
  str: number;
  hp: number;
  dex: number;
  int: number;
  mp: number;
  statPoints: number;
  skillPoints: number;
}

export interface StatBonusResult {
  apBonus: number;
  defBonus: number;
  maxHpBonus: number;
  maxMpBonus: number;
}

export interface DistributeStatResult {
  success: boolean;
  message: string;
}

const VALID_STATS: ReadonlyArray<keyof Pick<PlayerStats, 'str' | 'hp' | 'dex' | 'int' | 'mp'>> = [
  'str',
  'hp',
  'dex',
  'int',
  'mp',
];

const STAT_NAME_MAP: Record<string, keyof Pick<PlayerStats, 'str' | 'hp' | 'dex' | 'int' | 'mp'>> = {
  STR: 'str',
  HP: 'hp',
  DEX: 'dex',
  INT: 'int',
  MP: 'mp',
};

export function createDefaultStats(charClass: CharacterClass): PlayerStats {
  const base: PlayerStats = {
    str: 0,
    hp: 0,
    dex: 0,
    int: 0,
    mp: 0,
    statPoints: 0,
    skillPoints: 0,
  };

  switch (charClass) {
    case CharacterClass.WARRIOR:
      return { ...base, str: 60, hp: 55, dex: 50, int: 50, mp: 50 };
    case CharacterClass.ROGUE:
      return { ...base, dex: 60, str: 50, hp: 55, int: 50, mp: 50 };
    case CharacterClass.MAGE:
      return { ...base, mp: 65, int: 60, hp: 45, str: 45, dex: 45 };
    case CharacterClass.PRIEST:
      return { ...base, int: 65, hp: 60, str: 55, dex: 45, mp: 45 };
    default:
      return base;
  }
}

export function distributeStat(
  stats: PlayerStats,
  charClass: CharacterClass,
  statName: string,
  amount: number
): DistributeStatResult {
  if (!Number.isInteger(amount) || amount <= 0) {
    return { success: false, message: 'Geçersiz miktar.' };
  }

  if (typeof statName !== 'string') {
    return { success: false, message: 'Geçersiz stat adı.' };
  }

  const key = STAT_NAME_MAP[statName.toUpperCase()];
  if (!key || !VALID_STATS.includes(key)) {
    return { success: false, message: 'Geçersiz stat adı.' };
  }

  if (!Number.isInteger(stats.statPoints) || stats.statPoints < amount) {
    return { success: false, message: 'Yetersiz stat puanı.' };
  }

  if (!Number.isInteger(stats[key]) || stats[key] < 0) {
    return { success: false, message: 'Geçersiz mevcut stat değeri.' };
  }

  // Sınıf doğrulaması (bilinmeyen sınıf reddedilir)
  if (
    charClass !== CharacterClass.WARRIOR &&
    charClass !== CharacterClass.ROGUE &&
    charClass !== CharacterClass.MAGE &&
    charClass !== CharacterClass.PRIEST
  ) {
    return { success: false, message: 'Geçersiz karakter sınıfı.' };
  }

  stats[key] += amount;
  stats.statPoints -= amount;

  return { success: true, message: `${statName.toUpperCase()} +${amount} uygulandı.` };
}

export function calculateStatBonuses(
  stats: PlayerStats,
  charClass: CharacterClass
): StatBonusResult {
  const result: StatBonusResult = {
    apBonus: 0,
    defBonus: 0,
    maxHpBonus: 0,
    maxMpBonus: 0,
  };

  const str = Math.max(0, stats.str);
  const hp = Math.max(0, stats.hp);
  const dex = Math.max(0, stats.dex);
  const int = Math.max(0, stats.int);
  const mp = Math.max(0, stats.mp);

  switch (charClass) {
    case CharacterClass.WARRIOR:
      result.apBonus = str * 1.8;
      result.maxHpBonus = hp * 15;
      result.defBonus = dex * 0.5;
      result.maxMpBonus = mp * 0.5;
      break;

    case CharacterClass.ROGUE:
      result.apBonus = dex * 1.6;
      result.defBonus = dex * 1.2;
      result.maxHpBonus = hp * 10;
      result.maxMpBonus = mp * 0.5;
      break;

    case CharacterClass.MAGE:
      result.apBonus = mp * 2.0;
      result.maxMpBonus = int * 18;
      result.maxHpBonus = hp * 6;
      result.defBonus = dex * 0.4;
      break;

    case CharacterClass.PRIEST:
      result.maxMpBonus = int * 18;
      result.apBonus = str * 1.2;
      result.maxHpBonus = hp * 12;
      result.defBonus = dex * 0.6;
      break;

    default:
      break;
  }

  return result;
}

export function onLevelUpStats(stats: PlayerStats, levelsGained: number): void {
  if (!Number.isInteger(levelsGained) || levelsGained <= 0) {
    return;
  }

  stats.statPoints += 3 * levelsGained;
  stats.skillPoints += 2 * levelsGained;
}