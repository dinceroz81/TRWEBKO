import { LAYOUT, LAYOUT_LAKE } from "@trwebko/shared";
import { fbm, smoothstep } from "./noise";

/**
 * GEÇİCİ arazi yüksekliği (worldLayout.ts verisine dayalı). Sunucu/ortak `worldQuery.ts`
 * (`groundHeight(x,z): number`) gelince yalnızca bu dosyanın içeriği
 * `export { groundHeight } from "@trwebko/shared";` ile değiştirilir; istemcinin geri kalanı
 * yüksekliği YALNIZCA buradan içe aktarır.
 */

/** Ana yollar (eksenler) boyunca 0..1 (yol ortasında 1): yol arazide düzlenir. */
export function axisRoadWeight(x: number, z: number, halfWidth = LAYOUT.ROAD_WIDTH / 2): number {
  const d = Math.min(Math.abs(x), Math.abs(z));
  const along = Math.max(Math.abs(x), Math.abs(z));
  if (along > LAYOUT.PLAYABLE_HALF + 20) return 0;
  return 1 - smoothstep(halfWidth, halfWidth + 10, d);
}

export function groundHeight(x: number, z: number): number {
  const cheb = Math.max(Math.abs(x), Math.abs(z));
  const outside = smoothstep(LAYOUT.FLAT_HALF, LAYOUT.FLAT_HALF + 70, cheb);

  // 0-25 m tepeler
  const hills = fbm(x * 0.0055, z * 0.0055, 4, 11);
  const knolls = fbm(x * 0.022, z * 0.022, 2, 29);
  let h = Math.max(0, (hills - 0.32) * 46 + (knolls - 0.5) * 5) * outside;

  // ana yollar düzlenir
  h *= 1 - 0.88 * axisRoadWeight(x, z) * (1 - smoothstep(LAYOUT.PLAYABLE_HALF - 40, LAYOUT.PLAYABLE_HALF, cheb));

  // çevre dağ halkası: playable kenarından itibaren yükselir
  const edge = Math.max(0, cheb - 470) / 430;
  if (edge > 0) {
    const ridge = 0.55 + 0.95 * fbm(x * 0.012, z * 0.012, 4, 53);
    h += 330 * Math.pow(edge, 1.25) * ridge;
  }

  // göl çukuru (su yüzeyi y = -1.5)
  const dl = Math.hypot(x - LAYOUT_LAKE.x, z - LAYOUT_LAKE.z);
  const basin = 1 - smoothstep(LAYOUT_LAKE.r - 12, LAYOUT_LAKE.r + 28, dl);
  if (basin > 0) h = h + (-4.5 - h) * basin;

  // Moradon Meydan Çeşmesi (fountain: x=0, z=0, r=7.2m mermer kaide):
  // Oyuncular veya NPC'ler çeşme üzerindeyken mermerin içine batmamalı, mermerin üstüne basmalı
  const df = Math.hypot(x, z);
  if (df < 7.8) {
    if (df < 3.2) {
      h = Math.max(h, 2.2); // Merkez fıskiye haznesi
    } else if (df < 6.8) {
      h = Math.max(h, 1.38); // Geniş mermer havuz tabanı
    } else {
      // Dış mermer basamak eğimi
      const step = (7.8 - df) / 1.0;
      h = Math.max(h, step * 1.38);
    }
  }

  return h;
}

/** Yaklaşık yüzey normalinin y bileşeni (sonlu fark). */
export function groundNormal(x: number, z: number, e = 1.5): [number, number, number] {
  const hx = groundHeight(x + e, z) - groundHeight(x - e, z);
  const hz = groundHeight(x, z + e) - groundHeight(x, z - e);
  const nx = -hx / (2 * e);
  const nz = -hz / (2 * e);
  const l = Math.hypot(nx, 1, nz);
  return [nx / l, 1 / l, nz / l];
}
