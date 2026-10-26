import type { ClientPacket } from "@trwebko/shared";
import { isPveType, parsePvePacket } from "./validate.js";

/**
 * Gelen her istemci paketi için çalışma zamanı şema doğrulaması (docs/ANTICHEAT_REVIEW.md O6).
 * Bilinmeyen `type`, bilinmeyen/eksik alan, yanlış tip, sonsuz/NaN sayı, aralık ya da uzunluk aşımı => null.
 * Sunucu tek giriş noktası olarak `parseFrame`/`validateClientPacket` kullanır; geçen paket yansıtılabilir güvenli değerler taşır.
 */

type Field =
  | { k: "num"; min: number; max: number; opt?: boolean }
  | { k: "int"; min: number; max: number; opt?: boolean }
  | { k: "str"; min: number; max: number; re?: RegExp; opt?: boolean }
  | { k: "bool"; opt?: boolean }
  | { k: "enum"; values: readonly (string | number)[]; opt?: boolean };

const ENTITY_ID_RE = /^[A-Za-z0-9_]{1,40}$/;
const SEQ: Field = { k: "int", min: 0, max: 2_147_483_647 };
const COORD: Field = { k: "num", min: -1e4, max: 1e4 };
const DIR: Field = { k: "num", min: -1e3, max: 1e3 };
const ITEM_NUM: Field = { k: "int", min: 1, max: 2_000_000_000 };

const SCHEMAS: Record<string, Record<string, Field>> = {
  PING: { clientTime: { k: "num", min: 0, max: 1e15 } },
  MOVE_INPUT: { targetX: COORD, targetZ: COORD, seq: SEQ },
  MOVE_DIR: { dirX: DIR, dirZ: DIR, seq: SEQ },
  SELECT_TARGET: {
    mode: { k: "enum", values: ["NEAREST", "CLEAR", "DIRECT"] },
    targetId: { k: "str", min: 1, max: 40, re: ENTITY_ID_RE, opt: true },
  },
  REGISTER: {
    username: { k: "str", min: 1, max: 64 },
    password: { k: "str", min: 1, max: 256 },
    nation: { k: "int", min: 0, max: 2 },
    charClass: { k: "int", min: 101, max: 104 },
  },
  LOGIN: { username: { k: "str", min: 1, max: 64 }, password: { k: "str", min: 1, max: 256 } },
  REQUEST_INVENTORY: {},
  EQUIP_ITEM: { itemNum: ITEM_NUM },
  UPGRADE_ITEM: { itemNum: ITEM_NUM, useTrina: { k: "bool" } },
  USE_SKILL: { skillId: { k: "int", min: 0, max: 1000 } },
  CHAT_SEND: { channel: { k: "enum", values: ["NEAR", "NATION"] }, text: { k: "str", min: 1, max: 400 } },
  REQUEST_STATS: {},
  DISTRIBUTE_STAT: {
    stat: { k: "enum", values: ["STR", "HP", "DEX", "INT", "MP"] },
    amount: { k: "int", min: 1, max: 255 },
  },
  CONVERT_CURRENCY: {
    rule: { k: "enum", values: ["SILVER_TO_GOLD", "GOLD_TO_SILVER", "GOLD_TO_BAR", "BAR_TO_GOLD"] },
    count: { k: "int", min: 1, max: 2_000_000_000 },
  },
  REQUEST_BANK: {},
  BANK_DEPOSIT: {
    kind: { k: "enum", values: ["silver", "gold", "goldBar"] },
    count: { k: "int", min: 1, max: 2_000_000_000 },
  },
  BANK_WITHDRAW: {
    kind: { k: "enum", values: ["silver", "gold", "goldBar"] },
    count: { k: "int", min: 1, max: 2_000_000_000 },
  },
  BANK_DEPOSIT_ITEM: {
    itemNum: ITEM_NUM,
    count: { k: "int", min: 1, max: 9999, opt: true },
  },
  BANK_WITHDRAW_ITEM: {
    bankSlotIndex: { k: "int", min: 0, max: 47 },
    count: { k: "int", min: 1, max: 9999, opt: true },
  },
};

function fieldOk(f: Field, v: unknown): boolean {
  switch (f.k) {
    case "num":
      return typeof v === "number" && Number.isFinite(v) && v >= f.min && v <= f.max;
    case "int":
      return typeof v === "number" && Number.isSafeInteger(v) && v >= f.min && v <= f.max;
    case "str":
      return typeof v === "string" && v.length >= f.min && v.length <= f.max && (!f.re || f.re.test(v));
    case "bool":
      return typeof v === "boolean";
    case "enum":
      return (typeof v === "string" || typeof v === "number") && f.values.includes(v);
  }
}

export function validateClientPacket(raw: unknown): ClientPacket | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type;
  if (typeof type !== "string") return null;
  if (isPveType(type)) return parsePvePacket(raw); // M3 paketleri: kendi şeması (validate.ts)
  if (!Object.hasOwn(SCHEMAS, type)) return null;
  const schema = SCHEMAS[type];
  for (const key of Object.keys(obj)) {
    if (key !== "type" && !Object.hasOwn(schema, key)) return null; // bilinmeyen alan (ör. "__proto__")
  }
  for (const [key, f] of Object.entries(schema)) {
    if (!Object.hasOwn(obj, key)) {
      if (f.opt) continue;
      return null;
    }
    if (!fieldOk(f, obj[key])) return null;
  }
  if (type === "SELECT_TARGET" && obj.mode === "DIRECT" && obj.targetId === undefined) return null;
  return obj as unknown as ClientPacket;
}

/** Ham WebSocket çerçevesi (metin) -> doğrulanmış paket. JSON hatası da null; girdi içeriği asla hata mesajına taşınmaz. */
export function parseFrame(text: string): ClientPacket | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  return validateClientPacket(raw);
}
