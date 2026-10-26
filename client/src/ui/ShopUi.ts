import type { InventoryEntry, ShopItemView } from "@trwebko/shared";

/**
 * TRWEBKO - Moradon Sundries / NPC Dükkân Arayüzü (B Tuşu)
 * Zero Client Trust: Fiyatlar, envanter, stok ve bakiye sunucu otoritesindedir.
 * İstemci yalnızca satın alma/satma niyeti paketi iletir.
 */

export interface ShopUiCallbacks {
  onOpen?: () => void;
  onBuy?: (npcId: string, itemNum: number, qty: number) => void;
  onSell?: (npcId: string, itemNum: number, qty: number) => void;
}

const SHOP_STYLE = `
#ko-shop-modal {
  position: absolute;
  top: 60px;
  left: 50%;
  transform: translateX(-50%);
  width: 520px;
  max-height: 82vh;
  display: none;
  flex-direction: column;
  background: linear-gradient(180deg, #1b1610 0%, #0d0a07 100%);
  border: 3px solid #d4af37;
  border-radius: 8px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.95), inset 0 0 20px rgba(212, 175, 55, 0.15);
  color: #f3e5ab;
  z-index: 100;
  font-family: 'Rajdhani', 'Segoe UI', sans-serif;
  overflow: hidden;
  user-select: none;
}
#ko-shop-modal.open { display: flex; }

.shop-banner {
  width: 100%;
  height: 90px;
  background: url('/assets/ui_sundries_banner.png') center/cover no-repeat #2a1f14;
  position: relative;
  border-bottom: 2px solid #b8860b;
}

.shop-banner-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 60%, rgba(0,0,0,0.8) 100%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
}

.shop-title-box h3 {
  font-size: 19px;
  font-weight: 700;
  color: #ffd700;
  text-shadow: 0 2px 6px rgba(0,0,0,0.9);
  margin: 0;
}
.shop-title-box small {
  font-size: 12px;
  color: #e2c07b;
  font-weight: 600;
}

.shop-close-btn {
  background: rgba(184, 134, 11, 0.2);
  border: 1px solid #d4af37;
  color: #ffd700;
  font-size: 16px;
  font-weight: bold;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  cursor: pointer;
  transition: all .2s;
  display: flex;
  align-items: center;
  justify-content: center;
}
.shop-close-btn:hover {
  background: #dc2626;
  border-color: #ef4444;
  color: #fff;
}

.shop-top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #140f0a;
  padding: 8px 16px;
  border-bottom: 1px solid #4a3819;
}

.shop-gold-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
  color: #ffd700;
  background: rgba(0,0,0,0.5);
  padding: 4px 12px;
  border-radius: 4px;
  border: 1px solid #8c6f3e;
}

.shop-qty-selector {
  display: flex;
  align-items: center;
  gap: 6px;
}
.shop-qty-lbl {
  font-size: 12px;
  color: #c4b58c;
  font-weight: 600;
}
.shop-qty-btn {
  background: #2b2216;
  border: 1px solid #8c6f3e;
  color: #ffd97d;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 3px;
  cursor: pointer;
  transition: all .15s;
}
.shop-qty-btn:hover, .shop-qty-btn.active {
  background: #b8860b;
  color: #000;
  border-color: #ffd700;
}

.shop-tabs {
  display: flex;
  background: #100c08;
  border-bottom: 1px solid #4a3819;
}
.shop-tab {
  flex: 1;
  text-align: center;
  padding: 8px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  color: #a8946e;
  border-bottom: 2px solid transparent;
  transition: all .2s;
}
.shop-tab.active {
  color: #ffd700;
  background: rgba(212, 175, 55, 0.08);
  border-bottom: 2px solid #ffd700;
}

.shop-content-scroll {
  flex: 1;
  overflow-y: auto;
  max-height: 48vh;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.shop-content-scroll::-webkit-scrollbar { width: 6px; }
.shop-content-scroll::-webkit-scrollbar-thumb { background: #6b532b; border-radius: 3px; }

.shop-item-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: rgba(30, 23, 15, 0.65);
  border: 1px solid #3d2f19;
  border-radius: 4px;
  padding: 6px 10px;
  transition: all .15s;
}
.shop-item-card:hover {
  background: rgba(50, 38, 22, 0.85);
  border-color: #b8860b;
}

.shop-item-info {
  display: flex;
  align-items: center;
  gap: 12px;
}
.shop-item-icon {
  width: 38px;
  height: 38px;
  background: #000;
  border: 1px solid #8c6f3e;
  border-radius: 4px;
  object-fit: cover;
  transition: all 0.2s;
}

@keyframes ko-shop-poison {
  0% { border-color: #10b981; box-shadow: 0 0 6px #059669; }
  50% { border-color: #34d399; box-shadow: 0 0 14px #10b981; }
  100% { border-color: #10b981; box-shadow: 0 0 6px #059669; }
}

@keyframes ko-shop-flame {
  0% { border-color: #ef4444; box-shadow: 0 0 8px #dc2626; }
  50% { border-color: #f97316; box-shadow: 0 0 16px #ef4444; }
  100% { border-color: #ef4444; box-shadow: 0 0 8px #dc2626; }
}

@keyframes ko-shop-rebirth {
  0% { border-color: #ec4899; box-shadow: 0 0 10px #d946ef, 0 0 18px #8b5cf6; }
  50% { border-color: #a855f7; box-shadow: 0 0 18px #ec4899, 0 0 24px #06b6d4; }
  100% { border-color: #ec4899; box-shadow: 0 0 10px #d946ef, 0 0 18px #8b5cf6; }
}

/* +7 / Zehir */
.shop-item-icon.grade-7, .shop-item-icon.glow-POISON {
  animation: ko-shop-poison 1.6s infinite ease-in-out;
}
/* +8 / Alev */
.shop-item-icon.grade-8, .shop-item-icon.glow-FLAME {
  animation: ko-shop-flame 1.2s infinite ease-in-out;
}
/* +9 / Rebirth */
.shop-item-icon.grade-9, .shop-item-icon.glow-REBIRTH {
  animation: ko-shop-rebirth 2s infinite linear;
}

.shop-item-name.grade-7 { color: #34d399; text-shadow: 0 0 6px rgba(52,211,153,0.6); }
.shop-item-name.grade-8 { color: #fb923c; text-shadow: 0 0 6px rgba(251,146,60,0.6); }
.shop-item-name.grade-9 { color: #f472b6; text-shadow: 0 0 8px rgba(244,114,182,0.8); }

.shop-item-texts {
  display: flex;
  flex-direction: column;
}
.shop-item-name {
  font-size: 14px;
  font-weight: 700;
  color: #fff8dc;
}
.shop-item-stats {
  font-size: 11px;
  color: #6ee7b7;
}

.shop-item-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
.shop-item-price {
  font-size: 14px;
  font-weight: 700;
  color: #ffd700;
  white-space: nowrap;
}

.shop-action-btn {
  background: linear-gradient(180deg, #d4af37 0%, #996515 100%);
  border: 1px solid #ffd700;
  color: #1a0f00;
  font-weight: 700;
  font-size: 12px;
  padding: 6px 14px;
  border-radius: 4px;
  cursor: pointer;
  transition: all .2s;
  box-shadow: 0 2px 6px rgba(0,0,0,0.5);
}
.shop-action-btn:hover {
  filter: brightness(1.2);
  transform: translateY(-1px);
}
.shop-action-btn.sell {
  background: linear-gradient(180deg, #ea580c 0%, #9a3412 100%);
  border-color: #fb923c;
  color: #fff;
}

.shop-feedback-bar {
  padding: 6px 16px;
  background: #0d0a07;
  border-top: 1px solid #4a3819;
  font-size: 12px;
  min-height: 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.shop-feedback-text {
  font-weight: 600;
}
`;

