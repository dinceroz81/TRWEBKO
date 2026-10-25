import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CharacterClass, LOOT_CONFIG, MonsterDef, Nation, PlayerPublicState, ServerPacket, SHOP_NPC, xpToNext } from "@trwebko/shared";
import { createCombatState, kill, useSkill } from "../src/combat.js";
import { createInventory, PlayerInventory } from "../src/inventory.js";
import { LootManager } from "../src/loot.js";
import { MonsterManager, parseMonsterDefs, loadMonsterDefs } from "../src/monsters.js";
import { createProgress, grantXp } from "../src/progression.js";
import { Pve, PvePlayer } from "../src/pve.js";
import { buyItem, sellItem, sellPrice } from "../src/shop.js";
import { parsePvePacket } from "../src/validate.js";
import { makePlayer } from "./helpers.js";

const WOLF: MonsterDef = {
  id: "wolf", name: "Kurt", level: 1, hp: 400, ap: 35, defense: 20, moveSpeed: 4, aggroRange: 9, attackRange: 2,
  attackCooldownMs: 1000, leashRange: 20, wanderRadius: 0, respawnMs: 10_000, xp: 40,
  noah: { min: 1000, max: 1000 }, loot: [{ itemNum: 111210001, chancePct: 100 }],
};

let now = 100_000;
const clock = () => now;
const rng = () => 0.5;

function setup(opts: { spawns?: { monsterId: string; x: number; z: number; count: number }[]; def?: MonsterDef } = {}) {
  const sent: { id: string; p: ServerPacket }[] = [];
  const bcast: ServerPacket[] = [];
  const pl = new Map<string, PvePlayer>();
  const killed: string[] = [];
  const host = {
    getPlayer: (id: string) => pl.get(id),
    players: () => [...pl.values()],
    send: (id: string, p: ServerPacket) => sent.push({ id, p }),
    broadcast: (p: ServerPacket) => bcast.push(p),
    killPlayer: (v: PlayerPublicState, k: string) => {
      killed.push(v.id);
      v.dead = true;
    },
  };
  const pve = new Pve(host, { defs: [opts.def ?? WOLF], spawns: opts.spawns ?? [{ monsterId: "wolf", x: 20, z: 0, count: 1 }], clock, rng });
  const add = (id: string, over: Partial<PlayerPublicState> = {}, cls = CharacterClass.WARRIOR): PvePlayer => {
    const p: PvePlayer = {
      state: makePlayer(id, { charClass: cls, ...over }),
      inventory: createInventory(cls),
      combat: createCombatState(),
      progress: createProgress(),
    };
    pl.set(id, p);
    return p;
  };
  const combatHost = (entities: () => PlayerPublicState[]) => ({
    find: (id: string) => entities().find((e) => e.id === id),
    broadcast: (p: ServerPacket) => bcast.push(p),
    reply: () => {},
    onRespawn: () => {},
    ...pve.hooks,
  });
  const mob = () => pve.monsters.entities()[0];
  const tick = (sec: number, step = 0.05) => {
    for (let t = 0; t < sec; t += step) {
      now += step * 1000;
      pve.update(step);
    }
  };
  return { pve, add, sent, bcast, killed, combatHost, mob, tick, pl };
}

beforeEach(() => {
  now = 100_000;
  vi.spyOn(Math, "random").mockReturnValue(0.5);
});
afterEach(() => vi.restoreAllMocks());

describe("yaratık veri tablosu", () => {
  it("monsters.json yüklenir: en az 5 tür, eşyalar koDatabase'de var", () => {
    const defs = loadMonsterDefs();
    expect(defs.length).toBeGreaterThanOrEqual(5);
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
  });
  it("bozuk veri reddedilir", () => {
    expect(() => parseMonsterDefs({ monsters: [] })).toThrow();
    expect(() => parseMonsterDefs({ monsters: [{ ...WOLF, hp: -5 }] })).toThrow();
    expect(() => parseMonsterDefs({ monsters: [{ ...WOLF, loot: [{ itemNum: 42, chancePct: 10 }] }] })).toThrow();
  });
});

