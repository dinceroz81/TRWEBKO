import { CharacterClass, Nation, PlayerPublicState, getWorldZone } from "@trwebko/shared";

/**
 * Klasik Knight Online Karakter Durum Penceresi ([U]) & Moradon Görev Günlüğü ([Q]).
 * Google AI konsept portrelerini (`/assets/gen/concepts/chr_*.png`) ve `ui_window_frame.png` / `ui_button_gold.png`
 * dokularını kullanır. Tüm veri sunucu durumundan (`PlayerPublicState`) okunur.
 */

export interface QuestEntry {
  id: number;
  title: string;
  npc: string;
  zone: string;
  objective: string;
  reward: string;
  prompt: string;
}

const MORADON_QUESTS: readonly QuestEntry[] = [
  {
    id: 101,
    title: "1. Moradon Solucan Temizliği (Worm)",
    npc: "Kaptan Kunabarl",
    zone: "Moradon Çayırları",
    objective: "Moradon kapıları dışındaki 5 Giant Worm yaratığını alt et.",
    reward: "15,000 EXP • 250,000 Noah • 1x BUS",
    prompt: "Kaptan Kunabarl, Moradon çayırlarındaki Worm görevi hakkında bilgi verir misin?",
  },
  {
    id: 102,
    title: "2. Kecoon Akıncıları ve Kalkan",
    npc: "Kaptan Kunabarl",
    zone: "Moradon Çayırları",
    objective: "Doğu ve Kuzey çayırlarındaki Kecoon savaşçılarını durdur.",
    reward: "35,000 EXP • 500,000 Noah • Chitin Shell Parçası",
    prompt: "Kecoon akıncıları nereden saldırıyor ve ödülüm nedir?",
  },
  {
    id: 103,
    title: "3. Kurt Tepeleri Lycan Avı",
    npc: "Avcı Rehberi",
    zone: "Kurt Tepeleri",
    objective: "Kurt Tepeleri (r > 78m) bölgesindeki Lycan ve Dire Wolf sürülerini avla.",
    reward: "75,000 EXP • 1,500,000 Noah • 2x Blessed Upgrade Scroll",
    prompt: "Kurt Tepeleri'ndeki Lycan ve Dire Wolf yaratıklarını nasıl alt edebilirim?",
  },
  {
    id: 104,
    title: "4. Magic Anvil +8/+9 Ustası",
    npc: "Demirci Heppa",
    zone: "Moradon Meydanı (0, -16)",
    objective: "Envanterini [I] açıp BUS ve Trina ile bir silahı +8 veya +9 seviyesine yükselt.",
    reward: "Rebirth Alev Parlaması • +200 AP Bonus",
    prompt: "Demirci Heppa, Raptor ve Shard silahlarını +8 ve +9 yapmanın sırrı nedir?",
  },
];

const CHAR_QUEST_STYLE = `
#ko-char-quest-modal {
  position: absolute;
  top: 75px;
  left: 300px;
  width: 360px;
  background:
    linear-gradient(180deg, rgba(20, 16, 12, 0.95) 0%, rgba(10, 8, 6, 0.98) 100%),
    url("/assets/gen/ui/ui_window_frame.png") center/cover no-repeat;
  border: 2px solid #b89146;
  border-radius: 5px;
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.92), inset 0 0 14px rgba(184, 145, 70, 0.25);
  padding: 12px;
  color: #e6d8a8;
  z-index: 29;
  display: none;
}
#ko-char-quest-modal.open {
  display: block;
}
.cq-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #6b532b;
  padding-bottom: 6px;
  margin-bottom: 8px;
}
.cq-tabs {
  display: flex;
  gap: 6px;
}
.cq-tab-btn {
  background: linear-gradient(180deg, #2b2116 0%, #17110b 100%);
  border: 1px solid #7a5f32;
  color: #c7b68b;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 10px;
  cursor: pointer;
  border-radius: 3px;
}
.cq-tab-btn.active {
  background:
    linear-gradient(180deg, rgba(156, 118, 52, 0.88) 0%, rgba(89, 64, 24, 0.92) 100%),
    url("/assets/gen/ui/ui_button_gold.png") center/cover no-repeat;
  border-color: #ffd97d;
  color: #fff6d6;
}
.cq-close-btn {
  background: #4a1c1c;
  border: 1px solid #b54545;
  color: #fff;
  font-size: 11px;
  padding: 2px 7px;
  cursor: pointer;
  border-radius: 2px;
}
.cq-hero {
  display: flex;
  gap: 10px;
  align-items: center;
  background: rgba(12, 9, 6, 0.78);
  border: 1px solid #5c4624;
  border-radius: 4px;
  padding: 8px;
  margin-bottom: 10px;
}
.cq-portrait {
  width: 64px;
  height: 64px;
  border-radius: 4px;
  border: 2px solid #c9a35e;
  object-fit: cover;
  background: #0d0a07;
  flex-shrink: 0;
}
.cq-stats-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  margin-bottom: 8px;
}
.cq-stat-box {
  background: rgba(16, 12, 9, 0.85);
  border: 1px solid #4f3d20;
  border-radius: 3px;
  padding: 5px 8px;
  display: flex;
  justify-content: space-between;
  font-size: 11px;
}
.cq-stat-box strong {
  color: #ffd97d;
}
.cq-quest-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 250px;
  overflow-y: auto;
}
.cq-quest-card {
  background: rgba(16, 12, 9, 0.88);
  border: 1px solid #634c27;
  border-radius: 4px;
  padding: 7px 9px;
}
.cq-quest-title {
  font-size: 12px;
  font-weight: 700;
  color: #ffd97d;
  margin-bottom: 3px;
}
.cq-quest-meta {
  font-size: 10px;
  color: #9ec47c;
  margin-bottom: 4px;
}
.cq-quest-obj {
  font-size: 11px;
  color: #d9ccb0;
  margin-bottom: 5px;
}
.cq-quest-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.cq-quest-rew {
  font-size: 10px;
  color: #f5c542;
}
.cq-ask-btn {
  background: linear-gradient(180deg, #8c6f3e 0%, #523d1c 100%);
  border: 1px solid #d4af63;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 2px;
  cursor: pointer;
}
.cq-ask-btn:hover {
  filter: brightness(1.15);
}
#ko-quick-menu {
  position: absolute;
  bottom: 18px;
  right: 16px;
  display: flex;
  gap: 6px;
  z-index: 20;
}
.ko-quick-btn {
  background:
    linear-gradient(180deg, rgba(44, 33, 18, 0.92) 0%, rgba(22, 16, 9, 0.96) 100%);
  border: 1px solid #b89146;
  color: #ffd97d;
  font-size: 11px;
  font-weight: 700;
  padding: 6px 10px;
  border-radius: 3px;
  cursor: pointer;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.8);
}
.ko-quick-btn:hover {
  border-color: #ffe89e;
  color: #fff;
}
`;

