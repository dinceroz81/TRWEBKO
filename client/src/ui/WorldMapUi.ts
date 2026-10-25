import {
  LAYOUT,
  LAYOUT_BUILDINGS,
  LAYOUT_GATES,
  LAYOUT_LAKE,
  LAYOUT_SPAWNS,
  LAYOUT_TOWERS,
  LAYOUT_WALLS,
  LAYOUT_ZONES,
  LayoutZone,
  getLayoutZone,
} from "@trwebko/shared";

/**
 * TRWEBKO - Klasik Knight Online Tam Ekran & Yakınlaştırılabilir Dünya Haritası [M].
 * 1200x1200m dünyayı, Moradon surlarını, kapılarını, kulelerini, mahallelerini,
 * dış bölge sınırlarını (Karus Ovası, El Morad Ovası, Dağ Geçidi, Karanlık Orman, Sınır Toprakları)
 * ve oyuncunun anlık konum/yönünü gösterir.
 * Fare tekerleğiyle yakınlaştırma (Zoom), sürükleyerek kaydırma (Pan) ve hızlı odak düğmeleri içerir.
 */

const WORLD_MAP_STYLE = `
#ko-worldmap-modal {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(880px, 95vw);
  height: min(880px, 92vh);
  background:
    linear-gradient(180deg, rgba(22, 16, 12, 0.98) 0%, rgba(10, 8, 6, 0.99) 100%),
    url("/assets/gen/ui/ui_window_frame.png") center/cover no-repeat;
  border: 2px solid #b58d3d;
  outline: 1px solid #3d2a12;
  border-radius: 6px;
  box-shadow: 0 14px 48px rgba(0, 0, 0, 0.96), 0 0 28px rgba(181, 141, 61, 0.35);
  z-index: 35;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  user-select: none;
}

#ko-worldmap-modal.hidden {
  display: none;
}

.ko-wm-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 14px;
  background: linear-gradient(180deg, #3d2b17 0%, #1f150b 100%);
  border-bottom: 2px solid #8c6f3e;
}

.ko-wm-title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #ffe28a;
  text-shadow: 1px 1px 2px #000;
  display: flex;
  align-items: center;
  gap: 8px;
}

.ko-wm-badge {
  font-size: 10px;
  background: #523a1a;
  border: 1px solid #c9a35e;
  padding: 2px 7px;
  border-radius: 3px;
  color: #ffd97d;
}

.ko-wm-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ko-wm-tool-btn {
  background:
    linear-gradient(180deg, #3d2c18 0%, #21160a 100%),
    url("/assets/gen/ui/ui_button_gold.png") center/cover no-repeat;
  border: 1px solid #9c7b41;
  color: #f7e9c6;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 3px;
  cursor: pointer;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.6);
  transition: filter 0.15s ease;
}

.ko-wm-tool-btn:hover {
  filter: brightness(1.25);
  border-color: #ffd97d;
}

.ko-wm-close-btn {
  background: linear-gradient(180deg, #7a2222 0%, #3d1212 100%);
  border: 1px solid #e06060;
  color: #fff;
  font-weight: 800;
  font-size: 12px;
  width: 25px;
  height: 25px;
  line-height: 23px;
  text-align: center;
  cursor: pointer;
  border-radius: 3px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.6);
  margin-left: 6px;
}

.ko-wm-close-btn:hover {
  filter: brightness(1.25);
}

.ko-wm-canvas-wrap {
  flex: 1;
  position: relative;
  background: #0d0f14;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: center;
}

#ko-worldmap-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
}

#ko-worldmap-canvas:active {
  cursor: grabbing;
}

/* Harita içi Hızlı Zoom ve Lejant Yerleşimi */
.ko-wm-floating-tools {
  position: absolute;
  top: 12px;
  right: 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  z-index: 5;
}

.ko-wm-zoom-btn {
  width: 28px;
  height: 28px;
  background: rgba(26, 20, 14, 0.9);
  border: 1px solid #9c7b41;
  color: #ffd97d;
  font-size: 16px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(0,0,0,0.7);
}

.ko-wm-zoom-btn:hover {
  background: #3d2c18;
  border-color: #ffd97d;
}

.ko-wm-legend-box {
  position: absolute;
  bottom: 12px;
  left: 12px;
  background: rgba(18, 14, 10, 0.88);
  border: 1px solid #735930;
  border-radius: 4px;
  padding: 6px 10px;
  font-size: 10px;
  color: #e0d4b8;
  pointer-events: none;
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 3px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.8);
}

.ko-wm-legend-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ko-wm-legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.ko-wm-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 7px 14px;
  background: #14100c;
  border-top: 1px solid #523e20;
  font-size: 11px;
  color: #d1c5a9;
}

.ko-wm-footer-info {
  display: flex;
  gap: 16px;
}

.ko-wm-hint {
  color: #9e8e70;
  font-style: italic;
}
`;

