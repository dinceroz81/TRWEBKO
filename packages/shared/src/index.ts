/**
 * @trwebko/shared
 * Ortak protokol tanımları, veri tipleri ve oyun sabitleri.
 * KURAL: İstemci (Client) sadece girdi (Input) gönderir; tüm hesaplama ve doğrulama sunucudadır.
 */

export * from "./monsters";
export { EMPTY_MAP_EDITS, applyBuildingEdits, applySpawnEdits, isHiddenSpot, MAP_EDITS } from "./mapEdits";
export type { MapEdits } from "./mapEdits";
export * from "./progression";
export * from "./world";
export * from "./currency";
import type { ConversionRule, CurrencyKind, Wallet, BankAccount } from "./currency";

export const GAME_CONFIG = {
  SERVER_PORT: 8080,
  TICK_RATE_HZ: 20, // Saniyede 20 paket senkronizasyonu (50ms tick)
  ARENA_RADIUS: 560, // Moradon Dünya oynanabilir yarıçapı (metre) - 1200m dünya, LAYOUT.PLAYABLE_HALF (560m)
  DEFAULT_MOVE_SPEED: 6.5, // Klasik KO yürüyüş/koşu hızı (birim/sn)
  TARGET_MAX_RANGE: 40, // Z-Target için en yüksek seçim mesafesi (metre)
  MAX_INPUT_PER_SEC: 30, // Oyuncu başına saniyede kabul edilen en çok girdi paketi
} as const;

/** Oyuncu sohbeti kanalları: NEAR = çevredekiler (CHAT_CONFIG.NEAR_RADIUS içindekiler), NATION = aynı ulustaki herkes. */
export type ChatChannel = "NEAR" | "NATION";

export const CHAT_CONFIG = {
  MAX_TEXT: 200, // bir mesajın en çok karakteri (sunucu temizledikten sonra)
  NEAR_RADIUS: 40, // NEAR kanalının duyulduğu mesafe (metre)
} as const;

export enum Nation {
  MONSTER = 0, // PvE yaratıkları: her iki ulusa da düşman
  KARUS = 1,
  EL_MORAD = 2,
}

export enum CharacterClass {
  WARRIOR = 101,
  ROGUE = 102,
  MAGE = 103,
  PRIEST = 104,
}

// =========================================================
// FAZ 3 - SAVAŞ TABLOSU (Sunucu doğrular; istemci yalnızca UI/ikon için okur)
// =========================================================
export type SkillKind = "ATTACK" | "HEAL_HP" | "HEAL_MP";

export interface SkillDef {
  id: number;
  name: string;
  key: string; // Skill bar tuşu (UI)
  kind: SkillKind;
  damageMult: number; // ATTACK: AP çarpanı | HEAL: sabit iyileşme miktarı
  mpCost: number;
  cooldownMs: number; // Bu skill'in kendi bekleme süresi
  animMs: number; // Animasyon kilidi (başka aksiyon başlatamazsın)
  cancelAtMs: number; // Bu süreden sonra R (temel saldırı) animasyonu keser
  range: number;
  classes: readonly CharacterClass[]; // Skill'i kullanabilen sınıflar (sunucu useSkill içinde zorlar)
}

const ALL_CLASSES = [CharacterClass.WARRIOR, CharacterClass.ROGUE, CharacterClass.MAGE, CharacterClass.PRIEST] as const;
const ROGUE_ONLY = [CharacterClass.ROGUE] as const;

export const BASIC_ATTACK_ID = 0;

export const SKILLS: Record<number, SkillDef> = {
  0: { id: 0, name: "Temel Saldırı", key: "R", kind: "ATTACK", damageMult: 1.0, mpCost: 0, cooldownMs: 700, animMs: 700, cancelAtMs: 700, range: 4, classes: ALL_CLASSES },
  1: { id: 1, name: "Hızlı Vuruş", key: "1", kind: "ATTACK", damageMult: 1.8, mpCost: 40, cooldownMs: 1500, animMs: 800, cancelAtMs: 350, range: 4, classes: ALL_CLASSES },
  2: { id: 2, name: "Ağır Darbe", key: "2", kind: "ATTACK", damageMult: 2.8, mpCost: 90, cooldownMs: 3000, animMs: 1100, cancelAtMs: 500, range: 4, classes: ALL_CLASSES },
  3: { id: 3, name: "Ok Yağmuru", key: "3", kind: "ATTACK", damageMult: 1.5, mpCost: 70, cooldownMs: 2500, animMs: 900, cancelAtMs: 400, range: 15, classes: ROGUE_ONLY },
  5: { id: 5, name: "HP Pot", key: "5", kind: "HEAL_HP", damageMult: 600, mpCost: 0, cooldownMs: 1000, animMs: 150, cancelAtMs: 0, range: 0, classes: ALL_CLASSES },
  6: { id: 6, name: "MP Pot", key: "6", kind: "HEAL_MP", damageMult: 400, mpCost: 0, cooldownMs: 1000, animMs: 150, cancelAtMs: 0, range: 0, classes: ALL_CLASSES },
  7: { id: 7, name: "Minor Şifa", key: "7", kind: "HEAL_HP", damageMult: 350, mpCost: 80, cooldownMs: 1500, animMs: 300, cancelAtMs: 0, range: 0, classes: ALL_CLASSES },
};

