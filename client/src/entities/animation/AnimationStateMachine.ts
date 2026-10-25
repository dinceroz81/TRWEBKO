import { AnimationGroup } from "@babylonjs/core";
import { ClipRole, ResolvedClips } from "./clipResolver";

export type AnimState = "IDLE" | "WALK" | "RUN" | "ATTACK" | "CAST" | "HIT" | "DEATH" | "SPAWN";

/** Klip başına çapraz harman süresi (sn). Plan: 0,1-0,2 sn. */
const FADE_DEFAULT = 0.15;
const FADE_FAST = 0.1;

/** Yürüme/koşma klibinin "doğal" hızına karşılık gelen dünya hızı (m/sn), ayak kaymasını azaltır. */
const WALK_REF_SPEED = 2.2;
const RUN_REF_SPEED = 5.5;

/** Hız eşikleri (histerezis ile). */
const WALK_ENTER = 0.35;
const WALK_EXIT = 0.2;
const RUN_ENTER = 3.4;
const RUN_EXIT = 2.8;

interface PlayingClip {
  clip: AnimationGroup;
  weight: number;
  target: number;
  baseSpeed: number;
  loop: boolean;
  fadeIn: number;
  fadeOut: number;
}

export interface TimedClipOptions {
  /** Sunucunun verdiği süre (ms); klip hızı bu süreye sığacak şekilde ölçeklenir. */
  fitMs: number;
  minSpeed?: number;
  maxSpeed?: number;
}

/**
 * Bir `AnimationGroup` kümesini rol bazlı durumlara ve ağırlıklı çapraz harmana (crossfade) çevirir.
 * Durum önceliği: DEATH > SPAWN > ATTACK/CAST > HIT > hareket. Kilitli durumlar süre bitince
 * kendiliğinden hareket durumuna döner. Varlıktan bağımsızdır (demo sayfası da kullanır).
 */
export class AnimationStateMachine {
  private readonly playing = new Map<AnimationGroup, PlayingClip>();
  private state: AnimState = "IDLE";
  private locomotion: "IDLE" | "WALK" | "RUN" = "IDLE";
  private lockMs = 0;
  private attackToggle = false;
  private lodInterval = 1;
  private lodCounter = 0;
  private lodPaused = false;
  private readonly pausedClips = new Set<AnimationGroup>();

  constructor(private readonly clips: ResolvedClips) {}

  public get current(): AnimState {
    return this.state;
  }

  public get isDead(): boolean {
    return this.state === "DEATH";
  }

  public get hasClips(): boolean {
    return Object.values(this.clips).some((c) => !!c);
  }

  public hasRole(role: ClipRole): boolean {
    return !!this.clips[role];
  }

  /** Klibin süresi (ms), `from`/`to` kareleri ve fps'ten. */
  public static clipDurationMs(clip: AnimationGroup): number {
    const fps = clip.targetedAnimations[0]?.animation.framePerSecond ?? 30;
    return Math.max(50, ((clip.to - clip.from) / fps) * 1000);
  }

  /** Hareket durumu: hızdan (m/sn) Idle/Walk/Run seçer ve oynatma hızını ayak adımına eşler. */
  public setLocomotion(speed: number): void {
    const prev = this.locomotion;
    let next: "IDLE" | "WALK" | "RUN";
    if (prev === "RUN") next = speed > RUN_EXIT ? "RUN" : speed > WALK_EXIT ? "WALK" : "IDLE";
    else if (prev === "WALK") next = speed > RUN_ENTER ? "RUN" : speed > WALK_EXIT ? "WALK" : "IDLE";
    else next = speed > RUN_ENTER ? "RUN" : speed > WALK_ENTER ? "WALK" : "IDLE";
    this.locomotion = next;

    if (this.lockMs > 0 || this.state === "DEATH") return;
    const role: ClipRole = next === "RUN" ? "run" : next === "WALK" ? "walk" : "idle";
    const ref = next === "RUN" ? RUN_REF_SPEED : WALK_REF_SPEED;
    const speedRatio = next === "IDLE" ? 1 : Math.min(1.7, Math.max(0.6, speed / ref));
    this.state = next;
    this.play(role, { loop: true, speed: speedRatio, fade: FADE_DEFAULT });
  }

