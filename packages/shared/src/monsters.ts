/**
 * M3 - Yaratık (PvE) ortak tanımları. Veri tablosu sunucuda (`server/data/monsters.json`) durur;
 * burada yalnızca tip ve dünya sabitleri bulunur. İstemci bu değerleri yalnızca gösterim için okur.
 */

import { MAP_EDITS, applySpawnEdits } from "./mapEdits";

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

/**
 * Yaratık doğma noktaları (Tümü Moradon şehir surlarının (r = 48m) DIŞINDADIR).
 * Şehir içi (r <= 50m) tam güvenli alandır; yaratıklar yalnızca dış av alanlarında doğar.
 */
export const BASE_MONSTER_SPAWNS: readonly MonsterSpawn[] = [
  // 0. Moradon Kapı Çıkışları (Worm & Kecoon Başlangıç Alanları - r: 54-60m)
  { monsterId: "worm", x: 55, z: 2, count: 5 },       // Doğu Kapısı Solu - Toprak Solucanları
  { monsterId: "kecoon", x: 58, z: -10, count: 4 },   // Doğu Kapısı Sağı - Kecoon Çetesi
  { monsterId: "worm", x: -4, z: 56, count: 5 },      // Kuzey Kapısı Çıkışı - Dev Solucanlar
  { monsterId: "kecoon", x: 10, z: 58, count: 4 },    // Kuzey Kapısı Çayırı - Kecoon Savaşçıları
  { monsterId: "worm", x: -56, z: 2, count: 5 },      // Batı Kapısı Dışı - Bataklık Solucanları
  { monsterId: "kecoon", x: -58, z: -8, count: 4 },   // Batı Kapısı - Kecoon Kampı
  { monsterId: "worm", x: 4, z: -56, count: 5 },      // Güney Kapısı Bahçeleri - Solucanlar
  { monsterId: "kecoon", x: -8, z: -58, count: 4 },   // Güney Kapısı - Kecoon Sürüsü

  // 1. Moradon Doğu Çayırları (Doğu Kapısı Dışı - r: 64-75m)
  { monsterId: "wolf", x: 65, z: 8, count: 3 },       // Çayır Kurtları
  { monsterId: "wolf", x: 72, z: 20, count: 3 },      // Tepe Eteği Kurt Sürüsü
  { monsterId: "lycan", x: 78, z: 30, count: 4 },     // Doğu Tepeleri Vahşi Lycan Sürüsü
  { monsterId: "goblin", x: 68, z: -14, count: 3 },   // Goblin İzcileri

  // 2. Moradon Kuzey Çayırları (Kuzey Kapısı Dışı - r: 65-76m)
  { monsterId: "wolf", x: -10, z: 66, count: 3 },     // Kuzey Kurtları
  { monsterId: "lycan", x: -28, z: 78, count: 4 },    // Kuzey Kayalıkları Lycan Avcıları
  { monsterId: "goblin", x: 16, z: 70, count: 4 },    // Goblin Kampı
  { monsterId: "skeleton", x: -20, z: 74, count: 3 }, // Kuzey Harabeleri İskeletleri

  // 3. Moradon Batı Çayırları & Mezarlık (Batı Kapısı Dışı - r: 65-76m)
  { monsterId: "skeleton", x: -66, z: -6, count: 4 }, // Batı Mezarlığı İskeletleri
  { monsterId: "skeleton", x: -74, z: 14, count: 3 }, // Kadim İskelet Savaşçıları
  { monsterId: "goblin", x: -68, z: -22, count: 3 },  // Goblin Yağmacıları
  { monsterId: "lycan", x: -76, z: 28, count: 3 },    // Batı Sınır Lycan Sürüsü

  // 4. Moradon Güney Çayırları & Göl Kenarı (Güney Kapısı Dışı - r: 65-76m)
  { monsterId: "spider", x: 12, z: -66, count: 4 },   // Güney Ormanı Dev Örümcekleri
  { monsterId: "spider", x: -16, z: -74, count: 3 },  // Göl Kıyısı Zehirli Örümcekler
  { monsterId: "lycan", x: 26, z: -76, count: 3 },    // Göl Tepesi Lycanları

  // 5. Kurt Tepeleri (Kuzeydoğu & Güneybatı Dış Dağlık Alan - r: 85-98m)
  { monsterId: "wolf", x: 62, z: 62, count: 4 },      // Kurt Tepeleri KD - Vahşi Kurt Sürüsü
  { monsterId: "orc", x: 70, z: 70, count: 3 },       // Kurt Tepeleri KD - Ork Savaşçıları
  { monsterId: "orc", x: -64, z: -64, count: 4 },     // Kurt Tepeleri GB - Ork Karargahı
  { monsterId: "spider", x: -72, z: -58, count: 3 },  // Tepe Mağarası Örümcekleri
];

/** Admin düzenlemeleri (silinen/taşınan/eklenen slotlar) uygulanmış etkin doğma listesi. */
export const MONSTER_SPAWNS: readonly MonsterSpawn[] = applySpawnEdits(BASE_MONSTER_SPAWNS, MAP_EDITS);

/** Yerdeki ganimet kuralları (ms). */
export const LOOT_CONFIG = {
  OWNER_ONLY_MS: 30_000, // Bu süre yalnızca en çok hasar veren alabilir
  EXPIRE_MS: 60_000, // Sonra yok olur
  PICKUP_RANGE: 12.0,
  MAX_ON_GROUND: 200,
} as const;

/** Tüccar NPC (varlık değildir, hedeflenemez; mesafe sunucuda doğrulanır). */
export const SHOP_NPC = { id: "npc_merchant", name: "Moradon Tüccarı", x: 0, z: -8, range: 10 } as const;
export const SHOP_SELL_RATE_PCT = 20; // Satış fiyatı = alış fiyatının %20'si
