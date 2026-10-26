/**
 * TRWEBKO - Oyun İçi Ayarlar Menüsü (SettingsUi - [O] Tuşu)
 * Grafik Kalitesi, Ses Seviyesi Kaydırıcıları ve Klasik KO Tuş Atama Rehberi.
 */

export interface SettingsData {
  graphics: "LOW" | "MEDIUM" | "HIGH";
  masterVolume: number; // 0 - 100
  sfxVolume: number;
  musicVolume: number;
  showFps: boolean;
}

const STORAGE_KEY = "trwebko_settings_v1";

const DEFAULT_SETTINGS: SettingsData = {
  graphics: "HIGH",
  masterVolume: 80,
  sfxVolume: 90,
  musicVolume: 70,
  showFps: true,
};

const SETTINGS_STYLE = `
#ko-settings-modal {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 480px;
  background: linear-gradient(180deg, #1b1610 0%, #0d0a07 100%);
  border: 2px solid #a88444;
  border-radius: 6px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.95), 0 0 20px rgba(168, 132, 68, 0.25), inset 0 0 14px rgba(0,0,0,0.8);
  color: #f3e5ab;
  z-index: 1000;
  display: none;
  flex-direction: column;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Cinzel", serif;
  user-select: none;
  overflow: hidden;
}
#ko-settings-modal.open { display: flex; }

.settings-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 18px;
  background: linear-gradient(180deg, rgba(74, 56, 29, 0.4) 0%, rgba(0, 0, 0, 0) 100%);
  border-bottom: 1px solid #6b532b;
}
.settings-title {
  font-size: 15px;
  font-weight: 800;
  color: #ffd97d;
  letter-spacing: 1px;
  text-shadow: 0 0 10px rgba(255, 217, 125, 0.4);
}
.settings-close-btn {
  background: rgba(184, 134, 11, 0.2);
  border: 1px solid #d4af37;
  color: #ffd700;
  font-size: 14px;
  font-weight: bold;
  width: 26px;
  height: 26px;
  border-radius: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}
.settings-close-btn:hover {
  background: #dc2626;
  border-color: #ef4444;
  color: #fff;
}

.settings-tabs {
  display: flex;
  background: #120e0a;
  border-bottom: 1px solid #4a3819;
}
.settings-tab {
  flex: 1;
  text-align: center;
  padding: 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  color: #a8946e;
  border-bottom: 2px solid transparent;
  transition: all 0.15s;
}
.settings-tab.active {
  color: #ffd700;
  background: rgba(212, 175, 55, 0.08);
  border-bottom: 2px solid #ffd700;
}

.settings-body {
  padding: 16px 20px;
  max-height: 380px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.settings-body::-webkit-scrollbar { width: 5px; }
.settings-body::-webkit-scrollbar-thumb { background: #6b532b; border-radius: 3px; }

.settings-section-title {
  font-size: 12px;
  font-weight: 700;
  color: #ffd97d;
  border-bottom: 1px solid #3d2f19;
  padding-bottom: 4px;
  margin-bottom: 8px;
}

.settings-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}
.settings-row label {
  color: #cbd5e1;
}

.settings-btn-group {
  display: flex;
  gap: 6px;
}
.settings-opt-btn {
  background: #241c14;
  border: 1px solid #6b532b;
  color: #cbd5e1;
  padding: 5px 12px;
  font-size: 11px;
  font-weight: bold;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s;
}
.settings-opt-btn.active {
  background: linear-gradient(180deg, #d4af37 0%, #855b14 100%);
  border-color: #ffd700;
  color: #000;
  box-shadow: 0 0 8px rgba(212, 175, 55, 0.4);
}

.settings-slider {
  width: 140px;
  accent-color: #ffd700;
  cursor: pointer;
}

.keys-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  font-size: 12px;
}
.key-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid #3d2f19;
  padding: 6px 10px;
  border-radius: 4px;
}
.key-badge {
  background: #382717;
  border: 1px solid #d4af37;
  color: #ffd700;
  padding: 2px 7px;
  font-size: 11px;
  font-weight: 800;
  border-radius: 3px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.6);
}

.settings-footer {
  padding: 10px 18px;
  background: #0d0a07;
  border-top: 1px solid #4a3819;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.settings-save-btn {
  background: linear-gradient(180deg, #d4af37 0%, #996515 100%);
  border: 1px solid #ffd700;
  color: #1a0f00;
  font-weight: 700;
  font-size: 12px;
  padding: 6px 18px;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s;
}
.settings-save-btn:hover {
  filter: brightness(1.2);
}
`;