  /** Saldırı/skill: `fitMs` kadar kilitler; klip hızı `animMs`'e göre ölçeklenir. */
  public triggerAttack(skillId: number, kind: "melee" | "ranged" | "support", opts: TimedClipOptions): void {
    if (this.state === "DEATH" || this.state === "SPAWN") return;
    let role: ClipRole;
    if (kind === "ranged" || kind === "support") {
      role = "castAttack";
    } else if (skillId === 0) {
      // Temel saldırıda iki klip dönüşümlü: kombo hissi
      this.attackToggle = !this.attackToggle;
      role = this.attackToggle ? "attack" : "attack2";
    } else if (skillId === 1) {
      role = "attack2";
    } else {
      role = "attack";
    }
    this.state = kind === "melee" ? "ATTACK" : "CAST";
    this.lockMs = opts.fitMs;
    this.playTimed(role, opts, FADE_FAST);
  }

  /** Hasar alma: saldırıyı bölmez, ölüyse yok sayılır. Klip yoksa false döner (cephe prosedürel sarsıntı yapar). */
  public triggerHit(): boolean {
    if (this.state === "DEATH" || this.state === "SPAWN" || this.state === "ATTACK" || this.state === "CAST") return true;
    const clip = this.clips.hit;
    if (!clip) return false;
    const ms = 380;
    this.state = "HIT";
    this.lockMs = ms;
    this.playTimed("hit", { fitMs: ms, minSpeed: 0.8, maxSpeed: 2.2 }, FADE_FAST);
    return true;
  }

  public triggerDeath(instant = false): void {
    if (this.state === "DEATH") return;
    this.state = "DEATH";
    this.lockMs = 0;
    const clip = this.clips.death;
    if (!clip) {
      this.fadeAll();
      return;
    }
    this.play("death", { loop: false, speed: 1, fade: instant ? 0.01 : FADE_FAST });
    if (instant) {
      const entry = this.playing.get(clip);
      clip.goToFrame(clip.to);
      if (entry) entry.weight = 1;
      clip.setWeightForAllAnimatables(1);
    }
  }

  /** Yeniden doğma: Spawn klibi varsa onu, yoksa Idle'ı oynatır. Dönüş: spawn klibi süresi (ms) veya 0. */
  public triggerRespawn(): number {
    this.state = "IDLE";
    this.lockMs = 0;
    const spawn = this.clips.spawn;
    if (spawn && spawn !== this.clips.idle) {
      const ms = Math.min(1500, AnimationStateMachine.clipDurationMs(spawn));
      this.state = "SPAWN";
      this.lockMs = ms;
      this.playTimed("spawn", { fitMs: ms, minSpeed: 1, maxSpeed: 1 }, FADE_DEFAULT);
      return ms;
    }
    this.play("idle", { loop: true, speed: 1, fade: FADE_DEFAULT });
    return 0;
  }

  /**
   * LOD: 1 = her kare, N = her N. karede ilerlet (arada duraklat, hız xN), 0 = dondur.
   * Olay anlarında (kilit varken) çağıran taraf 1'e çekmelidir.
   */
  public setLod(interval: number): void {
    if (interval === this.lodInterval) return;
    this.lodInterval = interval;
    this.lodCounter = 0;
    if (interval === 1) this.setPaused(false);
    this.applySpeeds();
  }

