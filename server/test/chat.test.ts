import { describe, expect, it } from "vitest";
import { CHAT_CONFIG, Nation, type ServerPacket } from "@trwebko/shared";
import { audienceFor, handlePlayerChat, sanitizeChatText, type ChatParticipant } from "../src/chat.js";
import { PlayerChatLimiter } from "../src/limits.js";

function person(id: string, nation: Nation, x: number, z: number) {
  const inbox: ServerPacket[] = [];
  const p: ChatParticipant = { id, name: `Oyuncu_${id}`, nation, x, z, send: (pkt) => inbox.push(pkt) };
  return { p, inbox };
}

describe("sohbet metni temizleme", () => {
  it("kontrol/görünmez/yön karakterlerini boşluğa çevirir, boşlukları birleştirir, uzunluğu keser", () => {
    expect(sanitizeChatText("  merhaba \n\t dünya \u200b ")).toBe("merhaba dünya");
    expect(sanitizeChatText("a\u202eb\u2066c\u0000d")).toBe("a b c d");
    expect(sanitizeChatText("x".repeat(500))).toHaveLength(CHAT_CONFIG.MAX_TEXT);
  });

  it("boş ya da yalnızca görünmez karakterden oluşan mesaj null", () => {
    expect(sanitizeChatText("   ")).toBeNull();
    expect(sanitizeChatText("\u200b\u200d\ufeff")).toBeNull();
  });

  it("HTML olduğu gibi kalır (istemci yalnızca textContent kullanır; sunucu kaçışlamaz, içeriği bozmaz)", () => {
    expect(sanitizeChatText("<b>kalın</b> & \"tırnak\"")).toBe("<b>kalın</b> & \"tırnak\"");
  });
});

describe("alıcı seçimi", () => {
  it("NEAR: yalnızca NEAR_RADIUS içindekiler (ulus fark etmez); NATION: mesafeden bağımsız aynı ulus", () => {
    const s = person("s", Nation.KARUS, 0, 0);
    const near = person("n", Nation.EL_MORAD, CHAT_CONFIG.NEAR_RADIUS - 1, 0);
    const edge = person("e", Nation.KARUS, 0, CHAT_CONFIG.NEAR_RADIUS);
    const far = person("f", Nation.KARUS, 500, 500);
    const farEnemy = person("x", Nation.EL_MORAD, 500, 500);
    const all = [s.p, near.p, edge.p, far.p, farEnemy.p];
    expect(audienceFor("NEAR", s.p, all).map((p) => p.id).sort()).toEqual(["e", "n", "s"]);
    expect(audienceFor("NATION", s.p, all).map((p) => p.id).sort()).toEqual(["e", "f", "s"]);
  });
});

describe("handlePlayerChat", () => {
  const setup = (limiter = new PlayerChatLimiter({ cooldownMs: 0, perMinute: 100, duplicateMs: 10_000 })) => {
    const s = person("s", Nation.KARUS, 0, 0);
    const o = person("o", Nation.KARUS, 5, 5);
    const away = person("a", Nation.KARUS, 300, 0);
    const warnings: string[] = [];
    const deps = { limiter, participants: () => [s.p, o.p, away.p] };
    return { s, o, away, warnings, deps, send: (text: string, channel: "NEAR" | "NATION" = "NEAR") => handlePlayerChat(deps, "s", { type: "CHAT_SEND", channel, text }, (m) => warnings.push(m)) };
  };

  it("gönderen adı sunucu durumundan gelir; gönderene de yansır; uzaktakine gitmez", () => {
    const t = setup();
    t.send("selam");
    const expected = { type: "CHAT_MESSAGE", channel: "NEAR", senderId: "s", senderName: "Oyuncu_s", nation: Nation.KARUS, text: "selam" };
    expect(t.s.inbox).toEqual([expected]);
    expect(t.o.inbox).toEqual([expected]);
    expect(t.away.inbox).toEqual([]);
  });

  it("NATION kanalı uzaktaki aynı ulusa ulaşır", () => {
    const t = setup();
    t.send("savaş hazırlığı", "NATION");
    expect(t.away.inbox).toHaveLength(1);
  });

  it("tekrar eden mesaj ve hız aşımı yalnızca göndericiye uyarı verir, kimseye iletilmez", () => {
    const t = setup(new PlayerChatLimiter({ cooldownMs: 0, perMinute: 2, duplicateMs: 10_000 }));
    t.send("a");
    t.send("a");
    expect(t.warnings).toEqual(["Aynı mesajı tekrar gönderemezsin."]);
    t.send("b");
    t.send("c");
    expect(t.warnings[1]).toMatch(/Dakikada çok fazla/);
    expect(t.o.inbox.map((m) => (m as any).text)).toEqual(["a", "b"]);
  });

  it("boş/görünmez mesaj sessizce yok sayılır ve limit harcamaz; bilinmeyen gönderen yok sayılır", () => {
    const t = setup(new PlayerChatLimiter({ cooldownMs: 10_000, perMinute: 1, duplicateMs: 0 }));
    t.send("\u200b  ");
    t.send("gerçek mesaj"); // sayaç boş mesajdan etkilenmedi
    expect(t.o.inbox).toHaveLength(1);
    handlePlayerChat(t.deps, "yok", { type: "CHAT_SEND", channel: "NEAR", text: "hayalet" }, () => {});
    expect(t.o.inbox).toHaveLength(1);
  });
});
