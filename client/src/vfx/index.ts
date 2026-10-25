import type { Scene } from "@babylonjs/core";
import { Ambient } from "./Ambient";
import { CameraShake } from "./CameraShake";
import { HitEffects } from "./HitEffects";
import { ParticleFactory } from "./ParticleFactory";
import { SkillEffects, SkillTarget } from "./SkillEffects";
import { Trails } from "./Trails";
import { VfxBudget, VfxQuality } from "./VfxBudget";
import { EntityRegistry, VfxContext } from "./VfxContext";
import { WeaponAura } from "./WeaponAura";

export { VfxBudget } from "./VfxBudget";
export type { VfxQuality } from "./VfxBudget";
export { ParticleFactory, RECIPES } from "./ParticleFactory";
export { CameraShake } from "./CameraShake";
export { Trails } from "./Trails";
export { SkillEffects } from "./SkillEffects";
export { HitEffects } from "./HitEffects";
export { WeaponAura } from "./WeaponAura";
export { Ambient } from "./Ambient";
export { EntityRegistry } from "./VfxContext";

/** Tüm VFX modüllerini bağlayan paket. VfxManager bunu ince cephe olarak kullanır. */
export class VfxSystem {
  readonly budget = new VfxBudget();
  readonly entities = new EntityRegistry();
  readonly ctx: VfxContext;
  readonly trails: Trails;
  readonly skills: SkillEffects;
  readonly hits: HitEffects;
  readonly auras: WeaponAura;
  readonly ambient: Ambient;

  constructor(readonly scene: Scene) {
    const factory = new ParticleFactory(scene, this.budget);
    this.ctx = { scene, budget: this.budget, factory, shake: new CameraShake(scene), entities: this.entities };
    this.trails = new Trails(this.ctx);
    this.skills = new SkillEffects(this.ctx, this.trails);
    this.hits = new HitEffects(this.ctx);
    this.auras = new WeaponAura(this.ctx);
    this.ambient = new Ambient(this.ctx);
  }

  setBudget(level: VfxQuality): void {
    this.budget.setBudget(level);
  }
  playSkillEffect(skillId: number, casterId: string, target?: SkillTarget): void {
    this.skills.play(skillId, casterId, target);
  }
  playHit(targetId: string, crit: boolean): void {
    const p = this.entities.position(targetId);
    if (p) this.hits.hit(p, crit);
  }
  playAura(entityId: string, glow: string, grade: number): void {
    const e = this.entities.get(entityId);
    if (e) this.auras.set(entityId, e.weapons, glow, grade);
  }
  playLevelUp(entityId: string): void {
    this.skills.levelUp(entityId);
  }
  playDeath(entityId: string): void {
    const p = this.entities.position(entityId);
    if (p) this.hits.death(p);
  }
}

