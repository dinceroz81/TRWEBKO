import { LayoutZone } from "@trwebko/shared";

/**
 * TRWEBKO - Knight Online Bölge Bildirim Afişi (Zone Discovery Banner).
 * Oyuncu Moradon kapılarından çıktığında veya yeni bir bölgeye (Karus Ovası, El Morad Ovası,
 * Dağ Geçidi, Karanlık Orman, Sınır Toprakları vb.) adım attığında ekranın üstünde
 * görkemli altın işlemeli bildirim panosu ve seviye/güvenlik uyarısı belirir.
 */

const MONSTER_NAME_TR: Record<string, string> = {
  wolf: "Kurt",
  goblin: "Goblin",
  boar: "Yaban Domuzu",
  orc: "Ork Savaşçısı",
  ghoul: "Gul",
  skeleton: "İskelet",
  spider: "Dev Örümcek",
  demon: "Kara İblis",
};

const BANNER_STYLE = `
#ko-zone-banner {
  position: absolute;
  top: 72px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 320px;
  max-width: 480px;
  padding: 10px 24px;
  background: linear-gradient(180deg, rgba(32, 22, 14, 0.96) 0%, rgba(14, 10, 7, 0.98) 100%);
  border: 2px solid #b58d3d;
  outline: 1px solid #3d2a12;
  border-radius: 6px;
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.95), 0 0 20px rgba(181, 141, 61, 0.3), inset 0 1px 0 rgba(255, 225, 145, 0.4);
  pointer-events: none;
  z-index: 40;
  opacity: 0;
  transition: opacity 0.4s ease, transform 0.4s cubic-bezier(0.18, 0.89, 0.32, 1.28);
}

#ko-zone-banner.visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

#ko-zone-banner.hidden {
  opacity: 0;
  transform: translateX(-50%) translateY(-18px);
}

.ko-zone-badge {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
  text-transform: uppercase;
  padding: 2px 10px;
  border-radius: 3px;
  margin-bottom: 4px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
}

.ko-zone-badge.safe {
  background: linear-gradient(180deg, #184728 0%, #0d2817 100%);
  border: 1px solid #3fd16f;
  color: #c9ffd9;
  text-shadow: 0 1px 2px #000;
}

.ko-zone-badge.wild {
  background: linear-gradient(180deg, #591b1b 0%, #360f0f 100%);
  border: 1px solid #ff4d4d;
  color: #ffd6d6;
  text-shadow: 0 1px 2px #000;
}

.ko-zone-title {
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 1.8px;
  text-transform: uppercase;
  color: #ffe28a;
  text-shadow: 2px 2px 4px #000, 0 0 12px rgba(255, 217, 125, 0.65);
  margin-bottom: 3px;
  text-align: center;
}

.ko-zone-sub {
  font-size: 11px;
  font-weight: 600;
  color: #d6caa8;
  text-shadow: 1px 1px 2px #000;
  text-align: center;
}

.ko-zone-decor {
  width: 100%;
  height: 1px;
  background: linear-gradient(90deg, transparent 0%, #b58d3d 50%, transparent 100%);
  margin: 4px 0 6px 0;
}
`;

export class ZoneBannerUi {
  private el: HTMLDivElement;
  private badgeEl: HTMLDivElement;
  private titleEl: HTMLDivElement;
  private subEl: HTMLDivElement;
  private currentZoneId: string | null = null;
  private hideTimer: number | null = null;

  constructor(private readonly onPlaySound?: () => void) {
    const style = document.createElement("style");
    style.textContent = BANNER_STYLE;
    document.head.appendChild(style);

    this.el = document.createElement("div");
    this.el.id = "ko-zone-banner";
    this.el.className = "hidden";
    this.el.innerHTML = `
      <div class="ko-zone-badge safe" id="ko-zb-badge">GÜVENLİ BÖLGE</div>
      <div class="ko-zone-title" id="ko-zb-title">MORADON</div>
      <div class="ko-zone-decor"></div>
      <div class="ko-zone-sub" id="ko-zb-sub">Ticaret ve Zanaat Şehri</div>
    `;
    document.body.appendChild(this.el);

    this.badgeEl = this.el.querySelector("#ko-zb-badge") as HTMLDivElement;
    this.titleEl = this.el.querySelector("#ko-zb-title") as HTMLDivElement;
    this.subEl = this.el.querySelector("#ko-zb-sub") as HTMLDivElement;
  }

  /**
   * Oyuncunun bulunduğu bölge değiştiğinde afişi tetikler.
   * Aynı bölgedeyken gereksiz animasyon veya ses çalıştırmaz.
   */
  public updateZone(zone: LayoutZone): void {
    if (this.currentZoneId === zone.id) return;
    this.currentZoneId = zone.id;
    this.show(zone);
  }

  public show(zone: LayoutZone): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    if (zone.safe) {
      this.badgeEl.className = "ko-zone-badge safe";
      this.badgeEl.textContent = "🛡️ GÜVENLİ BÖLGE";
      this.subEl.textContent = "Moradon Surları İçi • Barışçıl Ticaret ve Zanaat Şehri";
    } else {
      this.badgeEl.className = "ko-zone-badge wild";
      this.badgeEl.textContent = `⚔️ SAVAŞ ALANI (Sv. ${zone.levelMin} - ${zone.levelMax})`;
      const monsterNames = zone.monsters.map((m) => MONSTER_NAME_TR[m] ?? m);
      this.subEl.textContent = monsterNames.length > 0
        ? `Bölge Yaratıkları: ${monsterNames.join(", ")}`
        : `Dış Dünya Tehlikeli Bölge`;
    }

    this.titleEl.textContent = zone.name;

    // Göster
    this.el.classList.remove("hidden");
    this.el.classList.add("visible");

    // Keşif tınısı çal
    if (this.onPlaySound) {
      this.onPlaySound();
    }

    // 3.8 saniye sonra yumuşakça sönümle
    this.hideTimer = window.setTimeout(() => {
      this.el.classList.remove("visible");
      this.el.classList.add("hidden");
      this.hideTimer = null;
    }, 3800);
  }
}
