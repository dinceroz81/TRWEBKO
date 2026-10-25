import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CharacterClass } from "@trwebko/shared";
import {
  START_POTIONS,
  applyEquipment,
  createInventory,
  equipItem,
  inventoryPacket,
  isPotionSkill,
  normalizeInventory,
  takePotion,
  upgradeItem,
} from "../src/inventory.js";
import { anvilNoahCost, KoDatabase, koDatabase } from "../src/db/koDatabase.js";
import { makePlayer } from "./helpers.js";

const BUS_NUM = 379021000;
const RAPTOR = (g: number) => 156210000 + g;
const roll = (r: number) => vi.spyOn(Math, "random").mockReturnValue(r);

afterEach(() => vi.restoreAllMocks());

describe("equipItem", () => {
  it("sahip olunmayan eşya kuşanılamaz", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    const st = makePlayer("w");
    expect(equipItem(inv, st, RAPTOR(9))).toBe(false);
    expect(inv.equippedNum).toBe(RAPTOR(5));
  });

  it("geçersiz (tam sayı olmayan) numara reddedilir", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    expect(equipItem(inv, makePlayer("w"), 1.5)).toBe(false);
    expect(equipItem(inv, makePlayer("w"), NaN)).toBe(false);
  });

  it("sahip olunan uygun silah kuşanılır", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    expect(equipItem(inv, makePlayer("w"), RAPTOR(3))).toBe(true);
    expect(inv.equippedNum).toBe(RAPTOR(3));
  });

  it("sınıf kısıtı: rogue warrior silahını kuşanamaz", () => {
    const inv = createInventory(CharacterClass.ROGUE);
    inv.items.push(RAPTOR(5)); // sahipliği olsa bile
    const before = inv.equippedNum;
    expect(equipItem(inv, makePlayer("r", { charClass: CharacterClass.ROGUE }), RAPTOR(5))).toBe(false);
    expect(inv.equippedNum).toBe(before);
  });

  it("sınıf kısıtı: warrior rogue silahını kuşanamaz", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.items.push(111150004);
    expect(equipItem(inv, makePlayer("w"), 111150004)).toBe(false);
  });

  it("tüketilebilir eşya (BUS) kuşanılamaz", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.items.push(BUS_NUM);
    expect(equipItem(inv, makePlayer("w"), BUS_NUM)).toBe(false);
  });

  it("applyEquipment silah hasarı ve parlamayı duruma yazar", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.items.push(RAPTOR(9));
    inv.equippedNum = RAPTOR(9);
    const st = makePlayer("w");
    const dmg = applyEquipment(inv, st);
    expect(dmg).toBe(koDatabase.getItem(RAPTOR(9))!.damage);
    expect(st.weaponGrade).toBe(9);
    expect(st.weaponGlow).toBe("REBIRTH");
  });

  it("silahsız kalınca hasar 0 ve parlama yok", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.equippedNum = null;
    const st = makePlayer("w");
    expect(applyEquipment(inv, st)).toBe(0);
    expect(st.weaponGrade).toBe(0);
    expect(st.weaponGlow).toBe("NONE");
  });

  it("inventoryPacket yalnızca tablodaki eşyaları ve kuşanılanı işaretler", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.items.push(42); // tabloda yok
    const p = inventoryPacket(inv) as any;
    expect(p.items).toHaveLength(2);
    expect(p.items.filter((i: any) => i.equipped)).toHaveLength(1);
  });
});

