import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CharacterClass, COMBAT_CONFIG, Nation, SKILLS } from "@trwebko/shared";
import { BLOCKED_WHILE_DEAD, clearInputOnRespawn, createCombatState, kill, useSkill } from "../src/combat.js";
import { duel, lastReply, makePlayer } from "./helpers.js";

const T = 100_000; // lastAttackAt=0'dan uzak başlangıç zamanı (ilk saldırı kombo sayılmasın)

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.5); // crit yok (0.5 >= 0.1), varyans 1.0
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("hasar ve temel doğrulama", () => {
  it("geçersiz skill id reddedilir", () => {
    const { attacker, host, replies } = duel();
    useSkill(attacker, createCombatState(), 99, host, T);
    expect(lastReply(replies)).toMatchObject({ type: "ACTION_DENIED", reason: "INVALID" });
  });

  it("sabit rastgelelikle deterministik hasar verir ve silah AP'si eklenir", () => {
    const { attacker, victim, host, broadcasts } = duel();
    const cs = createCombatState();
    cs.weaponDamage = 100;
    useSkill(attacker, cs, 0, host, T);
    const expected = Math.round((220 + 100) * (100 / (100 + 150 * 0.35)));
    const dmg = broadcasts.find((b) => b.type === "DAMAGE") as any;
    expect(dmg.amount).toBe(expected);
    expect(victim.hp).toBe(5000 - expected);
  });

  it("kritik vuruş hasarı CRIT_MULT ile çarpar", () => {
    (Math.random as any).mockReturnValue(0.0); // crit=true, varyans 0.9
    const { attacker, host, broadcasts } = duel();
    useSkill(attacker, createCombatState(), 0, host, T);
    const dmg = broadcasts.find((b) => b.type === "DAMAGE") as any;
    expect(dmg.crit).toBe(true);
    expect(dmg.amount).toBe(Math.round(220 * 0.9 * (100 / 152.5) * COMBAT_CONFIG.CRIT_MULT));
  });

  it("hedef yoksa NO_TARGET", () => {
    const { attacker, host, replies } = duel({ targetId: null });
    useSkill(attacker, createCombatState(), 0, host, T);
    expect(lastReply(replies).reason).toBe("NO_TARGET");
  });

  it("ölü hedefe saldırı NO_TARGET", () => {
    const { attacker, host, replies } = duel({}, { dead: true, hp: 0 });
    useSkill(attacker, createCombatState(), 0, host, T);
    expect(lastReply(replies).reason).toBe("NO_TARGET");
  });

  it("aynı ulustaki hedefe saldırı INVALID", () => {
    const { attacker, host, replies } = duel({}, { nation: Nation.KARUS });
    useSkill(attacker, createCombatState(), 0, host, T);
    expect(lastReply(replies).reason).toBe("INVALID");
  });

  it("menzil dışı OUT_OF_RANGE, menzil payı içinde kabul", () => {
    const far = duel({}, { position: { x: 0, y: 0, z: 4.6 } });
    useSkill(far.attacker, createCombatState(), 0, far.host, T);
    expect(lastReply(far.replies).reason).toBe("OUT_OF_RANGE");

    const edge = duel({}, { position: { x: 0, y: 0, z: 4.4 } }); // 4 + 0.5 tolerans
    useSkill(edge.attacker, createCombatState(), 0, edge.host, T);
    expect(edge.replies).toHaveLength(0);
  });

  it("uzun menzilli skill (Ok Yağmuru) uzak hedefi vurur", () => {
    const { attacker, victim, host, replies } = duel({ charClass: CharacterClass.ROGUE }, { position: { x: 0, y: 0, z: 14 } });
    useSkill(attacker, createCombatState(), 3, host, T);
    expect(replies).toHaveLength(0);
    expect(victim.hp).toBeLessThan(5000);
  });

  it("MP yetersizse NO_MP ve MP düşmez", () => {
    const { attacker, host, replies } = duel({ mp: 39 });
    useSkill(attacker, createCombatState(), 1, host, T);
    expect(lastReply(replies).reason).toBe("NO_MP");
    expect(attacker.mp).toBe(39);
  });

  it("başarılı skill MP'yi düşer", () => {
    const { attacker, host } = duel();
    useSkill(attacker, createCombatState(), 1, host, T);
    expect(attacker.mp).toBe(960);
  });

  it("ölü saldırgan DEAD alır", () => {
    const { attacker, host, replies } = duel({ dead: true });
    useSkill(attacker, createCombatState(), 0, host, T);
    expect(lastReply(replies).reason).toBe("DEAD");
  });
});

