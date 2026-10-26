// =========================================================
// DÜNYA YERLEŞİMİ v2 (KO ölçeği). İstemci ve sunucu AYNI veriyi okur.
// Koordinatlar metre, +X doğu, +Z kuzey, merkez (0,0) = Moradon meydanı.
// Karakter hızı 6,5 m/sn: şehri uçtan uca geçmek ~55 sn, dünyayı ~3 dk.
// Bu dosya VERİdir (tasarım). Çarpışma/arazi/çizim bu veriyi okuyan modüllerin işidir.
// =========================================================

import { MAP_EDITS, applyBuildingEdits } from "./mapEdits";

export const LAYOUT = {
  WORLD_HALF: 600, // dünya kare: x,z in [-600, 600]
  PLAYABLE_HALF: 560, // oynanabilir alan; ötesi dağ (görsel sınır + sunucu kenetleme)
  CITY_HALF: 50, // Kompakt Moradon sur karesi: x,z in [-50, 50] (100x100m kasaba merkezi)
  WALL_THICK: 4,
  WALL_HEIGHT: 4.5, // Alçak tarihi kasaba surları (dış dünyayı ve çayırları gören insan ölçeği)
  GATE_HALF: 8, // kapı açıklığı 16 m ferah geçiş
  PLAZA_RADIUS: 24,
  ROAD_WIDTH: 10,
  RING_ROAD_RADIUS: 36,
  RING_ROAD_WIDTH: 6,
  FLAT_HALF: 60, // bu kare içinde arazi düz (y=0)
  SEED: 20261025,
} as const;

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Circle {
  x: number;
  z: number;
  r: number;
}

// --- Sur ve kapılar ---------------------------------------------------------
export interface LayoutGate {
  id: "gate_n" | "gate_e" | "gate_s" | "gate_w";
  name: string;
  x: number;
  z: number;
  rotY: number; // kapı modelinin bakış yönü (dışa)
}

export const LAYOUT_GATES: readonly LayoutGate[] = [
  { id: "gate_n", name: "Kuzey Kapısı (Dağ Geçidi)", x: 0, z: LAYOUT.CITY_HALF, rotY: 0 },
  { id: "gate_e", name: "Doğu Kapısı (Karus Ovası)", x: LAYOUT.CITY_HALF, z: 0, rotY: Math.PI / 2 },
  { id: "gate_s", name: "Güney Kapısı (Karanlık Orman)", x: 0, z: -LAYOUT.CITY_HALF, rotY: Math.PI },
  { id: "gate_w", name: "Batı Kapısı (El Morad Ovası)", x: -LAYOUT.CITY_HALF, z: 0, rotY: -Math.PI / 2 },
];

/** Sur duvarları: çarpışan dikdörtgenler (kapı açıklıkları dışarıda bırakılmıştır). */
export const LAYOUT_WALLS: readonly Rect[] = (() => {
  const h = LAYOUT.CITY_HALF;
  const t = LAYOUT.WALL_THICK / 2;
  const g = LAYOUT.GATE_HALF;
  return [
    // kuzey / güney
    { minX: -h, maxX: -g, minZ: h - t, maxZ: h + t },
    { minX: g, maxX: h, minZ: h - t, maxZ: h + t },
    { minX: -h, maxX: -g, minZ: -h - t, maxZ: -h + t },
    { minX: g, maxX: h, minZ: -h - t, maxZ: -h + t },
    // doğu / batı
    { minX: h - t, maxX: h + t, minZ: -h, maxZ: -g },
    { minX: h - t, maxX: h + t, minZ: g, maxZ: h },
    { minX: -h - t, maxX: -h + t, minZ: -h, maxZ: -g },
    { minX: -h - t, maxX: -h + t, minZ: g, maxZ: h },
  ];
})();

/** Kuleler (yuvarlak, çarpışır): 4 köşe + her kapının iki yanı. */
export const LAYOUT_TOWERS: readonly Circle[] = (() => {
  const h = LAYOUT.CITY_HALF;
  const o = 14; // kapı yanı ofseti
  return [
    { x: h, z: h, r: 5 }, { x: -h, z: h, r: 5 }, { x: h, z: -h, r: 5 }, { x: -h, z: -h, r: 5 },
    { x: -o, z: h, r: 4 }, { x: o, z: h, r: 4 }, { x: -o, z: -h, r: 4 }, { x: o, z: -h, r: 4 },
    { x: h, z: -o, r: 4 }, { x: h, z: o, r: 4 }, { x: -h, z: -o, r: 4 }, { x: -h, z: o, r: 4 },
  ];
})();