describe("upgradeItem (Magic Anvil)", () => {
  it("sahip olunmayan eşya yükseltilemez ve malzeme harcanmaz", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    const r = upgradeItem(inv, RAPTOR(8), false);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/sende yok/);
    expect(inv.busCount).toBe(10);
  });

  it("başarı: BUS ve Noah tüketilir, Trina kullanılmazsa korunur, eşya +1 olur", () => {
    roll(0);
    const inv = createInventory(CharacterClass.WARRIOR);
    const gold = inv.gold;
    const r = upgradeItem(inv, RAPTOR(5), false);
    expect(r).toMatchObject({ success: true, oldItemNum: RAPTOR(5), newItemNum: RAPTOR(6) });
    expect(inv.items).toContain(RAPTOR(6));
    expect(inv.items).not.toContain(RAPTOR(5));
    expect(inv.equippedNum).toBe(RAPTOR(6));
    expect(inv.busCount).toBe(9);
    expect(inv.trinaCount).toBe(3);
    expect(inv.gold).toBe(gold - anvilNoahCost(5)!);
  });

  it("Trina kullanılırsa 1 adet tüketilir", () => {
    roll(0);
    const inv = createInventory(CharacterClass.WARRIOR);
    upgradeItem(inv, RAPTOR(5), true);
    expect(inv.trinaCount).toBe(2);
  });

  it("BUS yoksa reddedilir", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.busCount = 0;
    const r = upgradeItem(inv, RAPTOR(5), false);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/BUS/);
    expect(inv.gold).toBeGreaterThan(0);
  });

  it("Noah yetersizse reddedilir, BUS harcanmaz", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.gold = 239_999;
    const r = upgradeItem(inv, RAPTOR(5), false);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/Noah/);
    expect(inv.busCount).toBe(10);
  });

  it("Trina istenip yoksa reddedilir, hiçbir şey harcanmaz", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.trinaCount = 0;
    const gold = inv.gold;
    const r = upgradeItem(inv, RAPTOR(5), true);
    expect(r.success).toBe(false);
    expect(inv.busCount).toBe(10);
    expect(inv.gold).toBe(gold);
  });

  it("+9 üst sınır: yükseltme reddedilir, malzeme harcanmaz", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.items.push(RAPTOR(9));
    const r = upgradeItem(inv, RAPTOR(9), false);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/\+9/);
    expect(inv.busCount).toBe(10);
  });

  it("+8 -> +9 başarılı olunca +9 olur ve tekrar yükseltilemez", () => {
    roll(0);
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.items.push(RAPTOR(8));
    expect(upgradeItem(inv, RAPTOR(8), false).newItemNum).toBe(RAPTOR(9));
    expect(upgradeItem(inv, RAPTOR(9), false).success).toBe(false);
  });

  it("başarısızlıkta eşya yanar, kuşanılan boşalır, malzeme yine de gider", () => {
    roll(0.99);
    const inv = createInventory(CharacterClass.WARRIOR);
    const gold = inv.gold;
    const r = upgradeItem(inv, RAPTOR(5), false);
    expect(r).toMatchObject({ success: false, oldItemNum: RAPTOR(5), newItemNum: null });
    expect(inv.items).not.toContain(RAPTOR(5));
    expect(inv.items).toContain(RAPTOR(3));
    expect(inv.equippedNum).toBeNull();
    expect(inv.busCount).toBe(9);
    expect(inv.gold).toBe(gold - 240_000);
  });

  it("kuşanılmayan eşya yanarsa kuşanılan silah korunur", () => {
    roll(0.99);
    const inv = createInventory(CharacterClass.WARRIOR);
    upgradeItem(inv, RAPTOR(3), false);
    expect(inv.equippedNum).toBe(RAPTOR(5));
  });

  it("tüketilebilir eşya yükseltilemez", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.items.push(BUS_NUM);
    expect(upgradeItem(inv, BUS_NUM, false).success).toBe(false);
    expect(inv.busCount).toBe(10);
  });
});