export class SettingsUi {
  private readonly modal: HTMLDivElement;
  private settings: SettingsData;
  private activeTab: "graphics" | "audio" | "keys" = "graphics";

  constructor(private readonly onApply?: (settings: SettingsData) => void) {
    this.settings = this.load();

    const style = document.createElement("style");
    style.textContent = SETTINGS_STYLE;
    document.head.appendChild(style);

    this.modal = document.createElement("div");
    this.modal.id = "ko-settings-modal";
    this.render();
    document.body.appendChild(this.modal);

    // Kısayol: [O] veya ESC
    window.addEventListener("keydown", (e) => {
      if (e.repeat || document.body.dataset.adminOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key.toLowerCase() === "o") {
        this.toggle();
      } else if (e.key === "Escape" && this.modal.classList.contains("open")) {
        this.toggle(false);
      }
    });

    // Başlangıçta ayarları uygula
    this.onApply?.(this.settings);
  }

  private load(): SettingsData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {}
    return { ...DEFAULT_SETTINGS };
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {}
    this.onApply?.(this.settings);
  }

  public toggle(force?: boolean): void {
    const next = force ?? !this.modal.classList.contains("open");
    this.modal.classList.toggle("open", next);
    if (next) this.render();
  }

  private render(): void {
    this.modal.innerHTML = `
      <div class="settings-header">
        <div class="settings-title">⚙️ OYUN AYARLARI [O]</div>
        <button class="settings-close-btn" id="st-close">✕</button>
      </div>

      <div class="settings-tabs">
        <div class="settings-tab ${this.activeTab === "graphics" ? "active" : ""}" data-tab="graphics">🖥️ GRAFİK</div>
        <div class="settings-tab ${this.activeTab === "audio" ? "active" : ""}" data-tab="audio">🔊 SESLER</div>
        <div class="settings-tab ${this.activeTab === "keys" ? "active" : ""}" data-tab="keys">⌨️ TUŞLAR</div>
      </div>

      <div class="settings-body">
        ${this.renderTabContent()}
      </div>

      <div class="settings-footer">
        <button class="settings-opt-btn" id="st-reset" title="Tüm ayarları varsayılana döndür">Varsayılana dön</button>
        <button class="settings-save-btn" id="st-save">Kapat</button>
      </div>
    `;

    // Sekme geçişleri
    this.modal.querySelectorAll(".settings-tab").forEach((tab) => {
      tab.addEventListener("click", (e) => {
        this.activeTab = (e.currentTarget as HTMLElement).dataset.tab as any;
        this.render();
      });
    });

    // Kapatma butonu
    this.modal.querySelector("#st-close")?.addEventListener("click", () => this.toggle(false));
    this.modal.querySelector("#st-save")?.addEventListener("click", () => {
      this.save();
      this.toggle(false);
    });

    // Grafik Seçenekleri
    this.modal.querySelectorAll(".settings-opt-btn[data-gfx]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const gfx = (e.currentTarget as HTMLElement).dataset.gfx as SettingsData["graphics"];
        this.settings.graphics = gfx;
        this.save(); // canlı uygula
        this.render();
      });
    });

    // FPS göstergesi
    this.modal.querySelector("#st-chk-fps")?.addEventListener("change", (e) => {
      this.settings.showFps = (e.currentTarget as HTMLInputElement).checked;
      this.save();
    });
    this.modal.querySelector("#st-reset")?.addEventListener("click", () => {
      this.settings = { ...DEFAULT_SETTINGS };
      this.save();
      this.render();
    });

    // Ses Kaydırıcıları
    const masterSlider = this.modal.querySelector("#st-slider-master") as HTMLInputElement;
    if (masterSlider) {
      masterSlider.addEventListener("input", () => {
        this.settings.masterVolume = parseInt(masterSlider.value, 10);
        const valEl = this.modal.querySelector("#st-val-master");
        if (valEl) valEl.textContent = `%${this.settings.masterVolume}`;
        this.save(); // canlı uygula
      });
    }

    const sfxSlider = this.modal.querySelector("#st-slider-sfx") as HTMLInputElement;
    if (sfxSlider) {
      sfxSlider.addEventListener("input", () => {
        this.settings.sfxVolume = parseInt(sfxSlider.value, 10);
        const valEl = this.modal.querySelector("#st-val-sfx");
        if (valEl) valEl.textContent = `%${this.settings.sfxVolume}`;
        this.save(); // canlı uygula
      });
    }

    const musicSlider = this.modal.querySelector("#st-slider-music") as HTMLInputElement;
    if (musicSlider) {
      musicSlider.addEventListener("input", () => {
        this.settings.musicVolume = parseInt(musicSlider.value, 10);
        const valEl = this.modal.querySelector("#st-val-music");
        if (valEl) valEl.textContent = `%${this.settings.musicVolume}`;
        this.save(); // canlı uygula
      });
    }
  }

  private renderTabContent(): string {
    if (this.activeTab === "graphics") {
      return `
        <div class="settings-section-title">Görsel Kalite ve Performans</div>
        <div class="settings-row">
          <label>Grafik Seviyesi:</label>
          <div class="settings-btn-group">
            <button class="settings-opt-btn ${this.settings.graphics === "LOW" ? "active" : ""}" data-gfx="LOW">Düşük</button>
            <button class="settings-opt-btn ${this.settings.graphics === "MEDIUM" ? "active" : ""}" data-gfx="MEDIUM">Orta</button>
            <button class="settings-opt-btn ${this.settings.graphics === "HIGH" ? "active" : ""}" data-gfx="HIGH">Yüksek</button>
          </div>
        </div>

        <div class="settings-row" style="margin-top: 8px;">
          <label>FPS Göstergesi:</label>
          <input type="checkbox" id="st-chk-fps" ${this.settings.showFps ? "checked" : ""} style="accent-color:#ffd700;" />
        </div>
      `;
    }

    if (this.activeTab === "audio") {
      return `
        <div class="settings-section-title">Ses Seviyesi Ayarları</div>
        
        <div class="settings-row">
          <label>Genel Ses (Master):</label>
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="range" class="settings-slider" id="st-slider-master" min="0" max="100" value="${this.settings.masterVolume}" />
            <span id="st-val-master" style="width:36px;font-size:11px;color:#ffd700;">%${this.settings.masterVolume}</span>
          </div>
        </div>

        <div class="settings-row">
          <label>Efekt Sesleri (SFX):</label>
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="range" class="settings-slider" id="st-slider-sfx" min="0" max="100" value="${this.settings.sfxVolume}" />
            <span id="st-val-sfx" style="width:36px;font-size:11px;color:#ffd700;">%${this.settings.sfxVolume}</span>
          </div>
        </div>

        <div class="settings-row">
          <label>Müzik:</label>
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="range" class="settings-slider" id="st-slider-music" min="0" max="100" value="${this.settings.musicVolume}" />
            <span id="st-val-music" style="width:36px;font-size:11px;color:#ffd700;">%${this.settings.musicVolume}</span>
          </div>
        </div>
      `;
    }

    // Tuş Rehberi (keys)
    return `
      <div class="settings-section-title">Knight Online Tuş Kısayolları</div>
      <div class="keys-grid">
        <div class="key-item"><span>İleri/Geri/Sol/Sağ</span><span class="key-badge">W A S D</span></div>
        <div class="key-item"><span>Hedef Seç (Z-Target)</span><span class="key-badge">Z</span></div>
        <div class="key-item"><span>Temel Saldırı (R Attack)</span><span class="key-badge">R</span></div>
        <div class="key-item"><span>Hızlı Vuruş</span><span class="key-badge">1</span></div>
        <div class="key-item"><span>Ağır Darbe</span><span class="key-badge">2</span></div>
        <div class="key-item"><span>Ok Yağmuru</span><span class="key-badge">3</span></div>
        <div class="key-item"><span>HP İksiri (Can Potu)</span><span class="key-badge">5</span></div>
        <div class="key-item"><span>MP İksiri (Mana Potu)</span><span class="key-badge">6</span></div>
        <div class="key-item"><span>Minor Şifa</span><span class="key-badge">7</span></div>
        <div class="key-item"><span>Envanter & Magic Anvil</span><span class="key-badge">I</span></div>
        <div class="key-item"><span>Sundries Dükkânı</span><span class="key-badge">P / B</span></div>
        <div class="key-item"><span>Kuyumcu (Döviz Çevirici)</span><span class="key-badge">K</span></div>
        <div class="key-item"><span>Banka Kasası</span><span class="key-badge">B</span></div>
        <div class="key-item"><span>Dünya Haritası</span><span class="key-badge">M</span></div>
        <div class="key-item"><span>Görev & Stat Menüsü</span><span class="key-badge">U</span></div>
        <div class="key-item"><span>Ayarlar Menüsü</span><span class="key-badge">O</span></div>
      </div>
    `;
  }
}