export const COMBAT_CONFIG = {
  COMBO_WINDOW_MS: 1500, // Bu süre içinde ardışık saldırı kombo sayılır
  COMBO_MAX_STACK: 5,
  COMBO_BONUS_PER_STACK: 0.08, // Kombo başına +%8 hasar
  CRIT_CHANCE: 0.1,
  CRIT_MULT: 1.5,
  RESPAWN_MS: 5000,
  BASE_AP: { warrior: 220, rogue: 190 },
} as const;

// =========================================================
// FAZ 4 - ENVANTER / MAGIC ANVIL (içerik sunucudan gelir, istemci yalnızca gösterir)
// =========================================================
export type GlowType = "NONE" | "FLAME" | "GLACIER" | "LIGHTNING" | "POISON" | "REBIRTH";

export interface InventoryEntry {
  num: number;
  strName: string;
  damage: number;
  ac: number;
  upgradeGrade: number;
  glowType: GlowType;
  equipped: boolean;
}

export interface Vector3Data {
  x: number;
  y: number;
  z: number;
}

export interface PlayerPublicState {
  id: string;
  name: string;
  nation: Nation;
  charClass: CharacterClass;
  position: Vector3Data;
  rotationY: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  isNpc?: boolean;
  dead?: boolean;
  weaponGrade?: number; // Kuşanılan silahın +seviyesi (herkes görür)
  weaponGlow?: GlowType; // +7/+8/+9 parlama efekti
  targetId?: string | null;
  level?: number; // M3: oyuncu/yaratık seviyesi (opsiyonel, geriye uyumlu)
  xp?: number; // M3: mevcut seviyedeki XP (oyuncu)
  monsterType?: string; // M3: yaratık türü kimliği (model/ikon seçimi için)
}

/** M3: Yerdeki ganimet (WORLD_STATE'e eklenmez; LOOT_STATE ile değişimde gönderilir). */
export interface LootView {
  id: string;
  kind: "NOAH" | "ITEM";
  x: number;
  z: number;
  amount: number; // NOAH: miktar | ITEM: adet
  itemNum: number | null;
  name: string;
  ownerId: string | null; // null = herkese açık
}

export interface ShopItemView {
  itemNum: number;
  strName: string;
  price: number;
  damage: number;
  upgradeGrade: number;
  glowType: GlowType;
}

// =========================================================
// İSTEMCİ -> SUNUCU PAKETLERİ (Zero Client Trust: Sadece Girdi)
// =========================================================
export type ClientPacket =
  | {
      type: "PING";
      clientTime: number;
    }
  | {
      type: "MOVE_INPUT";
      targetX: number;
      targetZ: number;
      seq: number;
    }
  | {
      // WASD: dünya eksenlerinde istenen yön (sunucu normalize eder, 0,0 = dur)
      type: "MOVE_DIR";
      dirX: number;
      dirZ: number;
      seq: number;
    }
  | {
      // Z = en yakın düşman (tekrar basınca bir sonrakine geçer), CLEAR = hedefi bırak, DIRECT = tık ile seçim
      type: "SELECT_TARGET";
      mode: "NEAREST" | "CLEAR" | "DIRECT";
      targetId?: string;
    }
  | {
      // Hesap (M4): parola yalnızca bu pakette taşınır, sunucuda scrypt ile hash'lenir.
      type: "REGISTER";
      username: string;
      password: string;
      nation: Nation;
      charClass: CharacterClass;
    }
  | { type: "LOGIN"; username: string; password: string }
  | { type: "REQUEST_INVENTORY" }
  | { type: "EQUIP_ITEM"; itemNum: number }
  | { type: "UPGRADE_ITEM"; itemNum: number; useTrina: boolean }
  | {
      // Hedef sunucudaki seçili hedeftir; istemci hedef/hasar/mesafe bildiremez.
      type: "USE_SKILL";
      skillId: number;
    }
  | {
      // Oyuncular arası sohbet. Gönderen adı, ulusu ve konumu sunucudan alınır; istemci yalnızca metin ve kanal söyler.
      type: "CHAT_SEND";
      channel: ChatChannel;
      text: string;
    }
  | { type: "PICKUP_LOOT"; lootId: string }
  | { type: "NPC_SHOP_LIST"; npcId: string }
  | { type: "BUY_ITEM"; npcId: string; itemNum: number; qty: number }
  | { type: "SELL_ITEM"; npcId: string; itemNum: number; qty: number }
  // M3.5: Stat ve Yetenek Puanı Dağıtımı
  | { type: "REQUEST_STATS" }
  | { type: "DISTRIBUTE_STAT"; stat: "STR" | "HP" | "DEX" | "INT" | "MP"; amount: number }
  // Para & Banka Sistemi (Zero Client Trust)
  | { type: "CONVERT_CURRENCY"; rule: ConversionRule; count: number }
  | { type: "REQUEST_BANK" }
  | { type: "BANK_DEPOSIT"; kind: CurrencyKind; count: number }
  | { type: "BANK_WITHDRAW"; kind: CurrencyKind; count: number }
  | { type: "BANK_DEPOSIT_ITEM"; itemNum: number; count?: number }
  | { type: "BANK_WITHDRAW_ITEM"; bankSlotIndex: number; count?: number };

