import { koDatabase } from "./db/koDatabase.js";
import type { PlayerInventory } from "./inventory.js";

/**
 * M3 - Envantere eşya ekleme/çıkarma. BUS ve Trina sayaçtır, silahlar `items` listesindedir.
 * Tüm çağrılar sunucuda; geçersiz eşya/miktar `false` döner ve hiçbir şeyi değiştirmez.
 */

export const BUS_NUM = 379021000;
export const TRINA_NUM = 700002000;
export const MAX_ITEMS = 40;
export const MAX_STACK = 99;

export function isKnownItem(num: unknown): num is number {
  return typeof num === "number" && Number.isInteger(num) && koDatabase.getItem(num) !== undefined;
}

export function countItem(inv: PlayerInventory, num: number): number {
  if (num === BUS_NUM) return inv.busCount;
  if (num === TRINA_NUM) return inv.trinaCount;
  return inv.items.filter((n) => n === num).length;
}

export function canAddItem(inv: PlayerInventory, num: number, qty: number): boolean {
  if (!isKnownItem(num) || !Number.isInteger(qty) || qty < 1 || qty > MAX_STACK) return false;
  if (num === BUS_NUM) return inv.busCount + qty <= 9999;
  if (num === TRINA_NUM) return inv.trinaCount + qty <= 9999;
  return inv.items.length + qty <= MAX_ITEMS;
}

export function addItem(inv: PlayerInventory, num: number, qty = 1): boolean {
  if (!canAddItem(inv, num, qty)) return false;
  if (num === BUS_NUM) inv.busCount += qty;
  else if (num === TRINA_NUM) inv.trinaCount += qty;
  else for (let i = 0; i < qty; i++) inv.items.push(num);
  return true;
}

/** Kuşanılan tek kopya satılamaz/atılamaz. */
export function removeItem(inv: PlayerInventory, num: number, qty = 1): boolean {
  if (!Number.isInteger(qty) || qty < 1 || countItem(inv, num) < qty) return false;
  if (num === BUS_NUM) inv.busCount -= qty;
  else if (num === TRINA_NUM) inv.trinaCount -= qty;
  else {
    if (inv.equippedNum === num && countItem(inv, num) - qty < 1) return false;
    for (let i = 0; i < qty; i++) inv.items.splice(inv.items.indexOf(num), 1);
  }
  return true;
}
