/**
 * M3 - Yaratık (PvE) ortak tanımları. Veri tablosu sunucuda (`server/data/monsters.json`) durur;
 * burada yalnızca tip ve dünya sabitleri bulunur. İstemci bu değerleri yalnızca gösterim için okur.
 */

export interface MonsterLootEntry {
  itemNum: number;
  chancePct: number; // 0..100
}

export interface MonsterDef {
  id: string;
  name: string;
  level: number;
  hp: number;
  ap: number;
  defense: number; // Oyuncu hasar formülündeki AC ölçeği (savaş: 100 / (100 + defense * 0.35))
  moveSpeed: number; // birim/sn
  aggroRange: number;
  attackRange: number;
  attackCooldownMs: number;
  leashRange: number; // Doğma noktasından en fazla bu kadar uzaklaşır
  wanderRadius: number;
  respawnMs: number;
  xp: number;
  noah: { min: number; max: number };
  loot: MonsterLootEntry[];
}

export interface MonsterSpawn {
  monsterId: string;
  x: number;
  z: number;
  count: number;
}

/** Yaratık doğma noktaları (arena yarıçapı 42; oyuncu başlangıcı merkezde r<=10 olduğundan hepsi dışarıda). */
export const MONSTER_SPAWNS: readonly MonsterSpawn[] = [
  { monsterId: "wolf", x: 22, z: 14, count: 3 },
  { monsterId: "wolf", x: -24, z: 16, count: 2 },
  { monsterId: "skeleton", x: 26, z: -12, count: 3 },
  { monsterId: "goblin", x: -26, z: -14, count: 3 },
  { monsterId: "spider", x: 4, z: 30, count: 2 },
  { monsterId: "orc", x: -6, z: -32, count: 2 },
];

/** Yerdeki ganimet kuralları (ms). */
export const LOOT_CONFIG = {
  OWNER_ONLY_MS: 30_000, // Bu süre yalnızca en çok hasar veren alabilir
  EXPIRE_MS: 60_000, // Sonra yok olur
  PICKUP_RANGE: 3.5,
  MAX_ON_GROUND: 200,
} as const;

/** Tüccar NPC (varlık değildir, hedeflenemez; mesafe sunucuda doğrulanır). */
export const SHOP_NPC = { id: "npc_merchant", name: "Moradon Tüccarı", x: 0, z: -8, range: 10 } as const;
export const SHOP_SELL_RATE_PCT = 20; // Satış fiyatı = alış fiyatının %20'si
