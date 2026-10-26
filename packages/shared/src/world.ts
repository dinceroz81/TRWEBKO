// =========================================================
// M1 - DÜNYA (Moradon benzeri şehir + av alanı)
// İstemci ve sunucu aynı sabitleri/yükseklik fonksiyonunu okur. Arazi yüksekliği şimdilik yalnızca
// görseldir (sunucu düz zemin varsayar); şehir ve çevresi (FLAT_RADIUS) zaten tamamen düzdür.
// =========================================================

import { LAYOUT, LAYOUT_WALLS, LAYOUT_TOWERS, LAYOUT_BUILDINGS } from "./worldLayout";

export const WORLD = {
  SIZE: 240, // Arazi karesinin kenarı (metre); merkez (0, 0)
  PLAYABLE_RADIUS: 100, // Oynanabilir alanın yarıçapı; ötesi çevre dağlarıdır
  CITY_RADIUS: 50, // Sur halkasının yarıçapı (LAYOUT.CITY_HALF ile uyumlu)
  FLAT_RADIUS: 60, // Bu yarıçapın içinde arazi tamamen düz (y = 0)
  WALL_HEIGHT: 4.5, // Alçak tarihi kasaba surları
  GATE_HALF_WIDTH: 8, // Kapı açıklığının yarı genişliği
  SEED: 20261025,
} as const;

export const WORLD_BOUNDS = {
  minX: -WORLD.PLAYABLE_RADIUS,
  maxX: WORLD.PLAYABLE_RADIUS,
  minZ: -WORLD.PLAYABLE_RADIUS,
  maxZ: WORLD.PLAYABLE_RADIUS,
} as const;

export type WorldZoneKind = "CITY" | "FIELD" | "WILDS";

export interface WorldZone {
  id: string;
  name: string;
  kind: WorldZoneKind;
  rMin: number; // Merkezden uzaklık aralığı (halka biçimli bölgeler)
  rMax: number;
  color: string; // Minimap sınır/etiket rengi
}

export const WORLD_ZONES: readonly WorldZone[] = [
  { id: "moradon", name: "Moradon", kind: "CITY", rMin: 0, rMax: 50, color: "#ffd97d" },
  { id: "meadows", name: "Moradon Çayırları", kind: "FIELD", rMin: 50, rMax: 78, color: "#8fd16a" },
  { id: "wolf_hills", name: "Kurt Tepeleri", kind: "WILDS", rMin: 78, rMax: 1000, color: "#d98a5c" },
];

export function getWorldZone(x: number, z: number): WorldZone {
  const r = Math.hypot(x, z);
  return WORLD_ZONES.find((zn) => r >= zn.rMin && r < zn.rMax) ?? WORLD_ZONES[WORLD_ZONES.length - 1];
}

// Kapılar: açı (radyan) kapının bulunduğu yönü verir; +Z = kuzey (minimapte yukarı).
export interface WorldGate {
  id: string;
  name: string;
  angle: number;
}

export const WORLD_GATES: readonly WorldGate[] = [
  { id: "gate_e", name: "Doğu Kapısı", angle: 0 },
  { id: "gate_n", name: "Kuzey Kapısı", angle: Math.PI / 2 },
  { id: "gate_w", name: "Batı Kapısı", angle: Math.PI },
  { id: "gate_s", name: "Güney Kapısı", angle: -Math.PI / 2 },
];

export type WorldBuildingKind = "INN" | "SMITH" | "BARRACKS" | "TEMPLE" | "MARKET" | "WAREHOUSE" | "GUILD" | "HOUSE";

export interface WorldBuilding {
  id: string;
  kind: WorldBuildingKind;
  name: string;
  x: number;
  z: number;
  width: number; // yerel x
  depth: number; // yerel z (kapı +z yönünde, şehir merkezine bakar)
  height: number; // duvar yüksekliği (çatı hariç)
  rotY: number;
  tint: [number, number, number];
}

function ring(
  id: string,
  kind: WorldBuildingKind,
  name: string,
  deg: number,
  r: number,
  width: number,
  depth: number,
  height: number,
  tint: [number, number, number]
): WorldBuilding {
  const a = (deg * Math.PI) / 180;
  return {
    id,
    kind,
    name,
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    width,
    depth,
    height,
    rotY: Math.atan2(-Math.cos(a), -Math.sin(a)), // yerel +z şehir merkezine baksın
    tint,
  };
}