describe("bekleme süresi ve animasyon kilidi", () => {
  it("cooldown dolmadan aynı skill COOLDOWN, dolunca kabul", () => {
    const { attacker, host, replies } = duel();
    const cs = createCombatState();
    useSkill(attacker, cs, 1, host, T);
    useSkill(attacker, cs, 1, host, T + 1499);
    expect(lastReply(replies).reason).toBe("COOLDOWN");
    useSkill(attacker, cs, 1, host, T + 1500);
    expect(replies).toHaveLength(1);
  });

  it("animasyon sürerken başka saldırı skill'i BUSY", () => {
    const { attacker, host, replies } = duel();
    const cs = createCombatState();
    useSkill(attacker, cs, 1, host, T); // animMs 800
    useSkill(attacker, cs, 2, host, T + 400);
    expect(lastReply(replies).reason).toBe("BUSY");
    useSkill(attacker, cs, 2, host, T + 800);
    expect(replies).toHaveLength(1);
  });

  it("R (temel saldırı) cancelAt sonrası animasyonu keser", () => {
    const { attacker, host, replies } = duel();
    const cs = createCombatState();
    useSkill(attacker, cs, 1, host, T); // cancelAtMs 350, animMs 800; R'nin cooldown'u boş
    useSkill(attacker, cs, 0, host, T + 300);
    expect(lastReply(replies).reason).toBe("BUSY");
    useSkill(attacker, cs, 0, host, T + 350);
    expect(replies).toHaveLength(1); // kabul edildi
  });

  it("R dışındaki skill cancelAt sonrası bile kesemez", () => {
    const { attacker, host, replies } = duel();
    const cs = createCombatState();
    useSkill(attacker, cs, 1, host, T);
    useSkill(attacker, cs, 2, host, T + 600); // cancelAt(350) geçti ama R değil
    expect(lastReply(replies).reason).toBe("BUSY");
  });

  it("HP/MP pot ve Minor animasyon kilidine takılmaz ve kilit koymaz", () => {
    const { attacker, host, replies } = duel({ hp: 1000, mp: 500 });
    const cs = createCombatState();
    useSkill(attacker, cs, 2, host, T); // ağır darbe -> busy 1100 ms
    const busyUntil = cs.busyUntil;
    useSkill(attacker, cs, 5, host, T + 10); // HP pot
    useSkill(attacker, cs, 6, host, T + 20); // MP pot
    useSkill(attacker, cs, 7, host, T + 30); // Minor
    expect(replies).toHaveLength(0);
    expect(cs.busyUntil).toBe(busyUntil);
  });

  it("pot sonrası saldırı kilitlenmez", () => {
    const { attacker, host, replies } = duel({ hp: 1000 });
    const cs = createCombatState();
    useSkill(attacker, cs, 5, host, T);
    useSkill(attacker, cs, 0, host, T + 1);
    expect(replies).toHaveLength(0);
  });

  it("pot kendi cooldown'una tabidir", () => {
    const { attacker, host, replies } = duel({ hp: 1000 });
    const cs = createCombatState();
    useSkill(attacker, cs, 5, host, T);
    useSkill(attacker, cs, 5, host, T + 500);
    expect(lastReply(replies).reason).toBe("COOLDOWN");
  });
});

