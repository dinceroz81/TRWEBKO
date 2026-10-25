import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CharacterClass, Nation } from "@trwebko/shared";
import { normalizeInventory, type PlayerInventory } from "../inventory.js";

/**
 * M4 - Hesap ve envanter kalıcılığı.
 * Parola yalnızca scrypt(tuz) hash'i olarak saklanır; düz metin hiçbir yerde tutulmaz ya da loglanmaz.
 */

export interface PlayerRecord {
  username: string; // Gösterim adı (büyük/küçük harf korunur)
  nation: Nation;
  charClass: CharacterClass;
  inventory: PlayerInventory;
}

export type AuthOutcome = { ok: true; record: PlayerRecord } | { ok: false; error: string };

export interface PlayerStore {
  readonly kind: string;
  /** Yeni hesap açar; kullanıcı adı doluysa ya da girdi geçersizse hata döner. */
  register(
    username: string,
    password: string,
    nation: Nation,
    charClass: CharacterClass,
    inventory: PlayerInventory
  ): Promise<AuthOutcome>;
  login(username: string, password: string): Promise<AuthOutcome>;
  /** Envanter/Noah/BUS/Trina/kuşanılan silahı yazar. Çağıran anlık görüntü (kopya) verir. */
  saveInventory(username: string, inventory: PlayerInventory): Promise<void>;
  close?(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Doğrulama
// ---------------------------------------------------------------------------
const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

export const normalizeUsername = (u: string): string => u.toLowerCase();

export function validateCredentials(username: unknown, password: unknown): string | null {
  if (typeof username !== "string" || !USERNAME_RE.test(username)) {
    return "Kullanıcı adı 3-16 karakter (harf, rakam, _) olmalı.";
  }
  if (typeof password !== "string" || password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    return `Parola ${PASSWORD_MIN}-${PASSWORD_MAX} karakter olmalı.`;
  }
  return null;
}

export function validateCharacter(nation: unknown, charClass: unknown): string | null {
  if (nation !== Nation.KARUS && nation !== Nation.EL_MORAD) return "Geçersiz ulus.";
  if (charClass !== CharacterClass.WARRIOR && charClass !== CharacterClass.ROGUE) return "Geçersiz sınıf.";
  return null;
}

// ---------------------------------------------------------------------------
// Parola hash'i (scrypt + rastgele tuz)
// ---------------------------------------------------------------------------
const KEY_LEN = 64;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((res, rej) => scrypt(password, salt, KEY_LEN, (err, key) => (err ? rej(err) : res(key))));
}

/** Biçim: `scrypt$<tuz b64>$<hash b64>` */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, keyB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Bilinmeyen kullanıcıda da hash hesaplanır; yanıt süresiyle kullanıcı varlığı sızmaz.
let dummyHash: Promise<string> | null = null;
const getDummyHash = (): Promise<string> => (dummyHash ??= hashPassword("dummy-password-not-a-secret"));

// ---------------------------------------------------------------------------
// Giriş denemesi hız sınırı
// ---------------------------------------------------------------------------
export class LoginRateLimiter {
  private readonly failures = new Map<string, { count: number; windowStart: number }>();

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 60_000
  ) {}

  isBlocked(key: string, now = Date.now()): boolean {
    const f = this.failures.get(key);
    if (!f) return false;
    if (now - f.windowStart >= this.windowMs) {
      this.failures.delete(key);
      return false;
    }
    return f.count >= this.maxFailures;
  }

  recordFailure(key: string, now = Date.now()): void {
    const f = this.failures.get(key);
    if (!f || now - f.windowStart >= this.windowMs) {
      if (this.failures.size > 10_000) this.failures.clear(); // bellek sınırı
      this.failures.set(key, { count: 1, windowStart: now });
    } else {
      f.count++;
    }
  }

  recordSuccess(key: string): void {
    this.failures.delete(key);
  }
}

const RATE_LIMIT_MSG = "Çok fazla hatalı deneme. Bir dakika sonra tekrar dene.";
const BAD_LOGIN_MSG = "Kullanıcı adı veya parola hatalı.";

const cloneInventory = (inv: PlayerInventory): PlayerInventory => normalizeInventory({ ...inv, items: [...inv.items] });

// ---------------------------------------------------------------------------
// Ortak yerel depo (bellek + JSON dosya)
// ---------------------------------------------------------------------------
interface StoredAccount {
  username: string;
  passHash: string;
  nation: Nation;
  charClass: CharacterClass;
  inventory: PlayerInventory;
}

