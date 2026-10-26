/**
 * Moradon Kuyumcusu (Goldsmith) Arayüzü [K]
 * 1.000 Gümüş = 1 Altın, 1.000 Altın = 1 Külçe Altın (Gold Bar)
 * Zero Client Trust: İstemci yalnızca { CONVERT_CURRENCY, rule, count } ister,
 * tüm hesaplama ve kasa doğrulama sunucudadır.
 */

export type ConversionRule =
  | "SILVER_TO_GOLD"
  | "GOLD_TO_SILVER"
  | "GOLD_TO_BAR"
  | "BAR_TO_GOLD";

export interface JewelerUiCallbacks {
  onConvert?: (rule: ConversionRule, count: number) => void;
}

const JEWELER_STYLE = `
#ko-jeweler-modal {
  position: absolute;
  top: 90px;
  left: 50%;
  transform: translateX(-50%);
  width: 460px;
  background: linear-gradient(180deg, rgba(26, 20, 15, 0.98) 0%, rgba(12, 10, 8, 0.98) 100%);
  border: 2px solid #eab308;
  border-radius: 8px;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.95), 0 0 20px rgba(234, 179, 8, 0.25);
  padding: 16px;
  color: #fef08a;
  z-index: 35;
  display: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
#ko-jeweler-modal.open {
  display: block;
}
.jeweler-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 2px solid #ca8a04;
  padding-bottom: 8px;
  margin-bottom: 12px;
}
.jeweler-title {
  font-weight: 800;
  font-size: 15px;
  color: #facc15;
  display: flex;
  align-items: center;
  gap: 8px;
  text-shadow: 0 2px 4px rgba(0,0,0,0.8);
}
.jeweler-close-btn {
  background: #7f1d1d;
  border: 1px solid #ef4444;
  color: #fff;
  font-size: 13px;
  font-weight: bold;
  padding: 2px 8px;
  cursor: pointer;
  border-radius: 4px;
  transition: background 0.15s;
}
.jeweler-close-btn:hover {
  background: #b91c1c;
}
.jeweler-wallet-box {
  background: rgba(0, 0, 0, 0.45);
  border: 1px solid #713f12;
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 14px;
}
.jeweler-wallet-title {
  font-size: 11px;
  color: #a1a1aa;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 6px;
}
.jeweler-wallet-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  text-align: center;
}
.jeweler-wallet-item {
  background: rgba(255, 255, 255, 0.04);
  border-radius: 4px;
  padding: 6px;
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.jeweler-wallet-item .lbl {
  font-size: 11px;
  display: block;
  color: #d4d4d8;
  margin-bottom: 2px;
}
.jeweler-wallet-item .val {
  font-size: 14px;
  font-weight: 800;
}
.val-silver { color: #e2e8f0; }
.val-gold { color: #facc15; text-shadow: 0 0 8px rgba(250, 204, 21, 0.4); }
.val-bar { color: #fb923c; text-shadow: 0 0 8px rgba(251, 146, 60, 0.4); }

.jeweler-rules-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-bottom: 14px;
}
.jeweler-rule-card {
  background: linear-gradient(180deg, #1f1811 0%, #14100c 100%);
  border: 1px solid #854d0e;
  border-radius: 6px;
  padding: 10px;
  cursor: pointer;
  transition: all 0.15s;
  position: relative;
}
.jeweler-rule-card:hover {
  border-color: #facc15;
  background: #291e14;
  transform: translateY(-1px);
}
.jeweler-rule-card.active {
  border-color: #f59e0b;
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.45);
  background: #2e1d0f;
}
.rule-header {
  font-size: 12px;
  font-weight: 700;
  color: #fde047;
  margin-bottom: 4px;
}
.rule-desc {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.3;
}

.jeweler-action-row {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 10px;
}
.jeweler-input-box {
  flex: 1;
  display: flex;
  align-items: center;
  background: #090806;
  border: 1px solid #713f12;
  border-radius: 4px;
  padding: 4px 8px;
}
.jeweler-input-box input {
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  color: #fff;
  font-size: 14px;
  font-weight: bold;
}
.jeweler-quick-btns {
  display: flex;
  gap: 4px;
}
.btn-quick {
  background: #27272a;
  border: 1px solid #3f3f46;
  color: #e4e4e7;
  font-size: 11px;
  font-weight: bold;
  padding: 4px 8px;
  border-radius: 3px;
  cursor: pointer;
}
.btn-quick:hover {
  background: #3f3f46;
  color: #fff;
}
.btn-jeweler-submit {
  width: 100%;
  padding: 10px;
  background: linear-gradient(180deg, #d97706 0%, #b45309 100%);
  border: 1px solid #facc15;
  border-radius: 5px;
  color: #fff;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(217, 119, 6, 0.4);
  transition: all 0.15s;
}
.btn-jeweler-submit:hover {
  filter: brightness(1.15);
  box-shadow: 0 4px 16px rgba(250, 204, 21, 0.6);
}
#jeweler-status-msg {
  margin-top: 8px;
  font-size: 12px;
  min-height: 16px;
  text-align: center;
  font-weight: 600;
}
`;