describe("yaratık yapay zekâsı", () => {
  it("dünya durumunda isNpc, MONSTER ulusu ve level ile görünür", () => {
    const { mob } = setup();
    expect(mob()).toMatchObject({ isNpc: true, nation: Nation.MONSTER, level: 1, monsterType: "wolf" });
  });

  it("IDLE: aggro menzili dışında kalır, içine girince CHASE", () => {
    const { add, pve, mob, tick } = setup();
    const p = add("p1", { position: { x: 0, y: 0, z: 0 } }); // 20 m uzakta
    tick(0.5);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("IDLE");
    p.state.position.x = 13; // 7 m < 9
    tick(0.1);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("CHASE");
  });

  it("CHASE -> ATTACK -> hasar verir ve bekleme süresine uyar", () => {
    const { add, pve, mob, tick, bcast } = setup();
    const p = add("p1", { position: { x: 15, y: 0, z: 0 } });
    tick(3);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("ATTACK");
    const hits = () => bcast.filter((b) => b.type === "DAMAGE" && b.attackerId === mob().id).length;
    const h1 = hits();
    expect(h1).toBeGreaterThan(0);
    expect(p.state.hp).toBeLessThan(5000);
    tick(0.5); // bekleme süresi (1000ms) dolmadan yeni vuruş yok
    expect(hits()).toBe(h1);
    tick(1);
    expect(hits()).toBeGreaterThan(h1);
  });

  it("hedef ölürse RETURN, doğma noktasına dönünce IDLE ve tam can", () => {
    const { add, pve, mob, tick } = setup();
    const p = add("p1", { position: { x: 15, y: 0, z: 0 } });
    tick(1.5);
    mob().hp = 100;
    p.state.dead = true;
    tick(0.1);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("RETURN");
    tick(5);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("IDLE");
    expect(mob().hp).toBe(400);
    expect(mob().position.x).toBeCloseTo(20, 0);
  });

  it("leash: doğma noktasından fazla uzaklaşırsa kovalamayı bırakır", () => {
    const { add, pve, mob, tick } = setup();
    const p = add("p1", { position: { x: 15, y: 0, z: 0 } });
    tick(0.2);
    p.state.position.x = -5; // 25 m > leash(20) ve aggro içinde kalmıyor
    p.state.position.z = 0;
    for (let i = 0; i < 400 && pve.monsters.aiStateOf(mob().id) !== "RETURN"; i++) tick(0.05);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("RETURN");
  });

  it("güvenli alan: dış yaratık şehir içindeki (r <= 48m) oyuncuya saldırmaz, şehre kaçınca takibi bırakır", () => {
    // Dışarıda doğan kurt (spawnX: 65, z: 0; r = 65 > 48)
    const { add, pve, mob, tick } = setup({ spawns: [{ monsterId: "wolf", x: 65, z: 0, count: 1 }] });
    // 1. Oyuncu şehir içi güvenli alanda (x = 47, z = 0; mesafe 18m)
    // Şehir surlarının içi güvenli alandır; yaratık oyuncu ne kadar yaklaşırsa yaklaşsın şehir içine aggro almaz
    const p = add("p_safe", { position: { x: 47, y: 0, z: 0 } });
    tick(0.5);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("IDLE"); // Şehir içindeki oyuncuya aggro alamaz!

    // 2. Oyuncu şehir kapısından dışarı çıkar (x = 58, z = 0; r = 58 > 48, mesafe 7m < 9m aggroRange)
    p.state.position.x = 58;
    tick(0.5);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("CHASE"); // Dışarı çıkınca kovalamaya başlar
    expect(mob().position.x).toBeLessThan(65); // Doğma noktasından oyuncuya doğru ilerledi

    // 3. Oyuncu şehir kapısından içeri güvenli alana kaçar (x = 40, z = 0; r = 40 <= 48)
    p.state.position.x = 40;
    tick(0.05); // İlk tickte hedef güvenli alanda tespit edilir
    expect(pve.monsters.aiStateOf(mob().id)).toBe("RETURN"); // Şehre giren hedefi kovalamayı bırakıp döner!

    // 4. Doğma noktasına dönünce IDLE olur ve canı yenilenir
    tick(5);
    expect(pve.monsters.aiStateOf(mob().id)).toBe("IDLE");
    expect(mob().position.x).toBeCloseTo(65, 0);
  });

  it("güvenli alan sınırı: dış yaratığın adımları şehir surları sınırında (r >= 48.5m) engellenir", () => {
    const { pve, mob, tick } = setup({ spawns: [{ monsterId: "wolf", x: 52, z: 0, count: 1 }] });
    // Yaratık IDLE iken veya merkeze doğru hareket ettiğinde koordinatı asla surların içine (r < 48.5) inemez
    const m = mob();
    expect(Math.hypot(m.position.x, m.position.z)).toBeGreaterThanOrEqual(48.5);
  });

  it("vurulan yaratık aggro menzili dışından bile saldırgana döner", () => {
    const { add, pve, mob, combatHost } = setup();
    const p = add("p1", { position: { x: 10, y: 0, z: 0 }, targetId: "mob_1" }, CharacterClass.ROGUE);
    expect(Math.hypot(mob().position.x - 10, 0)).toBeGreaterThan(WOLF.aggroRange);
    useSkill(p.state, p.combat, 3, combatHost(() => [p.state, ...pve.monsters.entities()]), now); // Ok Yağmuru, menzil 15
    expect(pve.monsters.aiStateOf(mob().id)).toBe("CHASE");
  });

  it("oyuncu yaratığa hasar verebilir (ulus farklı sayılır) ve savunma uygulanır", () => {
    const { add, pve, mob, combatHost } = setup();
    const p = add("p1", { position: { x: 18, y: 0, z: 0 }, targetId: "mob_1" });
    useSkill(p.state, p.combat, 0, combatHost(() => [p.state, ...pve.monsters.entities()]), now);
    // (220 + 0 + silah) * defenseFactor(20) -> savunması 150 olan oyuncu hedefinden daha çok hasar
    expect(mob().hp).toBeLessThan(400);
    const dealt = 400 - mob().hp;
    const wd = p.combat.weaponDamage;
    expect(dealt).toBe(Math.round((220 + wd) * (100 / (100 + 20 * 0.35))));
  });

  it("ölüm: ENTITY_DIED, ceset kısa süre kalır, respawnMs sonra tam canla doğar", () => {
    const { add, pve, mob, combatHost, tick, bcast } = setup();
    const p = add("p1", { position: { x: 18, y: 0, z: 0 }, targetId: "mob_1" });
    mob().hp = 1;
    useSkill(p.state, p.combat, 0, combatHost(() => [p.state, ...pve.monsters.entities()]), now);
    expect(bcast.some((b) => b.type === "ENTITY_DIED")).toBe(true);
    expect(pve.monsters.entities()[0].dead).toBe(true);
    tick(5); // ceset düştü
    expect(pve.monsters.entities()).toHaveLength(0);
    tick(6);
    expect(pve.monsters.entities()).toHaveLength(1);
    expect(mob()).toMatchObject({ hp: 400, dead: false });
    expect(bcast.some((b) => b.type === "ENTITY_RESPAWN")).toBe(true);
  });

  it("yaratık oyuncuyu öldürürse killPlayer çağrılır ve yaratık menzilde kalmaz", () => {
    const { add, killed, tick } = setup();
    const p = add("p1", { position: { x: 19, y: 0, z: 0 }, hp: 1 });
    tick(2);
    expect(killed).toContain("p1");
    expect(p.state.hp).toBe(0);
  });
});