function getItemIcon(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("shard")) return "/assets/gen/items/item_shard_dagger.png";
  if (n.includes("mirage") || n.includes("dagger") || n.includes("cleaver")) {
    return "/assets/gen/items/item_mirage_dagger.png";
  }
  if (n.includes("raptor") || n.includes("glave") || n.includes("spear")) {
    return "/assets/gen/items/item_raptor_spear.png";
  }
  if (n.includes("bow") || n.includes("crossbow") || n.includes("ok")) {
    return "/assets/gen/items/item_iron_bow.png";
  }
  if (n.includes("elixir") || n.includes("staff") || n.includes("wizard")) {
    return "/assets/gen/items/item_elixir_staff.png";
  }
  if (n.includes("impact") || n.includes("mace") || n.includes("club")) {
    return "/assets/gen/items/item_iron_impact.png";
  }
  if (n.includes("scorpion")) return "/assets/gen/items/item_scorpion_shield.png";
  if (n.includes("shield") || n.includes("kalkan")) return "/assets/gen/items/item_chitin_shield.png";
  if (n.includes("pauldron") || n.includes("breastplate") || n.includes("göğüslük")) {
    return "/assets/gen/items/item_shell_pauldron.png";
  }
  if (n.includes("pad") || n.includes("legging") || n.includes("donluk")) return "/assets/gen/items/item_shell_pads.png";
  if (n.includes("helmet") || n.includes("cap") || n.includes("kask")) return "/assets/gen/items/item_shell_helmet.png";
  if (n.includes("boot") || n.includes("çizme")) return "/assets/gen/items/item_shell_boots.png";
  if (n.includes("gauntlet") || n.includes("glove") || n.includes("eldiven")) {
    return "/assets/gen/items/item_shell_gauntlets.png";
  }
  if (n.includes("robe")) return "/assets/gen/items/item_crimson_robe.png";
  if (n.includes("scroll") || n.includes("bus") || n.includes("parşömen")) return "/assets/gen/items/item_bus_scroll.png";
  if (n.includes("trina")) return "/assets/gen/items/item_trina_piece.png";
  if (n.includes("ring") || n.includes("yüzük")) return "/assets/gen/items/item_ring_of_life.png";
  if (n.includes("neck") || n.includes("belt") || n.includes("kolye") || n.includes("kemer")) return "/assets/gen/items/item_iron_necklace.png";
  if (n.includes("hp") || n.includes("water") || n.includes("can")) return "/assets/gen/items/item_hp_potion.png";
  if (n.includes("mp") || n.includes("potion") || n.includes("mana")) return "/assets/gen/items/item_mp_potion.png";
  return "/assets/gen/items/item_raptor_spear.png";
}

