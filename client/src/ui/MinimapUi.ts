import { GAME_CONFIG, PlayerPublicState } from "@trwebko/shared";

/**
 * Klasik Knight Online Sağ Üst Dairesel Radar / Mini-Harita.
 * Kendimizi merkezde/arenada, dostları mavi, düşmanları kırmızı, seçili hedefi sarı halka
 * ve Magic Anvil'i (0, -16) camgöbeği elmas olarak gösterir.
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
}
#ko-minimap-canvas {
  display: block;
  width: 140px;
  height: 140px;
  border-radius: 50%;
  border: 1px solid #6b532b;
  background: radial-gradient(circle, #1c222e 0%, #0d1017 100%);
}
`;

export class MinimapUi {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private titleEl: HTMLDivElement;

  constructor() {
    const style = document.createElement("style");
    style.textContent = MINIMAP_STYLE;
    document.head.appendChild(style);

    const wrap = document.createElement("div");
    wrap.id = "ko-minimap-wrap";
    wrap.innerHTML = `
      <div class="minimap-title" id="ko-minimap-coords">Moradon (0, 0)</div>
      <canvas id="ko-minimap-canvas" width="140" height="140"></canvas>
    `;
    document.body.appendChild(wrap);

    this.titleEl = wrap.querySelector("#ko-minimap-coords") as HTMLDivElement;
    this.canvas = wrap.querySelector("#ko-minimap-canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
  }

  public render(
    selfId: string | null,
    targetId: string | null,
    players: PlayerPublicState[]
  ): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const scale = (W / 2 - 8) / GAME_CONFIG.ARENA_RADIUS;

    ctx.clearRect(0, 0, W, H);

    // İç düello halkası
    ctx.strokeStyle = "rgba(201, 163, 94, 0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 12 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Kuzeydeki Magic Anvil / Demirci Heppa (X: 0, Z: -16)
    const anvilX = cx + 0 * scale;
    const anvilY = cy + -16 * scale;
    ctx.fillStyle = "#5ce1ff";
    ctx.beginPath();
    ctx.arc(anvilX, anvilY, 3.5, 0, Math.PI * 2);
    ctx.fill();

    const self = players.find((p) => p.id === selfId);
    if (self) {
      this.titleEl.textContent = `Arena (${Math.round(self.position.x)}, ${Math.round(self.position.z)})`;
    }

    for (const p of players) {
      if (p.dead) continue;
      const px = cx + p.position.x * scale;
      const py = cy - p.position.z * scale; // +Z yukarı

      if (p.id === selfId) {
        // Kendi karakterimiz: Altın sarısı yön oku
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rotationY);
        ctx.fillStyle = "#ffe066";
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 5);
        ctx.lineTo(-4.5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        const isEnemy = self ? p.nation !== self.nation : true;
        ctx.fillStyle = isEnemy ? "#ff4d4d" : "#4da6ff";
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();

        if (p.id === targetId) {
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(px, py, 6.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }
}
