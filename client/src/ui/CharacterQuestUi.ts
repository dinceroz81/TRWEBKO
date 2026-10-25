import { CharacterClass, Nation, PlayerPublicState, PlayerStatsData, getLayoutZone } from "@trwebko/shared";

/**
 * Klasik Knight Online Karakter Durum Penceresi ([U]) & Moradon Görev Günlüğü ([Q]).
 * Google AI konsept portrelerini (`/assets/gen/concepts/chr_*.png`) ve `ui_window_frame.png` / `ui_button_gold.png`
 * dokularını kullanır.
 * 1200m KO dünyasındaki 6 bölge ve yaratık türlerine dayalı canlı görev takip motoru içerir.
 */

export interface QuestDef {
  id: number;
  title: string;
  npc: string;
  zone: string;
  targetKind: "wolf" | "skeleton" | "goblin" | "spider" | "orc" | "upgrade";
  requiredCount: number;
  levelReq: number;
  objective: string;
  rewardExp: number;
  rewardNoah: number;
  rewardItem?: string;
  prompt: string;
}

export const KO_QUESTS: readonly QuestDef[] = [
  {
    id: 101,
    title: "1. Karus Ovası Kurt Tehdidi",
    npc: "Kaptan Kunabarl",
    zone: "Karus Ovası (Doğu Kapısı)",
    targetKind: "wolf",
    requiredCount: 5,
    levelReq: 1,
    objective: "Doğu Kapısı'ndan çıkarak Karus Ovası'nda dolaşan 5 Kurt yaratığını avla.",
    rewardExp: 5000,
    rewardNoah: 50000,
    prompt: "Kaptan Kunabarl, Karus Ovası'ndaki kurt tehlikesi hakkında bilgi verir misiniz?",
  },
  {
    id: 102,
    title: "2. El Morad Ovası Kemik Tehdidi",
    npc: "Kaptan Kunabarl",
    zone: "El Morad Ovası (Batı Kapısı)",
    targetKind: "skeleton",
    requiredCount: 5,
    levelReq: 5,
    objective: "Batı Kapısı'ndan çıkıp El Morad Ovası'nda pusu kuran 5 İskelet savaşçısını yok et.",
    rewardExp: 18000,
    rewardNoah: 120000,
    rewardItem: "1x Blessed Upgrade Scroll",
    prompt: "Kaptan Kunabarl, El Morad Ovası'ndaki iskelet akıncılarını nasıl durdurabilirim?",
  },
  {
    id: 103,
    title: "3. Goblin Pusucuları",
    npc: "Gezgin Hanı Bekçisi",
    zone: "Doğu & Batı Çayırları",
    targetKind: "goblin",
    requiredCount: 5,
    levelReq: 8,
    objective: "Ovalarda gezgin tüccarlara pusu kuran 5 Goblin haydutunu etkisiz hale getir.",
    rewardExp: 45000,
    rewardNoah: 250000,
    rewardItem: "Chitin Shell Parçası",
    prompt: "Gezgin Hanı Bekçisi, Goblin haydutlarının saklandığı yer neresidir?",
  },
  {
    id: 104,
    title: "4. Karanlık Orman Örümcek Yuvası",
    npc: "Avcı Rehberi",
    zone: "Karanlık Orman & Göl Çevresi",
    targetKind: "spider",
    requiredCount: 3,
    levelReq: 12,
    objective: "Güney Kapısı'ndan geçip Karanlık Göl çevresindeki 3 Dev Örümcek canavarını alt et.",
    rewardExp: 90000,
    rewardNoah: 500000,
    rewardItem: "1x Trina's Piece",
    prompt: "Avcı Rehberi, Karanlık Orman'daki dev zehirli örümceklerin zayıf noktası nedir?",
  },
  {
    id: 105,
    title: "5. Dağ Geçidi Ork Akıncıları",
    npc: "Kışla Muhafızı",
    zone: "Kuzey Dağ Geçidi",
    targetKind: "orc",
    requiredCount: 3,
    levelReq: 16,
    objective: "Kuzey Kapısı'ndan geçerek Dağ Geçidi'ni tutan 3 güçlü Ork Savaşçısını yen.",
    rewardExp: 180000,
    rewardNoah: 1200000,
    rewardItem: "Raptor Mızrağı / Shard Hançeri",
    prompt: "Kışla Muhafızı, Dağ Geçidi'ndeki Ork akıncılarına karşı nasıl savaşmalıyım?",
  },
  {
    id: 106,
    title: "6. Magic Anvil Silah Geliştirme",
    npc: "Demirci Heppa",
    zone: "Moradon Meydanı (0, -16)",
    targetKind: "upgrade",
    requiredCount: 1,
    levelReq: 1,
    objective: "Envanterini [I] açıp BUS veya Trina ile Magic Anvil'de bir silahı başarıyla yükselt.",
    rewardExp: 25000,
    rewardNoah: 350000,
    rewardItem: "Rebirth Alev Parıltısı",
    prompt: "Demirci Heppa, Magic Anvil'de silahları +8 ve +9 yapmanın sırrı nedir?",
  },
];

