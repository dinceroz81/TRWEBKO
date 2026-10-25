import { Scene, TransformNode } from "@babylonjs/core";
import { SKILLS } from "@trwebko/shared";
import { AnimationStateMachine } from "./AnimationStateMachine";
import { ResolvedClips } from "./clipResolver";
import { ProceduralMotion } from "./ProceduralMotion";
import { WeaponSocket } from "./WeaponSocket";

export interface EntityAnimatorOptions {
  scene: Scene;
  /** Varlık kökü: hız bu düğümün dünya konumundan ölçülür. */
  root: TransformNode;
  /** Modelin pivotu (prosedürel katman buna uygulanır). */
  pivot: TransformNode;
  clips: ResolvedClips | null;
  fadeOnDeath: boolean;
  socket: WeaponSocket | null;
}

/** LOD eşikleri (kameraya uzaklık, m). Kalabalıkta (>50 varlık) eşikler daralır. */
const LOD_NEAR = 35;
const LOD_MID = 60;
const LOD_FAR = 95;
const CROWD = 50;

/**
 * Sunucu olaylarından (ACTION/DAMAGE/ENTITY_DIED/ENTITY_RESPAWN) ve ölçülen hızdan animasyon durumunu süren cephe.
 * Skinned modellerde `AnimationStateMachine`, iskeletsizlerde `ProceduralMotion`, ikisinde de `WeaponSocket` çalışır.
 */
export class EntityAnimator {
  private static active = 0;

  private readonly sm: AnimationStateMachine | null;
  private readonly motion: ProceduralMotion;
  private readonly skeletal: boolean;
  private lastX: number;
  private lastZ: number;
  private speed = 0;
  private dead: boolean | null = null;
  private boost = 0;

  constructor(private readonly o: EntityAnimatorOptions) {
    this.skeletal = !!o.clips && Object.values(o.clips).some((c) => !!c);
    this.sm = this.skeletal ? new AnimationStateMachine(o.clips!) : null;
    this.motion = new ProceduralMotion(o.pivot, { skeletal: this.skeletal, fadeOnDeath: o.fadeOnDeath });
    this.motion.setMeshes(o.pivot.getChildMeshes(false));
    const p = o.root.position;
    this.lastX = p.x;
    this.lastZ = p.z;
    EntityAnimator.active++;
  }

  public get currentState(): string {
    return this.sm?.current ?? "PROCEDURAL";
  }

  /** Sunucudan ACTION: skill'e göre klip, süre `animMs`'e kilitlenir. */
  public onAction(skillId: number, animMs: number): void {
    const def = SKILLS[skillId];
    const kind: "melee" | "ranged" | "support" = !def
      ? "melee"
      : def.kind === "ATTACK"
        ? def.range > 6
          ? "ranged"
          : "melee"
        : "support";
    const fitMs = kind === "support" ? Math.max(animMs, 400) : animMs;
    this.boost = fitMs / 1000 + 0.3;
    this.sm?.triggerAttack(skillId, kind, { fitMs, minSpeed: 0.6, maxSpeed: kind === "support" ? 2.2 : 3 });
    this.motion.startAttack(animMs);
  }

  /** Sunucudan DAMAGE (hedef bu varlık): isabet tepkisi. */
  public onHit(): void {
    this.boost = 0.6;
    this.sm?.triggerHit();
    this.motion.startHit();
  }

  /** `dead` bayrağı (WORLD_STATE ya da ENTITY_DIED/ENTITY_RESPAWN) kenar tespitiyle işlenir. */
  public setDead(dead: boolean): void {
    if (this.dead === dead) return;
    const first = this.dead === null;
    this.dead = dead;
    if (dead) {
      this.sm?.triggerDeath(first);
      this.motion.die(first);
      this.boost = 3;
    } else if (!first) {
      this.sm?.triggerRespawn();
      this.motion.respawn();
      this.boost = 1.5;
    }
  }

  /** Yeni yüklenen model için giriş belirmesi. */
  public appear(): void {
    if (this.dead) return;
    this.motion.respawn();
    this.boost = 0.7;
  }

  public update(dt: number): void {
    const d = Math.min(0.1, Math.max(0.0001, dt));
    const p = this.o.root.position;
    const inst = Math.hypot(p.x - this.lastX, p.z - this.lastZ) / d;
    this.lastX = p.x;
    this.lastZ = p.z;
    this.speed += (Math.min(inst, 12) - this.speed) * Math.min(1, d * 12);
    const moving = !this.dead && this.speed > 0.35;

    this.boost = Math.max(0, this.boost - d);
    const lod = this.computeLod();

    if (this.sm) {
      this.sm.setLod(lod);
      if (!this.dead) this.sm.setLocomotion(this.speed);
      this.sm.update(d);
    }
    this.motion.update(d, moving, this.speed);
    if (lod <= 2) this.o.socket?.update(d);
  }

  public dispose(): void {
    EntityAnimator.active = Math.max(0, EntityAnimator.active - 1);
    this.sm?.dispose();
  }

  /** 1 = her kare, N = her N. kare, 0 = dondur. Olay anlarında (boost) her zaman 1. */
  private computeLod(): number {
    if (this.boost > 0) return 1;
    const cam = this.o.scene.activeCamera;
    if (!cam) return 1;
    const cp = cam.globalPosition;
    const rp = this.o.root.position;
    const dist = Math.hypot(cp.x - rp.x, cp.y - rp.y, cp.z - rp.z);
    const k = EntityAnimator.active > CROWD ? 0.65 : 1;
    if (dist < LOD_NEAR * k) return 1;
    if (dist < LOD_MID * k) return 2;
    if (dist < LOD_FAR * k) return 4;
    // Çok uzaktaki ölü/duran varlıklar donar; hareketli olanlar seyrek ilerler
    return this.speed > 0.35 ? 6 : 0;
  }
}
