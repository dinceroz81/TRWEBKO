import { PlayerPublicState, getLayoutZone } from "@trwebko/shared";
import { drawLayout } from "../world/mapDraw";
import { WorldMapUi } from "./WorldMapUi";

/**
 * Klasik KO sağ üst dairesel radar. `LAYOUT_*` verisinden canlı vektör çizer; oyuncuyu merkezler,
 * oyuncunun baktığı yönü yukarı alacak şekilde döner. Dostlar mavi, düşmanlar kırmızı, yaratıklar turuncu.
 * `M` tuşu tam ekran dünya haritasını (`WorldMapUi`) açar.
 */

const MINIMAP_STYLE = `
#ko-minimap-wrap {
  position: absolute;
  top: 145px;
  right: 14px;
  width: 156px;
  background: linear-gradient(180deg, rgba(20, 16, 12, 0.92) 0%, rgba(10, 8, 6, 0.95) 100%);
  border: 2px solid #8c6f3e;
  border-radius: 6px;
  padding: 6px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.85);
  pointer-events: none;
  z-index: 15;
}
.minimap-title {
  font-size: 11px;
  font-weight: 700;
  color: #ffd97d;
  text-align: center;
  margin-bottom: 4px;
  text-shadow: 1px 1px 2px #000;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#ko-minimap-canvas {
  display: block;
  width: 140px;
  height: 140px;
  border-radius: 50%;
  border: 1px solid #6b532b;
  background: #5f7f48;
}
`;

const VIEW_RADIUS_M = 110; // minimap kendi karakterimiz merkezde bu yarıçapı gösterir

export class MinimapUi {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly titleEl: HTMLDivElement;
  private readonly worldMap = new WorldMapUi();
  private heading = 0;

  constructor() {
    const style = document.createElement("style");
    style.textContent = MINIMAP_STYLE;
    document.head.appendChild(style);

    const wrap = document.createElement("div");
    wrap.id = "ko-minimap-wrap";
    wrap.innerHTML = `
      <div class="minimap-title" id="ko-minimap-coords">Moradon (0, 0)</div>
      <canvas id="ko-minimap-canvas" width="280" height="280"></canvas>
    `;
    document.body.appendChild(wrap);

    this.titleEl = wrap.querySelector("#ko-minimap-coords") as HTMLDivElement;
    this.canvas = wrap.querySelector("#ko-minimap-canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
  }

  public render(selfId: string | null, targetId: string | null, players: PlayerPublicState[]): void {
    this.worldMap.update(selfId, players);

    const ctx = this.ctx;
    const W = this.canvas.width;
    const cx = W / 2;
    const self = players.find((p) => p.id === selfId);
    const ox = self ? self.position.x : 0;
    const oz = self ? self.position.z : 0;
    const s = W / 2 / VIEW_RADIUS_M; // px / metre

    if (self) {
      let d = self.rotationY - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * 0.18;
      this.titleEl.textContent = `${getLayoutZone(ox, oz).name} (${Math.round(ox)}, ${Math.round(oz)})`;
    }
    const th = this.heading;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cx, cx, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#587a43";
    ctx.fillRect(0, 0, W, W);

    // Dünya uzayı: +X sağ, +Z yukarı, oyuncu merkezde, baktığı yön yukarı
    ctx.translate(cx, cx);
    ctx.rotate(-th);
    ctx.translate(-ox * s, oz * s);
    drawLayout(ctx, { x: (wx) => wx * s, y: (wz) => -wz * s, s }, { zoneAlpha: 0.3 });

    // Diğer varlıklar (dünya uzayında çizilir; döndürme ile birlikte gelir)
    for (const p of players) {
      if (p.dead || p.id === selfId) continue;
      const px = p.position.x * s;
      const py = -p.position.z * s;
      if (p.monsterType) {
        ctx.fillStyle = "#ff9a3c";
        ctx.beginPath();
        ctx.arc(px, py, 3.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const isEnemy = self ? p.nation !== self.nation : true;
        ctx.fillStyle = p.isNpc ? "#6dff8a" : isEnemy ? "#ff4d4d" : "#4da6ff";
        ctx.beginPath();
        ctx.arc(px, py, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#101010";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      if (p.id === targetId) {
        ctx.strokeStyle = "#ffe066";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Kendi okumuz her zaman merkezde ve yukarı bakıyor; karakter yönü ile harita yönü arasındaki farkı gösterir
    const arrow = self ? self.rotationY - th : 0;
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(arrow);
    ctx.fillStyle = "#ffe066";
    ctx.strokeStyle = "#1a1408";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 10);
    ctx.lineTo(0, 5);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Kuzey işareti
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.fillStyle = "#ff6b5c";
    const nx = cx - Math.sin(th) * (cx - 14);
    const ny = cx - Math.cos(th) * (cx - 14);
    ctx.strokeText("K", nx, ny);
    ctx.fillText("K", nx, ny);
  }
}