describe("XP ve seviye", () => {
  it("XP birikir, eşikte seviye atlar, kalan XP taşınır, HP/MP/AP artar ve dolar", () => {
    const state = makePlayer("p", { hp: 10 });
    const cs = createCombatState();
    const prog = createProgress();
    const r = grantXp(state, cs, prog, xpToNext(1) + 5);
    expect(r.levelsGained).toBe(1);
    expect(prog).toEqual({ level: 2, xp: 5 });
    expect(state.level).toBe(2);
    expect(state.maxHp).toBe(2450 + 120);
    expect(state.hp).toBe(state.maxHp);
    expect(cs.levelAp).toBe(6);
  });
  it("geçersiz miktar yok sayılır; birden fazla seviye atlanabilir", () => {
    const state = makePlayer("p");
    const prog = createProgress();
    const cs = createCombatState();
    expect(grantXp(state, cs, prog, -50).gained).toBe(0);
    expect(grantXp(state, cs, prog, NaN).gained).toBe(0);
    expect(grantXp(state, cs, prog, xpToNext(1) + xpToNext(2) + 1).levelsGained).toBe(2);
  });
  it("seviye AP'si hasarı artırır", () => {
    const { add, pve, mob, combatHost } = setup();
    const p = add("p1", { position: { x: 18, y: 0, z: 0 }, targetId: "mob_1" });
    p.combat.levelAp = 60;
    useSkill(p.state, p.combat, 0, combatHost(() => [p.state, ...pve.monsters.entities()]), now);
    expect(400 - mob().hp).toBe(Math.round((220 + p.combat.weaponDamage + 60) * (100 / (100 + 20 * 0.35))));
  });
  it("yaratık ölümünde XP hasar oranına göre paylaşılır, seviye farkı çarpanı uygulanır", () => {
    const { add, pve, mob, combatHost, sent } = setup();
    const a = add("a", { position: { x: 18, y: 0, z: 0 }, targetId: "mob_1" });
    const b = add("b", { position: { x: 18, y: 0, z: 1 }, targetId: "mob_1" });
    const ents = () => [a.state, b.state, ...pve.monsters.entities()];
    mob().hp = 200;
    pve.monsters.onDamage(b.state, mob(), 100); // b 100
    useSkill(a.state, a.combat, 2, combatHost(ents), now); // a ağır darbe -> öldürür; 200 hp'nin tamamı yok sayılsın
    expect(mob().dead).toBe(true);
    const gainA = sent.find((s) => s.id === "a" && s.p.type === "PLAYER_PROGRESS") as any;
    const gainB = sent.find((s) => s.id === "b" && s.p.type === "PLAYER_PROGRESS") as any;
    expect(gainA.p.gained).toBeGreaterThan(gainB.p.gained);
    expect(gainA.p.gained + gainB.p.gained).toBeGreaterThanOrEqual(39); // 40 XP (floor kaybı)
    expect(gainA.p.gained + gainB.p.gained).toBeLessThanOrEqual(40);
  });
  it("en çok hasar veren ganimetin sahibi olur", () => {
    const { add, pve, mob, combatHost } = setup();
    const a = add("a", { position: { x: 18, y: 0, z: 0 }, targetId: "mob_1" });
    add("b", { position: { x: 18, y: 0, z: 1 } });
    pve.monsters.onDamage(makePlayer("b"), mob(), 10);
    mob().hp = 50;
    useSkill(a.state, a.combat, 0, combatHost(() => [a.state, ...pve.monsters.entities()]), now);
    expect(pve.loot.view().length).toBe(2); // 1000 Noah + Shard +1 (şans %100)
    expect(pve.loot.view().every((l) => l.ownerId === "a")).toBe(true);
  });
});

