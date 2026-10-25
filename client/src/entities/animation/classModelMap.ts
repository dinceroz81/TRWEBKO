import { CharacterClass, Nation, PlayerPublicState } from "@trwebko/shared";
import type { WeaponSpec } from "./WeaponSocket";

export interface CandidateModel {
  folder: string;
  file: string;
  targetHeight: number;
  nativeSkinnedHeight?: number;
  rotYOffset: number;
}

const CHR = "/models/characters/";
const AI = "/models/ai/";

/** Sınıf → iskeletli karakter modeli (manifest.json `characters`) ve el eşyaları. */
interface ClassLook {
  models: CandidateModel[];
  weapons: WeaponSpec[];
}

const ADVENTURER: CandidateModel = { folder: CHR, file: "adventurer.glb", targetHeight: 1.9, nativeSkinnedHeight: 1.83, rotYOffset: 0 };
const HOODED: CandidateModel = { folder: CHR, file: "hooded_adventurer.glb", targetHeight: 1.9, nativeSkinnedHeight: 1.83, rotYOffset: 0 };
const MONARCH: CandidateModel = { folder: CHR, file: "monarch.glb", targetHeight: 1.95, nativeSkinnedHeight: 1.88, rotYOffset: 0 };
const ROGUE: CandidateModel = { folder: CHR, file: "rogue.glb", targetHeight: 1.88, nativeSkinnedHeight: 2.75, rotYOffset: 0 };

export const CLASS_MODEL_MAP: Record<CharacterClass, ClassLook> = {
  [CharacterClass.WARRIOR]: {
    models: [
      ADVENTURER,
      MONARCH,
      { folder: AI, file: "chr_warrior.glb", targetHeight: 2.05, rotYOffset: Math.PI },
      { folder: AI, file: "knight.glb", targetHeight: 2.05, rotYOffset: Math.PI },
    ],
    weapons: [
      { id: "sword", hand: "right", lengthM: 1.05 },
      { id: "wpn_shield", hand: "left", lengthM: 0.55 },
    ],
  },
  [CharacterClass.ROGUE]: {
    models: [
      ADVENTURER,
      HOODED,
      ROGUE,
      { folder: AI, file: "chr_rogue.glb", targetHeight: 1.95, rotYOffset: Math.PI },
    ],
    weapons: [
      { id: "dagger", hand: "right", lengthM: 0.85 },
      { id: "dagger", hand: "left", lengthM: 0.85 },
    ],
  },
  [CharacterClass.MAGE]: {
    models: [HOODED, ADVENTURER, { folder: AI, file: "chr_mage.glb", targetHeight: 1.95, rotYOffset: Math.PI }],
    weapons: [{ id: "wpn_staff", hand: "right", lengthM: 1.3 }],
  },
  [CharacterClass.PRIEST]: {
    models: [ADVENTURER, HOODED, { folder: AI, file: "chr_priest.glb", targetHeight: 1.95, rotYOffset: Math.PI }],
    weapons: [{ id: "wpn_staff", hand: "right", lengthM: 1.2 }],
  },
};

export function isMonsterLike(state: PlayerPublicState): boolean {
  return state.nation === Nation.MONSTER;
}

/** Ulus görünümü uygulanacak mı? (yalnızca oyuncu/NPC insansı karakterler) */
export function usesNationLook(state: PlayerPublicState, model: CandidateModel): boolean {
  return model.folder === CHR && (state.nation === Nation.KARUS || state.nation === Nation.EL_MORAD);
}

/** İskeletli insansı karakterlere bağlanacak silahlar; yaratıklar ve AI modeller için boş. */
export function resolveWeapons(state: PlayerPublicState, model: CandidateModel): WeaponSpec[] {
  if (model.folder !== CHR || model.file === "worker.glb") return [];
  const look = CLASS_MODEL_MAP[state.charClass];
  if (state.isNpc && state.nation === Nation.EL_MORAD) return [];
  return look?.weapons ?? [];
}