// Kapı eksenlerinden (0/90/180/270°) uzak, sütun halkasının (r≈41) içinde kalan 8 bina.
export const WORLD_BUILDINGS: readonly WorldBuilding[] = [
  ring("inn", "INN", "Han", 22.5, 31, 10, 8, 4.6, [0.78, 0.66, 0.5]),
  ring("smith", "SMITH", "Demirci", 67.5, 30, 8, 7, 4, [0.55, 0.5, 0.48]),
  ring("temple", "TEMPLE", "Tapınak", 112.5, 31, 11, 9, 6, [0.82, 0.8, 0.74]),
  ring("market", "MARKET", "Pazar Yeri", 157.5, 29, 9, 7, 3.6, [0.72, 0.5, 0.36]),
  ring("barracks", "BARRACKS", "Kışla", 202.5, 31, 12, 8, 4.4, [0.5, 0.47, 0.52]),
  ring("warehouse", "WAREHOUSE", "Depo", 247.5, 30, 9, 8, 3.8, [0.66, 0.58, 0.46]),
  ring("guild", "GUILD", "Lonca Salonu", 292.5, 32, 10, 8, 5, [0.6, 0.5, 0.62]),
  ring("house", "HOUSE", "Çiftçi Evi", 337.5, 29, 7, 6, 3.4, [0.76, 0.62, 0.46]),
];

// Oyuncu doğuş noktaları (şehir meydanı) ve yaratık bölgeleri (cloud/pve burayı okuyabilir).
export const WORLD_SPAWNS = {
  PLAYER: [
    { x: 0, z: 8 },
    { x: -9, z: 6 },
    { x: 9, z: 6 },
  ],
  RESPAWN: { x: 0, z: 22 },
  ANVIL: { x: 0, z: -16 },
  HUNT_AREAS: [
    { id: "meadow_e", zone: "meadows", x: 66, z: 6, radius: 12 },
    { id: "meadow_n", zone: "meadows", x: -6, z: 66, radius: 12 },
    { id: "meadow_w", zone: "meadows", x: -66, z: -8, radius: 12 },
    { id: "meadow_s", zone: "meadows", x: 8, z: -66, radius: 12 },
    { id: "wolf_ne", zone: "wolf_hills", x: 62, z: 62, radius: 14 },
    { id: "wolf_sw", zone: "wolf_hills", x: -64, z: -62, radius: 14 },
  ],
} as const;

// ---------------------------------------------------------
// Deterministik gürültü / yükseklik haritası (PNG gerekmez)
// ---------------------------------------------------------

export function worldRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** 0..1 aralığında fraktal gürültü. */
export function worldFbm(x: number, z: number, octaves = 4, seed: number = WORLD.SEED): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Kapılardan çıkan yolun (kapı eksenleri) yatay ağırlığı: 1 yolun ortası, 0 uzak. */
export function worldRoadWeight(x: number, z: number, halfWidth = 3.2): number {
  const r = Math.hypot(x, z);
  if (r < WORLD.CITY_RADIUS - 2 || r > WORLD.PLAYABLE_RADIUS + 6) return 0;
  const d = Math.min(Math.abs(x), Math.abs(z)); // eksenlere uzaklık
  const along = Math.max(Math.abs(x), Math.abs(z));
  if (along < r * 0.9) return 0; // çapraz bölgede yol yok
  return Math.exp(-(d * d) / (halfWidth * halfWidth * 1.2)); // pürüzsüz (kıvrımsız) yan profil
}

/** Dünyanın yükseklik haritası (y, metre). Şehir ve FLAT_RADIUS içi tam 0. */
export function getWorldHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= WORLD.FLAT_RADIUS) return 0;
  const rolling = (worldFbm(x * 0.022, z * 0.022, 4) - 0.5) * 20;
  const knolls = Math.max(0, worldFbm(x * 0.05 + 40, z * 0.05 - 17, 3) - 0.55) * 14;
  let h = (rolling + knolls) * smoothstep(WORLD.FLAT_RADIUS, WORLD.FLAT_RADIUS + 30, r);
  const road = worldRoadWeight(x, z, 7.5); // geniş, yumuşak vadi: yol tepelerin arasından geçer
  h *= 1 - 0.9 * road * (1 - smoothstep(WORLD.PLAYABLE_RADIUS - 10, WORLD.PLAYABLE_RADIUS + 8, r));
  // Çevre dağ halkası
  const ridge = 0.65 + 0.9 * worldFbm(x * 0.03 - 9, z * 0.03 + 31, 3);
  h += smoothstep(WORLD.PLAYABLE_RADIUS - 6, WORLD.PLAYABLE_RADIUS + 28, r) * 34 * ridge;
  return h;
}

/**
 * 2D Dünya Çarpışma Engelleyicisi (Binalar, Sur Duvarı, Magic Anvil)
 * Karakterlerin nesnelerin içinden geçmesini engeller ve duvar boyunca kaymasını sağlar.
 */