// =========================================================
// SUNUCU -> İSTEMCİ PAKETLERİ (Yetkili Durum Güncellemeleri)
// =========================================================
export type ServerPacket =
  | {
      type: "WELCOME";
      playerId: string;
      serverTick: number;
      tickRateHz: number;
      selfState: PlayerPublicState;
      players: PlayerPublicState[];
    }
  | {
      type: "AUTH_RESULT";
      success: boolean;
      message: string;
      username?: string;
    }
  | {
      type: "PONG";
      clientTime: number;
      serverTime: number;
      serverTick: number;
    }
  | {
      type: "WORLD_STATE";
      serverTick: number;
      players: PlayerPublicState[];
    }
  | {
      type: "PLAYER_JOINED";
      player: PlayerPublicState;
    }
  | {
      type: "PLAYER_LEFT";
      playerId: string;
    }
  | {
      type: "INVENTORY";
      items: InventoryEntry[];
      gold: number;
      wallet?: Wallet;
      busCount: number;
      trinaCount: number;
      // O3: pot stoğu (HP Pot / MP Pot / Minor Şifa); kullanımda sunucuda düşer
      hpPotCount: number;
      mpPotCount: number;
      minorCount: number;
    }
  | {
      type: "CURRENCY_UPDATE";
      wallet: Wallet;
    }
  | {
      type: "BANK_STATE";
      bank: BankAccount;
    }
  | {
      type: "CURRENCY_RESULT";
      op: "CONVERT" | "DEPOSIT" | "WITHDRAW";
      success: boolean;
      message: string;
      wallet?: Wallet;
      bank?: BankAccount;
    }
  | {
      type: "ANVIL_RESULT";
      success: boolean;
      message: string;
      oldItemNum: number;
      newItemNum: number | null; // Eşya yandıysa null
    }
  | {
      type: "ACTION";
      entityId: string;
      skillId: number;
      animMs: number;
      cooldownMs: number;
      combo: number;
    }
  | {
      type: "ACTION_DENIED";
      skillId: number;
      reason: "COOLDOWN" | "BUSY" | "NO_MP" | "NO_TARGET" | "OUT_OF_RANGE" | "DEAD" | "INVALID" | "NOT_ALLOWED" | "NO_STOCK";
    }
  | {
      type: "DAMAGE";
      attackerId: string;
      targetId: string;
      amount: number;
      crit: boolean;
      skillId: number;
      targetHp: number;
    }
  | {
      type: "HEAL";
      targetId: string;
      amount: number;
      kind: "HP" | "MP";
    }
  | {
      type: "ENTITY_DIED";
      entityId: string;
      killerId: string;
    }
  | {
      type: "ENTITY_RESPAWN";
      entityId: string;
    }
  | {
      type: "TARGET_UPDATE";
      targetId: string | null;
    }
  | {
      // Sunucunun dağıttığı oyuncu sohbeti; gönderene de yansıtılır (kendi mesajını sunucudan görür).
      // SYSTEM = sunucu duyurusu/uyarısı (oyuncu yazmaz; ulus yok).
      type: "CHAT_MESSAGE";
      channel: ChatChannel | "SYSTEM";
      senderId: string;
      senderName: string;
      nation?: Nation;
      text: string;
    }
  // M3
  | { type: "PLAYER_PROGRESS"; level: number; xp: number; xpToNext: number; gained: number }
  | { type: "LEVEL_UP"; entityId: string; level: number }
  | { type: "LOOT_STATE"; loot: LootView[] }
  | { type: "LOOT_RESULT"; success: boolean; message: string }
  | { type: "SHOP_LIST"; npcId: string; name: string; sellRatePct: number; items: ShopItemView[] }
  | { type: "SHOP_RESULT"; op: "BUY" | "SELL"; success: boolean; message: string }
  | {
      type: "STAT_UPDATE";
      stats: PlayerStatsData;
      message?: string;
    };

export interface PlayerStatsData {
  str: number;
  hp: number;
  dex: number;
  int: number;
  mp: number;
  statPoints: number;
  skillPoints: number;
  apBonus: number;
  defBonus: number;
  maxHpBonus: number;
  maxMpBonus: number;
}

export * from "./world";
export * from "./worldLayout";
