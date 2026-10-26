import { CharacterClass, PlayerPublicState } from "@trwebko/shared";

/**
 * Sınıf ve yaratık portreleri - tek kaynak. İleride gerçek görsellere geçiş yalnızca
 * `PORTRAITS` tablosuna `src` eklemekle yapılır. `src` yoksa renk + emoji ile üretilen CSS portre kullanılır.
 * İstemci yalnızca sunucudan gelen `charClass` / `monsterType` değerlerini gösterir.
 */

export type PortraitKind =
  | { type: "class"; charClass: CharacterClass }
  | { type: "monster"; monsterType?: string };

export interface PortraitInfo {
  src?: string; // Varsa gerçek görsel
  emoji: string; // Görsel yoksa amblem
  color: string; // Yedek portre arka plan rengi
  label: string;
}

const CONCEPTS = "/assets/gen/concepts";

const CLASS_PORTRAITS: Record<CharacterClass, PortraitInfo> = {
  [CharacterClass.WARRIOR]: { src: `${CONCEPTS}/chr_warrior.png`, emoji: "⚔️", color: "#7a2a1c", label: "Savaşçı" },
  [CharacterClass.ROGUE]: { src: `${CONCEPTS}/chr_rogue.png`, emoji: "🗡️", color: "#2c4a2c", label: "Rogue" },
  [CharacterClass.MAGE]: { src: `${CONCEPTS}/chr_mage.png`, emoji: "🔮", color: "#2a2f7a", label: "Büyücü" },
  [CharacterClass.PRIEST]: { src: `${CONCEPTS}/chr_priest.png`, emoji: "✨", color: "#7a6a2a", label: "Rahip" },
};

const MONSTER_PORTRAITS: Record<string, PortraitInfo> = {
  worm: { src: `${CONCEPTS}/mon_worm.png`, emoji: "🐛", color: "#4a5a2a", label: "Solucan" },
  wolf: { emoji: "🐺", color: "#555a63", label: "Kurt" },
  kecoon: { src: `${CONCEPTS}/mon_kecoon.png`, emoji: "🦝", color: "#6a4a2a", label: "Kecoon" },
  skeleton: { src: `${CONCEPTS}/mon_skeleton.png`, emoji: "💀", color: "#5a5a50", label: "İskelet" },
  lycan: { src: `${CONCEPTS}/mon_lycan.png`, emoji: "🐺", color: "#4a2a5a", label: "Lycan" },
  goblin: { emoji: "👺", color: "#3a6a2a", label: "Goblin" },
  spider: { src: `${CONCEPTS}/mon_spider.png`, emoji: "🕷️", color: "#2a2a2a", label: "Dev Örümcek" },
  orc: { src: `${CONCEPTS}/mon_orc.png`, emoji: "👹", color: "#5a3a1a", label: "Ork Savaşçı" },
};

const UNKNOWN_MONSTER: PortraitInfo = { emoji: "👾", color: "#4a2a2a", label: "Yaratık" };

export function portraitFor(kind: PortraitKind): PortraitInfo {
  if (kind.type === "class") return CLASS_PORTRAITS[kind.charClass] ?? CLASS_PORTRAITS[CharacterClass.WARRIOR];
  return (kind.monsterType && MONSTER_PORTRAITS[kind.monsterType]) || UNKNOWN_MONSTER;
}

/** Oyuncu/yaratık durumundan portre seçer (yaratık: monsterType, oyuncu: charClass). */
export function portraitForState(p: Pick<PlayerPublicState, "charClass" | "monsterType">): PortraitInfo {
  return p.monsterType
    ? portraitFor({ type: "monster", monsterType: p.monsterType })
    : portraitFor({ type: "class", charClass: p.charClass });
}

/** Portreyi `host` içine çizer; görsel yüklenemezse renk + emoji yedeğine düşer. */
export function renderPortrait(host: HTMLElement, info: PortraitInfo): void {
  host.title = info.label;
  host.style.background = info.color;
  host.replaceChildren();
  const fallback = (): void => {
    host.replaceChildren(document.createTextNode(info.emoji));
  };
  if (!info.src) {
    fallback();
    return;
  }
  const img = document.createElement("img");
  img.alt = info.label;
  img.src = info.src;
  img.onerror = fallback;
  host.appendChild(img);
}