export function checkWorldCollision(px: number, pz: number, bodyRadius = 0.6): boolean {
  // 1. Magic Anvil Kontrolü (0, -16)
  const anvilDist = Math.hypot(px - WORLD_SPAWNS.ANVIL.x, pz - WORLD_SPAWNS.ANVIL.z);
  if (anvilDist < 1.8 + bodyRadius) return true;

  // 2. Şehir Binaları (WORLD_BUILDINGS & LAYOUT_BUILDINGS)
  for (const b of WORLD_BUILDINGS) {
    const cosA = Math.cos(-b.rotY);
    const sinA = Math.sin(-b.rotY);
    const dx = px - b.x;
    const dz = pz - b.z;
    const localX = dx * cosA - dz * sinA;
    const localZ = dx * sinA + dz * cosA;
    const halfW = b.width / 2 + bodyRadius;
    const halfD = b.depth / 2 + bodyRadius;
    if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfD) {
      return true;
    }
  }

  for (const b of LAYOUT_BUILDINGS) {
    if (!b.blocks) continue;
    const halfW = b.w / 2 + bodyRadius;
    const halfD = b.d / 2 + bodyRadius;
    if (Math.abs(px - b.x) <= halfW && Math.abs(pz - b.z) <= halfD) {
      return true;
    }
  }

  // 3. Moradon 360x360m Gerçek Sur Duvarları Kontrolü (LAYOUT_WALLS - x,z = ±180m, kapı açıklıkları serbest)
  for (const w of LAYOUT_WALLS) {
    if (
      px >= w.minX - bodyRadius &&
      px <= w.maxX + bodyRadius &&
      pz >= w.minZ - bodyRadius &&
      pz <= w.maxZ + bodyRadius
    ) {
      return true;
    }
  }

  // 4. Kuleler Kontrolü (LAYOUT_TOWERS)
  for (const t of LAYOUT_TOWERS) {
    if (Math.hypot(px - t.x, pz - t.z) < t.r + bodyRadius) {
      return true;
    }
  }

  // 5. Oynanabilir Harita Sınırı (±560m dışındaki dağlar)
  if (Math.abs(px) > LAYOUT.PLAYABLE_HALF - bodyRadius || Math.abs(pz) > LAYOUT.PLAYABLE_HALF - bodyRadius) {
    return true;
  }

  return false;
}

/**
 * Verilen eski konumdan yeni konuma giderken çarpışmayı çözer (Slide / Kayma ile).
 */
export function resolveWorldCollision(
  oldX: number,
  oldZ: number,
  newX: number,
  newZ: number,
  bodyRadius = 0.6
): { x: number; z: number } {
  // Yeni konum temizse direkt kabul
  if (!checkWorldCollision(newX, newZ, bodyRadius)) {
    return { x: newX, z: newZ };
  }

  // Önce sadece X ekseninde hareket etmeyi dene (Z duvarına sürtünerek kayma)
  if (!checkWorldCollision(newX, oldZ, bodyRadius)) {
    return { x: newX, z: oldZ };
  }

  // Sadece Z ekseninde hareket etmeyi dene (X duvarına sürtünerek kayma)
  if (!checkWorldCollision(oldX, newZ, bodyRadius)) {
    return { x: oldX, z: newZ };
  }

  // Her iki yön de kilitliyse hareketi durdur (eski konumda kal)
  return { x: oldX, z: oldZ };
}

/**
 * Karakterlerin birbirinin ve canavarların içinden geçmesini engelleyen varlık çarpışma çözücüsü.
 * Zero Client Trust: Sunucu doğrular.
 */
export function resolveEntityCollision(
  movingId: string,
  oldX: number,
  oldZ: number,
  newX: number,
  newZ: number,
  entities: Iterable<{ id: string; dead?: boolean; hp?: number; position: { x: number; z: number } }>,
  minDist = 0.95
): { x: number; z: number } {
  let bestX = newX;
  let bestZ = newZ;

  for (const other of entities) {
    if (other.id === movingId) continue;
    if (other.dead || (other.hp !== undefined && other.hp <= 0)) continue;

    const ox = other.position.x;
    const oz = other.position.z;
    const dNew = Math.hypot(bestX - ox, bestZ - oz);

    if (dNew < minDist) {
      // Çarpışma tespit edildi: Karakterin içine girmesini engelle, kaymayı dene
      const dOnlyX = Math.hypot(bestX - ox, oldZ - oz);
      const dOnlyZ = Math.hypot(oldX - ox, bestZ - oz);

      if (dOnlyX >= minDist) {
        bestZ = oldZ;
      } else if (dOnlyZ >= minDist) {
        bestX = oldX;
      } else {
        // İki yön de kilitliyse diğer karakterin içine girmesini engelle (eski konumda kal)
        return { x: oldX, z: oldZ };
      }
    }
  }

  return { x: bestX, z: bestZ };
}


