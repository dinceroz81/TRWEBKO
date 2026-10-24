/**
 * Faz 4 - Klasik Knight Online Envanter (I Tuşu) & Magic Anvil (+1 -> +9 Upgrade) Arayüzü.
 * İzole UI bileşeni: Tüm doğrulama ve Anvil basma sonucu sunucudan gelir (Zero Client Trust).
 */

export interface InventoryItemView {
  num: number;
  strName: string;
  damage: number;
  ac: number;
  upgradeGrade: number;
  glowType: "NONE" | "FLAME" | "GLACIER" | "LIGHTNING" | "POISON" | "REBIRTH";
  equipped?: boolean;
}

export interface InventoryUiCallbacks {
  onEquip?: (itemNum: number) => void;
  onUpgrade?: (itemNum: number, useTrina: boolean) => void;
}

const INV_STYLE = `
#ko-inv-modal {
  position: absolute;
  top: 75px;
  right: 16px;
  width: 340px;
  background: linear-gradient(180deg, rgba(22, 18, 14, 0.96) 0%, rgba(10, 8, 6, 0.98) 100%);
  border: 2px solid #a88444;
  border-radius: 5px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.92), inset 0 0 12px rgba(168, 132, 68, 0.28);
  padding: 12px;
  color: #e6d8a8;
  z-index: 30;
  display: none;
}
#ko-inv-modal.open {
  display: block;
}
.inv-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #6b532b;
  padding-bottom: 6px;
  margin-bottom: 8px;
  font-weight: 700;
  font-size: 13px;
  color: #ffd97d;
}
.inv-close-btn {
  background: #4a1c1c;
  border: 1px solid #b54545;
  color: #fff;
  font-size: 11px;
  padding: 1px 6px;
  cursor: pointer;
  border-radius: 2px;
}
.inv-gold-row {
  font-size: 12px;
  color: #f5c542;
  margin-bottom: 8px;
  display: flex;
  justify-content: space-between;
}
.inv-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  max-height: 210px;
  overflow-y: auto;
  margin-bottom: 10px;
}
.inv-slot {
  background: #14110d;
  border: 1px solid #594425;
  border-radius: 3px;
  padding: 6px;
  cursor: pointer;
  position: relative;
  transition: border-color 0.15s;
}
.inv-slot:hover {
  border-color: #ffd97d;
}
.inv-slot.equipped {
  border-color: #35d461;
  box-shadow: inset 0 0 6px rgba(53, 212, 97, 0.35);
}
.inv-slot.selected {
  border-color: #ff9838;
  background: #241910;
}
.inv-slot-title {
  font-size: 12px;
  font-weight: 700;
  color: #ffd97d;
}
.inv-slot-title.glow-FLAME { color: #ff6b3d; }
.inv-slot-title.glow-GLACIER { color: #5ce1ff; }
.inv-slot-title.glow-LIGHTNING { color: #b589ff; }
.inv-slot-title.glow-POISON { color: #63ff7a; }
.inv-slot-title.glow-REBIRTH { color: #ff42a1; text-shadow: 0 0 6px #ff42a1; }
.inv-slot-meta {
  font-size: 11px;
  color: #bfb293;
  margin-top: 2px;
}
.anvil-box {
  background: linear-gradient(180deg, #1c1310 0%, #100b09 100%);
  border: 1px solid #8c533e;
  border-radius: 4px;
  padding: 8px;
}
.anvil-title {
  font-size: 12px;
  font-weight: 700;
  color: #ff9d5c;
  margin-bottom: 6px;
  display: flex;
  justify-content: space-between;
}
.anvil-actions {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-top: 6px;
}
.ko-btn {
  flex: 1;
  background: linear-gradient(180deg, #8c6f3e 0%, #523d1c 100%);
  border: 1px solid #c9a35e;
  color: #fff;
  font-weight: 700;
  font-size: 11px;
  padding: 6px 8px;
  cursor: pointer;
  border-radius: 2px;
}
.ko-btn.anvil-btn {
  background: linear-gradient(180deg, #a63522 0%, #5e180c 100%);
  border-color: #ff7b5c;
}
.ko-btn:hover {
  filter: brightness(1.15);
}
#anvil-result-msg {
  margin-top: 6px;
  font-size: 11px;
  min-height: 15px;
  color: #ffd97d;
}
`;

export class InventoryUi {
  private modal: HTMLDivElement;
  private gridEl: HTMLDivElement;
  private goldEl: HTMLSpanElement;
  private busCountEl: HTMLSpanElement;
  private trinaCheck: HTMLInputElement;
  private resultMsgEl: HTMLDivElement;
  private items: InventoryItemView[] = [];
  private selectedItemNum: number | null = null;