  public update(dt: number): void {
    if (this.lockMs > 0) {
      this.lockMs -= dt * 1000;
      if (this.lockMs <= 0) {
        this.lockMs = 0;
        if (this.state !== "DEATH") {
          this.state = this.locomotion;
          this.setLocomotionClip(this.locomotion);
        }
      }
    }

    for (const [clip, p] of this.playing) {
      if (p.weight === p.target) continue;
      const rate = dt / (p.target > p.weight ? p.fadeIn : p.fadeOut);
      p.weight = p.target > p.weight ? Math.min(p.target, p.weight + rate) : Math.max(p.target, p.weight - rate);
      clip.setWeightForAllAnimatables(p.weight);
      if (p.weight <= 0 && p.target <= 0) {
        clip.stop();
        this.playing.delete(clip);
        this.pausedClips.delete(clip);
      }
    }

    // LOD duty-cycle: uzaktaki klipler seyrek ilerler
    if (this.lodInterval === 0) {
      this.setPaused(true);
    } else if (this.lodInterval > 1) {
      this.lodCounter = (this.lodCounter + 1) % this.lodInterval;
      this.setPaused(this.lodCounter !== 0);
    }
  }

  public dispose(): void {
    for (const clip of this.playing.keys()) clip.stop();
    this.playing.clear();
    this.pausedClips.clear();
  }

  private setLocomotionClip(loc: "IDLE" | "WALK" | "RUN"): void {
    const role: ClipRole = loc === "RUN" ? "run" : loc === "WALK" ? "walk" : "idle";
    this.play(role, { loop: true, speed: 1, fade: FADE_DEFAULT });
  }

  private playTimed(role: ClipRole, opts: TimedClipOptions, fade: number): void {
    const clip = this.clips[role];
    if (!clip) return;
    const natural = AnimationStateMachine.clipDurationMs(clip);
    const ratio = natural / Math.max(50, opts.fitMs);
    const speed = Math.min(opts.maxSpeed ?? 3, Math.max(opts.minSpeed ?? 0.5, ratio));
    this.play(role, { loop: false, speed, fade });
  }

  private play(role: ClipRole, o: { loop: boolean; speed: number; fade: number }): void {
    const clip = this.clips[role];
    if (!clip) return;
    const existing = this.playing.get(clip);

    for (const [c, p] of this.playing) {
      if (c === clip) continue;
      p.target = 0;
      p.fadeOut = o.fade;
    }

    if (existing && o.loop && existing.loop) {
      // Aynı döngü klibi zaten çalışıyor: yalnızca hız/ağırlık hedefini güncelle
      existing.target = 1;
      existing.fadeIn = o.fade;
      existing.baseSpeed = o.speed;
      this.applySpeeds();
      return;
    }

    if (existing) {
      clip.stop();
    }
    this.pausedClips.delete(clip);
    const startW = existing ? existing.weight : 0;
    clip.start(o.loop, this.effectiveSpeed(o.speed), clip.from, clip.to, false);
    const noFade = this.playing.size === 0 || o.fade <= 0.011;
    const w = noFade ? 1 : startW;
    clip.setWeightForAllAnimatables(w);
    this.playing.set(clip, {
      clip,
      weight: w,
      target: 1,
      baseSpeed: o.speed,
      loop: o.loop,
      fadeIn: o.fade,
      fadeOut: o.fade,
    });
  }

  private fadeAll(): void {
    for (const p of this.playing.values()) {
      p.target = 0;
      p.fadeOut = FADE_DEFAULT;
    }
  }

  private effectiveSpeed(base: number): number {
    return this.lodInterval > 1 ? base * this.lodInterval : base;
  }

  private applySpeeds(): void {
    for (const p of this.playing.values()) p.clip.speedRatio = this.effectiveSpeed(p.baseSpeed);
  }

  private setPaused(paused: boolean): void {
    if (paused === this.lodPaused) return;
    this.lodPaused = paused;
    if (paused) {
      for (const p of this.playing.values()) {
        if (!p.clip.isPlaying) continue;
        p.clip.pause();
        this.pausedClips.add(p.clip);
      }
    } else {
      for (const clip of this.pausedClips) {
        if (this.playing.has(clip)) clip.restart();
      }
      this.pausedClips.clear();
    }
  }
}