export class ShopUi {
  private modal: HTMLDivElement;
  private bannerTitle: HTMLElement;
  private goldEl: HTMLElement;
  private listContainer: HTMLElement;
  private msgEl: HTMLElement;
  private npcId = "";
  private shopName = "Moradon Sundries";
  private sellRate = 20;
  private stock: ShopItemView[] = [];
  private inv: InventoryEntry[] = [];
  private gold = 0;
  private activeTab: "BUY" | "SELL" = "BUY";
  private selectedQty = 1;

  constructor(private readonly cb: ShopUiCallbacks = {}) {
    const style = document.createElement("style");
    style.textContent = SHOP_STYLE;
    document.head.appendChild(style);

    this.modal = document.createElement("div");
    this.modal.id = "ko-shop-modal";
    this.modal.innerHTML = `
      <div class="shop-banner">
        <div class="shop-banner-overlay">
          <div class="shop-title-box">
            <h3 id="shop-title">🛒 MORADON SUNDRIES</h3>
            <small>Tüccar Eşya & Sarf Malzemesi Alım-Satım</small>
          </div>
          <button class="shop-close-btn" id="shop-btn-close">✕</button>
        </div>
      </div>

      <div class="shop-top-bar">
        <div class="shop-gold-badge">
          <span>💰</span>
          <span id="shop-gold">Noah: 0</span>
        </div>
        <div class="shop-qty-selector">
          <span class="shop-qty-lbl">Miktar:</span>
          <button class="shop-qty-btn active" data-qty="1">x1</button>
          <button class="shop-qty-btn" data-qty="10">x10</button>
          <button class="shop-qty-btn" data-qty="50">x50</button>
          <button class="shop-qty-btn" data-qty="200">x200</button>
        </div>
      </div>

      <div class="shop-tabs">
        <div class="shop-tab active" id="tab-buy">🛒 SATIN AL (DÜKKÂN)</div>
        <div class="shop-tab" id="tab-sell">⚖️ EŞYA SAT (%20)</div>
      </div>

      <div class="shop-content-scroll" id="shop-items-list"></div>

      <div class="shop-feedback-bar">
        <span class="shop-feedback-text" id="shop-msg">Almak veya satmak istediğiniz eşyayı seçin.</span>
        <span style="color:#786644; font-size:11px;">Kısayol: [P] veya [ESC]</span>
      </div>
    `;
    document.body.appendChild(this.modal);

    this.bannerTitle = this.modal.querySelector("#shop-title") as HTMLElement;
    this.goldEl = this.modal.querySelector("#shop-gold") as HTMLElement;
    this.listContainer = this.modal.querySelector("#shop-items-list") as HTMLElement;
    this.msgEl = this.modal.querySelector("#shop-msg") as HTMLElement;

    // Kapat butonu
    this.modal.querySelector("#shop-btn-close")?.addEventListener("click", () => this.toggle(false));

    // Miktar seçimi butonları
    this.modal.querySelectorAll(".shop-qty-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        this.modal.querySelectorAll(".shop-qty-btn").forEach((b) => b.classList.remove("active"));
        const target = e.currentTarget as HTMLElement;
        target.classList.add("active");
        this.selectedQty = parseInt(target.getAttribute("data-qty") || "1", 10);
      });
    });

    // Sekmeler
    const tabBuy = this.modal.querySelector("#tab-buy") as HTMLElement;
    const tabSell = this.modal.querySelector("#tab-sell") as HTMLElement;

    tabBuy.addEventListener("click", () => {
      this.activeTab = "BUY";
      tabBuy.classList.add("active");
      tabSell.classList.remove("active");
      this.render();
    });

    tabSell.addEventListener("click", () => {
      this.activeTab = "SELL";
      tabSell.classList.add("active");
      tabBuy.classList.remove("active");
      this.render();
    });

    // Klavye kısayolları
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.repeat) return;
      if (e.key.toLowerCase() === "p") this.toggle();
      else if (e.key === "Escape") this.toggle(false);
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
    this.msgEl.textContent = message;
    this.msgEl.style.color = success ? "#4ade80" : "#f87171";
  }

  private render(): void {
    this.bannerTitle.textContent = `🛒 ${this.shopName.toUpperCase()}`;
    this.goldEl.textContent = `Noah: ${this.gold.toLocaleString("tr-TR")}`;
    this.listContainer.innerHTML = "";

    if (this.activeTab === "BUY") {
      if (this.stock.length === 0) {
        this.listContainer.innerHTML = `<div style="text-align:center; padding:20px; color:#888;">Bu tüccarda satılık eşya yok.</div>`;
        return;
      }
      for (const it of this.stock) {
        const isConsumable = it.damage === 0;
        const iconSrc = getItemIcon(it.strName);
        const gradeClass = it.upgradeGrade >= 9 ? "grade-9" : it.upgradeGrade === 8 ? "grade-8" : it.upgradeGrade === 7 ? "grade-7" : "";
        const glowClass = it.glowType ? `glow-${it.glowType}` : "";
        const card = document.createElement("div");
        card.className = "shop-item-card";
        card.innerHTML = `
          <div class="shop-item-info">
            <img class="shop-item-icon ${gradeClass} ${glowClass}" src="${iconSrc}" alt="${it.strName}" onerror="this.src='/assets/icons/icon_r_basic.png'"/>
            <div class="shop-item-texts">
              <span class="shop-item-name ${gradeClass}">${it.strName}${it.upgradeGrade > 0 ? ` (+${it.upgradeGrade})` : ""}</span>
              <span class="shop-item-stats">${isConsumable ? "Sarf Malzemesi / İksir" : `Saldırı Gücü (AP): ${it.damage}`}</span>
            </div>
          </div>
          <div class="shop-item-actions">
            <span class="shop-item-price">${it.price.toLocaleString("tr-TR")} Noah</span>
            <button class="shop-action-btn" data-item="${it.itemNum}">Satın Al</button>
          </div>
        `;
        card.querySelector("button")?.addEventListener("click", () => {
          const qty = isConsumable ? this.selectedQty : 1;
          this.cb.onBuy?.(this.npcId, it.itemNum, qty);
        });
        this.listContainer.appendChild(card);
      }
    } else {
      // Satış Sekmesi
      const sellable = this.inv.filter((i) => !i.equipped);
      if (sellable.length === 0) {
        this.listContainer.innerHTML = `<div style="text-align:center; padding:20px; color:#888;">Çantanızda satılabilecek eşya bulunmuyor.</div>`;
        return;
      }
      for (const it of sellable) {
        const iconSrc = getItemIcon(it.strName);
        const gradeClass = it.upgradeGrade >= 9 ? "grade-9" : it.upgradeGrade === 8 ? "grade-8" : it.upgradeGrade === 7 ? "grade-7" : "";
        const glowClass = it.glowType ? `glow-${it.glowType}` : "";
        const card = document.createElement("div");
        card.className = "shop-item-card";
        card.innerHTML = `
          <div class="shop-item-info">
            <img class="shop-item-icon ${gradeClass} ${glowClass}" src="${iconSrc}" alt="${it.strName}" onerror="this.src='/assets/icons/icon_r_basic.png'"/>
            <div class="shop-item-texts">
              <span class="shop-item-name ${gradeClass}">${it.strName}${it.upgradeGrade > 0 ? ` (+${it.upgradeGrade})` : ""}</span>
              <span class="shop-item-stats">${it.damage > 0 ? `AP: ${it.damage}` : "Kullanılabilir"}</span>
            </div>
          </div>
          <div class="shop-item-actions">
            <button class="shop-action-btn sell" data-item="${it.num}">Sat (%${this.sellRate})</button>
          </div>
        `;
        card.querySelector("button")?.addEventListener("click", () => {
          this.cb.onSell?.(this.npcId, it.num, 1);
        });
        this.listContainer.appendChild(card);
      }
    }
  }
}