describe("iyileştirme", () => {
  it("HP pot maxHp'yi aşmaz", () => {
    const { attacker, host, broadcasts } = duel({ hp: 4900 });
    useSkill(attacker, createCombatState(), 5, host, T);
    expect(attacker.hp).toBe(5000);
    expect(broadcasts.find((b) => b.type === "HEAL")).toMatchObject({ amount: 100, kind: "HP" });
  });

  it("Minor Şifa 80 MP harcar, MP yetersizse NO_MP", () => {
    const ok = duel({ hp: 1000, mp: 80 });
    useSkill(ok.attacker, createCombatState(), 7, ok.host, T);
    expect(ok.attacker.mp).toBe(0);
    expect(ok.attacker.hp).toBe(1350);

    const no = duel({ hp: 1000, mp: 79 });
    useSkill(no.attacker, createCombatState(), 7, no.host, T);
    expect(lastReply(no.replies).reason).toBe("NO_MP");
  });

  it("MP pot MP ekler", () => {
    const { attacker, host } = duel({ mp: 100 });
    useSkill(attacker, createCombatState(), 6, host, T);
    expect(attacker.mp).toBe(500);
  });
});

describe("kombo", () => {
  const hit = (cs: ReturnType<typeof createCombatState>, a: any, h: any, at: number) => useSkill(a, cs, 0, h, at);

  it("ilk saldırıda kombo 0", () => {
    const { attacker, host } = duel();
    const cs = createCombatState();
    hit(cs, attacker, host, T);
    expect(cs.combo).toBe(0);
  });

  it("pencere içi ardışık saldırı yığını artırır", () => {
    const { attacker, host } = duel();
    const cs = createCombatState();
    hit(cs, attacker, host, T);
    hit(cs, attacker, host, T + 700);
    hit(cs, attacker, host, T + 1400);
    expect(cs.combo).toBe(2);
  });

  it("pencere aşılınca kombo sıfırlanır", () => {
    const { attacker, host } = duel();
    const cs = createCombatState();
    hit(cs, attacker, host, T);
    hit(cs, attacker, host, T + 700);
    hit(cs, attacker, host, T + 700 + COMBAT_CONFIG.COMBO_WINDOW_MS + 1);
    expect(cs.combo).toBe(0);
  });

  it("yığın COMBO_MAX_STACK ile sınırlı ve hasarı artırır", () => {
    const { attacker, victim, host, broadcasts } = duel({}, { hp: 1_000_000, maxHp: 1_000_000 });
    const cs = createCombatState();
    for (let i = 0; i < 10; i++) hit(cs, attacker, host, T + i * 700);
    expect(cs.combo).toBe(COMBAT_CONFIG.COMBO_MAX_STACK);
    const amounts = broadcasts.filter((b) => b.type === "DAMAGE").map((b: any) => b.amount);
    expect(amounts[amounts.length - 1]).toBeGreaterThan(amounts[0]);
    expect(victim.hp).toBeLessThan(1_000_000);
  });

  it("reddedilen saldırı komboyu etkilemez", () => {
    const { attacker, host } = duel();
    const cs = createCombatState();
    hit(cs, attacker, host, T);
    hit(cs, attacker, host, T + 100); // COOLDOWN
    expect(cs.combo).toBe(0);
    expect(cs.lastAttackAt).toBe(T);
  });
});

