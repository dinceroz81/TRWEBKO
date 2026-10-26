import { describe, expect, it } from "vitest";
import {
  createEmptyWallet,
  createEmptyBank,
  convertCurrency,
  depositCurrency,
  withdrawCurrency,
  depositItemToBank,
  withdrawItemFromBank,
  walletToSilver,
  BANK_SLOT_COUNT,
} from "@trwebko/shared";

describe("Para, Kuyumcu ve Banka Sistemi (Zero Client Trust)", () => {
  it("Cüzdan oluşturma ve toplam gümüş değeri hesabı", () => {
    const w = createEmptyWallet();
    expect(w.silver).toBe(0);
    expect(w.gold).toBe(0);
    expect(w.goldBar).toBe(0);

    w.silver = 500;
    w.gold = 2; // 2000
    w.goldBar = 1; // 1_000_000
    expect(walletToSilver(w)).toBe(1_002_500);
  });

  describe("Kuyumcu (Goldsmith) Dönüşüm Kuralları", () => {
    it("1000 Gümüş eritilerek 1 Altın elde edilir", () => {
      const w = { silver: 2500, gold: 0, goldBar: 0 };
      const res = convertCurrency(w, "SILVER_TO_GOLD", 2); // 2000 gümüş erit
      expect(res.success).toBe(true);
      expect(res.wallet.silver).toBe(500);
      expect(res.wallet.gold).toBe(2);
    });

    it("Yetersiz gümüş durumunda işlem reddedilir", () => {
      const w = { silver: 800, gold: 0, goldBar: 0 };
      const res = convertCurrency(w, "SILVER_TO_GOLD", 1);
      expect(res.success).toBe(false);
      expect(res.wallet.silver).toBe(800);
      expect(res.wallet.gold).toBe(0);
    });

    it("1 Altın bozdurularak 1000 Gümüş elde edilir", () => {
      const w = { silver: 100, gold: 3, goldBar: 0 };
      const res = convertCurrency(w, "GOLD_TO_SILVER", 1);
      expect(res.success).toBe(true);
      expect(res.wallet.gold).toBe(2);
      expect(res.wallet.silver).toBe(1100);
    });

    it("1000 Altın eritilerek 1 Külçe Altın (Gold Bar) elde edilir", () => {
      const w = { silver: 0, gold: 1200, goldBar: 0 };
      const res = convertCurrency(w, "GOLD_TO_BAR", 1);
      expect(res.success).toBe(true);
      expect(res.wallet.gold).toBe(200);
      expect(res.wallet.goldBar).toBe(1);
    });

    it("1 Külçe Altın bozdurularak 1000 Altın elde edilir", () => {
      const w = { silver: 0, gold: 50, goldBar: 2 };
      const res = convertCurrency(w, "BAR_TO_GOLD", 1);
      expect(res.success).toBe(true);
      expect(res.wallet.goldBar).toBe(1);
      expect(res.wallet.gold).toBe(1050);
    });
  });

  describe("Banka (Inn Hostess) Para ve Eşya Kasası", () => {
    it("Cüzdandan bankaya gümüş ve altın yatırma", () => {
      const w = { silver: 5000, gold: 10, goldBar: 1 };
      const b = createEmptyBank();

      const res = depositCurrency(w, b, "silver", 3000);
      expect(res.success).toBe(true);
      expect(res.wallet.silver).toBe(2000);
      expect(res.bank.bankSilver).toBe(3000);

      const resGold = depositCurrency(res.wallet, res.bank, "gold", 5);
      expect(resGold.success).toBe(true);
      expect(resGold.wallet.gold).toBe(5);
      expect(resGold.bank.bankGold).toBe(5);
    });

    it("Bankadan cüzdana para çekme", () => {
      const w = { silver: 100, gold: 0, goldBar: 0 };
      const b = { ...createEmptyBank(), bankSilver: 4000 };

      const res = withdrawCurrency(w, b, "silver", 2500);
      expect(res.success).toBe(true);
      expect(res.wallet.silver).toBe(2600);
      expect(res.bank.bankSilver).toBe(1500);
    });

    it("Bankada yetersiz bakiye varsa çekme reddedilir", () => {
      const w = { silver: 0, gold: 0, goldBar: 0 };
      const b = { ...createEmptyBank(), bankSilver: 500 };

      const res = withdrawCurrency(w, b, "silver", 1000);
      expect(res.success).toBe(false);
      expect(res.wallet.silver).toBe(0);
      expect(res.bank.bankSilver).toBe(500);
    });

    it("Banka 48 slot eşya kasalama ve geri alma", () => {
      const b = createEmptyBank();
      expect(b.bankSlots.length).toBe(BANK_SLOT_COUNT);

      const resDep = depositItemToBank(b, { itemId: 101, count: 50 });
      expect(resDep.success).toBe(true);
      expect(resDep.bank.bankSlots[0]).toEqual({ itemId: 101, count: 50 });

      const resWith = withdrawItemFromBank(resDep.bank, 0);
      expect(resWith.success).toBe(true);
      expect(resWith.item).toEqual({ itemId: 101, count: 50 });
      expect(resWith.bank.bankSlots[0]).toBeNull();
    });
  });

  describe("Para & Banka Paket Doğrulama (Runtime Schemas - O6)", () => {
    it("Geçerli dönüşüm ve banka paketleri doğrulanır", async () => {
      const { validateClientPacket } = await import("../src/validation.js");
      expect(validateClientPacket({ type: "CONVERT_CURRENCY", rule: "SILVER_TO_GOLD", count: 2 })).toBeTruthy();
      expect(validateClientPacket({ type: "REQUEST_BANK" })).toBeTruthy();
      expect(validateClientPacket({ type: "BANK_DEPOSIT", kind: "gold", count: 5 })).toBeTruthy();
      expect(validateClientPacket({ type: "BANK_WITHDRAW", kind: "silver", count: 1000 })).toBeTruthy();
      expect(validateClientPacket({ type: "BANK_DEPOSIT_ITEM", itemNum: 156210005 })).toBeTruthy();
      expect(validateClientPacket({ type: "BANK_WITHDRAW_ITEM", bankSlotIndex: 3 })).toBeTruthy();
    });

    it("Geçersiz veya zararlı alanlar içeren paketler reddedilir", async () => {
      const { validateClientPacket } = await import("../src/validation.js");
      // Bilinmeyen kural
      expect(validateClientPacket({ type: "CONVERT_CURRENCY", rule: "CHEAT_UNLIMITED", count: 10 })).toBeNull();
      // Negatif adet
      expect(validateClientPacket({ type: "BANK_DEPOSIT", kind: "gold", count: -5 })).toBeNull();
      // Geçersiz slot indeksi
      expect(validateClientPacket({ type: "BANK_WITHDRAW_ITEM", bankSlotIndex: 999 })).toBeNull();
      // Bilinmeyen ek enjeksiyon alanı
      expect(validateClientPacket({ type: "REQUEST_BANK", hack: true })).toBeNull();
    });
  });
});