abstract class LocalPlayerStore implements PlayerStore {
  abstract readonly kind: string;
  protected accounts = new Map<string, StoredAccount>();
  protected readonly limiter: LoginRateLimiter;
  private readonly registering = new Set<string>();

  constructor(limiter = new LoginRateLimiter()) {
    this.limiter = limiter;
  }

  protected abstract persist(): Promise<void>;

  async register(username: string, password: string, nation: Nation, charClass: CharacterClass, inventory: PlayerInventory): Promise<AuthOutcome> {
    const bad = validateCredentials(username, password) ?? validateCharacter(nation, charClass);
    if (bad) return { ok: false, error: bad };
    const key = normalizeUsername(username);
    if (this.accounts.has(key) || this.registering.has(key)) return { ok: false, error: "Bu kullanıcı adı alınmış." };
    this.registering.add(key); // hash beklenirken aynı ad iki kez açılmasın
    try {
      const passHash = await hashPassword(password);
      const acc: StoredAccount = { username, passHash, nation, charClass, inventory: cloneInventory(inventory) };
      this.accounts.set(key, acc);
      await this.persist();
      return { ok: true, record: this.toRecord(acc) };
    } finally {
      this.registering.delete(key);
    }
  }

  async login(username: string, password: string): Promise<AuthOutcome> {
    if (validateCredentials(username, password)) return { ok: false, error: BAD_LOGIN_MSG };
    const key = normalizeUsername(username);
    if (this.limiter.isBlocked(key)) return { ok: false, error: RATE_LIMIT_MSG };
    const acc = this.accounts.get(key);
    const ok = acc ? await verifyPassword(password, acc.passHash) : (await verifyPassword(password, await getDummyHash()), false);
    if (!acc || !ok) {
      this.limiter.recordFailure(key);
      return { ok: false, error: BAD_LOGIN_MSG };
    }
    this.limiter.recordSuccess(key);
    return { ok: true, record: this.toRecord(acc) };
  }

  async saveInventory(username: string, inventory: PlayerInventory): Promise<void> {
    const acc = this.accounts.get(normalizeUsername(username));
    if (!acc) return;
    acc.inventory = cloneInventory(inventory);
    await this.persist();
  }

  private toRecord(acc: StoredAccount): PlayerRecord {
    return { username: acc.username, nation: acc.nation, charClass: acc.charClass, inventory: cloneInventory(acc.inventory) };
  }
}

/** Varsayılan: süreç belleğinde; test ve geliştirme için. */
export class MemoryPlayerStore extends LocalPlayerStore {
  readonly kind = "memory";
  protected async persist(): Promise<void> {}
}

export const DEFAULT_PLAYERS_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "../../data/players.json");

/** İsteğe bağlı kalıcılık: tek JSON dosyası, geçici dosya + rename ile atomik yazma. */
export class JsonFilePlayerStore extends LocalPlayerStore {
  readonly kind = "json";
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly filePath = DEFAULT_PLAYERS_FILE, limiter?: LoginRateLimiter) {
    super(limiter);
    if (existsSync(filePath)) {
      const data = JSON.parse(readFileSync(filePath, "utf8")) as { accounts?: StoredAccount[] };
      for (const a of data.accounts ?? []) this.accounts.set(normalizeUsername(a.username), a);
    }
  }

  protected persist(): Promise<void> {
    // Yazmalar sıraya girer; son yazma her zaman en güncel durumu içerir.
    this.writeChain = this.writeChain.catch(() => {}).then(async () => {
      mkdirSync(dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify({ accounts: [...this.accounts.values()] }), { mode: 0o600 });
      await rename(tmp, this.filePath);
    });
    return this.writeChain;
  }
}

// ---------------------------------------------------------------------------
// MySQL (mysql2, MYSQL_URL)
// ---------------------------------------------------------------------------
interface MysqlPool {
  query(sql: string, params?: unknown[]): Promise<[any, unknown]>;
  end(): Promise<void>;
}

export class MysqlPlayerStore implements PlayerStore {
  readonly kind = "mysql";
  private readonly limiter = new LoginRateLimiter();

  private constructor(private readonly pool: MysqlPool) {}

  /** MYSQL_URL tanımlı değilse null döner (devre dışı). Bağlantı bilgisi loglanmaz. */
  static async fromEnv(env: NodeJS.ProcessEnv = process.env): Promise<MysqlPlayerStore | null> {
    const url = env.MYSQL_URL;
    if (!url) return null;
    const mysql = await import("mysql2/promise");
    return new MysqlPlayerStore(mysql.createPool(url) as unknown as MysqlPool);
  }

