import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync, ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

/** Gerçek sunucu (alt süreç): bağlantı sınırı, geçersiz paket atma, pot stoğu, D3. IP başına sınır 3'e indirildi. */
let proc: ChildProcess;
let port = 0;

const freePort = () =>
  new Promise<number>((res) => {
    const s = createServer().listen(0, () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => res(p));
    });
  });

beforeAll(async () => {
  port = await freePort();
  proc = spawn("npx", ["tsx", "src/index.ts"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, TRWEBKO_PORT: String(port), TRWEBKO_MAX_PER_IP: "3", MYSQL_URL: "", PLAYER_STORE: "memory" },
    stdio: "pipe",
    shell: process.platform === "win32",
  });
  for (let i = 0; i < 100; i++) {
    const ok = await new Promise<boolean>((r) => {
      const w = new WebSocket(`ws://127.0.0.1:${port}`);
      w.on("open", () => (w.close(), r(true)));
      w.on("error", () => r(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("sunucu başlamadı");
}, 30_000);

afterAll(() => {
  if (process.platform === "win32" && proc?.pid) {
    spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { windowsHide: true });
  } else {
    proc?.kill();
  }
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const msgs: any[] = [];
  let closeCode: number | null = null;
  ws.on("message", (d) => msgs.push(JSON.parse(String(d))));
  ws.on("close", (code) => (closeCode = code));
  ws.on("error", () => {});
  const waitFor = async (pred: (m: any) => boolean, label = "paket") => {
    for (let i = 0; i < 100; i++) {
      const m = msgs.find(pred);
      if (m) return m;
      await sleep(40);
    }
    throw new Error(`${label} gelmedi`);
  };
  const send = (p: unknown) => ws.send(JSON.stringify(p));
  return { ws, msgs, waitFor, send, closed: () => closeCode };
}

describe("sunucu sertleştirme (entegrasyon)", () => {
  it("Y4: IP başına bağlantı sınırı aşılınca yeni bağlantı reddedilir; yer açılınca kabul edilir", async () => {
    const a = [client(), client(), client()];
    await Promise.all(a.map((c) => c.waitFor((m) => m.type === "WELCOME", "WELCOME")));
    const extra = client();
    for (let i = 0; i < 50 && extra.closed() === null; i++) await sleep(40);
    expect(extra.closed()).toBe(1013);
    expect(extra.msgs.find((m) => m.type === "WELCOME")).toBeUndefined();
    a[0].ws.close();
    await sleep(300);
    const again = client();
    await again.waitFor((m) => m.type === "WELCOME", "WELCOME");
    [a[1], a[2], again].forEach((c) => c.ws.close());
    await sleep(300);
  });

  it("O6/O7: art arda geçersiz paketlerde bağlantı kesilir; tek geçersiz paket kesmez", async () => {
    const c = client();
    await c.waitFor((m) => m.type === "WELCOME", "WELCOME");
    c.ws.send("{bozuk json");
    c.send({ type: "PING", clientTime: 1 });
    await c.waitFor((m) => m.type === "PONG", "PONG");
    for (let i = 0; i < 15; i++) c.send({ type: "PING", clientTime: "AAAA", extra: 1 });
    for (let i = 0; i < 50 && c.closed() === null; i++) await sleep(40);
    expect(c.closed()).not.toBeNull();
  });

  it("O6: bilinmeyen alanlı paket yansıtılmaz (PONG gelmez)", async () => {
    const c = client();
    await c.waitFor((m) => m.type === "WELCOME", "WELCOME");
    c.send({ type: "PING", clientTime: 5, junk: "x".repeat(100) });
    await sleep(300);
    expect(c.msgs.some((m) => m.type === "PONG")).toBe(false);
    c.ws.close();
    await sleep(200);
  });

  it("O3: pot stoğu INVENTORY paketinde görünür ve kullanımda düşer", async () => {
    const c = client();
    await c.waitFor((m) => m.type === "WELCOME", "WELCOME");
    c.send({ type: "REQUEST_INVENTORY" });
    const inv0 = await c.waitFor((m) => m.type === "INVENTORY", "INVENTORY");
    expect(inv0).toMatchObject({ hpPotCount: 100, mpPotCount: 100, minorCount: 50 });
    c.msgs.length = 0;
    c.send({ type: "USE_SKILL", skillId: 6 }); // MP pot (MP dolu olsa da stok düşer)
    const inv1 = await c.waitFor((m) => m.type === "INVENTORY", "INVENTORY");
    expect(inv1.mpPotCount).toBe(99);
    c.ws.close();
    await sleep(200);
  });

  it("sohbet: yalnızca oyuncular arası; gönderen adı sunucudan gelir, mesaj çevredekilere ulaşır, sahte alanlar atılır", async () => {
    const a = client();
    const b = client();
    const wa = await a.waitFor((m) => m.type === "WELCOME", "WELCOME");
    await b.waitFor((m) => m.type === "WELCOME", "WELCOME");
    a.send({ type: "CHAT_SEND", channel: "NEAR", text: "  selam\n\u202e dünya  " });
    const gotB = await b.waitFor((m) => m.type === "CHAT_MESSAGE", "CHAT_MESSAGE (b)");
    const gotA = await a.waitFor((m) => m.type === "CHAT_MESSAGE", "CHAT_MESSAGE (a)");
    for (const m of [gotA, gotB]) {
      expect(m.channel).toBe("NEAR");
      expect(m.senderId).toBe(wa.playerId);
      expect(m.senderName).toBe(wa.selfState.name); // ad istemciden değil sunucu durumundan
      expect(m.text).toBe("selam dünya"); // satır sonu ve yön değiştirme karakteri temizlendi
    }
    // aynı mesajı hemen tekrar: yalnızca göndericiye sistem uyarısı, b'ye ikinci mesaj gitmez
    a.msgs.length = 0;
    b.msgs.length = 0;
    await sleep(800);
    a.send({ type: "CHAT_SEND", channel: "NEAR", text: "selam dünya" });
    const warn = await a.waitFor((m) => m.type === "CHAT_MESSAGE" && m.channel === "SYSTEM", "SYSTEM uyarısı");
    expect(warn.text).toMatch(/Aynı mesaj/);
    await sleep(200);
    expect(b.msgs.some((m) => m.type === "CHAT_MESSAGE")).toBe(false);
    // yapay zeka sohbeti artık bilinmeyen pakettir: bağlantı atılmaz, yanıt gelmez
    a.msgs.length = 0;
    a.send({ type: "AI_NPC_CHAT", npcName: "Demirci Heppa", message: "selam" });
    await sleep(300);
    expect(a.msgs.some((m) => m.type === "AI_NPC_REPLY")).toBe(false);
    a.ws.close();
    b.ws.close();
    await sleep(200);
  });
});