// --- Binalar -----------------------------------------------------------------
export type LayoutBuildingKind =
  | "TEMPLE" | "SMITH" | "BARRACKS" | "INN" | "MARKET_STALL" | "HOUSE" | "FOUNTAIN" | "ARENA";

export interface LayoutBuilding {
  id: string;
  kind: LayoutBuildingKind;
  name: string;
  /** İstemcinin yükleyeceği model: `client/public/models/ai/<model>.glb` (bld_*, prop_*) */
  model: string;
  x: number;
  z: number;
  w: number; // x boyutu (çarpışma ve yerleşim ayak izi, eksene hizalı)
  d: number; // z boyutu
  rotY: number; // yalnızca görsel; çarpışma eksene hizalı ayak izini kullanır
  blocks: boolean; // sunucu çarpışması
}

/** Kompakt Moradon Şehir Merkezi binaları: Tamirci, Mağaza, Kasa, Tapınak ve Çeşme */
const specials: LayoutBuilding[] = [
  { id: "fountain", kind: "FOUNTAIN", name: "Moradon Çeşmesi", model: "prop_fountain", x: 0, z: 0, w: 6, d: 6, rotY: 0, blocks: true },
  { id: "smith_1", kind: "SMITH", name: "Demirci Heppa (Tamirci)", model: "bld_blacksmith", x: -28, z: 24, w: 12, d: 10, rotY: Math.PI / 2, blocks: true },
  { id: "sundries", kind: "SMITH", name: "Sundries (Mağaza & İksir)", model: "bld_blacksmith", x: 28, z: 24, w: 12, d: 10, rotY: -Math.PI / 2, blocks: true },
  { id: "inn_1", kind: "INN", name: "Inn Hostess (Banka / Kasa)", model: "bld_inn", x: -28, z: -24, w: 12, d: 10, rotY: Math.PI / 2, blocks: true },
  { id: "temple", kind: "TEMPLE", name: "Moradon Tapınağı (Magic Anvil)", model: "bld_temple", x: 28, z: -24, w: 12, d: 12, rotY: -Math.PI / 2, blocks: true },
];

// Pazar yeri tezgâhları: Meydan çevresinde ferah ve düzenli alışveriş alanı
const stalls: LayoutBuilding[] = [
  { id: "stall_1", kind: "MARKET_STALL", name: "Pazar Tezgâhı (Silah & Zırh)", model: "prop_stall", x: -12, z: 8, w: 4, d: 3, rotY: 0, blocks: true },
  { id: "stall_2", kind: "MARKET_STALL", name: "Pazar Tezgâhı (İksir & Parşömen)", model: "prop_stall", x: 12, z: 8, w: 4, d: 3, rotY: 0, blocks: true },
  { id: "stall_3", kind: "MARKET_STALL", name: "Pazar Tezgâhı (Takı & Maden)", model: "prop_stall", x: -12, z: -8, w: 4, d: 3, rotY: Math.PI, blocks: true },
  { id: "stall_4", kind: "MARKET_STALL", name: "Pazar Tezgâhı (Gezgin Tüccar)", model: "prop_stall", x: 12, z: -8, w: 4, d: 3, rotY: Math.PI, blocks: true },
];

// Gereksiz evler kaldırıldı; Moradon sade, ferah ve kompakt bir merkez kasaba haline getirildi.
const houses: LayoutBuilding[] = [];

/** Düzenlemeler uygulanmamış temel liste (admin düzenleyici bunun üstüne çalışır). */
export const BASE_LAYOUT_BUILDINGS: readonly LayoutBuilding[] = [...specials, ...stalls, ...houses];

export const LAYOUT_BUILDINGS: readonly LayoutBuilding[] = applyBuildingEdits(BASE_LAYOUT_BUILDINGS, MAP_EDITS);

