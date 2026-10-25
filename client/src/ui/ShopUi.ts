import type { InventoryEntry, ShopItemView } from "@trwebko/shared";

/**
 * M3 - Tüccar dükkânı (B tuşu). Yalnızca gösterim: liste, fiyatlar ve sonuç sunucudan gelir;
 * Al/Sat düğmeleri sadece niyet paketi gönderir (Zero Client Trust).
 */

export interface ShopUiCallbacks {
  onOpen?: () => void;
  onBuy?: (npcId: string, itemNum: number, qty: number) => void;
  onSell?: (npcId: string, itemNum: number, qty: number) => void;
}

const SHOP_STYLE = `
#ko-shop-modal { position:absolute; top:75px; left:50%; transform:translateX(-50%); width:420px; max-height:70vh; overflow-y:auto;
  background:linear-gradient(180deg,rgba(22,18,14,.96),rgba(10,8,6,.98)); border:2px solid #a88444; border-radius:5px;
  box-shadow:0 8px 28px rgba(0,0,0,.92); padding:12px; color:#e6d8a8; z-index:31; display:none; font-size:12px; }
#ko-shop-modal.open { display:block; }
.shop-head { display:flex; justify-content:space-between; font-weight:700; color:#ffd97d; border-bottom:1px solid #6b532b; padding-bottom:6px; margin-bottom:8px; }
.shop-row { display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 0; border-bottom:1px solid #2b2216; }
.shop-row b { color:#ffd97d; }
.shop-price { color:#f5c542; white-space:nowrap; }
.shop-btn { background:linear-gradient(180deg,#8c6f3e,#523d1c); border:1px solid #c9a35e; color:#fff; font-size:11px; padding:2px 8px; cursor:pointer; border-radius:2px; }
.shop-btn:hover { filter:brightness(1.15); }
.shop-sec { margin:8px 0 4px; color:#ff9d5c; font-weight:700; }
#shop-msg { min-height:15px; margin-top:6px; }
`;

export class ShopUi {
  private modal: HTMLDivElement;
  private body: HTMLDivElement;
  private msg: HTMLDivElement;
  private npcId = "";
  private shopName = "Tüccar";
  private sellRate = 20;
  private stock: ShopItemView[] = [];
  private inv: InventoryEntry[] = [];
  private gold = 0;

  constructor(private readonly cb: ShopUiCallbacks = {}) {
    const style = document.createElement("style");
    style.textContent = SHOP_STYLE;
    document.head.appendChild(style);
    this.modal = document.createElement("div");
    this.modal.id = "ko-shop-modal";
    this.modal.innerHTML = `<div class="shop-head"><span id="shop-title">🛒 Tüccar [B]</span><span id="shop-gold"></span></div>
      <div id="shop-body"></div><div id="shop-msg"></div>`;
    document.body.appendChild(this.modal);
    this.body = this.modal.querySelector("#shop-body") as HTMLDivElement;
    this.msg = this.modal.querySelector("#shop-msg") as HTMLDivElement;
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.repeat) return;
      if (e.key.toLowerCase() === "b") this.toggle();
      else if (e.key === "Escape") this.modal.classList.remove("open");
    });
  }

  public toggle(force?: boolean): void {
    const next = force ?? !this.modal.classList.contains("open");
    this.modal.classList.toggle("open", next);
    if (next) this.cb.onOpen?.();
  }

  public setList(npcId: string, name: string, sellRatePct: number, items: ShopItemView[]): void {
    this.npcId = npcId;
    this.shopName = name;
    this.sellRate = sellRatePct;
    this.stock = items;
    this.modal.classList.add("open");
    this.render();
  }

  public setInventory(items: InventoryEntry[], gold: number): void {
    this.inv = items;
    this.gold = gold;
    this.render();
  }

  public showResult(message: string, success: boolean): void {
    this.msg.textContent = message;
    this.msg.style.color = success ? "#5cff7a" : "#ff5c5c";
  }

  private render(): void {
    (this.modal.querySelector("#shop-title") as HTMLElement).textContent = `🛒 ${this.shopName} [B]`;
    (this.modal.querySelector("#shop-gold") as HTMLElement).textContent = `Noah: ${this.gold.toLocaleString("tr-TR")}`;
    this.body.innerHTML = `<div class="shop-sec">Satın Al</div>`;
    for (const it of this.stock) {
      const consumable = it.damage === 0;
      this.body.appendChild(
        this.row(`<b>${it.strName}</b>${consumable ? "" : ` AP ${it.damage}`}`, `${it.price.toLocaleString("tr-TR")}`, "Al", () =>
          this.cb.onBuy?.(this.npcId, it.itemNum, 1)
        )
      );
    }
    this.body.appendChild(Object.assign(document.createElement("div"), { className: "shop-sec", textContent: `Sat (%${this.sellRate})` }));
    for (const it of this.inv) {
      if (it.equipped) continue;
      this.body.appendChild(
        this.row(`<b>${it.strName}</b> AP ${it.damage}`, "", "Sat", () => this.cb.onSell?.(this.npcId, it.num, 1))
      );
    }
  }

  private row(label: string, price: string, btn: string, onClick: () => void): HTMLDivElement {
    const row = document.createElement("div");
    row.className = "shop-row";
    row.innerHTML = `<span>${label}</span><span class="shop-price">${price}</span>`;
    const b = document.createElement("button");
    b.className = "shop-btn";
    b.textContent = btn;
    b.addEventListener("click", onClick);
    row.appendChild(b);
    return row;
  }
}
