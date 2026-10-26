import { describe, expect, it } from "vitest";
import {
  ConnectionLimiter,
  Heartbeat,
  InputGuard,
  IpBuckets,
  LogSampler,
  PlayerChatLimiter,
  PACKET_COST,
  TokenBucket,
  dropIfBackedUp,
  packetCost,
} from "../src/limits.js";

const clock = () => {
  let t = 1_000_000;
  const now = () => t;
  return { now, advance: (ms: number) => void (t += ms) };
};

describe("Y4: bağlantı sınırları", () => {
  it("IP başına ve toplam sınır; release yer açar", () => {
    const l = new ConnectionLimiter(2, 3);
    expect(l.tryAcquire("a")).toBe(true);
    expect(l.tryAcquire("a")).toBe(true);
    expect(l.tryAcquire("a")).toBe(false); // IP sınırı
    expect(l.tryAcquire("b")).toBe(true);
    expect(l.tryAcquire("c")).toBe(false); // toplam sınır
    l.release("a");
    expect(l.tryAcquire("c")).toBe(true);
    expect(l.count).toBe(3);
  });

  it("fazla release sayacı bozmaz", () => {
    const l = new ConnectionLimiter(1, 5);
    l.release("x");
    expect(l.count).toBe(0);
    expect(l.tryAcquire("x")).toBe(true);
  });
});

describe("Y4: kalp atışı", () => {
  const fakeWs = () => {
    const handlers: Record<string, () => void> = {};
    return {
      pings: 0,
      terminated: false,
      on(ev: string, fn: () => void) {
        handlers[ev] = fn;
        return this;
      },
      ping() {
        this.pings++;
      },
      terminate() {
        this.terminated = true;
      },
      emit: (ev: string) => handlers[ev]?.(),
    };
  };

  it("pong veren yaşar, vermeyen ikinci turda terminate edilir", () => {
    const hb = new Heartbeat();
    const good = fakeWs();
    const dead = fakeWs();
    hb.track(good as any);
    hb.track(dead as any);
    hb.sweep(); // ikisine ping
    good.emit("pong");
    hb.sweep();
    expect(good.terminated).toBe(false);
    expect(dead.terminated).toBe(true);
    expect(good.pings).toBe(2);
    hb.sweep();
    expect(dead.pings).toBe(1); // atılan bir daha ping almaz
  });

  it("kapanan bağlantı izlenmeyi bırakır", () => {
    const hb = new Heartbeat();
    const w = fakeWs();
    hb.track(w as any);
    w.emit("close");
    hb.sweep();
    hb.sweep();
    expect(w.pings).toBe(0);
    expect(w.terminated).toBe(false);
  });
});

describe("Y4: yazma tamponu", () => {
  it("≈1 MB üstü bufferedAmount bağlantıyı keser", () => {
    let killed = 0;
    const mk = (n: number) => ({ bufferedAmount: n, terminate: () => void killed++ });
    expect(dropIfBackedUp(mk(1000) as any)).toBe(false);
    expect(dropIfBackedUp(mk(1_048_576) as any)).toBe(false);
    expect(dropIfBackedUp(mk(2_000_000) as any)).toBe(true);
    expect(killed).toBe(1);
  });
});