describe("ölüm ve yeniden doğma", () => {
  it("öldürücü vuruş ENTITY_DIED yayınlar, hedefi dead yapar, saldırganın hedefini silmez", () => {
    const { attacker, victim, host, broadcasts } = duel({}, { hp: 10 });
    useSkill(attacker, createCombatState(), 0, host, T);
    expect(victim.hp).toBe(0);
    expect(victim.dead).toBe(true);
    expect(broadcasts.some((b) => b.type === "ENTITY_DIED" && (b as any).killerId === "attacker")).toBe(true);
  });

  it("RESPAWN_MS sonra can/mana dolar, onRespawn çağrılır", () => {
    vi.useFakeTimers();
    const { attacker, victim, host, broadcasts, respawns } = duel({}, { hp: 10, mp: 3 });
    useSkill(attacker, createCombatState(), 0, host, T);
    vi.advanceTimersByTime(COMBAT_CONFIG.RESPAWN_MS - 1);
    expect(victim.dead).toBe(true);
    vi.advanceTimersByTime(1);
    expect(victim.dead).toBe(false);
    expect(victim.hp).toBe(victim.maxHp);
    expect(victim.mp).toBe(victim.maxMp);
    expect(respawns).toEqual([victim]);
    expect(broadcasts.some((b) => b.type === "ENTITY_RESPAWN")).toBe(true);
  });

  it("ölü oyuncu skill kullanamaz (DEAD), yeniden doğunca kullanabilir", () => {
    vi.useFakeTimers();
    const { attacker, victim, host, replies } = duel({}, { hp: 10 });
    victim.targetId = "attacker";
    useSkill(attacker, createCombatState(), 0, host, T);
    const cs = createCombatState();
    useSkill(victim, cs, 5, host, T + 1);
    expect(lastReply(replies).reason).toBe("DEAD");
    vi.advanceTimersByTime(COMBAT_CONFIG.RESPAWN_MS);
    replies.length = 0;
    useSkill(victim, cs, 5, host, T + 10_000);
    expect(replies).toHaveLength(0);
  });
});

describe("O2: sınıf kısıtı", () => {
  it("savaşçı Ok Yağmuru kullanamaz: NOT_ALLOWED, MP/cooldown/hasar yok", () => {
    const { attacker, victim, host, replies, broadcasts } = duel({}, { position: { x: 0, y: 0, z: 14 } });
    const cs = createCombatState();
    useSkill(attacker, cs, 3, host, T);
    expect(lastReply(replies)).toMatchObject({ type: "ACTION_DENIED", reason: "NOT_ALLOWED" });
    expect(attacker.mp).toBe(1000);
    expect(victim.hp).toBe(5000);
    expect(cs.cooldownUntil.size).toBe(0);
    expect(broadcasts).toHaveLength(0);
  });

  it("Ok Yağmuru yalnızca Rogue; diğer tüm skill'ler her sınıfta açık (denge korunur)", () => {
    expect(SKILLS[3].classes).toEqual([CharacterClass.ROGUE]);
    for (const id of [0, 1, 2, 5, 6, 7]) {
      for (const c of [CharacterClass.WARRIOR, CharacterClass.ROGUE, CharacterClass.MAGE, CharacterClass.PRIEST]) {
        expect(SKILLS[id].classes).toContain(c);
      }
    }
  });

  it("savaşçı kalan skill'leri kullanabilir", () => {
    for (const id of [0, 1, 2]) {
      const { attacker, host, replies } = duel();
      useSkill(attacker, createCombatState(), id, host, T);
      expect(replies).toHaveLength(0);
    }
  });
});

describe("O6: skillId doğrulama sırası", () => {
  it.each([["__proto__"], ["constructor"], ["toString"], [1.5], [NaN], [-1], [null], [undefined]])(
    "skillId=%s INVALID",
    (id) => {
      const { attacker, host, replies } = duel();
      useSkill(attacker, createCombatState(), id as any, host, T);
      expect(lastReply(replies)).toMatchObject({ type: "ACTION_DENIED", reason: "INVALID" });
    }
  );
});

