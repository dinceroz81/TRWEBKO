// ============================================================
// TRWEBKO — 3 Kademeli Para ve Banka Sistemi (Zero Client Trust)
// 1000 Gümüş = 1 Altın, 1000 Altın = 1 Külçe Altın (Gold Bar)
// ============================================================

export type CurrencyKind = "silver" | "gold" | "goldBar";

/** Cüzdan: Oyuncunun üzerinde taşıdığı para birimleri */
export interface Wallet {
  silver: number;  // Temel para birimi (Gümüş)
  gold: number;    // 1 Altın = 1000 Gümüş
  goldBar: number; // 1 Külçe = 1000 Altın = 1.000.000 Gümüş
}

export interface BankSlotItem {
  itemId: number;
  count: number;
  meta?: Record<string, unknown>;
}

export const BANK_SLOT_COUNT = 48;

/** Banka kasası */
export interface BankAccount {
  bankSilver: number;
  bankGold: number;
  bankGoldBar: number;
  bankSlots: Array<BankSlotItem | null>;
}

export const CURRENCY_RATES = {
  SILVER_PER_GOLD: 1_000,
  GOLD_PER_BAR: 1_000,
  SILVER_PER_BAR: 1_000_000,
} as const;

export const WALLET_LIMITS = {
  MAX_SILVER: 2_000_000_000,
  MAX_GOLD: 2_000_000,
  MAX_GOLD_BAR: 2_000,
} as const;

export const BANK_LIMITS = {
  MAX_SILVER: 2_000_000_000,
  MAX_GOLD: 2_000_000,
  MAX_GOLD_BAR: 2_000,
} as const;

export function createEmptyWallet(): Wallet {
  return { silver: 0, gold: 0, goldBar: 0 };
}

export function createEmptyBank(): BankAccount {
  return {
    bankSilver: 0,
    bankGold: 0,
    bankGoldBar: 0,
    bankSlots: new Array(BANK_SLOT_COUNT).fill(null),
  };
}

export function walletToSilver(w: Wallet): number {
  return w.silver + w.gold * CURRENCY_RATES.SILVER_PER_GOLD + w.goldBar * CURRENCY_RATES.SILVER_PER_BAR;
}

export function isSafeCount(n: unknown): n is number {
  return (
    typeof n === "number" &&
    Number.isFinite(n) &&
    Number.isInteger(n) &&
    n > 0 &&
    n <= Number.MAX_SAFE_INTEGER
  );
}

// ------------------------------------------------------------
// KUYUMCU (Goldsmith) DÖNÜŞÜM MOTORU
// ------------------------------------------------------------
export type ConversionRule =
  | "SILVER_TO_GOLD"
  | "GOLD_TO_SILVER"
  | "GOLD_TO_BAR"
  | "BAR_TO_GOLD";

interface RuleDef {
  from: CurrencyKind;
  to: CurrencyKind;
  cost: number;
  gain: number;
}

const RULES: Record<ConversionRule, RuleDef> = {
  SILVER_TO_GOLD: { from: "silver", to: "gold", cost: 1_000, gain: 1 },
  GOLD_TO_SILVER: { from: "gold", to: "silver", cost: 1, gain: 1_000 },
  GOLD_TO_BAR: { from: "gold", to: "goldBar", cost: 1_000, gain: 1 },
  BAR_TO_GOLD: { from: "goldBar", to: "gold", cost: 1, gain: 1_000 },
};

export function convertCurrency(
  wallet: Wallet,
  rule: ConversionRule,
  count: number
): { success: boolean; wallet: Wallet; message: string } {
  if (!isSafeCount(count)) {
    return { success: false, wallet, message: "Geçersiz adet." };
  }

  const def = RULES[rule];
  if (!def) {
    return { success: false, wallet, message: "Bilinmeyen dönüşüm kuralı." };
  }

  const totalCost = def.cost * count;
  const totalGain = def.gain * count;

  if (wallet[def.from] < totalCost) {
    const unitName = def.from === "silver" ? "Gümüş" : def.from === "gold" ? "Altın" : "Külçe Altın";
    return {
      success: false,
      wallet,
      message: `Yetersiz ${unitName}! Gerekli: ${totalCost}, Mevcut: ${wallet[def.from]}`,
    };
  }

  const next: Wallet = { ...wallet };
  next[def.from] -= totalCost;
  next[def.to] += totalGain;

  return { success: true, wallet: next, message: "Dönüşüm başarılı!" };
}

// ------------------------------------------------------------
// BANKA (Inn Hostess) YATIRMA VE ÇEKME İŞLEMLERİ
// ------------------------------------------------------------
const BANK_FIELD: Record<CurrencyKind, keyof Pick<BankAccount, "bankSilver" | "bankGold" | "bankGoldBar">> = {
  silver: "bankSilver",
  gold: "bankGold",
  goldBar: "bankGoldBar",
};

export function depositCurrency(
  wallet: Wallet,
  bank: BankAccount,
  kind: CurrencyKind,
  count: number
): { success: boolean; wallet: Wallet; bank: BankAccount; message: string } {
  if (!isSafeCount(count)) {
    return { success: false, wallet, bank, message: "Geçersiz miktar." };
  }

  const field = BANK_FIELD[kind];
  if (wallet[kind] < count) {
    return { success: false, wallet, bank, message: "Cüzdanda yeterli miktar yok." };
  }

  const nextWallet: Wallet = { ...wallet, [kind]: wallet[kind] - count };
  const nextBank: BankAccount = { ...bank, [field]: bank[field] + count };

  return { success: true, wallet: nextWallet, bank: nextBank, message: "Bankaya yatırıldı." };
}

export function withdrawCurrency(
  wallet: Wallet,
  bank: BankAccount,
  kind: CurrencyKind,
  count: number
): { success: boolean; wallet: Wallet; bank: BankAccount; message: string } {
  if (!isSafeCount(count)) {
    return { success: false, wallet, bank, message: "Geçersiz miktar." };
  }

  const field = BANK_FIELD[kind];
  if (bank[field] < count) {
    return { success: false, wallet, bank, message: "Bankada yeterli bakiye yok." };
  }

  const nextWallet: Wallet = { ...wallet, [kind]: wallet[kind] + count };
  const nextBank: BankAccount = { ...bank, [field]: bank[field] - count };

  return { success: true, wallet: nextWallet, bank: nextBank, message: "Bankadan çekildi." };
}

export function depositItemToBank(
  bank: BankAccount,
  item: BankSlotItem
): { success: boolean; bank: BankAccount; message: string } {
  const slots = bank.bankSlots.slice();
  const emptyIndex = slots.findIndex((s) => s === null);
  if (emptyIndex === -1) {
    return { success: false, bank, message: "Banka kasası tamamen dolu!" };
  }

  slots[emptyIndex] = { ...item };
  return { success: true, bank: { ...bank, bankSlots: slots }, message: "Eşya kasaya kaldırıldı." };
}

export function withdrawItemFromBank(
  bank: BankAccount,
  slotIndex: number
): { success: boolean; bank: BankAccount; item?: BankSlotItem; message: string } {
  if (slotIndex < 0 || slotIndex >= BANK_SLOT_COUNT || !bank.bankSlots[slotIndex]) {
    return { success: false, bank, message: "Kasada belirtilen slot boş." };
  }

  const slots = bank.bankSlots.slice();
  const item = slots[slotIndex]!;
  slots[slotIndex] = null;

  return { success: true, bank: { ...bank, bankSlots: slots }, item, message: "Eşya kasadan alındı." };
}
