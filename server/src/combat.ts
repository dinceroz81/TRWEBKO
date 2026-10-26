import {
  BASIC_ATTACK_ID,
  CharacterClass,
  COMBAT_CONFIG,
  PlayerPublicState,
  ServerPacket,
  SKILLS,
} from "@trwebko/shared";

/**
 * Faz 3 - Sunucu yetkili savaş.
 * İstemci yalnızca { USE_SKILL, skillId } gönderir. Hedef, menzil, cooldown, MP, animasyon kilidi,
 * kombo ve hasar hesabının tamamı burada yapılır (Zero Client Trust).
 */

export interface CombatState {
  cooldownUntil: Map<number, number>;
  busyUntil: number; // Animasyon kilidi bitişi
  cancelAt: number; // R (temel saldırı) animasyonu bu andan sonra kesebilir
  lastAttackAt: number;
  combo: number;
  weaponDamage: number; // Kuşanılan silahın AP'si (envanter tarafından sunucuda güncellenir)
  levelAp: number; // Seviyeden gelen AP (progression.ts günceller)
}

export function createCombatState(): CombatState {
  return { cooldownUntil: new Map(), busyUntil: 0, cancelAt: 0, lastAttackAt: 0, combo: 0, weaponDamage: 0, levelAp: 0 };
}

export interface CombatHost {
  find(id: string): PlayerPublicState | undefined;
  broadcast(packet: ServerPacket): void;
  reply(packet: ServerPacket): void;
  onRespawn(entity: PlayerPublicState): void;
  // M3 (opsiyonel): yaratık entegrasyonu
  defenseOf?(entity: PlayerPublicState): number;
  onDamage?(attacker: PlayerPublicState, target: PlayerPublicState, amount: number): void;
  /** true dönerse varlığın yeniden doğuşunu çağıran yönetir (varsayılan zamanlayıcı kurulmaz). */
  onKill?(victim: PlayerPublicState, killerId: string): boolean;
  /** O3: pot/Minor stoğundan 1 adet düşer; stok yoksa false. Tanımlı değilse stok denetlenmez (yaratıklar). */
  consume?(skillId: number): boolean;
  /** D4: false dönerse (bağlantı kapandı/varlık silindi) zamanlanmış yeniden doğuş sessizce iptal edilir. */
  isActive?(entity: PlayerPublicState): boolean;
}

export const DEFENSE_AC = 150;
const RANGE_TOLERANCE = 0.5; // Ağ gecikmesi payı (metre)

function baseAp(e: PlayerPublicState): number {
  if (e.charClass === CharacterClass.ROGUE) return COMBAT_CONFIG.BASE_AP.rogue;
  return COMBAT_CONFIG.BASE_AP.warrior;
}

