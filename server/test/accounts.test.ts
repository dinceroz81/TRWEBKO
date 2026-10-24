import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CharacterClass, Nation } from "@trwebko/shared";
import { createInventory } from "../src/inventory.js";
import {
  JsonFilePlayerStore,
  LoginRateLimiter,
  MemoryPlayerStore,
  MysqlPlayerStore,
  PlayerStore,
  hashPassword,
  verifyPassword,
} from "../src/db/storage.js";

const PW = "correct-horse-battery";
const dirs: string[] = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});
const tmpFile = () => {
  const d = mkdtempSync(join(tmpdir(), "trwebko-"));
  dirs.push(d);
  return join(d, "players.json");
};

describe("parola hash'i", () => {
  it("scrypt + tuz: aynı parola farklı hash, doğrulama çalışır, düz metin yok", async () => {
    const a = await hashPassword(PW);
    const b = await hashPassword(PW);
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(a).not.toContain(PW);
    expect(await verifyPassword(PW, a)).toBe(true);
    expect(await verifyPassword("yanlis-parola-1", a)).toBe(false);
    expect(await verifyPassword(PW, "bozuk")).toBe(false);
  });
});

function sharedStoreTests(name: string, make: () => PlayerStore) {
  describe(name, () => {
    it("kayıt, giriş ve envanter kalıcılığı", async () => {
      const s = make();
      const inv = createInventory(CharacterClass.WARRIOR);
      const reg = await s.register("Heppa", PW, Nation.KARUS, CharacterClass.WARRIOR, inv);
      expect(reg.ok).toBe(true);

      inv.gold = 123;
      inv.busCount = 2;
      inv.items = [156210006];
      inv.equippedNum = 156210006;
      await s.saveInventory("heppa", inv); // büyük/küçük harf duyarsız

      const login = await s.login("HEPPA", PW);
      expect(login.ok).toBe(true);
      if (login.ok) {
        expect(login.record.username).toBe("Heppa");
        expect(login.record.nation).toBe(Nation.KARUS);
        expect(login.record.inventory).toEqual(inv);
      }
    });

    it("yanlış parola, bilinmeyen kullanıcı ve çift kayıt reddedilir", async () => {
      const s = make();
      const inv = createInventory(CharacterClass.ROGUE);
      await s.register("rogue1", PW, Nation.EL_MORAD, CharacterClass.ROGUE, inv);
      expect((await s.register("ROGUE1", PW, Nation.KARUS, CharacterClass.WARRIOR, inv)).ok).toBe(false);
      expect((await s.login("rogue1", "yanlis-parola-1")).ok).toBe(false);
      expect((await s.login("kimse", PW)).ok).toBe(false);
    });

    it("geçersiz girdi reddedilir", async () => {
      const s = make();
      const inv = createInventory(CharacterClass.WARRIOR);
      expect((await s.register("a", PW, Nation.KARUS, CharacterClass.WARRIOR, inv)).ok).toBe(false);
      expect((await s.register("gecerli", "kisa", Nation.KARUS, CharacterClass.WARRIOR, inv)).ok).toBe(false);
      expect((await s.register("gecerli", PW, 9 as Nation, CharacterClass.WARRIOR, inv)).ok).toBe(false);
      expect((await s.register("gecerli", PW, Nation.KARUS, CharacterClass.MAGE, inv)).ok).toBe(false);
    });

    it("hatalı girişler hız sınırına takılır, doğru parola da bir süre reddedilir", async () => {
      const s = make();
      await s.register("limit", PW, Nation.KARUS, CharacterClass.WARRIOR, createInventory(CharacterClass.WARRIOR));
      for (let i = 0; i < 5; i++) expect((await s.login("limit", "yanlis-parola-1")).ok).toBe(false);
      const blocked = await s.login("limit", PW);
      expect(blocked.ok).toBe(false);
    });

    it("eşzamanlı aynı ad kaydında yalnızca biri başarılı olur", async () => {
      const s = make();
      const inv = createInventory(CharacterClass.WARRIOR);
      const r = await Promise.all([
        s.register("yaris", PW, Nation.KARUS, CharacterClass.WARRIOR, inv),
        s.register("yaris", PW, Nation.KARUS, CharacterClass.WARRIOR, inv),
      ]);
      expect(r.filter((x) => x.ok)).toHaveLength(1);
    });
  });
}

sharedStoreTests("MemoryPlayerStore", () => new MemoryPlayerStore());
sharedStoreTests("JsonFilePlayerStore", () => new JsonFilePlayerStore(tmpFile()));

describe("JsonFilePlayerStore dosya", () => {
  it("yeniden açılınca veriler gelir; dosyada düz metin parola yok", async () => {
    const file = tmpFile();
    const s1 = new JsonFilePlayerStore(file);
    const inv = createInventory(CharacterClass.WARRIOR);
    await s1.register("kalici", PW, Nation.KARUS, CharacterClass.WARRIOR, inv);
    inv.gold = 7;
    await s1.saveInventory("kalici", inv);

    const raw = readFileSync(file, "utf8");
    expect(raw).not.toContain(PW);
    expect(raw).toContain("scrypt$");

    const s2 = new JsonFilePlayerStore(file);
    const login = await s2.login("kalici", PW);
    expect(login.ok && login.record.inventory.gold).toBe(7);
  });
});

describe("LoginRateLimiter", () => {
  it("pencere dolunca serbest bırakır", () => {
    const l = new LoginRateLimiter(2, 1000);
    l.recordFailure("k", 0);
    l.recordFailure("k", 10);
    expect(l.isBlocked("k", 20)).toBe(true);
    expect(l.isBlocked("k", 1001)).toBe(false);
  });
});

describe("MysqlPlayerStore (sahte havuz; gerçek sunucu yok)", () => {
  it("MYSQL_URL yoksa devre dışı", async () => {
    expect(await MysqlPlayerStore.fromEnv({})).toBeNull();
  });

  it("parametreli sorgu kullanır ve düz metin parola göndermez", async () => {
    const calls: { sql: string; params: unknown[] }[] = [];
    const store = MysqlPlayerStore.withPool({
      query: async (sql: string, params: unknown[] = []) => {
        calls.push({ sql, params });
        return [[], undefined];
      },
      end: async () => {},
    });
    const r = await store.register("mysqlu", PW, Nation.KARUS, CharacterClass.WARRIOR, createInventory(CharacterClass.WARRIOR));
    expect(r.ok).toBe(true);
    expect(calls.length).toBe(2);
    expect(JSON.stringify(calls)).not.toContain(PW);
    expect(calls[0].sql).toContain("?");
  });
});