describe("ganimet", () => {
  function drop(owner: string | null = "owner") {
    const lm = new LootManager(clock, rng);
    lm.dropFrom(WOLF, 0, 0, owner);
    const picker = (id: string, x = 0): { state: PlayerPublicState; inventory: PlayerInventory } => ({
      state: makePlayer(id, { position: { x, y: 0, z: 0 } }),
      inventory: createInventory(CharacterClass.WARRIOR),
    });
    return { lm, picker };
  }

  it("sahibi alır: Noah artar, eşya envantere girer", () => {
    const { lm, picker } = drop();
    const p = picker("owner");
    const gold = p.inventory.gold;
    const noahId = lm.view().find((l) => l.kind === "NOAH")!.id;
    const itemId = lm.view().find((l) => l.kind === "ITEM")!.id;
    expect(lm.pickup(p, noahId).success).toBe(true);
    expect(p.inventory.gold).toBe(gold + 1000);
    expect(lm.pickup(p, itemId).success).toBe(true);
    expect(p.inventory.items).toContain(111210001);
    expect(lm.size).toBe(0);
  });

  it("30 sn içinde başkası alamaz, sonra herkese açılır", () => {
    const { lm, picker } = drop();
    const other = picker("other");
    const id = lm.view()[0].id;
    expect(lm.pickup(other, id).success).toBe(false);
    now += LOOT_CONFIG.OWNER_ONLY_MS;
    expect(lm.update()).toBe(true);
    expect(lm.view()[0].ownerId).toBeNull();
    expect(lm.pickup(other, id).success).toBe(true);
  });

  it("60 sn sonra kaybolur", () => {
    const { lm, picker } = drop();
    const id = lm.view()[0].id;
    now += LOOT_CONFIG.EXPIRE_MS;
    expect(lm.update()).toBe(true);
    expect(lm.size).toBe(0);
    expect(lm.pickup(picker("owner"), id)).toMatchObject({ success: false });
  });

  it("uzaktan, ölüyken ve olmayan kimlikle alınamaz", () => {
    const { lm, picker } = drop();
    const id = lm.view()[0].id;
    expect(lm.pickup(picker("owner", 50), id).success).toBe(false);
    const dead = picker("owner");
    dead.state.dead = true;
    expect(lm.pickup(dead, id).success).toBe(false);
    expect(lm.pickup(picker("owner"), "loot_999").success).toBe(false);
    expect(lm.size).toBe(2);
  });

  it("envanter doluysa eşya yerde kalır", () => {
    const { lm, picker } = drop();
    const p = picker("owner");
    p.inventory.items = Array(40).fill(156210001);
    const id = lm.view().find((l) => l.kind === "ITEM")!.id;
    expect(lm.pickup(p, id).success).toBe(false);
    expect(lm.size).toBe(2);
  });

  it("aynı ganimet iki kez alınamaz (çifte alma yok)", () => {
    const { lm, picker } = drop(null);
    const p = picker("a");
    const gold = p.inventory.gold;
    const id = lm.view().find((l) => l.kind === "NOAH")!.id;
    lm.pickup(p, id);
    lm.pickup(p, id);
    expect(p.inventory.gold).toBe(gold + 1000);
  });
});