export function useSkill(
  attacker: PlayerPublicState,
  cs: CombatState,
  skillId: number,
  host: CombatHost,
  now: number
): void {
  const deny = (reason: Extract<ServerPacket, { type: "ACTION_DENIED" }>["reason"]) =>
    host.reply({ type: "ACTION_DENIED", skillId, reason });

  // O6: tip/tamsayı denetimi tablo okumasından ÖNCE ("__proto__" vb. anahtarlar tabloya hiç ulaşmaz).
  if (!Number.isInteger(skillId) || !Object.hasOwn(SKILLS, skillId)) return deny("INVALID");
  const skill = SKILLS[skillId];
  if (attacker.dead || attacker.hp <= 0) return deny("DEAD");
  if (!skill.classes.includes(attacker.charClass)) return deny("NOT_ALLOWED"); // O2
  if (now < (cs.cooldownUntil.get(skillId) ?? 0)) return deny("COOLDOWN");

  // Animasyon kilidi: yalnızca R (temel saldırı) uygun anda mevcut animasyonu keser.
  // Pot/Minor (HEAL) animasyon kilidine takılmaz ve kilit koymaz (klasik KO pot hızı).
  if (skill.kind === "ATTACK" && now < cs.busyUntil && !(skillId === BASIC_ATTACK_ID && now >= cs.cancelAt)) {
    return deny("BUSY");
  }
  if (attacker.mp < skill.mpCost) return deny("NO_MP");

  if (skill.kind === "ATTACK") {
    const target = attacker.targetId ? host.find(attacker.targetId) : undefined;
    if (!target || target.dead || target.hp <= 0) return deny("NO_TARGET");
    if (target.id === attacker.id || (target.nation === attacker.nation && !target.id.startsWith("dummy_"))) return deny("INVALID");

    const dx = target.position.x - attacker.position.x;
    const dz = target.position.z - attacker.position.z;
    if (Math.hypot(dx, dz) > skill.range + RANGE_TOLERANCE) return deny("OUT_OF_RANGE");

    attacker.rotationY = Number(Math.atan2(dx, dz).toFixed(3));
    attacker.mp -= skill.mpCost;

    // Kombo: pencere içinde ardışık saldırı yığın artırır
    if (now - cs.lastAttackAt <= COMBAT_CONFIG.COMBO_WINDOW_MS) {
      cs.combo = Math.min(COMBAT_CONFIG.COMBO_MAX_STACK, cs.combo + 1);
    } else {
      cs.combo = 0;
    }
    cs.lastAttackAt = now;
    startAction(attacker, cs, skillId, host, now);

    const crit = Math.random() < COMBAT_CONFIG.CRIT_CHANCE;
    const variance = 0.9 + Math.random() * 0.2;
    const comboBonus = 1 + cs.combo * COMBAT_CONFIG.COMBO_BONUS_PER_STACK;
    const defenseFactor = 100 / (100 + (host.defenseOf?.(target) ?? DEFENSE_AC) * 0.35);
    const amount = Math.max(
      1,
      Math.round((baseAp(attacker) + cs.weaponDamage + cs.levelAp) * skill.damageMult * variance * comboBonus * defenseFactor * (crit ? COMBAT_CONFIG.CRIT_MULT : 1))
    );

    const dealt = Math.min(amount, target.hp);
    target.hp = Math.max(0, target.hp - amount);
    host.broadcast({
      type: "DAMAGE",
      attackerId: attacker.id,
      targetId: target.id,
      amount,
      crit,
      skillId,
      targetHp: target.hp,
    });
    host.onDamage?.(attacker, target, dealt);
    if (target.hp === 0) kill(target, attacker.id, host);
    return;
  }

  // HEAL_HP / HEAL_MP (Pot ve Minor): stok son kontrol olarak, hiçbir şey tüketilmeden önce düşülür (O3)
  if (host.consume && !host.consume(skillId)) return deny("NO_STOCK");
  attacker.mp -= skill.mpCost;
  startAction(attacker, cs, skillId, host, now);
  if (skill.kind === "HEAL_HP") {
    const amount = Math.min(skill.damageMult, attacker.maxHp - attacker.hp);
    attacker.hp += amount;
    host.broadcast({ type: "HEAL", targetId: attacker.id, amount, kind: "HP" });
  } else {
    const amount = Math.min(skill.damageMult, attacker.maxMp - attacker.mp);
    attacker.mp += amount;
    host.broadcast({ type: "HEAL", targetId: attacker.id, amount, kind: "MP" });
  }
}

function startAction(
  attacker: PlayerPublicState,
  cs: CombatState,
  skillId: number,
  host: CombatHost,
  now: number
): void {
  const skill = SKILLS[skillId];
  cs.cooldownUntil.set(skillId, now + skill.cooldownMs);
  if (skill.kind === "ATTACK") {
    cs.busyUntil = now + skill.animMs;
    cs.cancelAt = now + skill.cancelAtMs;
  }
  host.broadcast({
    type: "ACTION",
    entityId: attacker.id,
    skillId,
    animMs: skill.animMs,
    cooldownMs: skill.cooldownMs,
    combo: cs.combo,
  });
}

export function kill(victim: PlayerPublicState, killerId: string, host: CombatHost): void {
  victim.dead = true;
  victim.targetId = null;
  host.broadcast({ type: "ENTITY_DIED", entityId: victim.id, killerId });
  if (host.onKill?.(victim, killerId)) return;
  const timer = setTimeout(() => {
    if (host.isActive && !host.isActive(victim)) return; // D4: bağlantı kapandıysa hayalet olay yayma
    victim.hp = victim.maxHp;
    victim.mp = victim.maxMp;
    victim.dead = false;
    host.onRespawn(victim);
    host.broadcast({ type: "ENTITY_RESPAWN", entityId: victim.id });
  }, COMBAT_CONFIG.RESPAWN_MS);
  timer.unref?.();
}

/** D3: ölüyken reddedilen istemci paketleri (hareket de yok sayılır; ölü oyuncu zaten tick'te durdurulur). */
export const BLOCKED_WHILE_DEAD: ReadonlySet<string> = new Set([
  "MOVE_DIR",
  "MOVE_INPUT",
  "SELECT_TARGET",
  "EQUIP_ITEM",
  "UPGRADE_ITEM",
]);

/** D3: yeniden doğuşta ölüm anından kalan yön/hedef girdisini sıfırlar (doğar doğmaz yürüme/eski hedef yok). */
export function clearInputOnRespawn(
  owner: { dirX: number; dirZ: number; targetX: number; targetZ: number },
  state: PlayerPublicState
): void {
  owner.dirX = 0;
  owner.dirZ = 0;
  owner.targetX = state.position.x;
  owner.targetZ = state.position.z;
  state.targetId = null;
}
