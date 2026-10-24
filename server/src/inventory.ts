import {
  CharacterClass,
  InventoryEntry,
  PlayerPublicState,
  ServerPacket,
} from "@trwebko/shared";
import { anvilNoahCost, koDatabase } from "./db/koDatabase.js";

/**
 * Faz 4 - Sunucu yetkili envanter ve Magic Anvil.
 * İstemci yalnızca { EQUIP_ITEM | UPGRADE_ITEM, itemNum } ister. Sahiplik, sınıf kısıtı,
 * BUS / Trina / Noah tüketimi ve başarı zarı burada, sunucuda çözülür.
 */

const CONSUMABLE_KIND = 255;
const START_GOLD = 25_000_000;

export interface PlayerInventory {
  items: number[]; // Sahip olunan silah numaraları
  gold: number;
  busCount: number;
  trinaCount: number;
  equippedNum: number | null;
}

export function createInventory(charClass: CharacterClass): PlayerInventory {
  const items =
    charClass === CharacterClass.ROGUE
      ? [111150004, 168210003] // Mirage Dagger +4, Iron Bow +3
      : [156210005, 156210003]; // Raptor +5, Raptor +3
  return { items, gold: START_GOLD, busCount: 10, trinaCount: 3, equippedNum: items[0] };
}

export function inventoryPacket(inv: PlayerInventory): ServerPacket {
  const entries: InventoryEntry[] = [];
  for (const num of inv.items) {
    const row = koDatabase.getItem(num);
    if (!row) continue;
    entries.push({
      num,
      strName: row.strName,
      damage: row.damage,
      ac: row.ac,
      upgradeGrade: row.upgradeGrade,
      glowType: row.glowType,
      equipped: inv.equippedNum === num,
    });
  }
  return { type: "INVENTORY", items: entries, gold: inv.gold, busCount: inv.busCount, trinaCount: inv.trinaCount };
}

/** Kuşanılan silahı herkese görünen duruma ve savaş hasarına yansıtır. */
export function applyEquipment(inv: PlayerInventory, state: PlayerPublicState): number {
  const row = inv.equippedNum !== null ? koDatabase.getItem(inv.equippedNum) : undefined;
  state.weaponGrade = row?.upgradeGrade ?? 0;
  state.weaponGlow = row?.glowType ?? "NONE";
  return row?.damage ?? 0; // Savaş hesabına eklenen silah hasarı
}

export function equipItem(inv: PlayerInventory, state: PlayerPublicState, itemNum: number): boolean {
  if (!Number.isInteger(itemNum) || !inv.items.includes(itemNum)) return false;
  const row = koDatabase.getItem(itemNum);
  if (!row || row.kind === CONSUMABLE_KIND) return false;
  if (row.charClass !== 0 && row.charClass !== state.charClass) return false; // Sınıf kısıtı
  inv.equippedNum = itemNum;
  return true;
}

export function upgradeItem(
  inv: PlayerInventory,
  itemNum: number,
  useTrina: boolean
): Extract<ServerPacket, { type: "ANVIL_RESULT" }> {
  const fail = (message: string) =>
    ({ type: "ANVIL_RESULT", success: false, message, oldItemNum: itemNum, newItemNum: itemNum }) as const;

  const row = koDatabase.getItem(itemNum);
  if (!Number.isInteger(itemNum) || !inv.items.includes(itemNum) || !row) return fail("Bu eşya sende yok.");
  if (row.kind === CONSUMABLE_KIND) return fail("Bu eşya yükseltilemez.");
  if (row.upgradeGrade >= 9) return fail(`${row.strName} zaten +9 (maksimum).`);

  const cost = anvilNoahCost(row.upgradeGrade);
  if (cost === undefined) return fail("Bu eşya için yükseltme tablosu yok.");
  if (inv.busCount < 1) return fail("Yeterli Blessed Upgrade Scroll (BUS) yok.");
  if (inv.gold < cost) return fail(`Yetersiz Noah (gerekli: ${cost.toLocaleString("tr-TR")}).`);
  if (useTrina && inv.trinaCount < 1) return fail("Trina's Piece yok.");

  // Malzemeler zar atılmadan önce tüketilir (başarısız olsa da geri gelmez)
  inv.busCount -= 1;
  inv.gold -= cost;
  if (useTrina) inv.trinaCount -= 1;

  const result = koDatabase.attemptAnvilUpgrade(itemNum, useTrina);
  const idx = inv.items.indexOf(itemNum);
  if (result.success && result.newItem) {
    inv.items[idx] = result.newItem.num;
    if (inv.equippedNum === itemNum) inv.equippedNum = result.newItem.num;
    return { type: "ANVIL_RESULT", success: true, message: result.message, oldItemNum: itemNum, newItemNum: result.newItem.num };
  }
  // Başarısız: eşya yanar
  inv.items.splice(idx, 1);
  if (inv.equippedNum === itemNum) inv.equippedNum = null;
  return { type: "ANVIL_RESULT", success: false, message: result.message, oldItemNum: itemNum, newItemNum: null };
}
