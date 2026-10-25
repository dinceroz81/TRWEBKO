import { AnimationGroup } from "@babylonjs/core";

export type ClipRole =
  | "idle"
  | "walk"
  | "run"
  | "attack"
  | "attack2"
  | "castAttack"
  | "hit"
  | "death"
  | "spawn";

export type ResolvedClips = Partial<Record<ClipRole, AnimationGroup>>;

/** Rol başına tercih sırası (küçük harf, alt dize eşleşmesi). */
const PRIORITIES: Record<ClipRole, string[]> = {
  idle: ["idle_sword", "_idle", "|idle", "idle", "standing"],
  walk: ["_walk", "|walk", "walk", "man_walk"],
  run: ["gallop", "_running", "_run", "|run", "run", "fast_flying", "_flying", "flying"],
  attack: [
    "sword_slash",
    "swordslash",
    "dagger_attack",
    "skeleton_attack",
    "dragon_attack",
    "bat_attack",
    "bite_front",
    "headbutt",
    "weapon",
    "punch",
    "|attack",
    "attack",
  ],
  attack2: ["dagger_attack2", "dragon_attack2", "bat_attack2", "punch_right", "punch_left", "kick_right", "weapon", "punch"],
  castAttack: ["interact", "wave", "yes", "weapon", "headbutt", "punch", "sword_slash", "attack"],
  hit: ["hitreact", "hitrecieve", "recievehit", "_hit", "idle_hitreact", "hit"],
  death: ["_death", "|death", "death", "dead", "die"],
  spawn: ["_spawn", "spawn"],
};

/** Hiçbir zaman rol olarak seçilmemesi gereken alt klipler (rol bazında). */
const EXCLUDES: Record<ClipRole, string[]> = {
  idle: ["gun", "shoot", "hit", "jump", "duck", "headlow", "attack"],
  walk: ["gun", "shoot", "back", "left", "right", "jump", "attack"],
  run: ["gun", "shoot", "back", "left", "right", "jump", "attack", "arms"],
  attack: ["recieve", "react", "gun", "idle_gun", "shoot", "hit_"],
  attack2: ["recieve", "react", "gun", "shoot"],
  castAttack: ["recieve", "react", "gun", "shoot"],
  hit: ["gun", "idle_hitreact_left"],
  death: [],
  spawn: [],
};

function cleanName(raw: string): string {
  return raw.toLowerCase();
}

function pick(groups: AnimationGroup[], role: ClipRole): AnimationGroup | undefined {
  const excludes = EXCLUDES[role];
  const clean = groups.filter((g) => !excludes.some((ex) => cleanName(g.name).includes(ex)));
  for (const pat of PRIORITIES[role]) {
    // Aynı desene uyan birden çok klipten en kısa adlıyı seç (`Idle` > `Idle_2`, `Run` > `Run_Back`)
    let best: AnimationGroup | undefined;
    for (const g of clean) {
      if (!cleanName(g.name).includes(pat)) continue;
      if (!best || g.name.length < best.name.length) best = g;
    }
    if (best) return best;
  }
  return undefined;
}

/**
 * Manifest'teki farklı klip adlarını (`CharacterArmature|Idle`, `Man_Run`, `Skeleton_Attack` …)
 * standart rollere eşler. Bulunamayan rol en yakın klibe düşer:
 * walk→run, run→walk, attack2→attack, castAttack→attack, hit→idle (null kalır, durum makinesi atlar),
 * spawn→idle.
 */
export function resolveClips(groups: AnimationGroup[]): ResolvedClips {
  const out: ResolvedClips = {};
  const roles: ClipRole[] = ["idle", "walk", "run", "attack", "attack2", "castAttack", "hit", "death", "spawn"];
  for (const r of roles) out[r] = pick(groups, r);

  // Uçan yaratıklarda (wyvern: yalnızca `Dragon_Flying`) idle = uçuş döngüsü
  out.idle ??= out.walk ?? out.run ?? groups[0];
  out.walk ??= out.run ?? out.idle;
  out.run ??= out.walk ?? out.idle;
  out.attack ??= out.run;
  out.attack2 ??= out.attack;
  out.castAttack ??= out.attack;
  // hit / spawn yoksa bilinçli olarak boş bırak: durum makinesi eşdeğer olmayan klip uydurmaz
  return out;
}
