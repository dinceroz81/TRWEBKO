import { Color3, Vector3 } from "@babylonjs/core";
import { RECIPES } from "./ParticleFactory";
import { VfxContext } from "./VfxContext";
import { Trails } from "./Trails";

const RED: [Color3, Color3] = [new Color3(1, 0.35, 0.4), new Color3(1, 0.15, 0.2)];
const BLUE: [Color3, Color3] = [new Color3(0.4, 0.75, 1), new Color3(0.2, 0.4, 1)];
const GREEN: [Color3, Color3] = [new Color3(0.5, 1, 0.55), new Color3(0.2, 0.9, 0.4)];
const GOLD: [Color3, Color3] = [new Color3(1, 0.9, 0.4), new Color3(1, 0.65, 0.15)];

export type SkillTarget = string | { x: number; z: number } | Vector3 | null | undefined;

/** SKILLS tablosundaki her skill için efekt. */
export class SkillEffects {
  private readonly lastRise = new WeakMap<object, number>();
  private readonly lastLevelUp = new Map<string, number>();

  constructor(private readonly ctx: VfxContext, private readonly trails: Trails) {}

  private later(ms: number, fn: () => void): void {
    window.setTimeout(() => {
      if (!this.ctx.scene.isDisposed) fn();
    }, ms);
  }

  play(skillId: number, casterId: string, target?: SkillTarget): void {
    const pos = this.ctx.entities.position(casterId);
    if (!pos) return;
    const fwd = this.ctx.entities.forward(casterId);
    switch (skillId) {
      case 0: // R - temel kesik: geniş yay
        this.trails.slashArc(pos.add(fwd.scale(2.0)).add(new Vector3(0, 1.7, 0)), fwd, new Color3(1, 0.92, 0.7), { roll: -1.9, sweep: 1.1, scaleX: 1.3, scaleY: 1.3, dur: 0.3 });
        this.trails.weaponTrail(casterId, new Color3(1, 0.85, 0.5), 0.45);
        break;
      case 1: // Hızlı Vuruş - ince, hızlı çapraz kesik
        this.trails.slashArc(pos.add(fwd.scale(2.0)).add(new Vector3(0, 1.8, 0)), fwd, new Color3(0.6, 0.9, 1), { roll: 0.6, sweep: -1.3, scaleX: 0.7, scaleY: 1.7, dur: 0.18 });
        this.trails.weaponTrail(casterId, new Color3(0.6, 0.9, 1), 0.3);
        break;
      case 2: { // Ağır Darbe - yer şok dalgası
        const hit = pos.add(fwd.scale(2.0));
        this.trails.slashArc(pos.add(fwd.scale(2.0)).add(new Vector3(0, 1.9, 0)), fwd, new Color3(1, 0.55, 0.2), { roll: -1.57, sweep: 0.5, scaleX: 1.6, scaleY: 1.5, dur: 0.28 });
        this.later(320, () => {
          const f = this.ctx.factory;
          f.rings.ring(hit, new Color3(1, 0.65, 0.3), 0.4, 3.6, 0.55);
          f.rings.ring(hit, new Color3(1, 0.9, 0.6), 0.2, 2.4, 0.4);
          f.burst(RECIPES.dust, hit, 22, { sizeMul: 1.3 });
          f.burst(RECIPES.spark, hit.add(new Vector3(0, 0.2, 0)), 24, { tint: [new Color3(1, 0.8, 0.4), new Color3(1, 0.4, 0.1)] });
          this.ctx.shake.shake(0.35, 0.42);
        });
        this.trails.weaponTrail(casterId, new Color3(1, 0.6, 0.25), 0.55);
        break;
      }
      case 3: { // Ok Yağmuru - hedef alanında düşen oklar
        const at = this.resolveTarget(target) ?? pos.add(fwd.scale(6));
        const f = this.ctx.factory;
        f.rings.ring(at, new Color3(0.8, 0.9, 1), 3.2, 3.2, 1.0);
        for (let wave = 0; wave < 5; wave++) {
          this.later(wave * 130, () => {
            f.burst(RECIPES.arrow, at.add(new Vector3(0, 6.5, 0)), 7, {});
            this.later(300, () => {
              const o = new Vector3((Math.random() - 0.5) * 4, 0.15, (Math.random() - 0.5) * 4);
              f.burst(RECIPES.spark, at.add(o), 8, { tint: [new Color3(1, 0.95, 0.75), new Color3(0.8, 0.85, 1)], powerMul: 0.7 });
              f.burst(RECIPES.dust, at.add(o), 2, { sizeMul: 0.5 });
            });
          });
        }
        break;
      }
      case 5:
        this.rise(casterId, pos, RED);
        break;
      case 6:
        this.rise(casterId, pos, BLUE);
        break;
      case 7:
        this.rise(casterId, pos, GREEN);
        this.ctx.factory.rings.column(pos, new Color3(0.4, 1, 0.5), 0.9, 4.2, 1.1);
        this.ctx.factory.rings.ring(pos, new Color3(0.4, 1, 0.55), 0.3, 1.6, 0.7);
        this.ctx.factory.burst(RECIPES.column, pos, 40, { tint: GREEN });
        break;
    }
  }

  private resolveTarget(t: SkillTarget): Vector3 | null {
    if (!t) return null;
    if (typeof t === "string") return this.ctx.entities.position(t);
    if (t instanceof Vector3) return t.clone();
    return new Vector3(t.x, 0, t.z);
  }

  /** Pot / şifa yükselen parçacıkları (aynı varlık için 250 ms içinde tekrar etmez). */
  rise(entityId: string, pos: Vector3, tint: [Color3, Color3]): void {
    const e = this.ctx.entities.get(entityId);
    const key = e?.root ?? this.lastRise;
    const now = performance.now();
    if (now - (this.lastRise.get(key) ?? 0) < 250) return;
    this.lastRise.set(key, now);
    this.ctx.factory.burst(RECIPES.rise, pos, 36, { tint });
    this.ctx.factory.rings.ring(pos, tint[0], 0.3, 1.2, 0.5);
  }

  heal(entityId: string, kind: "HP" | "MP"): void {
    const pos = this.ctx.entities.position(entityId);
    if (pos) this.rise(entityId, pos, kind === "HP" ? RED : BLUE);
  }

  /** Seviye atlama: altın halkalar + ışık sütunu. */
  levelUp(entityId: string): void {
    const now = performance.now();
    if (now - (this.lastLevelUp.get(entityId) ?? 0) < 1500) return;
    this.lastLevelUp.set(entityId, now);
    const pos = this.ctx.entities.position(entityId);
    if (!pos) return;
    const f = this.ctx.factory;
    const gold = new Color3(1, 0.85, 0.3);
    f.rings.column(pos, gold, 1.1, 6, 1.6);
    f.rings.ring(pos, gold, 0.4, 3.2, 0.9);
    this.later(220, () => f.rings.ring(pos, new Color3(1, 0.95, 0.6), 0.3, 2.4, 0.8));
    f.burst(RECIPES.column, pos, 60, { tint: GOLD, sizeMul: 1.2 });
    f.burst(RECIPES.star, pos.add(new Vector3(0, 1.2, 0)), 3, { tint: GOLD, sizeMul: 2.5 });
    f.burst(RECIPES.spark, pos.add(new Vector3(0, 0.8, 0)), 30, { tint: GOLD, powerMul: 0.8 });
  }
}