export class JewelerUi {
  private modal: HTMLDivElement;
  private silverValEl: HTMLSpanElement;
  private goldValEl: HTMLSpanElement;
  private barValEl: HTMLSpanElement;
  private countInput: HTMLInputElement;
  private statusMsgEl: HTMLDivElement;
  private selectedRule: ConversionRule = "SILVER_TO_GOLD";
  private ruleCards: NodeListOf<HTMLDivElement>;

  private currentSilver = 0;
  private currentGold = 0;
  private currentGoldBar = 0;

  constructor(private readonly callbacks: JewelerUiCallbacks = {}) {
    const style = document.createElement("style");
    style.textContent = JEWELER_STYLE;
    document.head.appendChild(style);

    this.modal = document.createElement("div");
    this.modal.id = "ko-jeweler-modal";
    this.modal.innerHTML = `
      <div class="jeweler-header">
        <span class="jeweler-title">💎 MORADON KUYUMCUSU (Eritme & Külçe Döküm) [K]</span>
        <button class="jeweler-close-btn" id="jeweler-close-btn">✕</button>
      </div>

      <div class="jeweler-wallet-box">
        <div class="jeweler-wallet-title">Üzerindeki Mevcut Para</div>
        <div class="jeweler-wallet-grid">
          <div class="jeweler-wallet-item">
            <span class="lbl">⚪ Gümüş</span>
            <span class="val val-silver" id="jew-silver-val">0</span>
          </div>
          <div class="jeweler-wallet-item">
            <span class="lbl">🟡 Altın</span>
            <span class="val val-gold" id="jew-gold-val">0</span>
          </div>
          <div class="jeweler-wallet-item">
            <span class="lbl">🟧 Külçe Altın</span>
            <span class="val val-bar" id="jew-bar-val">0</span>
          </div>
        </div>
      </div>

      <div class="jeweler-rules-grid">
        <div class="jeweler-rule-card active" data-rule="SILVER_TO_GOLD">
          <div class="rule-header">🔥 1.000 Gümüş ➔ 1 Altın</div>
          <div class="rule-desc">Gümüş sikkeleri eriterek 1 adet saf Altın elde et.</div>
        </div>
        <div class="jeweler-rule-card" data-rule="GOLD_TO_SILVER">
          <div class="rule-header">🪙 1 Altın ➔ 1.000 Gümüş</div>
          <div class="rule-desc">1 Altını bozdurarak çarşı harçlığı 1.000 Gümüş al.</div>
        </div>
        <div class="jeweler-rule-card" data-rule="GOLD_TO_BAR">
          <div class="rule-header">👑 1.000 Altın ➔ 1 Külçe (Gold Bar)</div>
          <div class="rule-desc">1.000 Altını eritip damgalı ağır Külçe Altın dök.</div>
        </div>
        <div class="jeweler-rule-card" data-rule="BAR_TO_GOLD">
          <div class="rule-header">🔨 1 Külçe ➔ 1.000 Altın</div>
          <div class="rule-desc">Külçe Altını parçalayıp 1.000 adet Altın sikke yap.</div>
        </div>
      </div>

      <div class="jeweler-action-row">
        <div class="jeweler-input-box">
          <input type="number" id="jew-count-input" min="1" max="1000000" value="1" />
        </div>
        <div class="jeweler-quick-btns">
          <button class="btn-quick" data-add="1">x1</button>
          <button class="btn-quick" data-add="5">x5</button>
          <button class="btn-quick" data-add="10">x10</button>
          <button class="btn-quick" data-add="max">MAX</button>
        </div>
      </div>

      <button class="btn-jeweler-submit" id="jew-submit-btn">⚡ ERİT / DÖNÜŞTÜR</button>
      <div id="jeweler-status-msg">Dönüştürmek istediğiniz işlemi ve adedi seçin.</div>
    `;
    document.body.appendChild(this.modal);

    this.silverValEl = this.modal.querySelector("#jew-silver-val") as HTMLSpanElement;
    this.goldValEl = this.modal.querySelector("#jew-gold-val") as HTMLSpanElement;
    this.barValEl = this.modal.querySelector("#jew-bar-val") as HTMLSpanElement;
    this.countInput = this.modal.querySelector("#jew-count-input") as HTMLInputElement;
    this.statusMsgEl = this.modal.querySelector("#jeweler-status-msg") as HTMLDivElement;

    this.modal.querySelector("#jeweler-close-btn")?.addEventListener("click", () => this.toggle(false));

    this.ruleCards = this.modal.querySelectorAll(".jeweler-rule-card");
    this.ruleCards.forEach((card) => {
      card.addEventListener("click", () => {
        this.ruleCards.forEach((c) => c.classList.remove("active"));
        card.classList.add("active");
        this.selectedRule = card.getAttribute("data-rule") as ConversionRule;
      });
    });

    this.modal.querySelectorAll(".btn-quick").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.getAttribute("data-add");
        if (val === "max") {
          this.calculateMax();
        } else {
          this.countInput.value = val || "1";
        }
      });
    });

    this.modal.querySelector("#jew-submit-btn")?.addEventListener("click", () => {
      const count = parseInt(this.countInput.value, 10);
      if (!count || count <= 0) {
        this.showMessage("Lütfen geçerli bir adet girin.", false);
        return;
      }
      this.callbacks.onConvert?.(this.selectedRule, count);
    });

    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key.toLowerCase() === "k" && !e.repeat) {
        this.toggle();
      }
    });
  }

  private calculateMax(): void {
    let max = 1;
    if (this.selectedRule === "SILVER_TO_GOLD") {
      max = Math.max(1, Math.floor(this.currentSilver / 1000));
    } else if (this.selectedRule === "GOLD_TO_SILVER") {
      max = Math.max(1, this.currentGold);
    } else if (this.selectedRule === "GOLD_TO_BAR") {
      max = Math.max(1, Math.floor(this.currentGold / 1000));
    } else if (this.selectedRule === "BAR_TO_GOLD") {
      max = Math.max(1, this.currentGoldBar);
    }
    this.countInput.value = String(max);
  }

  public setWallet(silver: number, gold: number, goldBar: number): void {
    this.currentSilver = silver;
    this.currentGold = gold;
    this.currentGoldBar = goldBar;

    this.silverValEl.textContent = silver.toLocaleString("tr-TR");
    this.goldValEl.textContent = gold.toLocaleString("tr-TR");
    this.barValEl.textContent = goldBar.toLocaleString("tr-TR");
  }

  public showMessage(msg: string, success: boolean): void {
    this.statusMsgEl.textContent = msg;
    this.statusMsgEl.style.color = success ? "#4ade80" : "#f87171";
  }

  public toggle(force?: boolean): void {
    const next = force ?? !this.modal.classList.contains("open");
    this.modal.classList.toggle("open", next);
  }
}