  /** Test için: hazır havuzla oluştur. */
  static withPool(pool: MysqlPool): MysqlPlayerStore {
    return new MysqlPlayerStore(pool);
  }

  async register(username: string, password: string, nation: Nation, charClass: CharacterClass, inventory: PlayerInventory): Promise<AuthOutcome> {
    const bad = validateCredentials(username, password) ?? validateCharacter(nation, charClass);
    if (bad) return { ok: false, error: bad };
    const passHash = await hashPassword(password);
    try {
      await this.pool.query(
        "INSERT INTO accounts (username_key, username, pass_hash, nation, char_class) VALUES (?, ?, ?, ?, ?)",
        [normalizeUsername(username), username, passHash, nation, charClass]
      );
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") return { ok: false, error: "Bu kullanıcı adı alınmış." };
      throw err;
    }
    await this.saveInventory(username, inventory);
    return { ok: true, record: { username, nation, charClass, inventory: cloneInventory(inventory) } };
  }

  async login(username: string, password: string): Promise<AuthOutcome> {
    if (validateCredentials(username, password)) return { ok: false, error: BAD_LOGIN_MSG };
    const key = normalizeUsername(username);
    if (this.limiter.isBlocked(key)) return { ok: false, error: RATE_LIMIT_MSG };
    const [rows] = await this.pool.query(
      "SELECT a.username, a.pass_hash, a.nation, a.char_class, i.items, i.gold, i.bus_count, i.trina_count, i.equipped_num, i.hp_pots, i.mp_pots, i.minor_pots " +
        "FROM accounts a LEFT JOIN player_inventory i ON i.username_key = a.username_key WHERE a.username_key = ?",
      [key]
    );
    const row = (rows as any[])[0];
    const ok = row ? await verifyPassword(password, row.pass_hash) : (await verifyPassword(password, await getDummyHash()), false);
    if (!row || !ok) {
      this.limiter.recordFailure(key);
      return { ok: false, error: BAD_LOGIN_MSG };
    }
    this.limiter.recordSuccess(key);
    const items: number[] = typeof row.items === "string" ? JSON.parse(row.items) : (row.items ?? []);
    return {
      ok: true,
      record: {
        username: row.username,
        nation: row.nation,
        charClass: row.char_class,
        inventory: normalizeInventory({
          items,
          gold: Number(row.gold ?? 0),
          busCount: Number(row.bus_count ?? 0),
          trinaCount: Number(row.trina_count ?? 0),
          equippedNum: row.equipped_num === null || row.equipped_num === undefined ? null : Number(row.equipped_num),
          hpPots: row.hp_pots ?? undefined,
          mpPots: row.mp_pots ?? undefined,
          minorPots: row.minor_pots ?? undefined,
        } as PlayerInventory),
      },
    };
  }

  async saveInventory(username: string, inv: PlayerInventory): Promise<void> {
    await this.pool.query(
      "INSERT INTO player_inventory (username_key, items, gold, bus_count, trina_count, equipped_num, hp_pots, mp_pots, minor_pots) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) " +
        "ON DUPLICATE KEY UPDATE items = VALUES(items), gold = VALUES(gold), bus_count = VALUES(bus_count), " +
        "trina_count = VALUES(trina_count), equipped_num = VALUES(equipped_num), " +
        "hp_pots = VALUES(hp_pots), mp_pots = VALUES(mp_pots), minor_pots = VALUES(minor_pots)",
      [normalizeUsername(username), JSON.stringify(inv.items), inv.gold, inv.busCount, inv.trinaCount, inv.equippedNum, inv.hpPots, inv.mpPots, inv.minorPots]
    );
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/** MYSQL_URL varsa MySQL, PLAYER_STORE=json ise JSON dosya, yoksa bellek. */
export async function createPlayerStoreFromEnv(env: NodeJS.ProcessEnv = process.env): Promise<PlayerStore> {
  try {
    const mysql = await MysqlPlayerStore.fromEnv(env);
    if (mysql) return mysql;
  } catch (err) {
    console.warn("[DEPO] MySQL açılamadı, bellek deposuna dönülüyor:", (err as Error).message);
  }
  if (env.PLAYER_STORE === "json") return new JsonFilePlayerStore();
  return new MemoryPlayerStore();
}
