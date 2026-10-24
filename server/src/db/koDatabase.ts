/**
 * TRWEBKO - Sunucu Yetkili Veritabanı & Tablo Yöneticisi (Faz 4 Hazırlığı)
 * Klasik KO `ITEM`, `ITEM_UPGRADE`, `USERDATA` ve Magic Anvil (+1 -> +9) basma
 * kurallarını sunucu belleğinde ve MySQL (`server/db/schema.sql`) uyumlu olarak yönetir.
 *
 * KURAL (Zero Client Trust): İstemciye asla item AP, AC veya basma oranı sorulmaz;
 * tüm hesaplama sunucu belleğindeki bu tablolardan yapılır.
 */

export type GlowEffectType = "NONE" | "FLAME" | "GLACIER" | "LIGHTNING" | "POISON" | "REBIRTH";

export interface KoItemRow {
  num: number;
  strName: string;
  kind: number;
  slot: number;
  charClass: number;
  damage: number;
  delay: number;
  rangeDm: number;
  ac: number;
  buyPrice: number;
  flameDamage: number;
  glacierDamage: number;
  lightningDamage: number;
  poisonDamage: number;
  upgradeGrade: number;
  glowType: GlowEffectType;
}

export interface AnvilUpgradeResult {
  success: boolean;
  oldItem: KoItemRow;
  newItem: KoItemRow | null; // Yanarsa null döner
  chancePct: number;
  rollPct: number;
  message: string;
}

/** Sunucu belleğinde tutulan otoriter ITEM tablosu (`server/db/seed_data.sql` ile birebir uyumlu) */
const AUTHORITATIVE_ITEMS: KoItemRow[] = [
  // Shard +1 .. +9 (Base ID: 111210000 + grade)
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g): KoItemRow => ({
    num: 111210000 + g,
    strName: `Shard (+${g})`,
    kind: 11,
    slot: 0,
    charClass: 102,
    damage: 55 + g * 5 + (g >= 8 ? (g - 7) * 5 : 0),
    delay: 100,
    rangeDm: 15,
    ac: 0,
    buyPrice: g >= 8 ? 75_000_000 * (g - 7) : 1_500_000 * g,
    flameDamage: g >= 6 ? g * 10 : 0,
    glacierDamage: 0,
    lightningDamage: 0,
    poisonDamage: 0,
    upgradeGrade: g,
    glowType: g >= 9 ? "REBIRTH" : g >= 8 ? "FLAME" : g === 7 ? "POISON" : "NONE",
  })),
  // Raptor +1 .. +9 (Base ID: 156210000 + grade)
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g): KoItemRow => ({
    num: 156210000 + g,
    strName: `Raptor (+${g})`,
    kind: 52,
    slot: 4,
    charClass: 101,
    damage: 115 + g * 8 + (g >= 8 ? (g - 7) * 10 : 0),
    delay: 150,
    rangeDm: 25,
    ac: 0,
    buyPrice: g >= 8 ? 95_000_000 * (g - 7) : 2_000_000 * g,
    flameDamage: g >= 6 ? g * 10 : 0,
    glacierDamage: 0,
    lightningDamage: 0,
    poisonDamage: 0,
    upgradeGrade: g,
    glowType: g >= 9 ? "REBIRTH" : g >= 7 ? "FLAME" : "NONE",
  })),
  // Mirage Dagger +1 .. +9 (Base ID: 111150000 + grade)
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g): KoItemRow => ({
    num: 111150000 + g,
    strName: `Mirage Dagger (+${g})`,
    kind: 11,
    slot: 0,
    charClass: 102,
    damage: 48 + g * 4 + (g >= 8 ? 5 : 0),
    delay: 100,
    rangeDm: 15,
    ac: 0,
    buyPrice: g >= 8 ? 30_000_000 * (g - 7) : 800_000 * g,
    flameDamage: 0,
    glacierDamage: g >= 6 ? g * 10 : 0,
    lightningDamage: 0,
    poisonDamage: 0,
    upgradeGrade: g,
    glowType: g >= 9 ? "REBIRTH" : g >= 7 ? "GLACIER" : "NONE",
  })),
  // Iron Bow +1 .. +9 (Base ID: 168210000 + grade)
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g): KoItemRow => ({
    num: 168210000 + g,
    strName: `Iron Bow (+${g})`,
    kind: 70,
    slot: 2,
    charClass: 102,
    damage: 85 + g * 6,
    delay: 140,
    rangeDm: 400,
    ac: 0,
    buyPrice: g >= 8 ? 50_000_000 * (g - 7) : 1_200_000 * g,
    flameDamage: 0,
    glacierDamage: 0,
    lightningDamage: g >= 6 ? g * 10 : 0,
    poisonDamage: 0,
    upgradeGrade: g,
    glowType: g >= 9 ? "REBIRTH" : g >= 7 ? "LIGHTNING" : "NONE",
  })),
  // Parşömenler ve İksirler
  {
    num: 379021000,
    strName: "Blessed Upgrade Scroll (BUS)",
    kind: 255,
    slot: 14,
    charClass: 0,
    damage: 0,
    delay: 0,
    rangeDm: 0,
    ac: 0,
    buyPrice: 2_400_000,
    flameDamage: 0,
    glacierDamage: 0,
    lightningDamage: 0,
    poisonDamage: 0,
    upgradeGrade: 1,
    glowType: "NONE",
  },
  {
    num: 700002000,
    strName: "Trina's Piece",
    kind: 255,
    slot: 14,
    charClass: 0,
    damage: 0,
    delay: 0,
    rangeDm: 0,
    ac: 0,
    buyPrice: 25_000_000,
    flameDamage: 0,
    glacierDamage: 0,
    lightningDamage: 0,
    poisonDamage: 0,
    upgradeGrade: 1,
    glowType: "NONE",
  },
];