describe("O3: pot stoğu", () => {
  const withStock = (n: number) => {
    let stock = n;
    return { consume: () => (stock > 0 ? (stock--, true) : false), left: () => stock };
  };

  it("her kullanımda 1 düşer; stok bitince NO_STOCK, iyileşme/MP/cooldown tüketilmez", () => {
    const { attacker, host: base, replies } = duel({ hp: 1000 });
    const st = withStock(2);
    const host = { ...base, consume: st.consume };
    const cs = createCombatState();
    useSkill(attacker, cs, 5, host, T);
    useSkill(attacker, cs, 5, host, T + 1000);
    expect(st.left()).toBe(0);
    expect(attacker.hp).toBe(2200);
    useSkill(attacker, cs, 5, host, T + 2000);
    expect(lastReply(replies)).toMatchObject({ type: "ACTION_DENIED", reason: "NO_STOCK" });
    expect(attacker.hp).toBe(2200);
  });

  it("stok, cooldown/MP reddinde düşmez", () => {
    const { attacker, host: base } = duel({ hp: 1000, mp: 79 });
    const st = withStock(5);
    const host = { ...base, consume: st.consume };
    const cs = createCombatState();
    useSkill(attacker, cs, 7, host, T); // NO_MP
    expect(st.left()).toBe(5);
    useSkill(attacker, cs, 5, host, T);
    useSkill(attacker, cs, 5, host, T + 10); // COOLDOWN
    expect(st.left()).toBe(4);
  });

  it("saldırı skill'leri stok tüketmez", () => {
    const { attacker, host: base } = duel();
    const st = withStock(1);
    useSkill(attacker, createCombatState(), 0, { ...base, consume: st.consume }, T);
    expect(st.left()).toBe(1);
  });
});

describe("D4: respawn zamanlayıcısı", () => {
  it("varlık artık aktif değilse ENTITY_RESPAWN yayınlanmaz", () => {
    vi.useFakeTimers();
    const { victim, host: base, broadcasts, respawns } = duel();
    let active = true;
    const host = { ...base, isActive: () => active };
    kill(victim, "attacker", host);
    active = false; // oyuncu 5 sn içinde ayrıldı
    vi.advanceTimersByTime(COMBAT_CONFIG.RESPAWN_MS + 10);
    expect(broadcasts.filter((b) => b.type === "ENTITY_RESPAWN")).toHaveLength(0);
    expect(respawns).toHaveLength(0);
    expect(victim.dead).toBe(true);
  });

  it("aktifse normal yeniden doğar", () => {
    vi.useFakeTimers();
    const { victim, host: base, broadcasts, respawns } = duel();
    kill(victim, "attacker", { ...base, isActive: () => true });
    vi.advanceTimersByTime(COMBAT_CONFIG.RESPAWN_MS + 10);
    expect(broadcasts.filter((b) => b.type === "ENTITY_RESPAWN")).toHaveLength(1);
    expect(respawns).toHaveLength(1);
    expect(victim.dead).toBe(false);
  });
});

describe("D3: ölü varlık", () => {
  it("ölüyken hedef/equip/upgrade/AI sohbet/hareket paketleri engelli listesinde", () => {
    for (const t of ["SELECT_TARGET", "EQUIP_ITEM", "UPGRADE_ITEM", "AI_NPC_CHAT", "MOVE_DIR", "MOVE_INPUT"]) {
      expect(BLOCKED_WHILE_DEAD.has(t)).toBe(true);
    }
    for (const t of ["PING", "REQUEST_INVENTORY", "USE_SKILL"]) expect(BLOCKED_WHILE_DEAD.has(t)).toBe(false);
  });

  it("yeniden doğuşta yön ve hedef sıfırlanır, hedef noktası doğum konumu olur", () => {
    const owner = { dirX: 1, dirZ: 0, targetX: 30, targetZ: 30 };
    const state = makePlayer("p", { position: { x: 5, y: 0, z: 6 }, targetId: "dummy_1" });
    clearInputOnRespawn(owner, state);
    expect(owner).toEqual({ dirX: 0, dirZ: 0, targetX: 5, targetZ: 6 });
    expect(state.targetId).toBeNull();
  });
});
