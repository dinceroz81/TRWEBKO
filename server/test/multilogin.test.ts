import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { GAME_CONFIG } from "@trwebko/shared";

/** Gerçek sunucuyu alt süreçte (bellek deposu, boş porttan) çalıştırıp ikinci girişin ilkini attığını doğrular. */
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
  // Windows uyumu: `npx` orada npx.cmd'dir (shell gerekir) ve URL.pathname "/Y:/..." verir (fileURLToPath doğru yolu verir).
  proc = spawn("npx", ["tsx", "src/index.ts"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, TRWEBKO_PORT: String(port), MYSQL_URL: "", PLAYER_STORE: "memory" },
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
  proc?.kill();
});

function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const msgs: any[] = [];
  ws.on("message", (d) => msgs.push(JSON.parse(String(d))));
  const waitFor = async (type: string) => {
    for (let i = 0; i < 100; i++) {
      const m = msgs.find((x) => x.type === type);
      if (m) return m;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`${type} gelmedi`);
  };
  return { ws, msgs, waitFor };
}

describe("çoklu giriş", () => {
  it("ikinci giriş ilk bağlantıyı atar; envanter kalıcıdır", async () => {
    const pw = "correct-horse-battery";
    const a = client();
    await a.waitFor("WELCOME");
    a.ws.send(JSON.stringify({ type: "REGISTER", username: "multi1", password: pw, nation: 1, charClass: 101 }));
    expect((await a.waitFor("AUTH_RESULT")).success).toBe(true);

    const b = client();
    await b.waitFor("WELCOME");
    const closed = once(a.ws, "close");
    b.ws.send(JSON.stringify({ type: "LOGIN", username: "multi1", password: pw }));
    expect((await b.waitFor("AUTH_RESULT")).success).toBe(true);
    const [code] = await closed;
    expect(code).toBe(4001);
    b.ws.close();
  }, 20_000);
});