/** Magic Anvil BUS Başarı Oranları (10000 baz puan üzerinden, `ITEM_UPGRADE` tablosu ile birebir) */
const ANVIL_UPGRADE_RATES: Record<number, { baseRateBp: number; trinaBonusBp: number; reqNoah: number }> = {
  1: { baseRateBp: 10000, trinaBonusBp: 0, reqNoah: 240_000 }, // +1 -> +2 (%100)
  2: { baseRateBp: 10000, trinaBonusBp: 0, reqNoah: 240_000 }, // +2 -> +3 (%100)
  3: { baseRateBp: 7500, trinaBonusBp: 2500, reqNoah: 240_000 }, // +3 -> +4 (%75 / Trina %100)
  4: { baseRateBp: 5500, trinaBonusBp: 2500, reqNoah: 240_000 }, // +4 -> +5 (%55 / Trina %80)
  5: { baseRateBp: 4000, trinaBonusBp: 2000, reqNoah: 240_000 }, // +5 -> +6 (%40 / Trina %60)
  6: { baseRateBp: 2200, trinaBonusBp: 1500, reqNoah: 240_000 }, // +6 -> +7 (%22 / Trina %37)
  7: { baseRateBp: 800, trinaBonusBp: 700, reqNoah: 240_000 }, // +7 -> +8 (%8 / Trina %15)
  8: { baseRateBp: 250, trinaBonusBp: 350, reqNoah: 240_000 }, // +8 -> +9 (%2.5 / Trina %6)
};

/** Bir basma denemesinin Noah bedeli (sunucu tahsil eder). */
export function anvilNoahCost(fromGrade: number): number | undefined {
  return ANVIL_UPGRADE_RATES[fromGrade]?.reqNoah;
}

export class KoDatabase {
  private readonly itemsById = new Map<number, KoItemRow>();

  constructor() {
    for (const row of AUTHORITATIVE_ITEMS) {
      this.itemsById.set(row.num, row);
    }
  }

  public getItem(num: number): KoItemRow | undefined {
    return this.itemsById.get(num);
  }

  public getAllItems(): KoItemRow[] {
    return Array.from(this.itemsById.values());
  }

  /**
   * Sunucu Yetkili Magic Anvil (+1 -> +9) Upgrade Hesaplaması
   */
  public attemptAnvilUpgrade(itemNum: number, useTrina = false): AnvilUpgradeResult {
    const currentItem = this.itemsById.get(itemNum);
    if (!currentItem) {
      throw new Error(`Geçersiz eşya ID: ${itemNum}`);
    }

    const fromGrade = currentItem.upgradeGrade;
    if (fromGrade >= 9 || currentItem.kind === 255) {
      return {
        success: false,
        oldItem: currentItem,
        newItem: currentItem,
        chancePct: 0,
        rollPct: 100,
        message: `${currentItem.strName} daha fazla yükseltilemez (+9 Maksimum)!`,
      };
    }

    const nextItemNum = itemNum + 1;
    const nextItem = this.itemsById.get(nextItemNum);
    const rateRow = ANVIL_UPGRADE_RATES[fromGrade];
    if (!nextItem || !rateRow) {
      return {
        success: false,
        oldItem: currentItem,
        newItem: currentItem,
        chancePct: 0,
        rollPct: 100,
        message: `${currentItem.strName} için yükseltme tablosu bulunamadı.`,
      };
    }

    const totalRateBp = Math.min(
      10000,
      rateRow.baseRateBp + (useTrina ? rateRow.trinaBonusBp : 0)
    );
    const rollBp = Math.floor(Math.random() * 10000) + 1;
    const success = rollBp <= totalRateBp;

    const chancePct = Number((totalRateBp / 100).toFixed(1));
    const rollPct = Number((rollBp / 100).toFixed(1));

    if (success) {
      return {
        success: true,
        oldItem: currentItem,
        newItem: nextItem,
        chancePct,
        rollPct,
        message: `[Magic Anvil] TEBRİKLER! ${currentItem.strName} -> ${nextItem.strName} yükseltmesi BAŞARILI! (%${chancePct} şans)`,
      };
    }

    return {
      success: false,
      oldItem: currentItem,
      newItem: null,
      chancePct,
      rollPct,
      message: `[Magic Anvil] BAŞARISIZ! ${currentItem.strName} Anvil'de yandı ve yok oldu... (%${chancePct} şans)`,
    };
  }
}

export const koDatabase = new KoDatabase();
