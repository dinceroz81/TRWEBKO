/**
 * Moradon Inn Hostess (Banka Kasası) Arayüzü [B]
 * 48 Slot Eşya Kasası ve 3 Kademeli Para Kasalama (Gümüş, Altın, Külçe)
 * Zero Client Trust: İstemci yalnızca istek gönderir; sunucu bakiyeyi ve slotları yönetir.
 */

import { BankAccount, BankSlotItem } from "@trwebko/shared";

export interface BankUiCallbacks {
  onDepositCurrency?: (kind: "silver" | "gold" | "goldBar", count: number) => void;
  onWithdrawCurrency?: (kind: "silver" | "gold" | "goldBar", count: number) => void;
  onWithdrawItem?: (slotIndex: number) => void;
  onDepositItem?: (itemNum: number) => void;
}

const BANK_STYLE = `
#ko-bank-modal {
  position: absolute;
  top: 70px;
  left: 50%;
  transform: translateX(-50%);
  width: 540px;
  background: linear-gradient(180deg, rgba(20, 16, 24, 0.98) 0%, rgba(10, 8, 14, 0.98) 100%);
  border: 2px solid #a855f7;
  border-radius: 8px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.96), 0 0 24px rgba(168, 85, 247, 0.3);
  padding: 16px;
  color: #f3e8ff;
  z-index: 35;
  display: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
#ko-bank-modal.open {
  display: block;
}
.bank-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 2px solid #7e22ce;
  padding-bottom: 8px;
  margin-bottom: 12px;
}
.bank-title {
  font-weight: 800;
  font-size: 15px;
  color: #c084fc;
  display: flex;
  align-items: center;
  gap: 8px;
  text-shadow: 0 2px 4px rgba(0,0,0,0.8);
}
.bank-close-btn {
  background: #7f1d1d;
  border: 1px solid #ef4444;
  color: #fff;
  font-size: 13px;
  font-weight: bold;
  padding: 2px 8px;
  cursor: pointer;
  border-radius: 4px;
}
.bank-close-btn:hover {
  background: #b91c1c;
}
.bank-balances-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 14px;
}
.balance-card {
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid #581c87;
  border-radius: 6px;
  padding: 8px 12px;
}
.balance-card-title {
  font-size: 11px;
  color: #d8b4fe;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 6px;
  font-weight: 700;
}
.balance-lines {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
}
.balance-line {
  display: flex;
  justify-content: space-between;
}
.bank-currency-ops {
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid #3b0764;
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 14px;
}
.bank-ops-title {
  font-size: 12px;
  font-weight: 700;
  color: #e9d5ff;
  margin-bottom: 8px;
}
.bank-ops-controls {
  display: flex;
  gap: 8px;
  align-items: center;
}
.bank-select {
  background: #181224;
  border: 1px solid #7e22ce;
  color: #f3e8ff;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 12px;
}
.bank-input {
  flex: 1;
  background: #0d0814;
  border: 1px solid #7e22ce;
  color: #fff;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: bold;
}
.btn-bank-act {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 4px;
  cursor: pointer;
  border: 1px solid;
  transition: all 0.15s;
}
.btn-deposit {
  background: linear-gradient(180deg, #15803d 0%, #166534 100%);
  border-color: #22c55e;
  color: #fff;
}
.btn-deposit:hover { filter: brightness(1.2); }
.btn-withdraw {
  background: linear-gradient(180deg, #c2410c 0%, #9a3412 100%);
  border-color: #f97316;
  color: #fff;
}
.btn-withdraw:hover { filter: brightness(1.2); }

.bank-slots-header {
  font-size: 12px;
  font-weight: 700;
  color: #c084fc;
  margin-bottom: 6px;
  display: flex;
  justify-content: space-between;
}
.bank-slots-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
  padding: 4px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid #4a044e;
  border-radius: 6px;
}
.bank-slot {
  aspect-ratio: 1;
  background: #120d1c;
  border: 1px solid #581c87;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  cursor: pointer;
  position: relative;
  transition: all 0.12s;
  user-select: none;
}
.bank-slot:hover {
  border-color: #c084fc;
  background: #241638;
}
.bank-slot.has-item {
  border-color: #a855f7;
  box-shadow: inset 0 0 8px rgba(168, 85, 247, 0.3);
}
.bank-slot-icon {
  font-size: 18px;
}
.bank-slot-badge {
  position: absolute;
  bottom: 2px;
  right: 2px;
  background: rgba(0,0,0,0.8);
  color: #fde047;
  font-size: 9px;
  padding: 1px 3px;
  border-radius: 2px;
}
#bank-status-msg {
  margin-top: 10px;
  font-size: 12px;
  min-height: 16px;
  text-align: center;
  font-weight: 600;
}
`;