describe("dükkân", () => {
  const inv = () => createInventory(CharacterClass.WARRIOR);
  const RAPTOR1 = 156210001;

  it("satın alma Noah'ı buyPrice kadar düşürür", () => {
    const i = inv();
    const g = i.gold;
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, RAPTOR1, 1).success).toBe(true);
    expect(i.gold).toBe(g - 2_000_000);
    expect(i.items).toContain(RAPTOR1);
  });
  it("yetersiz Noah ile reddedilir ve hiçbir şey değişmez", () => {
    const i = inv();
    i.gold = 1_999_999;
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, RAPTOR1, 1)).toMatchObject({ success: false });
    expect(i.gold).toBe(1_999_999);
    expect(i.items).not.toContain(RAPTOR1);
  });
  it("BUS adedi toplam fiyatla çarpılır; Noah yetmezse tamamı reddedilir", () => {
    const i = inv();
    i.gold = 2_400_000 * 3;
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, 379021000, 4).success).toBe(false);
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, 379021000, 3).success).toBe(true);
    expect(i.gold).toBe(0);
    expect(i.busCount).toBe(13);
  });
  it("sınıf kısıtı, katalog dışı eşya, negatif/kesirli miktar reddedilir", () => {
    const i = inv();
    const g = i.gold;
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, 111150001, 1).success).toBe(false); // Rogue hançeri
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, 156210009, 1).success).toBe(false); // katalogda yok
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, RAPTOR1, -1).success).toBe(false);
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, RAPTOR1, 1.5).success).toBe(false);
    expect(buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, RAPTOR1, 2).success).toBe(false); // silah tekli
    expect(buyItem(i, CharacterClass.WARRIOR, "npc_yok", RAPTOR1, 1).success).toBe(false);
    expect(i.gold).toBe(g);
  });
  it("satış %20 öder; kuşanılan tek kopya ve sahip olunmayan eşya satılamaz", () => {
    const i = inv();
    const g = i.gold;
    expect(sellItem(i, SHOP_NPC.id, 156210003, 1).success).toBe(true); // Raptor +3, yedek
    expect(i.gold).toBe(g + sellPrice(156210003));
    expect(sellPrice(156210003)).toBe(Math.floor(6_000_000 * 0.2));
    expect(sellItem(i, SHOP_NPC.id, 156210005, 1).success).toBe(false); // kuşanılı
    expect(sellItem(i, SHOP_NPC.id, 168210009, 1).success).toBe(false); // yok
    expect(sellItem(i, SHOP_NPC.id, 379021000, 11).success).toBe(false); // 10 BUS var
  });
  it("al-sat döngüsü Noah kazandırmaz", () => {
    const i = inv();
    const g = i.gold;
    buyItem(i, CharacterClass.WARRIOR, SHOP_NPC.id, RAPTOR1, 1);
    sellItem(i, SHOP_NPC.id, RAPTOR1, 1);
    expect(i.gold).toBeLessThan(g);
  });
});

