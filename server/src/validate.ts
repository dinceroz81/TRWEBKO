import type { ClientPacket } from "@trwebko/shared";

/**
 * M3 - Yeni paketler için çalışma zamanı şema doğrulaması (docs/ANTICHEAT_REVIEW.md O6).
 * Bilinmeyen/eksik alan, yanlış tip ve aralık dışı sayı => null (paket sessizce düşer).
 */

export type PvePacket = Extract<ClientPacket, { type: "PICKUP_LOOT" | "NPC_SHOP_LIST" | "BUY_ITEM" | "SELL_ITEM" }>;

const ID_RE = /^[a-z0-9_]{1,32}$/;

const SCHEMA: Record<PvePacket["type"], Record<string, "id" | "item" | "qty">> = {
  PICKUP_LOOT: { lootId: "id" },
  NPC_SHOP_LIST: { npcId: "id" },
  BUY_ITEM: { npcId: "id", itemNum: "item", qty: "qty" },
  SELL_ITEM: { npcId: "id", itemNum: "item", qty: "qty" },
};

function validField(kind: "id" | "item" | "qty", v: unknown): boolean {
  if (kind === "id") return typeof v === "string" && ID_RE.test(v);
  if (typeof v !== "number" || !Number.isSafeInteger(v)) return false;
  return kind === "item" ? v >= 1 && v <= 2_000_000_000 : v >= 1 && v <= 99;
}

export function parsePvePacket(raw: unknown): PvePacket | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type;
  if (typeof type !== "string" || !Object.hasOwn(SCHEMA, type)) return null;
  const fields = SCHEMA[type as PvePacket["type"]];
  const keys = Object.keys(obj).filter((k) => k !== "type");
  if (keys.length !== Object.keys(fields).length) return null; // fazla/eksik alan
  for (const [key, kind] of Object.entries(fields)) {
    if (!validField(kind, obj[key])) return null;
  }
  return obj as PvePacket;
}

export function isPveType(type: unknown): boolean {
  return typeof type === "string" && Object.hasOwn(SCHEMA, type);
}