describe("koDatabase.attemptAnvilUpgrade", () => {
  it("+8 -> +9: Trina oranı %2.5'ten %6'ya çıkarır (sınır zarları)", () => {
    roll(0.05); // rollBp = 501
    expect(koDatabase.attemptAnvilUpgrade(RAPTOR(8), false).success).toBe(false);
    expect(koDatabase.attemptAnvilUpgrade(RAPTOR(8), true).success).toBe(true);
  });

  it("%100 basamaklarda en yüksek zar bile başarılı", () => {
    roll(0.9999); // rollBp = 10000
    expect(koDatabase.attemptAnvilUpgrade(RAPTOR(1), false).success).toBe(true);
  });

  it("oran tam sınırda: roll == şans başarılı, bir üstü başarısız", () => {
    roll(0.0249); // floor(249)+1 = 250 -> %2.5 sınırı
    expect(koDatabase.attemptAnvilUpgrade(RAPTOR(8), false).success).toBe(true);
    roll(0.025); // 251
    expect(koDatabase.attemptAnvilUpgrade(RAPTOR(8), false).success).toBe(false);
  });

  it("+9 ve tüketilebilirler yükseltilemez, bilinmeyen id hata fırlatır", () => {
    expect(koDatabase.attemptAnvilUpgrade(RAPTOR(9)).success).toBe(false);
    expect(koDatabase.attemptAnvilUpgrade(BUS_NUM).success).toBe(false);
    expect(() => koDatabase.attemptAnvilUpgrade(1)).toThrow();
  });

  it("anvilNoahCost +9 için tanımsız", () => {
    expect(anvilNoahCost(9)).toBeUndefined();
    expect(anvilNoahCost(8)).toBe(240_000);
  });

  it("ITEM tablosu bütünlüğü: her +g eşyasının +g+1 halefi var ve hasar artıyor", () => {
    const db = new KoDatabase();
    for (const base of [111210000, 156210000, 111150000, 168210000]) {
      for (let g = 1; g < 9; g++) {
        const a = db.getItem(base + g)!;
        const b = db.getItem(base + g + 1)!;
        expect(b.upgradeGrade).toBe(a.upgradeGrade + 1);
        expect(b.damage).toBeGreaterThan(a.damage);
      }
    }
  });
});

beforeEach(() => vi.restoreAllMocks());

describe("O3: pot stoğu", () => {
  it("yeni envanter başlangıç stoğuyla gelir ve INVENTORY paketinde sayılar bulunur", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    expect(inv).toMatchObject(START_POTIONS);
    expect(inventoryPacket(inv)).toMatchObject({ hpPotCount: 100, mpPotCount: 100, minorCount: 50 });
  });

  it("takePotion kullanımda düşer, stok bitince false döner ve negatife inmez", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    inv.hpPots = 2;
    expect(takePotion(inv, 5)).toBe(true);
    expect(takePotion(inv, 5)).toBe(true);
    expect(takePotion(inv, 5)).toBe(false);
    expect(inv.hpPots).toBe(0);
    expect(inv.mpPots).toBe(100); // diğer stoklar etkilenmez
    expect(takePotion(inv, 6)).toBe(true);
    expect(inv.mpPots).toBe(99);
    expect(takePotion(inv, 7)).toBe(true);
    expect(inv.minorPots).toBe(49);
  });

  it("pot olmayan skill stok tüketmez", () => {
    const inv = createInventory(CharacterClass.WARRIOR);
    expect(isPotionSkill(0)).toBe(false);
    expect(isPotionSkill(5)).toBe(true);
    expect(isPotionSkill("toString" as any)).toBe(false);
    expect(takePotion(inv, 0)).toBe(true);
    expect({ h: inv.hpPots, m: inv.mpPots, n: inv.minorPots }).toEqual({ h: 100, m: 100, n: 50 });
  });

  it("eski/bozuk kayıtlar normalize edilir", () => {
    const old = { items: [], gold: 0, busCount: 0, trinaCount: 0, equippedNum: null } as any;
    expect(normalizeInventory(old)).toMatchObject(START_POTIONS);
    const bad = normalizeInventory({ ...old, hpPots: -5, mpPots: 1.5, minorPots: "9" });
    expect(bad).toMatchObject(START_POTIONS);
    expect(normalizeInventory({ ...old, hpPots: 7, mpPots: 0, minorPots: 3 })).toMatchObject({ hpPots: 7, mpPots: 0, minorPots: 3 });
    expect(normalizeInventory({ ...old, hpPots: 1e9 }).hpPots).toBe(9999);
  });
});
