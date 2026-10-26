import { describe, expect, it } from "vitest";
import { parseFrame, validateClientPacket } from "../src/validation.js";

const ok = (p: unknown) => expect(validateClientPacket(p)).not.toBeNull();
const bad = (p: unknown) => expect(validateClientPacket(p)).toBeNull();

describe("O6: çalışma zamanı paket şeması", () => {
  it("geçerli paketler kabul edilir", () => {
    ok({ type: "PING", clientTime: 1_700_000_000_000 });
    ok({ type: "MOVE_INPUT", targetX: 3.5, targetZ: -2, seq: 7 });
    ok({ type: "MOVE_DIR", dirX: 1, dirZ: 0, seq: 0 });
    ok({ type: "SELECT_TARGET", mode: "NEAREST" });
    ok({ type: "SELECT_TARGET", mode: "DIRECT", targetId: "dummy_1" });
    ok({ type: "REQUEST_INVENTORY" });
    ok({ type: "EQUIP_ITEM", itemNum: 156210005 });
    ok({ type: "UPGRADE_ITEM", itemNum: 156210005, useTrina: false });
    ok({ type: "USE_SKILL", skillId: 3 });
    ok({ type: "CHAT_SEND", channel: "NEAR", text: "Selam" });
    ok({ type: "CHAT_SEND", channel: "NATION", text: "Ulusa selam" });
    ok({ type: "LOGIN", username: "abc", password: "x" });
    ok({ type: "REGISTER", username: "abc", password: "x", nation: 1, charClass: 101 });
    ok({ type: "BUY_ITEM", npcId: "npc_merchant", itemNum: 111210001, qty: 2 });
  });

  it.each([[null], [undefined], [42], ["PING"], [[]], [{}], [{ type: 5 }], [{ type: "NOPE" }], [{ type: "toString" }], [{ type: "__proto__" }]])(
    "nesne olmayan / bilinmeyen tür reddedilir: %j",
    (p) => bad(p)
  );

  it("tür ve sonlu sayı denetimi", () => {
    bad({ type: "PING", clientTime: "AAAA" });
    bad({ type: "PING", clientTime: NaN });
    bad({ type: "PING", clientTime: Infinity });
    bad({ type: "MOVE_DIR", dirX: "1", dirZ: 0, seq: 0 });
    bad({ type: "MOVE_DIR", dirX: 1e999, dirZ: 0, seq: 0 }); // JSON'da Infinity olur
    bad({ type: "MOVE_INPUT", targetX: 1, targetZ: 1 }); // seq eksik
    bad({ type: "MOVE_INPUT", targetX: 1, targetZ: 1, seq: 1.5 }); // tam sayı değil
  });

  it("aralık sınırları", () => {
    bad({ type: "MOVE_INPUT", targetX: 1e5, targetZ: 0, seq: 0 });
    bad({ type: "MOVE_DIR", dirX: 5000, dirZ: 0, seq: 0 });
    bad({ type: "MOVE_DIR", dirX: 0, dirZ: 0, seq: -1 });
    bad({ type: "USE_SKILL", skillId: 1.5 });
    bad({ type: "USE_SKILL", skillId: -1 });
    bad({ type: "USE_SKILL", skillId: 1e9 });
    bad({ type: "EQUIP_ITEM", itemNum: 0 });
    bad({ type: "EQUIP_ITEM", itemNum: 3_000_000_000 });
    bad({ type: "PING", clientTime: 1e20 });
  });

  it("string uzunluğu ve biçimi", () => {
    bad({ type: "CHAT_SEND", channel: "NEAR", text: "a".repeat(401) });
    bad({ type: "CHAT_SEND", channel: "NEAR", text: "" });
    bad({ type: "CHAT_SEND", channel: "NEAR", text: 5 });
    bad({ type: "CHAT_SEND", channel: "SYSTEM", text: "sahte duyuru" });
    bad({ type: "CHAT_SEND", channel: "NEAR", text: "x", senderName: "Admin" });
    bad({ type: "AI_NPC_CHAT", npcName: "Heppa", message: "selam" }); // yapay zeka sohbeti artık yok
    bad({ type: "SELECT_TARGET", mode: "DIRECT", targetId: "a".repeat(41) });
    bad({ type: "SELECT_TARGET", mode: "DIRECT", targetId: "../etc" });
    bad({ type: "SELECT_TARGET", mode: "DIRECT" }); // hedefsiz DIRECT
    bad({ type: "SELECT_TARGET", mode: "OTHER" });
    bad({ type: "LOGIN", username: "a".repeat(65), password: "x" });
    bad({ type: "UPGRADE_ITEM", itemNum: 1, useTrina: "true" });
  });

  it("bilinmeyen alan reddedilir (yansıtma/sızdırma yüzeyi yok)", () => {
    bad({ type: "PING", clientTime: 1, extra: "x" });
    bad({ type: "REQUEST_INVENTORY", junk: 1 });
    bad({ type: "USE_SKILL", skillId: 1, damage: 99999 });
    expect(parseFrame('{"type":"PING","clientTime":1,"__proto__":{"x":1}}')).toBeNull();
  });

  it("M3 paketleri kendi şemasından geçer", () => {
    bad({ type: "BUY_ITEM", npcId: "npc_merchant", itemNum: 1, qty: 1000 });
    bad({ type: "PICKUP_LOOT", lootId: "../x" });
    bad({ type: "PICKUP_LOOT", lootId: "loot_1", extra: 1 });
  });

  it("parseFrame: bozuk JSON/boş/dizi null; geçerli çerçeve paket", () => {
    expect(parseFrame("{bozuk")).toBeNull();
    expect(parseFrame("")).toBeNull();
    expect(parseFrame("[]")).toBeNull();
    expect(parseFrame("null")).toBeNull();
    expect(parseFrame('{"type":"PING","clientTime":5}')).toEqual({ type: "PING", clientTime: 5 });
  });
});