export class CharacterQuestUi {
  private modal: HTMLDivElement;
  private tabCharBtn: HTMLButtonElement;
  private tabQuestBtn: HTMLButtonElement;
  private charPane: HTMLDivElement;
  private questPane: HTMLDivElement;
  private activeTab: "CHAR" | "QUEST" = "CHAR";
  private latestSelf: PlayerPublicState | null = null;

  constructor(
    private readonly callbacks: {
      onAskNpc?: (npcName: string, prompt: string) => void;
      onToggleInventory?: () => void;
    } = {}
  ) {
    const style = document.createElement("style");
    style.textContent = CHAR_QUEST_STYLE;
    document.head.appendChild(style);

    this.modal = document.createElement("div");
    this.modal.id = "ko-char-quest-modal";
    this.modal.innerHTML = `
      <div class="cq-header">
        <div class="cq-tabs">
          <button class="cq-tab-btn active" id="cq-tab-char">🛡️ KARAKTER [U]</button>
          <button class="cq-tab-btn" id="cq-tab-quest">📜 GÖREVLER [Q]</button>
        </div>
        <button class="cq-close-btn" id="cq-close-btn">X</button>
      </div>
      <div id="cq-pane-char"></div>
      <div id="cq-pane-quest" style="display:none;"></div>
    `;
    document.body.appendChild(this.modal);

    this.tabCharBtn = this.modal.querySelector("#cq-tab-char") as HTMLButtonElement;
    this.tabQuestBtn = this.modal.querySelector("#cq-tab-quest") as HTMLButtonElement;
    this.charPane = this.modal.querySelector("#cq-pane-char") as HTMLDivElement;
    this.questPane = this.modal.querySelector("#cq-pane-quest") as HTMLDivElement;

    this.tabCharBtn.addEventListener("click", () => this.openTab("CHAR"));
    this.tabQuestBtn.addEventListener("click", () => this.openTab("QUEST"));
    this.modal.querySelector("#cq-close-btn")?.addEventListener("click", () => this.close());

    // Sağ-alt hızlı erişim düğmeleri (Karakter [U], Görevler [Q], Envanter [I])
    const quickMenu = document.createElement("div");
    quickMenu.id = "ko-quick-menu";
    quickMenu.innerHTML = `
      <button class="ko-quick-btn" id="qbtn-char" title="Karakter Durumu (U)">🛡️ Karakter [U]</button>
      <button class="ko-quick-btn" id="qbtn-quest" title="Moradon Görevleri (Q)">📜 Görevler [Q]</button>
      <button class="ko-quick-btn" id="qbtn-inv" title="Envanter & Magic Anvil (I)">🎒 Envanter [I]</button>
    `;
    document.body.appendChild(quickMenu);

    quickMenu.querySelector("#qbtn-char")?.addEventListener("click", () => this.toggleTab("CHAR"));
    quickMenu.querySelector("#qbtn-quest")?.addEventListener("click", () => this.toggleTab("QUEST"));
    quickMenu.querySelector("#qbtn-inv")?.addEventListener("click", () => {
      this.callbacks.onToggleInventory?.();
    });

    this.renderQuests();

    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if (k === "u" && !e.repeat) {
        this.toggleTab("CHAR");
      } else if (k === "q" && !e.repeat) {
        this.toggleTab("QUEST");
      }
    });
  }

  public toggleTab(tab: "CHAR" | "QUEST"): void {
    if (this.modal.classList.contains("open") && this.activeTab === tab) {
      this.close();
      return;
    }
    this.openTab(tab);
  }

  public openTab(tab: "CHAR" | "QUEST"): void {
    this.activeTab = tab;
    this.modal.classList.add("open");
    this.tabCharBtn.classList.toggle("active", tab === "CHAR");
    this.tabQuestBtn.classList.toggle("active", tab === "QUEST");
    this.charPane.style.display = tab === "CHAR" ? "block" : "none";
    this.questPane.style.display = tab === "QUEST" ? "block" : "none";
    if (tab === "CHAR" && this.latestSelf) {
      this.renderChar(this.latestSelf);
    }
  }

  public close(): void {
    this.modal.classList.remove("open");
  }

  public updateSelf(self: PlayerPublicState): void {
    this.latestSelf = self;
    if (this.modal.classList.contains("open") && this.activeTab === "CHAR") {
      this.renderChar(self);
    }
  }

  private renderChar(self: PlayerPublicState): void {
    const isRogue = self.charClass === CharacterClass.ROGUE;
    const portrait = isRogue
      ? "/assets/gen/concepts/chr_rogue.png"
      : "/assets/gen/concepts/chr_warrior.png";
    const classTitle = isRogue ? "Shadow Vain (Assassin)" : "Arch Tuarek (Blade Master)";
    const nationTitle = self.nation === Nation.KARUS ? "Karus (Luferson)" : "El Morad (Elmorad Castle)";
    const grade = self.weaponGrade ?? 1;
    const glow = self.weaponGlow ?? "NONE";
    const baseAp = isRogue ? 215 : 245;
    const totalAp = baseAp + grade * 22;
    const totalAc = (isRogue ? 310 : 420) + grade * 12;
    const zone = getWorldZone(self.position.x, self.position.z);

    this.charPane.innerHTML = `
      <div class="cq-hero">
        <img class="cq-portrait" src="${portrait}" alt="${classTitle}" />
        <div>
          <div style="font-size:14px;font-weight:700;color:#ffd97d;">${self.name}</div>
          <div style="font-size:11px;color:#d6b87c;">${classTitle}</div>
          <div style="font-size:11px;color:#8fd16a;">Ulus: ${nationTitle}</div>
          <div style="font-size:10px;color:#bfb293;">Bölge: ${zone.name} (${Math.round(self.position.x)}, ${Math.round(self.position.z)})</div>
        </div>
      </div>
      <div class="cq-stats-grid">
        <div class="cq-stat-box"><span>Saldırı Gücü (AP)</span><strong>${totalAp}</strong></div>
        <div class="cq-stat-box"><span>Savunma (AC)</span><strong>${totalAc}</strong></div>
        <div class="cq-stat-box"><span>HP</span><strong>${self.hp} / ${self.maxHp}</strong></div>
        <div class="cq-stat-box"><span>MP</span><strong>${self.mp} / ${self.maxMp}</strong></div>
        <div class="cq-stat-box"><span>STR (Güç)</span><strong>${isRogue ? "90 (+15)" : "160 (+35)"}</strong></div>
        <div class="cq-stat-box"><span>DEX (Çeviklik)</span><strong>${isRogue ? "165 (+40)" : "85 (+10)"}</strong></div>
        <div class="cq-stat-box"><span>Silah Seviyesi</span><strong>+${grade} (${glow})</strong></div>
        <div class="cq-stat-box"><span>Element Direnci</span><strong>Flame 45 / Buz 40</strong></div>
      </div>
    `;
  }

  private renderQuests(): void {
    const wrap = document.createElement("div");
    wrap.className = "cq-quest-list";
    for (const q of MORADON_QUESTS) {
      const card = document.createElement("div");
      card.className = "cq-quest-card";
      card.innerHTML = `
        <div class="cq-quest-title">${q.title}</div>
        <div class="cq-quest-meta">NPC: ${q.npc} • Bölge: ${q.zone}</div>
        <div class="cq-quest-obj">${q.objective}</div>
        <div class="cq-quest-foot">
          <span class="cq-quest-rew">🎁 ${q.reward}</span>
          <button class="cq-ask-btn">NPC'ye Sor</button>
        </div>
      `;
      card.querySelector(".cq-ask-btn")?.addEventListener("click", () => {
        this.callbacks.onAskNpc?.(q.npc, q.prompt);
      });
      wrap.appendChild(card);
    }
    this.questPane.innerHTML = "";
    this.questPane.appendChild(wrap);
  }
}
