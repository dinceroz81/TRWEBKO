import {
  LAYOUT,
  LAYOUT_ARENA,
  LAYOUT_BUILDINGS,
  LAYOUT_GATES,
  LAYOUT_LAKE,
  LAYOUT_TOWERS,
  LAYOUT_WALLS,
  LAYOUT_ZONES,
  LayoutBuilding,
  LayoutBuildingKind,
} from "@trwebko/shared";

/** Harita çizimi için dünya→piksel dönüşümü (px/metre = s). */
export interface MapXform {
  x: (wx: number) => number;
  y: (wz: number) => number;
  s: number;
}

export const KIND_COLORS: Record<LayoutBuildingKind, string> = {
  TEMPLE: "#b58cff",
  SMITH: "#ff9a4d",
  BARRACKS: "#e06a6a",
  INN: "#4dd0c8",
  MARKET_STALL: "#ffd24d",
  HOUSE: "#b89a72",
  FOUNTAIN: "#6ab8ff",
  ARENA: "#ff5c5c",
};

const ROAD = "#d8c394";
const WALL = "#4a3b2e";

/**
 * `LAYOUT_*` verisinden vektör harita çizer (bölgeler, göl, yollar, sur, kuleler, kapılar, binalar, arena).
 * Hem minimap (canlı dönüşüm) hem tam ekran harita (statik tuval) kullanır.
 */
export function drawLayout(
  ctx: CanvasRenderingContext2D,
  m: MapXform,
  opts: { zones?: boolean; zoneAlpha?: number; buildings?: readonly LayoutBuilding[] } = {}
): void {
  const { x, y, s } = m;
  if (opts.zones !== false) {
    ctx.save();
    ctx.globalAlpha = opts.zoneAlpha ?? 0.34;
    for (let i = LAYOUT_ZONES.length - 1; i >= 0; i--) {
      const z = LAYOUT_ZONES[i];
      if (z.kind === "CITY") continue;
      ctx.fillStyle = z.color;
      ctx.fillRect(x(z.rect.minX), y(z.rect.maxZ), (z.rect.maxX - z.rect.minX) * s, (z.rect.maxZ - z.rect.minZ) * s);
    }
    ctx.restore();
  }

  // Şehir zemini
  const C = LAYOUT.CITY_HALF;
  ctx.fillStyle = "rgba(196,160,104,0.92)";
  ctx.fillRect(x(-C), y(C), C * 2 * s, C * 2 * s);

  // Göl
  ctx.fillStyle = "#3b8fb5";
  ctx.beginPath();
  ctx.arc(x(LAYOUT_LAKE.x), y(LAYOUT_LAKE.z), LAYOUT_LAKE.r * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#a6dcf0";
  ctx.lineWidth = Math.max(1, s * 2);
  ctx.stroke();

  // Eksen yolları (dışarı kadar)
  const P = LAYOUT.PLAYABLE_HALF;
  ctx.fillStyle = ROAD;
  const rw = LAYOUT.ROAD_WIDTH * s;
  ctx.fillRect(x(-rw / 2 / s), y(P), rw, P * 2 * s);
  ctx.fillRect(x(-P), y(rw / 2 / s), P * 2 * s, rw);

  // Çember yol + meydan
  ctx.strokeStyle = ROAD;
  ctx.lineWidth = LAYOUT.RING_ROAD_WIDTH * s;
  ctx.beginPath();
  ctx.arc(x(0), y(0), LAYOUT.RING_ROAD_RADIUS * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#e8d9b0";
  ctx.beginPath();
  ctx.arc(x(0), y(0), LAYOUT.PLAZA_RADIUS * s, 0, Math.PI * 2);
  ctx.fill();

  // Arena
  ctx.fillStyle = "rgba(255,92,92,0.35)";
  ctx.strokeStyle = KIND_COLORS.ARENA;
  ctx.lineWidth = Math.max(1, 2.2 * s);
  ctx.beginPath();
  ctx.arc(x(LAYOUT_ARENA.x), y(LAYOUT_ARENA.z), LAYOUT_ARENA.r * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Binalar
  for (const b of opts.buildings ?? LAYOUT_BUILDINGS) {
    if (b.kind === "ARENA") continue;
    const w = Math.max(2.4, b.w * s);
    const d = Math.max(2.4, b.d * s);
    ctx.fillStyle = KIND_COLORS[b.kind];
    ctx.fillRect(x(b.x) - w / 2, y(b.z) - d / 2, w, d);
    if (b.kind !== "MARKET_STALL" && b.kind !== "HOUSE") {
      ctx.strokeStyle = "#1c150d";
      ctx.lineWidth = 1;
      ctx.strokeRect(x(b.x) - w / 2, y(b.z) - d / 2, w, d);
    }
  }

  // Sur
  ctx.fillStyle = WALL;
  for (const r of LAYOUT_WALLS) {
    ctx.fillRect(x(r.minX), y(r.maxZ), Math.max(1.6, (r.maxX - r.minX) * s), Math.max(1.6, (r.maxZ - r.minZ) * s));
  }
  ctx.fillStyle = "#6e5a46";
  for (const t of LAYOUT_TOWERS) {
    ctx.beginPath();
    ctx.arc(x(t.x), y(t.z), Math.max(2, t.r * s), 0, Math.PI * 2);
    ctx.fill();
  }
  // Kapılar
  ctx.fillStyle = "#ffd97d";
  for (const g of LAYOUT_GATES) {
    const horizontal = g.id === "gate_n" || g.id === "gate_s";
    const gw = LAYOUT.GATE_HALF * 2 * s;
    const gt = Math.max(3, LAYOUT.WALL_THICK * s);
    if (horizontal) ctx.fillRect(x(g.x) - gw / 2, y(g.z) - gt / 2, gw, gt);
    else ctx.fillRect(x(g.x) - gt / 2, y(g.z) - gw / 2, gt, gw);
  }
}
