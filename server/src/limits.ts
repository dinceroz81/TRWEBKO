import type { WebSocket } from "ws";

/**
 * Bağlantı ve girdi sınırları (docs/ANTICHEAT_REVIEW.md Y3, Y4, O7, D7).
 * Saf mantık: saat enjekte edilebilir, ağ/ws'e yalnızca `Pick` arayüzleriyle bağlıdır (testlenebilir).
 */

type Clock = () => number;

// ---------------------------------------------------------------------------
// Bağlantı sayısı (toplam + IP başına) - Y4
// ---------------------------------------------------------------------------
export class ConnectionLimiter {
  private readonly perIp = new Map<string, number>();
  private total = 0;

  constructor(
    private readonly maxPerIp = 8,
    private readonly maxTotal = 200
  ) {}

  /** Yer varsa ayırır. Kabul edilen her bağlantı kapanınca `release` ile iade edilmelidir. */
  tryAcquire(ip: string): boolean {
    const n = this.perIp.get(ip) ?? 0;
    if (this.total >= this.maxTotal || n >= this.maxPerIp) return false;
    this.perIp.set(ip, n + 1);
    this.total++;
    return true;
  }

  release(ip: string): void {
    const n = this.perIp.get(ip) ?? 0;
    if (n <= 0) return;
    if (n === 1) this.perIp.delete(ip);
    else this.perIp.set(ip, n - 1);
    this.total--;
  }

  get count(): number {
    return this.total;
  }
}

// ---------------------------------------------------------------------------
// Kalp atışı (ping/pong) ve yazma tamponu - Y4
// ---------------------------------------------------------------------------
type PingableSocket = Pick<WebSocket, "ping" | "terminate" | "on">;

export class Heartbeat {
  private readonly alive = new WeakMap<object, boolean>();
  private readonly sockets = new Set<PingableSocket>();

  track(ws: PingableSocket): void {
    this.alive.set(ws, true);
    this.sockets.add(ws);
    ws.on("pong", () => this.alive.set(ws, true));
    ws.on("close", () => this.sockets.delete(ws));
  }

  /** Her turda: önceki turdan beri pong vermeyeni keser, diğerlerine yeni ping yollar. */
  sweep(): void {
    for (const ws of [...this.sockets]) {
      if (this.alive.get(ws) === false) {
        this.sockets.delete(ws);
        ws.terminate();
        continue;
      }
      this.alive.set(ws, false);
      try {
        ws.ping();
      } catch {
        ws.terminate();
      }
    }
  }

  start(intervalMs = 30_000): NodeJS.Timeout {
    return setInterval(() => this.sweep(), intervalMs).unref();
  }
}

export const MAX_BUFFERED_BYTES = 1_048_576; // ≈1 MB

/** Okumayan (yavaş/kasıtlı) istemci: tampon eşiği aşılırsa bağlantıyı keser ve true döner. */
export function dropIfBackedUp(ws: Pick<WebSocket, "bufferedAmount" | "terminate">, limit = MAX_BUFFERED_BYTES): boolean {
  if (ws.bufferedAmount > limit) {
    ws.terminate();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Jeton kovası + paket türü ağırlığı + ihlalde atma - O7
// ---------------------------------------------------------------------------
export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSec: number,
    private readonly now: Clock = Date.now
  ) {
    this.tokens = capacity;
    this.last = now();
  }

  take(cost: number): boolean {
    const t = this.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((t - this.last) / 1000) * this.refillPerSec);
    this.last = t;
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }
}

/** Paket türüne göre maliyet (jeton). Hareket/ping ucuz; envanter, anvil, giriş pahalı; sohbet orta. */
export const PACKET_COST: Record<string, number> = {
  MOVE_DIR: 1,
  MOVE_INPUT: 1,
  PING: 1,
  SELECT_TARGET: 2,
  USE_SKILL: 2,
  PICKUP_LOOT: 3,
  NPC_SHOP_LIST: 4,
  BUY_ITEM: 4,
  SELL_ITEM: 4,
  EQUIP_ITEM: 5,
  REQUEST_INVENTORY: 5,
  UPGRADE_ITEM: 10,
  CHAT_SEND: 4,
  REGISTER: 15,
  LOGIN: 15,
};
const DEFAULT_COST = 5;
export const packetCost = (type: string): number => (Object.hasOwn(PACKET_COST, type) ? PACKET_COST[type] : DEFAULT_COST);

export interface GuardOptions {
  now?: Clock;
  capacity?: number; // bağlantı kovası kapasitesi (jeton)
  refillPerSec?: number;
  maxStrikes?: number; // strikeWindowMs içinde izin verilen ihlal (hız aşımı + geçersiz paket)
  strikeWindowMs?: number;
  maxConsecutiveInvalid?: number;
}

export type Verdict = "ok" | "limited" | "kick";

/**
 * Bağlantı başına koruma: bağlantı kovası + (varsa) IP başına paylaşılan kova. Hız aşımı ve geçersiz paketler
 * "ihlal" sayılır; art arda geçersiz paket ya da pencere içinde çok ihlal => "kick".
 */
export class InputGuard {
  private readonly bucket: TokenBucket;
  private readonly now: Clock;
  private readonly maxStrikes: number;
  private readonly strikeWindowMs: number;
  private readonly maxConsecutiveInvalid: number;
  private strikes = 0;
  private windowStart: number;
  private consecutiveInvalid = 0;