export class BankUi {
  private modal: HTMLDivElement;
  private wSilverEl: HTMLSpanElement;
  private wGoldEl: HTMLSpanElement;
  private wBarEl: HTMLSpanElement;

  private bSilverEl: HTMLSpanElement;
  private bGoldEl: HTMLSpanElement;
  private bBarEl: HTMLSpanElement;

  private currencySelect: HTMLSelectElement;
  private amountInput: HTMLInputElement;
  private slotsGrid: HTMLDivElement;
  private statusMsgEl: HTMLDivElement;

  private currentBank: BankAccount | null = null;
  private currentWallet = { silver: 0, gold: 0, goldBar: 0 };

  constructor(private readonly callbacks: BankUiCallbacks = {}) {
    const style = document.createElement("style");
    style.textContent = BANK_STYLE;
    document.head.appendChild(style);

    this.modal = document.createElement("div");
    this.modal.id = "ko-bank-modal";
    this.modal.innerHTML = `
      <div class="bank-header">
        <span class="bank-title">🏛️ MORADON INN HOSTESS (Banka Kasası) [B]</span>
        <button class="bank-close-btn" id="bank-close-btn">✕</button>
      </div>

      <div class="bank-balances-row">
        <div class="balance-card">
          <div class="balance-card-title">🎒 Cüzdanındaki Para</div>
          <div class="balance-lines">
            <div class="balance-line"><span>⚪ Gümüş:</span><strong id="bw-silver" style="color:#e2e8f0;">0</strong></div>
            <div class="balance-line"><span>🟡 Altın:</span><strong id="bw-gold" style="color:#facc15;">0</strong></div>
            <div class="balance-line"><span>🟧 Külçe:</span><strong id="bw-bar" style="color:#fb923c;">0</strong></div>
          </div>
        </div>

        <div class="balance-card">
          <div class="balance-card-title">🏛️ Banka Kasandaki Para</div>
          <div class="balance-lines">
            <div class="balance-line"><span>⚪ Gümüş:</span><strong id="bb-silver" style="color:#e2e8f0;">0</strong></div>
            <div class="balance-line"><span>🟡 Altın:</span><strong id="bb-gold" style="color:#facc15;">0</strong></div>
            <div class="balance-line"><span>🟧 Külçe:</span><strong id="bb-bar" style="color:#fb923c;">0</strong></div>
          </div>
        </div>
      </div>

      <div class="bank-currency-ops">
        <div class="bank-ops-title">💰 Para Yatırma & Çekme İşlemleri</div>
        <div class="bank-ops-controls">
          <select class="bank-select" id="bank-curr-kind">
            <option value="silver">⚪ Gümüş</option>
            <option value="gold">🟡 Altın</option>
            <option value="goldBar">🟧 Külçe Altın</option>
          </select>
          <input type="number" class="bank-input" id="bank-amount-input" min="1" value="100" />
          <button class="btn-bank-act btn-deposit" id="btn-bank-dep">📥 Yatır</button>
          <button class="btn-bank-act btn-withdraw" id="btn-bank-with">📤 Çek</button>
        </div>
      </div>

      <div class="bank-slots-header">
        <span>📦 48 Slot Kasa Envanteri (Tıklayarak Çantaya Al)</span>
        <span id="bank-slot-counter" style="color:#a855f7;">0 / 48 Dolu</span>
      </div>
      <div class="bank-slots-grid" id="bank-slots-grid"></div>

      <div id="bank-status-msg">Kasaya hoş geldiniz. Yatırmak veya çekmek istediğiniz miktarı girin.</div>
    `;
    document.body.appendChild(this.modal);

    this.wSilverEl = this.modal.querySelector("#bw-silver") as HTMLSpanElement;
    this.wGoldEl = this.modal.querySelector("#bw-gold") as HTMLSpanElement;
    this.wBarEl = this.modal.querySelector("#bw-bar") as HTMLSpanElement;

    this.bSilverEl = this.modal.querySelector("#bb-silver") as HTMLSpanElement;
    this.bGoldEl = this.modal.querySelector("#bb-gold") as HTMLSpanElement;
    this.bBarEl = this.modal.querySelector("#bb-bar") as HTMLSpanElement;

    this.currencySelect = this.modal.querySelector("#bank-curr-kind") as HTMLSelectElement;
    this.amountInput = this.modal.querySelector("#bank-amount-input") as HTMLInputElement;
    this.slotsGrid = this.modal.querySelector("#bank-slots-grid") as HTMLDivElement;
    this.statusMsgEl = this.modal.querySelector("#bank-status-msg") as HTMLDivElement;

    this.modal.querySelector("#bank-close-btn")?.addEventListener("click", () => this.toggle(false));

    this.modal.querySelector("#btn-bank-dep")?.addEventListener("click", () => {
      const kind = this.currencySelect.value as "silver" | "gold" | "goldBar";
      const count = parseInt(this.amountInput.value, 10);
      if (!count || count <= 0) return this.showMessage("Geçersiz miktar.", false);
      this.callbacks.onDepositCurrency?.(kind, count);
    });

    this.modal.querySelector("#btn-bank-with")?.addEventListener("click", () => {
      const kind = this.currencySelect.value as "silver" | "gold" | "goldBar";
      const count = parseInt(this.amountInput.value, 10);
      if (!count || count <= 0) return this.showMessage("Geçersiz miktar.", false);
      this.callbacks.onWithdrawCurrency?.(kind, count);
    });

    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key.toLowerCase() === "b" && !e.repeat) {
        this.toggle();
      }
    });

    this.renderSlots();
  }

  public setWallet(silver: number, gold: number, goldBar: number): void {
    this.currentWallet = { silver, gold, goldBar };
    this.wSilverEl.textContent = silver.toLocaleString("tr-TR");
    this.wGoldEl.textContent = gold.toLocaleString("tr-TR");
    this.wBarEl.textContent = goldBar.toLocaleString("tr-TR");
  }

  public setBankState(bank: BankAccount): void {
    this.currentBank = bank;
    this.bSilverEl.textContent = bank.bankSilver.toLocaleString("tr-TR");
    this.bGoldEl.textContent = bank.bankGold.toLocaleString("tr-TR");
    this.bBarEl.textContent = bank.bankGoldBar.toLocaleString("tr-TR");
    this.renderSlots();
  }

  public showMessage(msg: string, success: boolean): void {
    this.statusMsgEl.textContent = msg;
    this.statusMsgEl.style.color = success ? "#4ade80" : "#f87171";
  }

  public toggle(force?: boolean): void {
    const next = force ?? !this.modal.classList.contains("open");
    this.modal.classList.toggle("open", next);
  }

  private renderSlots(): void {
    const slots: Array<BankSlotItem | null> = this.currentBank?.bankSlots || new Array(48).fill(null);
    this.slotsGrid.innerHTML = "";

    let filledCount = 0;
    slots.forEach((item, index) => {
      const slotEl = document.createElement("div");
      slotEl.className = `bank-slot ${item ? "has-item" : ""}`;
      slotEl.title = item ? `Eşya #${item.itemId} (Adet: ${item.count}) - Çantaya almak için tıkla` : `Boş Slot #${index + 1}`;

      if (item) {
        filledCount++;
        slotEl.innerHTML = `
          <span class="bank-slot-icon">⚔️</span>
          <span class="bank-slot-badge">x${item.count}</span>
        `;
        slotEl.addEventListener("click", () => {
          this.callbacks.onWithdrawItem?.(index);
        });
      }

      this.slotsGrid.appendChild(slotEl);
    });

    const counterEl = this.modal.querySelector("#bank-slot-counter");
    if (counterEl) counterEl.textContent = `${filledCount} / 48 Dolu`;
  }
}