// --- Bölgeler (zone) -----------------------------------------------------------
export interface LayoutZone {
  id: string;
  name: string;
  kind: "CITY" | "FIELD" | "WILDS" | "LAKE";
  rect: Rect;
  levelMin: number;
  levelMax: number;
  safe: boolean; // şehir: yaratık yok
  /** Önerilen yaratık kimlikleri (server/data/monsters.json id'leri ile eşleştirilecek) */
  monsters: readonly string[];
  color: string;
}

const S = LAYOUT.PLAYABLE_HALF;
const C = LAYOUT.CITY_HALF;

/** Öncelik sırasıyla: ilk eşleşen kazanır. */
export const LAYOUT_ZONES: readonly LayoutZone[] = [
  { id: "moradon", name: "Moradon", kind: "CITY", rect: { minX: -C, maxX: C, minZ: -C, maxZ: C }, levelMin: 1, levelMax: 99, safe: true, monsters: [], color: "#ffd97d" },
  { id: "karus_fields", name: "Karus Ovası", kind: "FIELD", rect: { minX: C, maxX: S, minZ: -300, maxZ: 300 }, levelMin: 1, levelMax: 10, safe: false, monsters: ["wolf", "goblin", "boar"], color: "#d98a5c" },
  { id: "elmorad_fields", name: "El Morad Ovası", kind: "FIELD", rect: { minX: -S, maxX: -C, minZ: -300, maxZ: 300 }, levelMin: 1, levelMax: 10, safe: false, monsters: ["boar", "skeleton", "goblin"], color: "#8fd16a" },
  { id: "mountain_pass", name: "Dağ Geçidi", kind: "WILDS", rect: { minX: -C, maxX: C, minZ: C, maxZ: S }, levelMin: 10, levelMax: 20, safe: false, monsters: ["orc", "ghoul", "skeleton"], color: "#b5b5c8" },
  { id: "dark_forest", name: "Karanlık Orman", kind: "WILDS", rect: { minX: -C, maxX: C, minZ: -S, maxZ: -C }, levelMin: 10, levelMax: 20, safe: false, monsters: ["spider", "ghoul", "wolf"], color: "#4f7a4f" },
  { id: "borderlands", name: "Sınır Toprakları", kind: "WILDS", rect: { minX: -S, maxX: S, minZ: -S, maxZ: S }, levelMin: 20, levelMax: 30, safe: false, monsters: ["orc", "demon", "ghoul"], color: "#a05050" },
];

export function getLayoutZone(x: number, z: number): LayoutZone {
  for (const zn of LAYOUT_ZONES) {
    if (x >= zn.rect.minX && x <= zn.rect.maxX && z >= zn.rect.minZ && z <= zn.rect.maxZ) return zn;
  }
  return LAYOUT_ZONES[LAYOUT_ZONES.length - 1];
}

// --- Göl, arena, çıkış noktaları ----------------------------------------------------
/** Güney ormanında göl: çarpışır (su), görsel su yüzeyi seviyesi y=-1.5. */
export const LAYOUT_LAKE: Circle = { x: 60, z: -380, r: 70 };

/** Yeni oyuncuların doğduğu yerler (şehir meydanı güneyi); ulus başına bir küme. */
export const LAYOUT_SPAWNS = {
  KARUS: { x: 30, z: -30, radius: 10 },
  EL_MORAD: { x: -30, z: -30, radius: 10 },
  RESPAWN: { x: 0, z: -22, radius: 8 },
} as const;

/** Düello arenası dairesi (şehir içi, PvP serbest bölge için ayrılmış). */
export const LAYOUT_ARENA: Circle = { x: -105, z: -105, r: 42 };

/** Çevre dekor yoğunlukları (istemci ağaç/kaya yerleştirme için, m² başına). */
export const LAYOUT_DECOR = {
  treesPerHa: { karus_fields: 14, elmorad_fields: 22, mountain_pass: 10, dark_forest: 90, borderlands: 20 },
  rocksPerHa: { karus_fields: 8, elmorad_fields: 6, mountain_pass: 30, dark_forest: 10, borderlands: 25 },
} as const;

/** Moradon sur karesi içi güvenli alan mı? */
export function isInsideCity(x: number, z: number): boolean {
  return Math.abs(x) <= LAYOUT.CITY_HALF && Math.abs(z) <= LAYOUT.CITY_HALF;
}