describe("O7: jeton kovası ve ağırlıklı girdi sınırı", () => {
  it("jeton kovası zamanla dolar", () => {
    const c = clock();
    const b = new TokenBucket(10, 10, c.now);
    expect(b.take(10)).toBe(true);
    expect(b.take(1)).toBe(false);
    c.advance(500);
    expect(b.take(5)).toBe(true);
    expect(b.take(1)).toBe(false);
  });

  it("paket türü ağırlıkları: ucuz hareket, orta sohbet, pahalı anvil/giriş", () => {
    expect(packetCost("MOVE_DIR")).toBeLessThan(packetCost("REQUEST_INVENTORY"));
    expect(packetCost("REQUEST_INVENTORY")).toBeLessThan(packetCost("UPGRADE_ITEM"));
    expect(packetCost("MOVE_DIR")).toBeLessThan(packetCost("CHAT_SEND"));
    expect(packetCost("UPGRADE_ITEM")).toBeLessThan(packetCost("LOGIN"));
    expect(packetCost("BILINMEYEN")).toBeGreaterThan(1);
    expect(packetCost("toString")).toBeGreaterThan(1); // prototip anahtarı tabloya sızmaz
    expect(Object.keys(PACKET_COST)).toContain("LOGIN");
  });

  it("pahalı paketler hareketten çok daha erken sınıra takılır", () => {
    const c = clock();
    const count = (type: string) => {
      const g = new InputGuard(null, { now: c.now, maxStrikes: 1e9 });
      let n = 0;
      while (g.admitFrame() === "ok" && g.admitPacket(type) === "ok") n++;
      return n;
    };
    const move = count("MOVE_DIR");
    const anvil = count("UPGRADE_ITEM");
    const login = count("LOGIN");
    const chat = count("CHAT_SEND");
    expect(move).toBeGreaterThan(anvil * 5);
    expect(anvil).toBeGreaterThan(login);
    expect(chat).toBeGreaterThan(login); // sohbet girişten ucuz, hareketten pahalı
    expect(chat).toBeLessThan(move);
    expect(login).toBeLessThanOrEqual(4);
  });

  it("IP kovası bağlantı sayısıyla çarpılamaz", () => {
    const c = clock();
    const ips = new IpBuckets(40, 40, c.now);
    const guards = Array.from({ length: 5 }, () => new InputGuard(ips.acquire("1.2.3.4"), { now: c.now, capacity: 60, refillPerSec: 30, maxStrikes: 1e9 }));
    let accepted = 0;
    for (let i = 0; i < 60; i++) for (const g of guards) if (g.admitFrame() === "ok") accepted++;
    expect(accepted).toBeLessThanOrEqual(40); // tek IP, tek kova
  });

  it("hız ihlalinde sürekli devam eden bağlantı atılır", () => {
    const c = clock();
    const g = new InputGuard(null, { now: c.now, capacity: 5, refillPerSec: 1, maxStrikes: 20 });
    let verdict = "ok";
    for (let i = 0; i < 100 && verdict !== "kick"; i++) verdict = g.admitFrame();
    expect(verdict).toBe("kick");
  });

  it("seyrek ihlal atmaz: pencere sonunda ihlal sayacı sıfırlanır", () => {
    const c = clock();
    const g = new InputGuard(null, { now: c.now, capacity: 1, refillPerSec: 0.0001, maxStrikes: 3, strikeWindowMs: 1000 });
    expect(g.admitFrame()).toBe("ok"); // tek jeton
    expect(g.admitFrame()).toBe("limited");
    expect(g.admitFrame()).toBe("limited");
    c.advance(1100);
    expect(g.admitFrame()).toBe("limited"); // yeni pencere: sayaç 1
    expect(g.admitFrame()).toBe("limited");
    expect(g.admitFrame()).toBe("kick"); // aynı pencerede 3. ihlal
  });

  it("art arda N geçersiz pakette atılır; geçerli paket sayacı sıfırlar", () => {
    const c = clock();
    const g = new InputGuard(null, { now: c.now, maxConsecutiveInvalid: 5, maxStrikes: 1e9 });
    for (let i = 0; i < 4; i++) expect(g.invalid()).toBe("limited");
    g.admitPacket("PING");
    for (let i = 0; i < 4; i++) expect(g.invalid()).toBe("limited");
    expect(g.invalid()).toBe("kick");
  });
});

describe("D7: hız sınırlı log", () => {
  it("pencerede kotadan fazlası bastırılır ve sonraki mesaj sayıyı bildirir", () => {
    const c = clock();
    const l = new LogSampler(2, 1000, c.now);
    expect(l.next("a")).toBe("a");
    expect(l.next("b")).toBe("b");
    expect(l.next("c")).toBeNull();
    expect(l.next("d")).toBeNull();
    c.advance(1000);
    expect(l.next("e")).toContain("2 benzer mesaj bastırıldı");
  });
});

describe("Oyuncu sohbeti sınırlayıcı", () => {
  const limits = { cooldownMs: 700, perMinute: 3, duplicateMs: 10_000 };

  it("iki mesaj arası bekleme", () => {
    const c = clock();
    const l = new PlayerChatLimiter(limits, c.now);
    expect(l.check("p1", "NEAR:a").ok).toBe(true);
    c.advance(699);
    expect(l.check("p1", "NEAR:b")).toEqual({ ok: false, reason: "COOLDOWN" });
    c.advance(1);
    expect(l.check("p1", "NEAR:b").ok).toBe(true);
  });

  it("dakikada üst sınır; pencere kayınca yeniden açılır", () => {
    const c = clock();
    const l = new PlayerChatLimiter(limits, c.now);
    for (let i = 0; i < 3; i++) {
      expect(l.check("p1", `NEAR:${i}`).ok).toBe(true);
      c.advance(800);
    }
    expect(l.check("p1", "NEAR:x")).toEqual({ ok: false, reason: "RATE" });
    c.advance(60_000);
    expect(l.check("p1", "NEAR:x").ok).toBe(true);
  });

  it("aynı kanal+metin 10 sn içinde tekrar edilemez; farklı kanal ya da süre sonrası serbest; reddedilen sayaç yemez", () => {
    const c = clock();
    const l = new PlayerChatLimiter({ ...limits, perMinute: 100 }, c.now);
    expect(l.check("p1", "NEAR:selam").ok).toBe(true);
    c.advance(800);
    expect(l.check("p1", "NEAR:selam")).toEqual({ ok: false, reason: "DUPLICATE" });
    expect(l.check("p1", "NATION:selam").ok).toBe(true);
    c.advance(10_000);
    expect(l.check("p1", "NATION:selam").ok).toBe(true);
  });

  it("oyuncular birbirini sınırlamaz; forget kayıtları bırakır", () => {
    const c = clock();
    const l = new PlayerChatLimiter(limits, c.now);
    expect(l.check("a", "NEAR:x").ok).toBe(true);
    expect(l.check("b", "NEAR:x").ok).toBe(true);
    l.forget("a");
    expect(l.check("a", "NEAR:x").ok).toBe(true);
  });
});