import { Color3, Vector3 } from "@babylonjs/core";
import { RECIPES } from "./ParticleFactory";
import { VfxContext } from "./VfxContext";

const ORANGE: [Color3, Color3] = [new Color3(1, 0.7, 0.25), new Color3(1, 0.3, 0.08)];
const CRIT: [Color3, Color3] = [new Color3(1, 0.95, 0.5), new Color3(1, 0.55, 0.1)];
const SOUL: [Color3, Color3] = [new Color3(0.75, 0.7, 1), new Color3(0.45, 0.4, 0.85)];

export class HitEffects {
  constructor(private readonly ctx: VfxContext) {}

  /** İsabet kıvılcımı; kritikte büyük parlama + kısa kamera sarsıntısı. */
  hit(at: Vector3, crit: boolean): void {
    const f = this.ctx.factory;
    const p = at.add(new Vector3(0, 1.25, 0));
    f.burst(RECIPES.spark, p, crit ? 46 : 20, { tint: crit ? CRIT : ORANGE, powerMul: crit ? 1.4 : 1 });
    f.burst(RECIPES.star, p, 1, { tint: crit ? CRIT : ORANGE, sizeMul: crit ? 2.2 : 0.8 });
    if (crit) {
      f.burst(RECIPES.star, p.add(new Vector3(0, 0.1, 0)), 1, { tint: [new Color3(1, 1, 1), CRIT[0]], sizeMul: 3.2 });
      this.ctx.shake.shake(0.1, 0.16);
    }
  }

  /** Ölüm: duman + yükselen ruh zerrecikleri (dissolve hissi). */
  death(at: Vector3): void {
    const f = this.ctx.factory;
    f.burst(RECIPES.smoke, at.add(new Vector3(0, 0.4, 0)), 18, {});
    f.burst(RECIPES.rise, at.add(new Vector3(0, 0.2, 0)), 26, { tint: SOUL, powerMul: 0.8 });
    f.burst(RECIPES.dust, at, 10, { sizeMul: 0.8 });
  }
}