export class WorldMapUi {
  private el: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private playerPosEl: HTMLSpanElement;
  private hoverInfoEl: HTMLSpanElement;

  private playerX = 0;
  private playerZ = 0;
  private playerRotY = 0;

  // Kamera Gezinme & Yakınlaştırma (Pan & Zoom)
  private viewCenterX = 0;
  private viewCenterZ = 0;
  private zoom = 1.0;

  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartViewX = 0;
  private dragStartViewZ = 0;

  private visible = false;
  private hoveredZone: LayoutZone | null = null;
  private hoverWorldX = 0;
  private hoverWorldZ = 0;

  constructor(
    private readonly callbacks?: {
      onOpen?: () => void;
      onClose?: () => void;
    }
  ) {
    const style = document.createElement("style");
    style.textContent = WORLD_MAP_STYLE;
    document.head.appendChild(style);

    this.el = document.createElement("div");
    this.el.id = "ko-worldmap-modal";
    this.el.className = "hidden";
    this.el.innerHTML = `
      <div class="ko-wm-header">
        <div class="ko-wm-title">
          <span>MORADON VE DIŞ DÜNYA HARİTASI</span>
          <span class="ko-wm-badge">1200m × 1200m [M]</span>
        </div>
        <div class="ko-wm-header-actions">
          <button class="ko-wm-tool-btn" id="ko-wm-btn-world">🌍 Tüm Dünya</button>
          <button class="ko-wm-tool-btn" id="ko-wm-btn-moradon">🏰 Moradon</button>
          <button class="ko-wm-tool-btn" id="ko-wm-btn-me">📍 Konumum</button>
          <div class="ko-wm-close-btn" id="ko-wm-close" title="Kapat (Esc)">✕</div>
        </div>
      </div>
      <div class="ko-wm-canvas-wrap">
        <canvas id="ko-worldmap-canvas" width="800" height="800"></canvas>
        <div class="ko-wm-floating-tools">
          <button class="ko-wm-zoom-btn" id="ko-wm-zoom-in" title="Yakınlaştır">+</button>
          <button class="ko-wm-zoom-btn" id="ko-wm-zoom-out" title="Uzaklaştır">−</button>
        </div>
        <div class="ko-wm-legend-box">
          <div class="ko-wm-legend-row"><div class="ko-wm-legend-dot" style="background:#ffd97d;"></div> Moradon (Güvenli Şehir)</div>
          <div class="ko-wm-legend-row"><div class="ko-wm-legend-dot" style="background:#d98a5c;"></div> Karus Ovası (Sv. 1-10)</div>
          <div class="ko-wm-legend-row"><div class="ko-wm-legend-dot" style="background:#8fd16a;"></div> El Morad Ovası (Sv. 1-10)</div>
          <div class="ko-wm-legend-row"><div class="ko-wm-legend-dot" style="background:#b5b5c8;"></div> Dağ Geçidi (Sv. 10-20)</div>
          <div class="ko-wm-legend-row"><div class="ko-wm-legend-dot" style="background:#4f7a4f;"></div> Karanlık Orman (Sv. 10-20)</div>
          <div class="ko-wm-legend-row"><div class="ko-wm-legend-dot" style="background:#a05050;"></div> Sınır Toprakları (Sv. 20-30)</div>
        </div>
      </div>
      <div class="ko-wm-footer">
        <div class="ko-wm-footer-info">
          <span id="ko-wm-player-pos">Konum: (0, 0)</span>
          <span id="ko-wm-hover-info">İşaretçi: --</span>
        </div>
        <div class="ko-wm-hint">Fare tekerleği: Yakınlaştır • Sürükle: Kaydır • [M] / [Esc]: Kapat</div>
      </div>
    `;
    document.body.appendChild(this.el);

    this.canvas = this.el.querySelector("#ko-worldmap-canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
    this.playerPosEl = this.el.querySelector("#ko-wm-player-pos") as HTMLSpanElement;
    this.hoverInfoEl = this.el.querySelector("#ko-wm-hover-info") as HTMLSpanElement;

    this.setupButtons();
    this.setupMouseEvents();
  }

  private setupButtons(): void {
    this.el.querySelector("#ko-wm-close")?.addEventListener("click", () => this.hide());

    this.el.querySelector("#ko-wm-btn-world")?.addEventListener("click", () => {
      this.viewCenterX = 0;
      this.viewCenterZ = 0;
      this.zoom = 1.0;
      this.render();
    });

    this.el.querySelector("#ko-wm-btn-moradon")?.addEventListener("click", () => {
      this.viewCenterX = 0;
      this.viewCenterZ = 0;
      this.zoom = 2.4;
      this.render();
    });

    this.el.querySelector("#ko-wm-btn-me")?.addEventListener("click", () => {
      this.viewCenterX = this.playerX;
      this.viewCenterZ = this.playerZ;
      this.zoom = 2.2;
      this.render();
    });

    this.el.querySelector("#ko-wm-zoom-in")?.addEventListener("click", () => {
      this.zoom = Math.min(4.0, this.zoom * 1.35);
      this.render();
    });

    this.el.querySelector("#ko-wm-zoom-out")?.addEventListener("click", () => {
      this.zoom = Math.max(0.85, this.zoom / 1.35);
      this.render();
    });
  }

  private setupMouseEvents(): void {
    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button === 0) { // Sol tık sürükleme başlat
        this.isDragging = true;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.dragStartViewX = this.viewCenterX;
        this.dragStartViewZ = this.viewCenterZ;
      }
    });

    window.addEventListener("mouseup", () => {
      this.isDragging = false;
    });

    this.canvas.addEventListener("mousemove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const cx = (e.clientX - rect.left) * scaleX;
      const cy = (e.clientY - rect.top) * scaleY;

      const baseMpx = (this.canvas.width / 2) / LAYOUT.WORLD_HALF;
      const mpx = baseMpx * this.zoom;

      if (this.isDragging) {
        const dx = (e.clientX - this.dragStartX) * scaleX;
        const dy = (e.clientY - this.dragStartY) * scaleY;
        this.viewCenterX = this.dragStartViewX - dx / mpx;
        this.viewCenterZ = this.dragStartViewZ + dy / mpx;
        // Sınır kenetleme
        this.viewCenterX = Math.max(-560, Math.min(560, this.viewCenterX));
        this.viewCenterZ = Math.max(-560, Math.min(560, this.viewCenterZ));
        this.render();
      }

      // Canvas koordinatından dünya metre koordinatına çevir
      const wx = this.viewCenterX + (cx - this.canvas.width / 2) / mpx;
      const wz = this.viewCenterZ - (cy - this.canvas.height / 2) / mpx;

      this.hoverWorldX = Math.round(wx);
      this.hoverWorldZ = Math.round(wz);
      this.hoveredZone = getLayoutZone(wx, wz);

      const zoneName = this.hoveredZone.name;
      const zoneLevel = this.hoveredZone.safe ? "Güvenli Bölge" : `Sv. ${this.hoveredZone.levelMin}-${this.hoveredZone.levelMax}`;
      this.hoverInfoEl.textContent = `İşaretçi: (${this.hoverWorldX}, ${this.hoverWorldZ}) • ${zoneName} [${zoneLevel}]`;
    });

    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      this.zoom = Math.max(0.85, Math.min(4.0, this.zoom * zoomFactor));
      this.render();
    }, { passive: false });

    this.canvas.addEventListener("mouseleave", () => {
      this.hoveredZone = null;
      this.hoverInfoEl.textContent = "İşaretçi: --";
    });
  }

  public isOpen(): boolean {
    return this.visible;
  }

  public toggle(): void {
    if (this.visible) {
      this.hide();
    } else {
      this.show();
    }
  }

  public show(): void {
    if (this.visible) return;
    this.visible = true;
    this.el.classList.remove("hidden");
    if (this.callbacks?.onOpen) {
      this.callbacks.onOpen();
    }
    this.render();
  }

  public hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.el.classList.add("hidden");
    if (this.callbacks?.onClose) {
      this.callbacks.onClose();
    }
  }

  public updatePlayer(x: number, z: number, rotY: number): void {
    this.playerX = x;
    this.playerZ = z;
    this.playerRotY = rotY;

    if (this.visible) {
      const currentZone = getLayoutZone(x, z);
      this.playerPosEl.textContent = `Konum: (${Math.round(x)}, ${Math.round(z)}) • ${currentZone.name}`;
      this.render();
    }
  }

  public render(): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = W / 2;
    const cy = H / 2;

    const baseMpx = (W / 2) / LAYOUT.WORLD_HALF; // piksel/metre temel oran
    const mpx = baseMpx * this.zoom; // yakınlaştırılmış piksel/metre

    const toX = (wx: number) => cx + (wx - this.viewCenterX) * mpx;
    const toY = (wz: number) => cy - (wz - this.viewCenterZ) * mpx; // +Z kuzey yukarı

    // 1. Zemin Arka Planı (Antik Ortaçağ Parşömen & Toprak Tonu)
    ctx.fillStyle = "#0c0d12";
    ctx.fillRect(0, 0, W, H);

    // Oynanabilir Alan Sınırı (560m)
    const playHalfPx = LAYOUT.PLAYABLE_HALF * mpx;
    const playMinX = toX(-LAYOUT.PLAYABLE_HALF);
    const playMaxX = toX(LAYOUT.PLAYABLE_HALF);
    const playMinY = toY(LAYOUT.PLAYABLE_HALF);
    const playMaxY = toY(-LAYOUT.PLAYABLE_HALF);

    ctx.fillStyle = "#151922";
    ctx.fillRect(playMinX, playMinY, playMaxX - playMinX, playMaxY - playMinY);

    // Izgara çizgileri (Her 100 metrede bir ince rehber çizgisi)
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let m = -500; m <= 500; m += 100) {
      const gx = toX(m);
      const gy = toY(m);
      if (gx >= 0 && gx <= W) {
        ctx.beginPath();
        ctx.moveTo(gx, Math.max(0, playMinY));
        ctx.lineTo(gx, Math.min(H, playMaxY));
        ctx.stroke();
      }
      if (gy >= 0 && gy <= H) {
        ctx.beginPath();
        ctx.moveTo(Math.max(0, playMinX), gy);
        ctx.lineTo(Math.min(W, playMaxX), gy);
        ctx.stroke();
      }
    }

    // 2. Bölgeler (LAYOUT_ZONES)
    for (const zone of LAYOUT_ZONES) {
      const rx1 = toX(zone.rect.minX);
      const rx2 = toX(zone.rect.maxX);
      const rz1 = toY(zone.rect.maxZ); // maxZ yukarıda
      const rz2 = toY(zone.rect.minZ);
      const rw = rx2 - rx1;
      const rh = rz2 - rz1;

      const isHovered = this.hoveredZone?.id === zone.id;

      ctx.fillStyle = zone.color;
      ctx.globalAlpha = isHovered ? 0.35 : 0.16;
      ctx.fillRect(rx1, rz1, rw, rh);

      ctx.strokeStyle = zone.color;
      ctx.globalAlpha = isHovered ? 0.95 : 0.45;
      ctx.lineWidth = isHovered ? 2 : 1;
      ctx.strokeRect(rx1, rz1, rw, rh);
      ctx.globalAlpha = 1.0;

      // Bölge adı ve seviye etiketi
      if (zone.id !== "borderlands") {
        const lblX = (rx1 + rx2) / 2;
        const lblY = zone.id === "moradon" ? toY(140) : (rz1 + rz2) / 2;
        ctx.fillStyle = isHovered ? "#fff" : "#e6d5aa";
        ctx.font = isHovered ? "bold 13px sans-serif" : "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.shadowColor = "#000";
        ctx.shadowBlur = 4;
        ctx.fillText(zone.name, lblX, lblY);
        ctx.font = "10px sans-serif";
        ctx.fillStyle = zone.safe ? "#5cff7a" : "#ff9d5c";
        ctx.fillText(zone.safe ? "Güvenli Bölge" : `Sv. ${zone.levelMin}-${zone.levelMax}`, lblX, lblY + 14);
        ctx.shadowBlur = 0;
      }
    }

    // 3. Güney Karanlık Göl (LAYOUT_LAKE: x: 60, z: -380, r: 70)
    const lakeX = toX(LAYOUT_LAKE.x);
    const lakeY = toY(LAYOUT_LAKE.z);
    const lakeR = LAYOUT_LAKE.r * mpx;
    ctx.fillStyle = "#1e3a5f";
    ctx.beginPath();
    ctx.arc(lakeX, lakeY, lakeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3d7ab8";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#7bb8f0";
    ctx.font = "italic 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Karanlık Göl", lakeX, lakeY + 4);

    // 4. Moradon Şehir Yolları
    const cityHalfPx = LAYOUT.CITY_HALF * mpx;
    const cityCx = toX(0);
    const cityCy = toY(0);

    // Çevre Yolu (Ring Road r = 110)
    const ringR = LAYOUT.RING_ROAD_RADIUS * mpx;
    ctx.strokeStyle = "#4d3d29";
    ctx.lineWidth = LAYOUT.RING_ROAD_WIDTH * mpx;
    ctx.beginPath();
    ctx.arc(cityCx, cityCy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 4 Ana Eksen Yolu (K-G-D-B)
    ctx.lineWidth = LAYOUT.ROAD_WIDTH * mpx;
    ctx.strokeStyle = "#4d3d29";
    ctx.beginPath();
    ctx.moveTo(cityCx, cityCy - cityHalfPx);
    ctx.lineTo(cityCx, cityCy + cityHalfPx);
    ctx.moveTo(cityCx - cityHalfPx, cityCy);
    ctx.lineTo(cityCx + cityHalfPx, cityCy);
    ctx.stroke();

    // Merkez Meydan (Plaza r = 45)
    ctx.fillStyle = "#5c4830";
    ctx.beginPath();
    ctx.arc(cityCx, cityCy, LAYOUT.PLAZA_RADIUS * mpx, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#856844";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 5. Moradon Sur Duvarları (LAYOUT_WALLS)
    ctx.fillStyle = "#635542";
    ctx.strokeStyle = "#8c775d";
    ctx.lineWidth = 1;
    for (const w of LAYOUT_WALLS) {
      const wx1 = toX(w.minX);
      const wx2 = toX(w.maxX);
      const wz1 = toY(w.maxZ);
      const wz2 = toY(w.minZ);
      ctx.fillRect(wx1, wz1, wx2 - wx1, wz2 - wz1);
      ctx.strokeRect(wx1, wz1, wx2 - wx1, wz2 - wz1);
    }

    // 6. Moradon Kuleleri (LAYOUT_TOWERS)
    ctx.fillStyle = "#78654e";
    ctx.strokeStyle = "#9c8466";
    for (const tw of LAYOUT_TOWERS) {
      const tx = toX(tw.x);
      const ty = toY(tw.z);
      const tr = tw.r * mpx;
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 7. Şehir Kapıları (LAYOUT_GATES)
    for (const g of LAYOUT_GATES) {
      const gx = toX(g.x);
      const gy = toY(g.z);
      ctx.fillStyle = "#ffd97d";
      ctx.beginPath();
      ctx.arc(gx, gy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#ffea9f";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      const offY = g.z > 0 ? -10 : g.z < 0 ? 16 : 4;
      const offX = g.x > 0 ? 34 : g.x < 0 ? -34 : 0;
      ctx.fillText(g.name.split(" ")[0], gx + offX, gy + offY);
    }

    // 8. Binalar ve Mahalleler (LAYOUT_BUILDINGS)
    for (const b of LAYOUT_BUILDINGS) {
      const bx = toX(b.x - b.w / 2);
      const by = toY(b.z + b.d / 2);
      const bw = b.w * mpx;
      const bd = b.d * mpx;

      if (b.kind === "TEMPLE") {
        ctx.fillStyle = "#8a6d3b";
        ctx.fillRect(bx, by, bw, bd);
        ctx.strokeStyle = "#ffd97d";
        ctx.strokeRect(bx, by, bw, bd);
        ctx.fillStyle = "#ffe28a";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Tapınak", toX(b.x), toY(b.z) + 3);
      } else if (b.kind === "SMITH") {
        ctx.fillStyle = "#5c3328";
        ctx.fillRect(bx, by, bw, bd);
        ctx.strokeStyle = "#d46b4b";
        ctx.strokeRect(bx, by, bw, bd);
        ctx.fillStyle = "#ffb099";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.name.includes("Heppa") ? "Heppa" : "Zırhçı", toX(b.x), toY(b.z) + 3);
      } else if (b.kind === "INN") {
        ctx.fillStyle = "#384733";
        ctx.fillRect(bx, by, bw, bd);
        ctx.strokeStyle = "#76996d";
        ctx.strokeRect(bx, by, bw, bd);
        ctx.fillStyle = "#bfe0b6";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Han", toX(b.x), toY(b.z) + 3);
      } else if (b.kind === "ARENA") {
        const arX = toX(b.x);
        const arY = toY(b.z);
        const arR = (b.w / 2) * mpx;
        ctx.strokeStyle = "rgba(220, 60, 60, 0.75)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(arX, arY, arR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#ff7d7d";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Düello Arenası", arX, arY + 3);
      } else if (b.kind === "FOUNTAIN") {
        const fx = toX(b.x);
        const fy = toY(b.z);
        ctx.fillStyle = "#4a85b5";
        ctx.beginPath();
        ctx.arc(fx, fy, (b.w / 2) * mpx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#99ccff";
        ctx.stroke();
      } else if (b.kind === "MARKET_STALL") {
        ctx.fillStyle = "#473b2b";
        ctx.fillRect(bx, by, bw, bd);
      } else {
        // Konut / Ev
        ctx.fillStyle = "#383127";
        ctx.fillRect(bx, by, bw, bd);
        ctx.strokeStyle = "#4d4233";
        ctx.strokeRect(bx, by, bw, bd);
      }
    }

    // 9. Ulus Doğma Noktaları (LAYOUT_SPAWNS)
    const karusSp = LAYOUT_SPAWNS.KARUS;
    ctx.fillStyle = "#ff4d4d";
    ctx.beginPath();
    ctx.arc(toX(karusSp.x), toY(karusSp.z), 3.5, 0, Math.PI * 2);
    ctx.fill();

    const elmoradSp = LAYOUT_SPAWNS.EL_MORAD;
    ctx.fillStyle = "#4da6ff";
    ctx.beginPath();
    ctx.arc(toX(elmoradSp.x), toY(elmoradSp.z), 3.5, 0, Math.PI * 2);
    ctx.fill();

    // 10. Oyuncunun Kendisi (Altın sarısı parıldayan yön oku & halka)
    const px = toX(this.playerX);
    const py = toY(this.playerZ);

    // Dış parıldama halkası
    ctx.strokeStyle = "rgba(255, 224, 102, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 11, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(this.playerRotY);

    ctx.fillStyle = "#ffe066";
    ctx.strokeStyle = "#402800";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // "SEN" Etiketi
    ctx.fillStyle = "#fff2a8";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 3;
    ctx.fillText("SEN", px, py - 14);
    ctx.shadowBlur = 0;
  }
}