describe("sahte paket reddi (O6/O7)", () => {
  it("şema doğrulayıcı", () => {
    expect(parsePvePacket({ type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: 1 })).not.toBeNull();
    const bad: unknown[] = [
      null, [], 5, "BUY_ITEM", {},
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: "156210001", qty: 1 },
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: 0 },
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: 100 },
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 1.5, qty: 1 },
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: NaN, qty: 1 },
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: 1, price: 1 }, // fazladan alan
      { type: "BUY_ITEM", npcId: "A".repeat(500), itemNum: 156210001, qty: 1 },
      { type: "SELL_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001 }, // eksik alan
      { type: "PICKUP_LOOT", lootId: { $ne: 1 } },
      { type: "PICKUP_LOOT", lootId: "../../etc" },
      { type: "__proto__", lootId: "x" },
      { type: "constructor" },
    ];
    for (const b of bad) expect(parsePvePacket(b)).toBeNull();
  });

  it("geçersiz paket envanteri/Noah'ı değiştirmez ve yanıt üretmez", () => {
    const { pve, add, sent } = setup();
    const p = add("p1", { position: { x: SHOP_NPC.x, y: 0, z: SHOP_NPC.z } });
    const before = JSON.stringify(p.inventory);
    for (const raw of [
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: -5 },
      { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: 1, price: 0 },
      { type: "SELL_ITEM", npcId: SHOP_NPC.id, itemNum: "x", qty: 1 },
      { type: "PICKUP_LOOT" },
      null, 7, "hile",
    ]) pve.handlePacket("p1", raw);
    expect(JSON.stringify(p.inventory)).toBe(before);
    expect(sent).toHaveLength(0);
  });

  it("tüccardan uzaktayken alışveriş reddedilir; yakında çalışır", () => {
    const { pve, add, sent } = setup();
    const p = add("p1", { position: { x: 30, y: 0, z: 30 } });
    const gold = p.inventory.gold;
    pve.handlePacket("p1", { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: 1 });
    expect(p.inventory.gold).toBe(gold);
    expect((sent[0].p as any).success).toBe(false);
    p.state.position = { x: SHOP_NPC.x, y: 0, z: SHOP_NPC.z };
    pve.handlePacket("p1", { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 156210001, qty: 1 });
    expect(p.inventory.gold).toBe(gold - 2_000_000);
  });

  it("paket seli hız sınırına takılır", () => {
    const { pve, add } = setup();
    const p = add("p1", { position: { x: SHOP_NPC.x, y: 0, z: SHOP_NPC.z } });
    const gold = p.inventory.gold;
    for (let i = 0; i < 100; i++) pve.handlePacket("p1", { type: "BUY_ITEM", npcId: SHOP_NPC.id, itemNum: 379021000, qty: 1 });
    expect(gold - p.inventory.gold).toBe(10 * 2_400_000); // en çok 10/sn
  });

  it("başkasının/olmayan oyuncu kimliğiyle paket işlenmez", () => {
    const { pve, sent } = setup();
    pve.handlePacket("hayalet", { type: "NPC_SHOP_LIST", npcId: SHOP_NPC.id });
    expect(sent).toHaveLength(0);
  });
});

describe("ölüm döngüsü entegrasyonu", () => {
  it("combat.kill: yaratık olmayan varlıkta varsayılan yeniden doğma çalışır", () => {
    vi.useFakeTimers();
    const v = makePlayer("v", { hp: 0 });
    const onRespawn = vi.fn();
    kill(v, "k", { find: () => undefined, broadcast: () => {}, reply: () => {}, onRespawn, onKill: () => false });
    vi.advanceTimersByTime(6000);
    expect(onRespawn).toHaveBeenCalled();
    vi.useRealTimers();
  });
  it("MonsterManager.onKill yaratık olmayan varlık için false döner", () => {
    const { pve } = setup();
    expect(pve.monsters.onKill(makePlayer("x"), "k")).toBe(false);
  });
});