/** Yükleme önceliği sırasıyla aday modeller (iskeletli CC0 → AI yedek). */
export function resolveModelCandidates(state: PlayerPublicState): CandidateModel[] {
  const id = state.id.toLowerCase();
  const name = state.name.toLowerCase();
  const mType = (state.monsterType ?? "").toLowerCase();

  // Kurt / Lycan / Bulcan -> Önce iskeletli monsters/wolf.glb (native 2.70m), yoksa ai/wolf.glb
  if (
    mType === "wolf" ||
    name.includes("wolf") ||
    name.includes("lycan") ||
    name.includes("bulcan") ||
    name.includes("kurt") ||
    id.includes("wolf") ||
    id.includes("lycan")
  ) {
    return [
      {
        folder: "/models/monsters/",
        file: "wolf.glb",
        targetHeight: 1.25,
        nativeSkinnedHeight: 2.7,
        rotYOffset: 0,
      },
      { folder: "/models/ai/", file: "wolf.glb", targetHeight: 1.45, rotYOffset: -Math.PI / 2 },
    ];
  }

  // Worm / Slime -> monsters/slime_green.glb (native 1.91m)
  if (
    mType === "worm" ||
    mType === "slime" ||
    name.includes("worm") ||
    name.includes("slime") ||
    id.includes("worm")
  ) {
    return [
      {
        folder: "/models/monsters/",
        file: "slime_green.glb",
        targetHeight: 1.05,
        nativeSkinnedHeight: 1.91,
        rotYOffset: 0,
      },
    ];
  }

  // Kecoon / Goblin -> monsters/goblin.glb (native 2.95m), yoksa ai/mon_goblin.glb
  if (
    mType === "goblin" ||
    name.includes("kecoon") ||
    name.includes("goblin") ||
    id.includes("kecoon") ||
    id.includes("goblin")
  ) {
    return [
      {
        folder: "/models/monsters/",
        file: "goblin.glb",
        targetHeight: 1.45,
        nativeSkinnedHeight: 2.95,
        rotYOffset: 0,
      },
      { folder: "/models/ai/", file: "mon_goblin.glb", targetHeight: 1.45, rotYOffset: Math.PI },
    ];
  }

  // Skeleton / İskelet -> monsters/skeleton.glb (native 5.00m), yoksa ai/mon_skeleton.glb
  if (
    mType === "skeleton" ||
    name.includes("skeleton") ||
    name.includes("iskelet") ||
    id.includes("skeleton")
  ) {
    return [
      {
        folder: "/models/monsters/",
        file: "skeleton.glb",
        targetHeight: 1.95,
        nativeSkinnedHeight: 5.0,
        rotYOffset: 0,
      },
      { folder: "/models/ai/", file: "mon_skeleton.glb", targetHeight: 1.95, rotYOffset: Math.PI },
    ];
  }

  // Dev Örümcek / Spider -> ai/mon_spider.glb
  if (
    mType === "spider" ||
    name.includes("spider") ||
    name.includes("örümcek") ||
    name.includes("orumcek") ||
    id.includes("spider")
  ) {
    return [
      { folder: "/models/ai/", file: "mon_spider.glb", targetHeight: 1.35, rotYOffset: Math.PI },
    ];
  }

  // Yaban Domuzu / Boar -> ai/mon_boar.glb
  if (mType === "boar" || name.includes("boar") || name.includes("domuz") || id.includes("boar")) {
    return [
      { folder: "/models/ai/", file: "mon_boar.glb", targetHeight: 1.25, rotYOffset: Math.PI },
    ];
  }

  // Orc / Uruk / Brute / Karus Mankeni -> monsters/orc_brute.glb (native 3.06m), yoksa ai/mon_orc.glb
  if (
    mType === "orc" ||
    name.includes("orc") ||
    name.includes("ork") ||
    name.includes("uruk") ||
    name.includes("brute") ||
    id.includes("orc") ||
    (state.isNpc && state.nation === Nation.KARUS)
  ) {
    return [
      {
        folder: "/models/monsters/",
        file: "orc_brute.glb",
        targetHeight: 2.1,
        nativeSkinnedHeight: 3.06,
        rotYOffset: 0,
      },
      { folder: "/models/ai/", file: "mon_orc.glb", targetHeight: 2.15, rotYOffset: Math.PI },
    ];
  }

  // Zombie / Ghoul -> monsters/zombie.glb (native 1.19m)
  if (
    mType === "zombie" ||
    mType === "ghoul" ||
    name.includes("zombie") ||
    name.includes("ghoul") ||
    id.includes("zombie")
  ) {
    return [
      {
        folder: "/models/monsters/",
        file: "zombie.glb",
        targetHeight: 1.85,
        nativeSkinnedHeight: 1.19,
        rotYOffset: 0,
      },
      { folder: "/models/ai/", file: "mon_ghoul.glb", targetHeight: 1.9, rotYOffset: Math.PI },
    ];
  }

  // Demon / Boss -> monsters/demon.glb (native 2.94m)
  if (mType === "demon" || name.includes("demon") || name.includes("boss") || id.includes("demon")) {
    return [
      {
        folder: "/models/monsters/",
        file: "demon.glb",
        targetHeight: 2.25,
        nativeSkinnedHeight: 2.94,
        rotYOffset: 0,
      },
    ];
  }

  // Dragon / Wyvern -> monsters/dragon.glb (native 2.83m)
  if (mType === "dragon" || name.includes("dragon") || name.includes("wyvern") || id.includes("dragon")) {
    return [
      {
        folder: "/models/monsters/",
        file: "dragon.glb",
        targetHeight: 2.5,
        nativeSkinnedHeight: 2.83,
        rotYOffset: 0,
      },
    ];
  }

  // Oyuncu karakterleri: Klasik Knight Online eklemli şövalye zırhı ve silahları (CharacterRig)
  // GLB model eşlemesi yalnızca yaratıklar ve harici NPC'ler için kullanılır.
  if (!state.isNpc && (state.nation === Nation.KARUS || state.nation === Nation.EL_MORAD)) {
    return [];
  }

  return (CLASS_MODEL_MAP[state.charClass] ?? CLASS_MODEL_MAP[CharacterClass.WARRIOR]).models;
}
