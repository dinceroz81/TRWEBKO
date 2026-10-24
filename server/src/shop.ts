import { CharacterClass, SHOP_NPC, SHOP_SELL_RATE_PCT, ServerPacket, ShopItemView } from "@trwebko/shared";
import { koDatabase } from "./db/koDatabase.js";
import type { PlayerInventory } from "./inventory.js";
import { MAX_STACK, addItem, canAddItem, countItem, removeItem } from "./itemOps.js";

/**
 * M3 - NPC dükkânı. Fiyatlar yalnızca `koDatabase` buyPrice'tan gelir; istemci fiyat/Noah bildiremez.
 * Noah, envanter doğası, sınıf kısıtı ve miktar tamamen sunucuda doğrulanır.
 */

const CONSUMABLE_KIND = 255;
const MAX_NOAH = 2_000_000_000;

const SHOPS: Record<string, { name: string; items: number[] }> = {
  [SHOP_NPC.id]: {
    name: SHOP_NPC.name,
    items: [111210001, 111210002, 111150001, 111150002, 156210001, 156210002, 168210001, 168210002, 379021000, 700002000],
  },
};

export interface ShopOutcome {
  success: boolean;
  message: string;
}

export function sellPrice(itemNum: number): number {
  const row = koDatabase.getItem(itemNum);
  return row ? Math.max(1, Math.floor((row.buyPrice * SHOP_SELL_RATE_PCT) / 100)) : 0;
}

function usable(classId: number, itemNum: number): boolean {
  const row = koDatabase.getItem(itemNum);
  return !!row && (row.kind === CONSUMABLE_KIND || row.charClass === 0 || row.charClass === classId);
}

export function shopListPacket(npcId: string, charClass: CharacterClass): ServerPacket | null {
  const shop = SHOPS[npcId];
  if (!shop) return null;
  const items: ShopItemView[] = [];
  for (const num of shop.items) {
    const row = koDatabase.getItem(num);
    if (!row || !usable(charClass, num)) continue;
    items.push({ itemNum: num, strName: row.strName, price: row.buyPrice, damage: row.damage, upgradeGrade: row.upgradeGrade, glowType: row.glowType });
  }
  return { type: "SHOP_LIST", npcId, name: shop.name, sellRatePct: SHOP_SELL_RATE_PCT, items };
}

function stackable(itemNum: number): boolean {
  return koDatabase.getItem(itemNum)?.kind === CONSUMABLE_KIND;
}

export function buyItem(inv: PlayerInventory, charClass: CharacterClass, npcId: string, itemNum: number, qty: number): ShopOutcome {
  const fail = (message: string): ShopOutcome => ({ success: false, message });
  const shop = SHOPS[npcId];
  if (!shop) return fail("Böyle bir tüccar yok.");
  const row = koDatabase.getItem(itemNum);
  if (!Number.isInteger(itemNum) || !row || !shop.items.includes(itemNum)) return fail("Bu eşya burada satılmıyor.");
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_STACK) return fail("Geçersiz miktar.");
  if (!stackable(itemNum) && qty !== 1) return fail("Silahlar tek tek satın alınır.");
  if (!usable(charClass, itemNum)) return fail("Sınıfın bu eşyayı kullanamaz.");
  const total = row.buyPrice * qty;
  if (inv.gold < total) return fail(`Yetersiz Noah (gerekli: ${total.toLocaleString("tr-TR")}).`);
  if (!canAddItem(inv, itemNum, qty)) return fail("Envanterin dolu.");
  inv.gold -= total;
  addItem(inv, itemNum, qty);
  return { success: true, message: `${row.strName} x${qty} satın alındı (-${total.toLocaleString("tr-TR")} Noah).` };
}

export function sellItem(inv: PlayerInventory, npcId: string, itemNum: number, qty: number): ShopOutcome {
  const fail = (message: string): ShopOutcome => ({ success: false, message });
  if (!SHOPS[npcId]) return fail("Böyle bir tüccar yok.");
  const row = koDatabase.getItem(itemNum);
  if (!Number.isInteger(itemNum) || !row) return fail("Geçersiz eşya.");
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_STACK) return fail("Geçersiz miktar.");
  if (!stackable(itemNum) && qty !== 1) return fail("Silahlar tek tek satılır.");
  if (countItem(inv, itemNum) < qty) return fail("Bu eşya sende yok.");
  const total = sellPrice(itemNum) * qty;
  if (inv.gold + total > MAX_NOAH) return fail("Noah sınırına ulaşırsın.");
  if (!removeItem(inv, itemNum, qty)) return fail("Kuşanılan eşya satılamaz.");
  inv.gold += total;
  return { success: true, message: `${row.strName} x${qty} satıldı (+${total.toLocaleString("tr-TR")} Noah).` };
}
