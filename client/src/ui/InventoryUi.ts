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
  background: linear-gradient(180deg, #1a1510 0%, #100c08 100%);
  border: 1px solid #6b532b;
  border-radius: 3px;
  padding: 6px;
  cursor: pointer;
  position: relative;
  display: flex;
  gap: 8px;
  align-items: center;
  transition: border-color 0.15s, transform 0.1s;
}
.inv-slot-ico {
  width: 34px;
  height: 34px;
  border-radius: 3px;
  background: #0d0a07;
  border: 1px solid #594425;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}
.inv-slot-ico img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

@keyframes ko-glow-poison {
  0% { border-color: #10b981; box-shadow: 0 0 6px #059669, inset 0 0 4px #10b981; }
  50% { border-color: #34d399; box-shadow: 0 0 14px #10b981, inset 0 0 8px #34d399; }
  100% { border-color: #10b981; box-shadow: 0 0 6px #059669, inset 0 0 4px #10b981; }
}

@keyframes ko-glow-flame {
  0% { border-color: #ef4444; box-shadow: 0 0 8px #dc2626, inset 0 0 6px #f97316; }
  50% { border-color: #f97316; box-shadow: 0 0 16px #ef4444, inset 0 0 10px #fbbf24; }
  100% { border-color: #ef4444; box-shadow: 0 0 8px #dc2626, inset 0 0 6px #f97316; }
}

@keyframes ko-glow-rebirth {
  0% { border-color: #ec4899; box-shadow: 0 0 10px #d946ef, 0 0 20px #8b5cf6, inset 0 0 8px #f43f5e; }
  50% { border-color: #a855f7; box-shadow: 0 0 18px #ec4899, 0 0 26px #06b6d4, inset 0 0 12px #c084fc; }
  100% { border-color: #ec4899; box-shadow: 0 0 10px #d946ef, 0 0 20px #8b5cf6, inset 0 0 8px #f43f5e; }
}

/* +7 / Zehir */
.inv-slot-ico.glow-POISON, .inv-slot-ico.grade-7 {
  border-color: #10b981;
  animation: ko-glow-poison 1.6s infinite ease-in-out;
}
/* +8 / Alev */
.inv-slot-ico.glow-FLAME, .inv-slot-ico.grade-8 {
  border-color: #ef4444;
  animation: ko-glow-flame 1.2s infinite ease-in-out;
}
/* +9 / Rebirth */
.inv-slot-ico.glow-REBIRTH, .inv-slot-ico.grade-9 {
  border-color: #ec4899;
  animation: ko-glow-rebirth 2s infinite linear;
}
.inv-slot-ico.glow-GLACIER { border-color: #5ce1ff; box-shadow: 0 0 10px rgba(92,225,255,.8); }
.inv-slot-ico.glow-LIGHTNING { border-color: #ffe066; box-shadow: 0 0 10px rgba(255,224,102,.8); }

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
.inv-slot-title.glow-POISON, .inv-slot-title.grade-7 { color: #34d399; text-shadow: 0 0 8px rgba(52,211,153,0.7); }
.inv-slot-title.glow-FLAME, .inv-slot-title.grade-8 { color: #fb923c; text-shadow: 0 0 8px rgba(251,146,60,0.7); }
.inv-slot-title.glow-REBIRTH, .inv-slot-title.grade-9 { color: #f472b6; text-shadow: 0 0 10px rgba(244,114,182,0.85); }
.inv-slot-title.glow-GLACIER { color: #5ce1ff; text-shadow: 0 0 8px rgba(92,225,255,0.7); }
.inv-slot-title.glow-LIGHTNING { color: #fde047; text-shadow: 0 0 8px rgba(253,224,71,0.7); }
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
  private silverEl: HTMLSpanElement;
  private goldEl: HTMLSpanElement;
  private barEl: HTMLSpanElement;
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
        <span title="Gümüş Para (Temel Birim)">⚪ <strong id="inv-silver-val">0</strong> Gümüş</span>
        <span title="Altın Para (1 Altın = 1000 Gümüş)">🟡 <strong id="inv-gold-val">0</strong> Altın</span>
        <span title="Külçe Altın (1 Külçe = 1000 Altın)">🟧 <strong id="inv-bar-val">0</strong> Külçe</span>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:11px; color:#cbd5e1; margin-bottom:8px; padding: 2px 4px; background: rgba(0,0,0,0.3); border-radius: 3px;">
        <span>📜 BUS: <strong id="inv-bus-val" style="color:#f59e0b;">10</strong></span>
        <span>💎 Kuyumcu: <strong style="color:#38bdf8;">[K]</strong> | 🏛️ Kasa: <strong style="color:#c084fc;">[B]</strong></span>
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
    this.silverEl = this.modal.querySelector("#inv-silver-val") as HTMLSpanElement;
    this.goldEl = this.modal.querySelector("#inv-gold-val") as HTMLSpanElement;
    this.barEl = this.modal.querySelector("#inv-bar-val") as HTMLSpanElement;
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

  public setState(
    items: InventoryItemView[],
    gold = 0,
    busCount = 10,
    wallet?: { silver: number; gold: number; goldBar: number }
  ): void {
    this.items = items;
    const silver = wallet ? wallet.silver : gold;
    const g = wallet ? wallet.gold : 0;
    const bar = wallet ? wallet.goldBar : 0;

    this.silverEl.textContent = silver.toLocaleString("tr-TR");
    this.goldEl.textContent = g.toLocaleString("tr-TR");
    this.barEl.textContent = bar.toLocaleString("tr-TR");
    this.busCountEl.textContent = String(busCount);
    // Seçili eşya yükseltilince numarası değişir / yanınca kaybolur: seçimi sunucu listesine göre düzelt
    if (!items.some((i) => i.num === this.selectedItemNum)) {
      this.selectedItemNum = items.length > 0 ? items[0].num : null;
    }
    this.renderGrid();
  }

  public getEquippedItems(): readonly InventoryItemView[] {
    return this.items.filter((i) => i.equipped);
  }

  public showAnvilMessage(msg: string, success: boolean): void {
    this.resultMsgEl.textContent = msg;
    this.resultMsgEl.style.color = success ? "#5cff7a" : "#ff5c5c";
  }

  private iconForItem(strName: string): string {
    const n = strName.toLowerCase();
    if (n.includes("shard")) return "/assets/gen/items/item_shard_dagger.png";
    if (n.includes("mirage") || n.includes("dagger") || n.includes("cleaver")) {
      return "/assets/gen/items/item_mirage_dagger.png";
    }
    if (n.includes("raptor") || n.includes("glave") || n.includes("spear")) {
      return "/assets/gen/items/item_raptor_spear.png";
    }
    if (n.includes("bow") || n.includes("crossbow")) {
      return "/assets/gen/items/item_iron_bow.png";
    }
    if (n.includes("elixir") || n.includes("staff") || n.includes("wizard")) {
      return "/assets/gen/items/item_elixir_staff.png";
    }
    if (n.includes("impact") || n.includes("mace") || n.includes("club")) {
      return "/assets/gen/items/item_iron_impact.png";
    }
    if (n.includes("scorpion")) return "/assets/gen/items/item_scorpion_shield.png";
    if (n.includes("shield")) return "/assets/gen/items/item_chitin_shield.png";
    if (n.includes("pauldron") || n.includes("breastplate")) {
      return "/assets/gen/items/item_shell_pauldron.png";
    }
    if (n.includes("pad") || n.includes("legging")) return "/assets/gen/items/item_shell_pads.png";
    if (n.includes("helmet") || n.includes("cap")) return "/assets/gen/items/item_shell_helmet.png";
    if (n.includes("boot")) return "/assets/gen/items/item_shell_boots.png";
    if (n.includes("gauntlet") || n.includes("glove")) {
      return "/assets/gen/items/item_shell_gauntlets.png";
    }
    if (n.includes("robe")) return "/assets/gen/items/item_crimson_robe.png";
    if (n.includes("scroll") || n.includes("bus")) return "/assets/gen/items/item_bus_scroll.png";
    if (n.includes("trina")) return "/assets/gen/items/item_trina_piece.png";
    if (n.includes("ring")) return "/assets/gen/items/item_ring_of_life.png";
    if (n.includes("neck") || n.includes("belt")) return "/assets/gen/items/item_iron_necklace.png";
    if (n.includes("hp") || n.includes("water")) return "/assets/gen/items/item_hp_potion.png";
    if (n.includes("mp") || n.includes("potion")) return "/assets/gen/items/item_mp_potion.png";
    return "/assets/gen/items/item_raptor_spear.png";
  }

  private renderGrid(): void {
    this.gridEl.innerHTML = "";
    for (const item of this.items) {
      const slot = document.createElement("div");
      slot.className = `inv-slot${item.equipped ? " equipped" : ""}${
        item.num === this.selectedItemNum ? " selected" : ""
      }`;
      const icoUrl = this.iconForItem(item.strName);
      const gradeClass = item.upgradeGrade >= 9 ? "grade-9" : item.upgradeGrade === 8 ? "grade-8" : item.upgradeGrade === 7 ? "grade-7" : "";
      slot.innerHTML = `
        <div class="inv-slot-ico glow-${item.glowType} ${gradeClass}">
          <img src="${icoUrl}" alt="${item.strName}" draggable="false" />
        </div>
        <div style="min-width:0;flex:1;">
          <div class="inv-slot-title glow-${item.glowType} ${gradeClass}">${item.strName}</div>
          <div class="inv-slot-meta">AP: ${item.damage} | +${item.upgradeGrade} ${
        item.equipped ? "• [E]" : ""
      }</div>
        </div>
      `;
      slot.addEventListener("click", () => {
        this.selectedItemNum = item.num;
        this.renderGrid();
      });
      slot.addEventListener("dblclick", () => {
        this.selectedItemNum = item.num;
        this.callbacks.onEquip?.(item.num);
      });
      this.gridEl.appendChild(slot);
    }
  }
}