  constructor(
    private readonly ipBucket: TokenBucket | null = null,
    opts: GuardOptions = {}
  ) {
    this.now = opts.now ?? Date.now;
    const rate = opts.refillPerSec ?? 30;
    this.bucket = new TokenBucket(opts.capacity ?? rate * 2, rate, this.now);
    this.maxStrikes = opts.maxStrikes ?? 60;
    this.strikeWindowMs = opts.strikeWindowMs ?? 10_000;
    this.maxConsecutiveInvalid = opts.maxConsecutiveInvalid ?? 10;
    this.windowStart = this.now();
  }

  private strike(): Verdict {
    const t = this.now();
    if (t - this.windowStart >= this.strikeWindowMs) {
      this.windowStart = t;
      this.strikes = 0;
    }
    return ++this.strikes >= this.maxStrikes ? "kick" : "limited";
  }

  /** Ayrıştırmadan önce: her çerçeve 1 jeton (ucuz bir ön süzgeç). */
  admitFrame(): Verdict {
    if (this.bucket.take(1) && (this.ipBucket?.take(1) ?? true)) return "ok";
    return this.strike();
  }

  /** Doğrulanmış pakette: türe özgü maliyetin kalanı (ilk jeton admitFrame'de alındı). */
  admitPacket(type: string): Verdict {
    this.consecutiveInvalid = 0;
    const extra = packetCost(type) - 1;
    if (extra <= 0) return "ok";
    if (this.bucket.take(extra) && (this.ipBucket?.take(extra) ?? true)) return "ok";
    return this.strike();
  }

  /** Şemadan geçemeyen çerçeve. */
  invalid(): Verdict {
    const s = this.strike();
    if (++this.consecutiveInvalid >= this.maxConsecutiveInvalid) return "kick";
    return s === "kick" ? "kick" : "limited";
  }
}

/** IP başına paylaşılan kovalar (çoklu bağlantıyla sınırı çarpmayı önler). Boş kalan girdiler budanır. */
export class IpBuckets {
  private readonly map = new Map<string, { bucket: TokenBucket; refs: number }>();

  constructor(
    private readonly capacity = 150,
    private readonly refillPerSec = 90,
    private readonly now: Clock = Date.now
  ) {}

  acquire(ip: string): TokenBucket {
    let e = this.map.get(ip);
    if (!e) {
      e = { bucket: new TokenBucket(this.capacity, this.refillPerSec, this.now), refs: 0 };
      this.map.set(ip, e);
    }
    e.refs++;
    return e.bucket;
  }

  release(ip: string): void {
    const e = this.map.get(ip);
    if (!e) return;
    if (--e.refs <= 0) this.map.delete(ip);
  }
}

// ---------------------------------------------------------------------------
// Hız sınırlı log - D7
// ---------------------------------------------------------------------------
export class LogSampler {
  private windowStart: number;
  private count = 0;
  private suppressed = 0;

  constructor(
    private readonly maxPerWindow = 5,
    private readonly windowMs = 10_000,
    private readonly now: Clock = Date.now
  ) {
    this.windowStart = now();
  }

  /** Pencerede kota varsa mesajı (ve bastırılan sayıyı) döndürür; yoksa null. Girdi içeriği asla buraya verilmez. */
  next(message: string): string | null {
    const t = this.now();
    if (t - this.windowStart >= this.windowMs) {
      this.windowStart = t;
      this.count = 0;
    }
    if (this.count >= this.maxPerWindow) {
      this.suppressed++;
      return null;
    }
    this.count++;
    const extra = this.suppressed > 0 ? ` (+${this.suppressed} benzer mesaj bastırıldı)` : "";
    this.suppressed = 0;
    return message + extra;
  }
}

// ---------------------------------------------------------------------------
// Oyuncu sohbeti: oyuncu başına bekleme + dakika sınırı + aynı mesajı tekrar etme engeli (spam)
// ---------------------------------------------------------------------------
export type ChatDenial = "COOLDOWN" | "RATE" | "DUPLICATE";

export interface ChatLimits {
  cooldownMs: number; // iki mesaj arası en az süre
  perMinute: number; // dakikada en çok mesaj
  duplicateMs: number; // aynı kanal+metin bu süre içinde tekrar gönderilemez
}

export const DEFAULT_CHAT_LIMITS: ChatLimits = { cooldownMs: 700, perMinute: 20, duplicateMs: 10_000 };

export class PlayerChatLimiter {
  private readonly lastAt = new Map<string, number>();
  private readonly history = new Map<string, number[]>();
  private readonly lastText = new Map<string, { key: string; at: number }>();

  constructor(
    private readonly limits: ChatLimits = DEFAULT_CHAT_LIMITS,
    private readonly now: Clock = Date.now
  ) {}

  /** `key` = kanal + normalize metin. Kabul edilirse sayaçlar işlenir; reddedilirse hiçbir şey değişmez. */
  check(playerId: string, key: string): { ok: true } | { ok: false; reason: ChatDenial } {
    const t = this.now();
    if (t - (this.lastAt.get(playerId) ?? -Infinity) < this.limits.cooldownMs) return { ok: false, reason: "COOLDOWN" };
    const recent = (this.history.get(playerId) ?? []).filter((x) => t - x < 60_000);
    if (recent.length >= this.limits.perMinute) {
      this.history.set(playerId, recent);
      return { ok: false, reason: "RATE" };
    }
    const last = this.lastText.get(playerId);
    if (last && last.key === key && t - last.at < this.limits.duplicateMs) return { ok: false, reason: "DUPLICATE" };
    recent.push(t);
    this.history.set(playerId, recent);
    this.lastAt.set(playerId, t);
    this.lastText.set(playerId, { key, at: t });
    return { ok: true };
  }

  /** Bağlantı kapanınca oyuncuya ait kayıtları bırakır. */
  forget(playerId: string): void {
    this.lastAt.delete(playerId);
    this.history.delete(playerId);
    this.lastText.delete(playerId);
  }
}
