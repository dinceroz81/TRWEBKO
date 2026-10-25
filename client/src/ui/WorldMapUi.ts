import { LAYOUT, LAYOUT_ZONES, PlayerPublicState, getLayoutZone } from "@trwebko/shared";
import { renderWorldMap, WORLD_MAP_EXTENT } from "../world/minimapMap";

const STYLE = `
#ko-worldmap {
  position: fixed;
  inset: 0;
  display: none;
  align-items: center;
  justify-content: center;
  background: rgba(8, 6, 4, 0.78);
  z-index: 60;
}
#ko-worldmap.open { display: flex; }
#ko-worldmap .wm-frame {
  position: relative;
  padding: 10px;
  background: linear-gradient(180deg, #2a2118, #17110b);
  border: 3px solid #8c6f3e;
  border-radius: 8px;
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.9);
}
#ko-worldmap .wm-title {
  color: #ffd97d;
  font: 700 15px sans-serif;
  text-shadow: 1px 1px 2px #000;
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
}
#ko-worldmap .wm-title span:last-child { color: #c9b48a; font-weight: 500; font-size: 12px; }
#ko-worldmap canvas { display: block; border: 1px solid #6b532b; cursor: crosshair; }
#ko-worldmap .wm-legend {
  display: flex; flex-wrap: wrap; gap: 4px 12px;
  margin-top: 6px; color: #e8d9b0; font: 12px sans-serif;
}
#ko-worldmap .wm-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: -1px; }
`;

/** `M` ile açılan tam ekran dünya haritası: bölge adları, seviye aralıkları, oyuncu/yaratık noktaları. */
export class WorldMapUi {
  private readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly infoEl: HTMLSpanElement;
  private readonly ctx: CanvasRenderingContext2D;
  private base: HTMLCanvasElement | null = null;
  private players: PlayerPublicState[] = [];
  private selfId: string | null = null;
  private hover: { x: number; z: number } | null = null;
  private frameQueued = false;

  constructor() {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);

    this.root = document.createElement("div");
    this.root.id = "ko-worldmap";
    this.root.innerHTML = `
      <div class="wm-frame">
        <div class="wm-title"><span>Dünya Haritası</span><span class="wm-info"></span></div>
        <canvas></canvas>
        <div class="wm-legend">
          <span><i style="background:#ffe066"></i>Sen</span>
          <span><i style="background:#4da6ff"></i>Dost</span>
          <span><i style="background:#ff4d4d"></i>Düşman</span>
          <span><i style="background:#ff9a3c"></i>Yaratık</span>
          <span><i style="background:#6dff8a"></i>NPC</span>
          <span>M / Esc: kapat</span>
        </div>
      </div>`;
    document.body.appendChild(this.root);
    this.canvas = this.root.querySelector("canvas") as HTMLCanvasElement;
    this.infoEl = this.root.querySelector(".wm-info") as HTMLSpanElement;
    this.ctx = this.canvas.getContext("2d")!;

    this.root.addEventListener("pointerdown", (e) => {
      if (e.target === this.root) this.close();
    });
    this.canvas.addEventListener("pointermove", (e) => {
      const r = this.canvas.getBoundingClientRect();
      const f = WORLD_MAP_EXTENT / r.width;
      this.hover = { x: (e.clientX - r.left) * f - LAYOUT.WORLD_HALF, z: LAYOUT.WORLD_HALF - (e.clientY - r.top) * f };
      this.queueDraw();
    });
    this.canvas.addEventListener("pointerleave", () => {
      this.hover = null;
      this.queueDraw();
    });

    // Yakalama aşaması: main.ts'teki eski M (ses kapat) işleyicisinden önce çalışır ve onu bastırır.
    window.addEventListener(
      "keydown",
      (e) => {
        const t = e.target as HTMLElement | null;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        if (e.repeat) return;
        const k = e.key.toLowerCase();
        if (k === "m") {
          e.stopImmediatePropagation();
          e.preventDefault();
          this.toggle();
        } else if (k === "escape" && this.isOpen) {
          this.close();
        }
      },
      true
    );
    window.addEventListener("resize", () => this.isOpen && this.layout());

    // Zemin tuvalini boşta üret (ilk M basışında takılma olmasın)
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
    (idle ?? ((cb: () => void) => window.setTimeout(cb, 1500)))(() => {
      this.base ??= renderWorldMap(1024);
    });
  }

  get isOpen(): boolean {
    return this.root.classList.contains("open");
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(): void {
    this.root.classList.add("open");
    this.layout();
  }

  close(): void {
    this.root.classList.remove("open");
  }

  update(selfId: string | null, players: PlayerPublicState[]): void {
    this.selfId = selfId;
    this.players = players;
    if (this.isOpen) this.queueDraw();
  }

  private layout(): void {
    const size = Math.floor(Math.min(window.innerWidth - 60, window.innerHeight - 120));
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this.draw();
  }

  private queueDraw(): void {
    if (this.frameQueued) return;
    this.frameQueued = true;
    requestAnimationFrame(() => {
      this.frameQueued = false;
      if (this.isOpen) this.draw();
    });
  }

  private draw(): void {
    this.base ??= renderWorldMap(1024);
    const ctx = this.ctx;
    const W = this.canvas.width;
    const k = W / WORLD_MAP_EXTENT;
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(this.base, 0, 0, W, W);
    const X = (wx: number) => (wx + LAYOUT.WORLD_HALF) * k;
    const Y = (wz: number) => (LAYOUT.WORLD_HALF - wz) * k;

    const self = this.players.find((p) => p.id === this.selfId);
    for (const p of this.players) {
      if (p.dead || p.id === this.selfId) continue;
      ctx.beginPath();
      if (p.monsterType) {
        ctx.fillStyle = "#ff9a3c";
        ctx.arc(X(p.position.x), Y(p.position.z), 2.4, 0, Math.PI * 2);
      } else {
        const enemy = self ? p.nation !== self.nation : true;
        ctx.fillStyle = p.isNpc ? "#6dff8a" : enemy ? "#ff4d4d" : "#4da6ff";
        ctx.arc(X(p.position.x), Y(p.position.z), 4, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    if (self) {
      ctx.save();
      ctx.translate(X(self.position.x), Y(self.position.z));
      ctx.rotate(self.rotationY);
      ctx.fillStyle = "#ffe066";
      ctx.strokeStyle = "#1a1408";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    let info = "";
    if (self) info += `${getLayoutZone(self.position.x, self.position.z).name} (${Math.round(self.position.x)}, ${Math.round(self.position.z)})`;
    if (this.hover) {
      const z = LAYOUT_ZONES.length ? getLayoutZone(this.hover.x, this.hover.z) : null;
      info += `${info ? "  |  " : ""}İmleç: ${z?.name ?? ""} (${Math.round(this.hover.x)}, ${Math.round(this.hover.z)})${z && z.kind !== "CITY" ? ` Sv ${z.levelMin}-${z.levelMax}` : ""}`;
    }
    this.infoEl.textContent = info;
  }
}
