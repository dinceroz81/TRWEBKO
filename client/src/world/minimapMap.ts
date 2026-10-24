import {
  WORLD,
  WORLD_BUILDINGS,
  WORLD_GATES,
  WORLD_SPAWNS,
  WORLD_ZONES,
  getWorldHeight,
  worldRoadWeight,
} from "@trwebko/shared";

/** Dünya haritasının (üstten) statik dokusu: arazi gölgelemesi, yollar, şehir, sur, bölge sınırları. */
export const MINIMAP_WORLD_EXTENT = WORLD.SIZE; // harita kapladığı metre (merkez 0,0)

export function renderWorldMap(px = 512): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d")!;
  const half = WORLD.SIZE / 2;
  const mpp = WORLD.SIZE / px; // metre/piksel
  const img = ctx.createImageData(px, px);

  for (let py = 0; py < px; py++) {
    for (let pxl = 0; pxl < px; pxl++) {
      const x = -half + (pxl + 0.5) * mpp;
      const z = half - (py + 0.5) * mpp; // +Z yukarı
      const h = getWorldHeight(x, z);
      const hx = getWorldHeight(x + mpp, z) - getWorldHeight(x - mpp, z);
      const hz = getWorldHeight(x, z + mpp) - getWorldHeight(x, z - mpp);
      const shade = Math.min(1.35, Math.max(0.6, 1 - (hx * 0.5 + hz * 0.35) * 0.12));
      const r = Math.hypot(x, z);
      let c: [number, number, number];
      if (r < WORLD.CITY_RADIUS) {
        if (Math.min(Math.abs(x), Math.abs(z)) < 3.1 || r < 11) {
          c = [208, 194, 168]; // Taş kaldırım yollar ve merkez meydan
        } else {
          c = [184, 148, 96]; // Sıcak sarı-kahve toprak/kum meydan
        }
      } else if (h > 18) {
        c = [124, 118, 126];
      } else if (h > 6) {
        c = [92, 118, 68];
      } else {
        c = [74, 122, 60];
      }
      if (worldRoadWeight(x, z) > 0.45 && r > WORLD.CITY_RADIUS) c = [164, 132, 92];
      if (r > WORLD.PLAYABLE_RADIUS) {
        const f = Math.max(0.35, 1 - (r - WORLD.PLAYABLE_RADIUS) * 0.02);
        c = [c[0] * f, c[1] * f, c[2] * f];
      }
      const i = (py * px + pxl) * 4;
      img.data[i] = Math.min(255, c[0] * shade);
      img.data[i + 1] = Math.min(255, c[1] * shade);
      img.data[i + 2] = Math.min(255, c[2] * shade);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const toPx = (x: number, z: number): [number, number] => [(x + half) / mpp, (half - z) / mpp];
  const [cx, cy] = toPx(0, 0);

  // Bölge sınırları
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.5;
  for (const zn of WORLD_ZONES) {
    if (zn.rMin <= 0 || zn.rMin > WORLD.PLAYABLE_RADIUS) continue;
    ctx.strokeStyle = zn.color;
    ctx.beginPath();
    ctx.arc(cx, cy, zn.rMin / mpp, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Sur halkası ve kapılar
  ctx.strokeStyle = "#3b342c";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, WORLD.CITY_RADIUS / mpp, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#c9a35e";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = "#e8d3a0";
  for (const g of WORLD_GATES) {
    const [gx, gy] = toPx(Math.cos(g.angle) * WORLD.CITY_RADIUS, Math.sin(g.angle) * WORLD.CITY_RADIUS);
    ctx.fillRect(gx - 4, gy - 4, 8, 8);
  }

  // Binalar
  for (const b of WORLD_BUILDINGS) {
    const [bx, by] = toPx(b.x, b.z);
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(b.rotY);
    ctx.fillStyle = `rgb(${b.tint.map((v) => Math.round(v * 180)).join(",")})`;
    ctx.strokeStyle = "#241d14";
    ctx.lineWidth = 1;
    ctx.fillRect(-b.width / 2 / mpp, -b.depth / 2 / mpp, b.width / mpp, b.depth / mpp);
    ctx.strokeRect(-b.width / 2 / mpp, -b.depth / 2 / mpp, b.width / mpp, b.depth / mpp);
    ctx.restore();
  }

  // Magic Anvil
  const [ax, ay] = toPx(WORLD_SPAWNS.ANVIL.x, WORLD_SPAWNS.ANVIL.z);
  ctx.fillStyle = "#5ce1ff";
  ctx.beginPath();
  ctx.moveTo(ax, ay - 6);
  ctx.lineTo(ax + 5, ay);
  ctx.lineTo(ax, ay + 6);
  ctx.lineTo(ax - 5, ay);
  ctx.closePath();
  ctx.fill();

  // Bölge adları
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0,0,0,0.75)";
  for (const [zn, rr] of [[WORLD_ZONES[1], 66], [WORLD_ZONES[2], 90]] as const) {
    const [tx, ty] = toPx(rr * Math.cos(Math.PI / 4), rr * Math.sin(Math.PI / 4));
    ctx.strokeText(zn.name, tx, ty);
    ctx.fillStyle = zn.color;
    ctx.fillText(zn.name, tx, ty);
  }
  return canvas;
}