  constructor(private readonly callbacks: InventoryUiCallbacks = {}) {
    const style = document.createElement("style");
    style.textContent = INV_STYLE;
    document.head.appendChild(style);

    this.modal = document.createElement("div");
    this.modal.id = "ko-inv-modal";
    this.modal.innerHTML = `
      <div class="inv-header">
        <span>⚔️ ENVANTER & MAGIC ANVIL [I]</span>
        <button class="inv-close-btn" id="inv-close-btn">X</button>
      </div>
      <div class="inv-gold-row">
        <span>Noah: <strong id="inv-gold-val">25,000,000</strong></span>
        <span>BUS: <strong id="inv-bus-val">10</strong> adet</span>
      </div>
      <div class="inv-grid" id="inv-grid"></div>
      <div class="anvil-box">
        <div class="anvil-title">
          <span>🔥 MAGIC ANVIL (BUS Upgrade)</span>
          <label style="font-weight:normal;font-size:11px;cursor:pointer;">
            <input type="checkbox" id="inv-trina-chk" /> Trina (+Şans)
          </label>
        </div>
        <div class="anvil-actions">
          <button class="ko-btn" id="inv-equip-btn">Kuşan (Equip)</button>
          <button class="ko-btn anvil-btn" id="inv-upgrade-btn">Anvil'de Bas (+)</button>
        </div>
        <div id="anvil-result-msg">Bir silah seçip kuşanabilir veya +9'a basabilirsiniz.</div>
      </div>
    `;
    document.body.appendChild(this.modal);

    this.gridEl = this.modal.querySelector("#inv-grid") as HTMLDivElement;
    this.goldEl = this.modal.querySelector("#inv-gold-val") as HTMLSpanElement;
    this.busCountEl = this.modal.querySelector("#inv-bus-val") as HTMLSpanElement;
    this.trinaCheck = this.modal.querySelector("#inv-trina-chk") as HTMLInputElement;
    this.resultMsgEl = this.modal.querySelector("#anvil-result-msg") as HTMLDivElement;

    this.modal.querySelector("#inv-close-btn")?.addEventListener("click", () => this.toggle(false));
    this.modal.querySelector("#inv-equip-btn")?.addEventListener("click", () => {
      if (this.selectedItemNum !== null) {
        this.callbacks.onEquip?.(this.selectedItemNum);
      }
    });
    this.modal.querySelector("#inv-upgrade-btn")?.addEventListener("click", () => {
      if (this.selectedItemNum !== null) {
        this.callbacks.onUpgrade?.(this.selectedItemNum, this.trinaCheck.checked);
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key.toLowerCase() === "i" && !e.repeat) {
        this.toggle();
      }
    });
  }

  public toggle(force?: boolean): void {
    const next = force ?? !this.modal.classList.contains("open");
    this.modal.classList.toggle("open", next);
  }

  public setState(items: InventoryItemView[], gold = 25_000_000, busCount = 10): void {
    this.items = items;
    this.goldEl.textContent = gold.toLocaleString("tr-TR");
    this.busCountEl.textContent = String(busCount);
    // Seçili eşya yükseltilince numarası değişir / yanınca kaybolur: seçimi sunucu listesine göre düzelt
    if (!items.some((i) => i.num === this.selectedItemNum)) {
      this.selectedItemNum = items.length > 0 ? items[0].num : null;
    }
    this.renderGrid();
  }

  public showAnvilMessage(msg: string, success: boolean): void {
    this.resultMsgEl.textContent = msg;
    this.resultMsgEl.style.color = success ? "#5cff7a" : "#ff5c5c";
  }

  private renderGrid(): void {
    this.gridEl.innerHTML = "";
    for (const item of this.items) {
      const slot = document.createElement("div");
      slot.className = `inv-slot${item.equipped ? " equipped" : ""}${
        item.num === this.selectedItemNum ? " selected" : ""
      }`;
      slot.innerHTML = `
        <div class="inv-slot-title glow-${item.glowType}">${item.strName}</div>
        <div class="inv-slot-meta">AP: ${item.damage} | Grade: +${item.upgradeGrade} ${
        item.equipped ? "• [Kuşanıldı]" : ""
      }</div>
      `;
      slot.addEventListener("click", () => {
        this.selectedItemNum = item.num;
        this.renderGrid();
      });
      this.gridEl.appendChild(slot);
    }
  }
}