export interface CharacterQuestUiCallbacks {
  onAskNpc?: (npcName: string, prompt: string) => void;
  onToggleInventory?: () => void;
  onToggleWorldMap?: () => void;
  onQuestCompleteSound?: () => void;
  onDistributeStat?: (stat: "STR" | "HP" | "DEX" | "INT" | "MP", amount: number) => void;
}

const CHAR_QUEST_STYLE = `
#ko-char-quest-modal {
  position: absolute;
  top: 75px;
  left: 300px;
  width: 380px;
  background:
    linear-gradient(180deg, rgba(20, 16, 12, 0.96) 0%, rgba(10, 8, 6, 0.98) 100%),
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
.cq-stat-points-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  background: rgba(30, 22, 12, 0.9);
  border: 1px solid #c9a35e;
  border-radius: 3px;
  margin-bottom: 8px;
  font-size: 11px;
  color: #ffd97d;
  font-weight: 700;
}
.cq-stat-row {
  display: flex;
  align-items: center;
  gap: 5px;
}
.cq-stat-plus-btn {
  background: linear-gradient(180deg, #ffd700 0%, #b8860b 100%);
  border: 1px solid #ffe89e;
  color: #1a0f00;
  font-size: 11px;
  font-weight: 900;
  width: 17px;
  height: 17px;
  line-height: 15px;
  border-radius: 3px;
  cursor: pointer;
  box-shadow: 0 0 5px rgba(255, 215, 0, 0.6);
  padding: 0;
  text-align: center;
}
.cq-stat-plus-btn:hover {
  filter: brightness(1.25);
  transform: scale(1.1);
}
.cq-quest-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 290px;
  overflow-y: auto;
  padding-right: 2px;
}
.cq-quest-card {
  background: rgba(16, 12, 9, 0.88);
  border: 1px solid #634c27;
  border-radius: 4px;
  padding: 8px 10px;
  transition: border-color 0.2s ease;
}
.cq-quest-card.completed {
  border-color: #3fd16f;
  background: rgba(14, 28, 18, 0.9);
}
.cq-quest-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 3px;
}
.cq-quest-title {
  font-size: 12px;
  font-weight: 700;
  color: #ffd97d;
}
.cq-quest-status-badge {
  font-size: 9px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 2px;
}
.cq-quest-status-badge.in-progress {
  background: #523a1a;
  border: 1px solid #c9a35e;
  color: #ffd97d;
}
.cq-quest-status-badge.done {
  background: #184728;
  border: 1px solid #3fd16f;
  color: #c9ffd9;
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
.cq-quest-prog-bar {
  width: 100%;
  height: 8px;
  background: #14100c;
  border: 1px solid #523e20;
  border-radius: 2px;
  overflow: hidden;
  margin-bottom: 6px;
}
.cq-quest-prog-fill {
  height: 100%;
  background: linear-gradient(90deg, #d49b35 0%, #35d461 100%);
  transition: width 0.3s ease;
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
  background:
    linear-gradient(180deg, #8c6f3e 0%, #523d1c 100%),
    url("/assets/gen/ui/ui_button_gold.png") center/cover no-repeat;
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
    linear-gradient(180deg, rgba(44, 33, 18, 0.92) 0%, rgba(22, 16, 9, 0.96) 100%),
    url("/assets/gen/ui/ui_button_gold.png") center/cover no-repeat;
  border: 1px solid #b89146;
  color: #ffd97d;
  font-size: 11px;
  font-weight: 700;
  padding: 6px 10px;
  border-radius: 3px;
  cursor: pointer;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.8);
  transition: border-color 0.15s ease, filter 0.15s ease;
}
.ko-quick-btn:hover {
  border-color: #ffe89e;
  filter: brightness(1.2);
  color: #fff;
}
`;

const STORAGE_KEY = "trwebko_quests_v1";

export class CharacterQuestUi {
  private modal: HTMLDivElement;
  private tabCharBtn: HTMLButtonElement;
  private tabQuestBtn: HTMLButtonElement;
  private charPane: HTMLDivElement;
  private questPane: HTMLDivElement;
  private activeTab: "CHAR" | "QUEST" = "CHAR";
  private latestSelf: PlayerPublicState | null = null;
  private questProgress: Record<number, number> = {};

