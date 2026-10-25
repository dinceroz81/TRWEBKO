import { LAYOUT, LAYOUT_BUILDINGS, LAYOUT_ZONES } from "@trwebko/shared";
import { groundHeight } from "./heightFallback";
import { drawLayout } from "./mapDraw";

/** Tam ekran harita zemini: yükseklik gölgelemesi + `LAYOUT_*` vektör katmanı + bölge adları. Bir kez üretilip önbelleğe alınır. */
export const WORLD_MAP_EXTENT = LAYOUT.WORLD_HALF * 2;
/** Antigravity'nin MinimapUi.ts'i bu adla okur (eski ad); dünya haritasının kapladığı metre. */
export const MINIMAP_WORLD_EXTENT = WORLD_MAP_EXTENT;

let cached: HTMLCanvasElement | null = null;

export function renderWorldMap(px = 1024): HTMLCanvasElement {
  if (cached && cached.width === px) return cached;
  const half = LAYOUT.WORLD_HALF;
  const s = px / WORLD_MAP_EXTENT;

  // Yükseklik gölgelemesi (düşük çözünürlük, sonra büyütülür)
  const lo = 360;
  const shade = document.createElement("canvas");
  shade.width = lo;
  shade.height = lo;
  const sctx = shade.getContext("2d")!;
  const img = sctx.createImageData(lo, lo);
  const mpp = WORLD_MAP_EXTENT / lo;
  for (let py = 0; py < lo; py++) {
    for (let pxl = 0; pxl < lo; pxl++) {
      const x = -half + (pxl + 0.5) * mpp;
      const z = half - (py + 0.5) * mpp;
      const h = groundHeight(x, z);
      const dx = groundHeight(x + mpp, z) - groundHeight(x - mpp, z);
      const dz = groundHeight(x, z + mpp) - groundHeight(x, z - mpp);
      const light = Math.min(1.35, Math.max(0.55, 1 - (dx * 0.7 - dz * 0.7) * 0.012));
      let r = 96, g = 128, b = 72;
      if (h > 26) { r = 128; g = 122; b = 124; }
      if (h > 120) { r = 232; g = 236; b = 245; }
      if (h < -1.5) { r = 56; g = 120; b = 150; }
      const i = (py * lo + pxl) * 4;
      img.data[i] = Math.min(255, r * light);
      img.data[i + 1] = Math.min(255, g * light);
      img.data[i + 2] = Math.min(255, b * light);
      img.data[i + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);

  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(shade, 0, 0, px, px);

  const xf = { x: (wx: number) => (wx + half) * s, y: (wz: number) => (half - wz) * s, s };
  drawLayout(ctx, xf);

  // Oynanabilir sınır (kesik çizgi)
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 2;
  const P = LAYOUT.PLAYABLE_HALF;
  ctx.strokeRect(xf.x(-P), xf.y(P), P * 2 * s, P * 2 * s);
  ctx.setLineDash([]);

  // Bölge adları ve seviye aralıkları
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  const label = (name: string, sub: string, wx: number, wz: number, size: number) => {
    const px0 = xf.x(wx);
    const py0 = xf.y(wz);
    ctx.font = `bold ${size}px sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(0,0,0,0.8)";
    ctx.fillStyle = "#fff4cf";
    ctx.strokeText(name, px0, py0);
    ctx.fillText(name, px0, py0);
    ctx.font = `${Math.round(size * 0.78)}px sans-serif`;
    ctx.lineWidth = 3;
    ctx.fillStyle = "#ffe08a";
    ctx.strokeText(sub, px0, py0 + size);
    ctx.fillText(sub, px0, py0 + size);
  };
  for (const z of LAYOUT_ZONES) {
    const lv = z.kind === "CITY" ? "Güvenli bölge" : `Sv ${z.levelMin}-${z.levelMax}`;
    if (z.id === "moradon") label(z.name, lv, 0, LAYOUT.CITY_HALF - 22, 26);
    else if (z.id === "borderlands") {
      const c = (LAYOUT.CITY_HALF + P) / 2 + 30;
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) label(z.name, lv, sx * c, sz * c, 22);
    } else {
      const wx = (z.rect.minX + z.rect.maxX) / 2;
      const wz = (z.rect.minZ + z.rect.maxZ) / 2;
      label(z.name, lv, wx, wz, 24);
    }
  }
  for (const b of LAYOUT_BUILDINGS) {
    if (b.kind === "TEMPLE" || b.kind === "SMITH" || b.kind === "INN" || b.kind === "BARRACKS" || b.kind === "ARENA") {
      ctx.font = "bold 12px sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.fillStyle = "#ffffff";
      const tx = xf.x(b.x);
      const ty = xf.y(b.z) + 4;
      ctx.strokeText(b.name, tx, ty);
      ctx.fillText(b.name, tx, ty);
    }
  }
  cached = canvas;
  return canvas;
}
