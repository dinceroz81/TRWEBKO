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
 * TRWEBKO - Klasik Knight Online Tam Ekran Dünya Haritası [M] (World Map Modal).
 * 1200x1200m dünyayı, Moradon surlarını, kapılarını, kulelerini, mahallelerini,
 * dış bölge sınırlarını (Karus Ovası, El Morad Ovası, Dağ Geçidi, Karanlık Orman, Sınır Toprakları)
 * ve oyuncunun anlık konum ve yönünü harita üzerinde görselleştirir.
 */

const WORLD_MAP_STYLE = `
#ko-worldmap-modal {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(840px, 94vw);
  height: min(860px, 92vh);
  background: linear-gradient(180deg, rgba(24, 18, 12, 0.98) 0%, rgba(10, 8, 6, 0.99) 100%);
  border: 2px solid #b58d3d;
  outline: 1px solid #3d2a12;
  border-radius: 6px;
  box-shadow: 0 12px 42px rgba(0, 0, 0, 0.96), 0 0 24px rgba(181, 141, 61, 0.35);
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
  padding: 2px 6px;
  border-radius: 3px;
  color: #ffd97d;
}

.ko-wm-close-btn {
  background: linear-gradient(180deg, #6e2020 0%, #3d1212 100%);
  border: 1px solid #d45959;
  color: #fff;
  font-weight: 800;
  font-size: 12px;
  width: 24px;
  height: 24px;
  line-height: 22px;
  text-align: center;
  cursor: pointer;
  border-radius: 3px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.6);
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
  cursor: crosshair;
}

.ko-wm-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 14px;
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
        <div class="ko-wm-close-btn" id="ko-wm-close">✕</div>
      </div>
      <div class="ko-wm-canvas-wrap">
        <canvas id="ko-worldmap-canvas" width="800" height="800"></canvas>
      </div>
      <div class="ko-wm-footer">
        <div class="ko-wm-footer-info">
          <span id="ko-wm-player-pos">Konum: (0, 0)</span>
          <span id="ko-wm-hover-info">İşaretçi: --</span>
        </div>
        <div class="ko-wm-hint">[M] veya [Esc] ile kapatabilirsiniz</div>
      </div>
    `;
    document.body.appendChild(this.el);

    this.canvas = this.el.querySelector("#ko-worldmap-canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
    this.playerPosEl = this.el.querySelector("#ko-wm-player-pos") as HTMLSpanElement;
    this.hoverInfoEl = this.el.querySelector("#ko-wm-hover-info") as HTMLSpanElement;

    this.el.querySelector("#ko-wm-close")?.addEventListener("click", () => this.hide());

    this.setupMouseEvents();
  }

  private setupMouseEvents(): void {
    this.canvas.addEventListener("mousemove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const cx = (e.clientX - rect.left) * scaleX;
      const cy = (e.clientY - rect.top) * scaleY;

      // Canvas koordinatından dünya metre koordinatına çevir
      // Merkez (400, 400) = (0, 0)
      const extent = LAYOUT.WORLD_HALF; // 600m
      const mpx = (this.canvas.width / 2) / extent; // piksel/metre
      const wx = (cx - this.canvas.width / 2) / mpx;
      const wz = -(cy - this.canvas.height / 2) / mpx; // +Z kuzey (yukarı)

      this.hoverWorldX = Math.round(wx);
      this.hoverWorldZ = Math.round(wz);
      this.hoveredZone = getLayoutZone(wx, wz);

      const zoneName = this.hoveredZone.name;
      const zoneLevel = this.hoveredZone.safe ? "Güvenli Bölge" : `Sv. ${this.hoveredZone.levelMin}-${this.hoveredZone.levelMax}`;
      this.hoverInfoEl.textContent = `İşaretçi: (${this.hoverWorldX}, ${this.hoverWorldZ}) • ${zoneName} [${zoneLevel}]`;

      if (this.visible) {
        this.render();
      }
    });

    this.canvas.addEventListener("mouseleave", () => {
      this.hoveredZone = null;
      this.hoverInfoEl.textContent = "İşaretçi: --";
      if (this.visible) {
        this.render();
      }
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
    const extent = LAYOUT.WORLD_HALF; // 600m
    const mpx = (W / 2) / extent; // piksel / metre (800 / 1200 = ~0.667 px/m)

    const toX = (wx: number) => cx + wx * mpx;
    const toY = (wz: number) => cy - wz * mpx; // +Z yukarı

    // 1. Zemin Arka Planı (Antik Ortaçağ Parşömen & Toprak Tonu)
    ctx.fillStyle = "#12151c";
    ctx.fillRect(0, 0, W, H);

    // Dış Dağ Çemberi / Oynanamaz Alan (560m ötesi)
    ctx.fillStyle = "#0c0d12";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#171c26";
    const playHalfPx = LAYOUT.PLAYABLE_HALF * mpx;
    ctx.fillRect(cx - playHalfPx, cy - playHalfPx, playHalfPx * 2, playHalfPx * 2);

    // Izgara çizgileri (Her 100 metrede bir ince rehber çizgisi)
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let m = -500; m <= 500; m += 100) {
      const gx = toX(m);
      const gy = toY(m);
      ctx.beginPath();
      ctx.moveTo(gx, toY(-560));
      ctx.lineTo(gx, toY(560));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(toX(-560), gy);
      ctx.lineTo(toX(560), gy);
      ctx.stroke();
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
      ctx.globalAlpha = isHovered ? 0.32 : 0.16;
      ctx.fillRect(rx1, rz1, rw, rh);

      ctx.strokeStyle = zone.color;
      ctx.globalAlpha = isHovered ? 0.9 : 0.45;
      ctx.lineWidth = isHovered ? 2 : 1;
      ctx.strokeRect(rx1, rz1, rw, rh);
      ctx.globalAlpha = 1.0;

      // Bölge adı ve seviye etiketi
      if (zone.id !== "borderlands") {
        const lblX = (rx1 + rx2) / 2;
        // Moradon hariç dış bölgeler için metin ortalanır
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
    // Çevre Yolu (Ring Road r = 110)
    const ringR = LAYOUT.RING_ROAD_RADIUS * mpx;
    ctx.strokeStyle = "#4d3d29";
    ctx.lineWidth = LAYOUT.RING_ROAD_WIDTH * mpx;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 4 Ana Eksen Yolu (K-G-D-B)
    ctx.lineWidth = LAYOUT.ROAD_WIDTH * mpx;
    ctx.strokeStyle = "#4d3d29";
    ctx.beginPath();
    ctx.moveTo(cx, cy - cityHalfPx);
    ctx.lineTo(cx, cy + cityHalfPx);
    ctx.moveTo(cx - cityHalfPx, cy);
    ctx.lineTo(cx + cityHalfPx, cy);
    ctx.stroke();

    // Merkez Meydan (Plaza r = 45)
    ctx.fillStyle = "#5c4830";
    ctx.beginPath();
    ctx.arc(cx, cy, LAYOUT.PLAZA_RADIUS * mpx, 0, Math.PI * 2);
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
      const offX = g.x > 0 ? 32 : g.x < 0 ? -32 : 0;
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
    ctx.strokeStyle = "rgba(255, 224, 102, 0.5)";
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