  constructor(private readonly callbacks: CharacterQuestUiCallbacks = {}) {
    this.loadProgress();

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

    // Sağ-alt hızlı erişim düğmeleri (Karakter [U], Görevler [Q], Envanter [I], Harita [M])
    const quickMenu = document.createElement("div");
    quickMenu.id = "ko-quick-menu";
    quickMenu.innerHTML = `
      <button class="ko-quick-btn" id="qbtn-char" title="Karakter Durumu (U)">🛡️ Karakter [U]</button>
      <button class="ko-quick-btn" id="qbtn-quest" title="Moradon Görevleri (Q)">📜 Görevler [Q]</button>
      <button class="ko-quick-btn" id="qbtn-inv" title="Envanter & Magic Anvil (I)">🎒 Envanter [I]</button>
      <button class="ko-quick-btn" id="qbtn-map" title="Dünya Haritası (M)">🗺️ Harita [M]</button>
    `;
    document.body.appendChild(quickMenu);

    quickMenu.querySelector("#qbtn-char")?.addEventListener("click", () => this.toggleTab("CHAR"));
    quickMenu.querySelector("#qbtn-quest")?.addEventListener("click", () => this.toggleTab("QUEST"));
    quickMenu.querySelector("#qbtn-inv")?.addEventListener("click", () => {
      this.callbacks.onToggleInventory?.();
    });
    quickMenu.querySelector("#qbtn-map")?.addEventListener("click", () => {
      this.callbacks.onToggleWorldMap?.();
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

  private loadProgress(): void {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        this.questProgress = JSON.parse(data);
      }
    } catch {
      this.questProgress = {};
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.questProgress));
    } catch {
      // sessiz
    }
  }

  /**
   * Oyuncu bir yaratık öldürdüğünde görev motorunu tetikler.
   * Görev tamamlandığında bildirim döner.
   */
  public onKillMonster(monsterKind: string): { questTitle: string; reward: string } | null {
    let completedInfo: { questTitle: string; reward: string } | null = null;
    for (const q of KO_QUESTS) {
      if (q.targetKind === monsterKind) {
        const cur = this.questProgress[q.id] ?? 0;
        if (cur < q.requiredCount) {
          const next = cur + 1;
          this.questProgress[q.id] = next;
          this.saveProgress();
          this.renderQuests();
          if (next === q.requiredCount) {
            this.callbacks.onQuestCompleteSound?.();
            completedInfo = {
              questTitle: q.title,
              reward: `${q.rewardExp.toLocaleString()} EXP • ${q.rewardNoah.toLocaleString()} Noah ${q.rewardItem ? `• ${q.rewardItem}` : ""}`,
            };
          }
        }
      }
    }
    return completedInfo;
  }

  /**
   * Magic Anvil'de silah basıldığında tetiklenir.
   */
  public onUpgrade(): { questTitle: string; reward: string } | null {
    let completedInfo: { questTitle: string; reward: string } | null = null;
    for (const q of KO_QUESTS) {
      if (q.targetKind === "upgrade") {
        const cur = this.questProgress[q.id] ?? 0;
        if (cur < q.requiredCount) {
          const next = cur + 1;
          this.questProgress[q.id] = next;
          this.saveProgress();
          this.renderQuests();
          if (next === q.requiredCount) {
            this.callbacks.onQuestCompleteSound?.();
            completedInfo = {
              questTitle: q.title,
              reward: `${q.rewardExp.toLocaleString()} EXP • ${q.rewardNoah.toLocaleString()} Noah ${q.rewardItem ? `• ${q.rewardItem}` : ""}`,
            };
          }
        }
      }
    }
    return completedInfo;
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

  private latestStats: PlayerStatsData | null = null;

  public setStats(stats: PlayerStatsData): void {
    this.latestStats = stats;
    if (this.modal.classList.contains("open") && this.activeTab === "CHAR" && this.latestSelf) {
      this.renderChar(this.latestSelf);
    }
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
    const statAp = this.latestStats ? Math.round(this.latestStats.apBonus) : 0;
    const statAc = this.latestStats ? Math.round(this.latestStats.defBonus) : 0;
    const totalAp = baseAp + grade * 22 + statAp;
    const totalAc = (isRogue ? 310 : 420) + grade * 12 + statAc;
    const zone = getLayoutZone(self.position.x, self.position.z);

    const s = this.latestStats ?? {
      str: isRogue ? 50 : 60,
      hp: 55,
      dex: isRogue ? 60 : 50,
      int: 50,
      mp: 50,
      statPoints: 0,
      skillPoints: 0,
      apBonus: 0,
      defBonus: 0,
      maxHpBonus: 0,
      maxMpBonus: 0,
    };

    const hasPoints = s.statPoints > 0;
    const plusBtn = (statKey: "STR" | "HP" | "DEX" | "INT" | "MP") =>
      hasPoints ? `<button class="cq-stat-plus-btn" data-stat="${statKey}" title="${statKey} +1 Ver">+</button>` : "";

    this.charPane.innerHTML = `
      <div class="cq-hero">
        <img class="cq-portrait" src="${portrait}" alt="${classTitle}" />
        <div>
          <div style="font-size:14px;font-weight:700;color:#ffd97d;">${self.name}</div>
          <div style="font-size:11px;color:#d6b87c;">${classTitle} • Sv. ${self.level ?? 1}</div>
          <div style="font-size:11px;color:#8fd16a;">Ulus: ${nationTitle}</div>
          <div style="font-size:10px;color:#bfb293;">Bölge: ${zone.name} (${Math.round(self.position.x)}, ${Math.round(self.position.z)})</div>
        </div>
      </div>
      <div class="cq-stat-points-bar">
        <span>Kullanılabilir Stat Puanı:</span>
        <span style="color:${hasPoints ? '#ffd700' : '#888'};font-size:13px;font-weight:800;">${s.statPoints} Puan</span>
      </div>
      <div class="cq-stats-grid">
        <div class="cq-stat-box"><span>Saldırı Gücü (AP)</span><strong>${totalAp}</strong></div>
        <div class="cq-stat-box"><span>Savunma (AC)</span><strong>${totalAc}</strong></div>
        <div class="cq-stat-box"><span>HP</span><strong>${self.hp} / ${self.maxHp}</strong></div>
        <div class="cq-stat-box"><span>MP</span><strong>${self.mp} / ${self.maxMp}</strong></div>
        <div class="cq-stat-box">
          <span>STR (Güç)</span>
          <div class="cq-stat-row"><strong>${s.str}</strong>${plusBtn("STR")}</div>
        </div>
        <div class="cq-stat-box">
          <span>HP (Sağlık)</span>
          <div class="cq-stat-row"><strong>${s.hp}</strong>${plusBtn("HP")}</div>
        </div>
        <div class="cq-stat-box">
          <span>DEX (Çeviklik)</span>
          <div class="cq-stat-row"><strong>${s.dex}</strong>${plusBtn("DEX")}</div>
        </div>
        <div class="cq-stat-box">
          <span>INT (Zeka)</span>
          <div class="cq-stat-row"><strong>${s.int}</strong>${plusBtn("INT")}</div>
        </div>
        <div class="cq-stat-box">
          <span>MP (Büyü Gücü)</span>
          <div class="cq-stat-row"><strong>${s.mp}</strong>${plusBtn("MP")}</div>
        </div>
        <div class="cq-stat-box"><span>Silah Seviyesi</span><strong>+${grade} (${glow})</strong></div>
      </div>
    `;

    // [+] butonlarına tıklama olaylarını bağla
    this.charPane.querySelectorAll<HTMLButtonElement>(".cq-stat-plus-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const stat = btn.getAttribute("data-stat") as "STR" | "HP" | "DEX" | "INT" | "MP" | null;
        if (stat) {
          this.callbacks.onDistributeStat?.(stat, 1);
        }
      });
    });
  }

  private renderQuests(): void {
    const wrap = document.createElement("div");
    wrap.className = "cq-quest-list";
    for (const q of KO_QUESTS) {
      const current = this.questProgress[q.id] ?? 0;
      const isDone = current >= q.requiredCount;
      const pct = Math.min(100, Math.round((current / q.requiredCount) * 100));

      const card = document.createElement("div");
      card.className = `cq-quest-card ${isDone ? "completed" : ""}`;
      card.innerHTML = `
        <div class="cq-quest-header-row">
          <div class="cq-quest-title">${q.title}</div>
          <div class="cq-quest-status-badge ${isDone ? "done" : "in-progress"}">
            ${isDone ? "✔️ TAMAMLANDI" : `⏳ ${current} / ${q.requiredCount}`}
          </div>
        </div>
        <div class="cq-quest-meta">NPC: ${q.npc} • ${q.zone} (Önerilen Sv. ${q.levelReq}+)</div>
        <div class="cq-quest-obj">${q.objective}</div>
        <div class="cq-quest-prog-bar">
          <div class="cq-quest-prog-fill" style="width: ${pct}%;"></div>
        </div>
        <div class="cq-quest-foot">
          <span class="cq-quest-rew">🎁 ${q.rewardExp.toLocaleString()} EXP • ${q.rewardNoah.toLocaleString()} Noah ${q.rewardItem ? `• ${q.rewardItem}` : ""}</span>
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
