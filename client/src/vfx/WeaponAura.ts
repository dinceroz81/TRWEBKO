import { Color3, Mesh, StandardMaterial } from "@babylonjs/core";
import { ContinuousEmitter, RECIPES, Recipe } from "./ParticleFactory";
import { VfxContext } from "./VfxContext";

type Style = { recipe: Recipe; tint: [Color3, Color3]; glow: Color3; accent?: { recipe: Recipe; tint: [Color3, Color3]; rate: number } };

const STYLES: Record<string, Style> = {
  POISON: { recipe: RECIPES.aura, tint: [new Color3(0.45, 1, 0.3), new Color3(0.55, 0.85, 0.15)], glow: new Color3(0.35, 1, 0.3), accent: { recipe: RECIPES.smoke, tint: [new Color3(0.3, 0.7, 0.2), new Color3(0.2, 0.5, 0.15)], rate: 5 } },
  FLAME: { recipe: RECIPES.fire, tint: [new Color3(1, 0.7, 0.2), new Color3(1, 0.25, 0.05)], glow: new Color3(1, 0.35, 0.08), accent: { recipe: RECIPES.spark, tint: [new Color3(1, 0.85, 0.4), new Color3(1, 0.4, 0.1)], rate: 8 } },
  GLACIER: { recipe: RECIPES.aura, tint: [new Color3(0.6, 0.9, 1), new Color3(0.25, 0.6, 1)], glow: new Color3(0.3, 0.7, 1), accent: { recipe: RECIPES.star, tint: [new Color3(0.8, 0.95, 1), new Color3(0.4, 0.7, 1)], rate: 3 } },
  LIGHTNING: { recipe: RECIPES.aura, tint: [new Color3(1, 0.98, 0.5), new Color3(0.55, 0.8, 1)], glow: new Color3(0.95, 0.9, 0.3), accent: { recipe: RECIPES.spark, tint: [new Color3(1, 1, 0.7), new Color3(0.5, 0.75, 1)], rate: 14 } },
  REBIRTH: { recipe: RECIPES.aura, tint: [new Color3(1, 0.85, 0.35), new Color3(1, 0.4, 0.65)], glow: new Color3(1, 0.7, 0.5), accent: { recipe: RECIPES.star, tint: [new Color3(1, 0.9, 0.5), new Color3(1, 0.5, 0.8)], rate: 6 } },
};

/** weaponGlow boşsa +7/+8/+9'a göre varsayılan eleman. */
function pickGlow(glow: string, grade: number): string | null {
  if (glow && glow !== "NONE" && STYLES[glow]) return glow;
  if (grade >= 9) return "REBIRTH";
  if (grade === 8) return "FLAME";
  if (grade === 7) return "POISON";
  return null;
}

interface AuraState {
  key: string;
  emitters: ContinuousEmitter[];
  mats: { mat: StandardMaterial; base: Color3 }[];
  pulse: number;
}

export class WeaponAura {
  private readonly auras = new Map<string, AuraState>();
  private time = 0;

  constructor(private readonly ctx: VfxContext) {
    ctx.scene.onBeforeRenderObservable.add(() => this.tick(ctx.scene.getEngine().getDeltaTime() / 1000));
  }

  set(entityId: string, weapons: Mesh[], glow: string, grade: number): void {
    const g = pickGlow(glow, grade);
    const key = `${g}:${grade}:${weapons.map((w) => w.uniqueId).join(",")}`;
    const prev = this.auras.get(entityId);
    if (prev?.key === key) return;
    this.remove(entityId);
    if (!g || grade < 7) return;
    const st = STYLES[g];
    const rateBase = grade >= 9 ? 70 : grade === 8 ? 42 : 22;
    const size = grade >= 9 ? 1.3 : 1;
    const emitters: ContinuousEmitter[] = [];
    const mats: AuraState["mats"] = [];
    for (const w of weapons) {
      if (!w.isEnabled()) continue;
      const main = this.ctx.factory.continuous(st.recipe, w, rateBase, { tint: st.tint, sizeMul: size, capacity: 40 });
      if (main) emitters.push(main);
      if (st.accent) {
        const acc = this.ctx.factory.continuous(st.accent.recipe, w, st.accent.rate * (grade >= 9 ? 1.5 : 1), { tint: st.accent.tint, capacity: 20 });
        if (acc) emitters.push(acc);
      }
      const mat = w.material as StandardMaterial | null;
      if (mat && "emissiveColor" in mat) mats.push({ mat, base: mat.emissiveColor.clone() });
    }
    this.auras.set(entityId, { key, emitters, mats, pulse: grade >= 9 ? 0.3 : 0.18 });
  }

  remove(entityId: string): void {
    const a = this.auras.get(entityId);
    if (!a) return;
    for (const e of a.emitters) e.dispose();
    for (const m of a.mats) m.mat.emissiveColor.copyFrom(m.base);
    this.auras.delete(entityId);
  }

  /** Emissive nabzı: silah materyalinin emissive'ini taban rengin etrafında salındırır. */
  private tick(dt: number): void {
    if (!this.auras.size) return;
    this.time += dt;
    const s = 1 + Math.sin(this.time * 5) * 0.5;
    for (const a of this.auras.values()) {
      for (const m of a.mats) {
        const k = 1 + a.pulse * s;
        m.mat.emissiveColor.set(m.base.r * k, m.base.g * k, m.base.b * k);
      }
    }
  }
}
