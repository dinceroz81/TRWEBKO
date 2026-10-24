import {
  Color4,
  DynamicTexture,
  Mesh,
  ParticleSystem,
  Scene,
  Texture,
  TransformNode,
  Vector3,
} from "@babylonjs/core";

/**
 * Knight Online tarzı canlı partikül efektleri:
 * - +7/+8/+9 Silah Element Alevleri (Flame, Glacier, Lightning, Poison, Rebirth)
 * - Vuruş Kıvılcım / Kan Patlaması (Hit Impact)
 * - HP Pot / MP Pot / Minor Healing Yükselen Işık Halkası
 * - Magic Anvil Upgrade Başarı / Yanma Patlaması
 */
export class VfxManager {
  private readonly flareTex: Texture;
  private readonly weaponEmitters = new Map<string, ParticleSystem[]>();

  constructor(private readonly scene: Scene) {
    this.flareTex = this.createRadialFlareTexture();
  }

  private createRadialFlareTexture(): Texture {
    const dt = new DynamicTexture("koParticleFlare", 64, this.scene, false);
    const ctx = dt.getContext();
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,245,215,0.85)");
    grad.addColorStop(0.7, "rgba(255,200,120,0.28)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    dt.update();
    return dt;
  }

  /** Silahların üstünde sürekli yanan +7/+8/+9 KO element partikülleri */
  public updateWeaponAura(
    playerId: string,
    weapons: Mesh[],
    glowType: string,
    grade: number
  ): void {
    const prev = this.weaponEmitters.get(playerId);
    if (prev) {
      for (const ps of prev) {
        ps.stop();
        ps.dispose(false);
      }
      this.weaponEmitters.delete(playerId);
    }

    if (!glowType || glowType === "NONE" || grade < 7) return;

    const palette: Record<
      string,
      { c1: Color4; c2: Color4; dead: Color4; size: number; rate: number }
    > = {
      FLAME: {
        c1: new Color4(1.0, 0.55, 0.1, 0.95),
        c2: new Color4(1.0, 0.2, 0.02, 0.8),
        dead: new Color4(0.3, 0.05, 0.0, 0),
        size: 0.22,
        rate: grade >= 8 ? 55 : 30,
      },
      GLACIER: {
        c1: new Color4(0.55, 0.88, 1.0, 0.95),
        c2: new Color4(0.15, 0.55, 1.0, 0.8),
        dead: new Color4(0.05, 0.2, 0.5, 0),
        size: 0.2,
        rate: grade >= 8 ? 50 : 28,
      },
      LIGHTNING: {
        c1: new Color4(1.0, 0.98, 0.45, 1.0),
        c2: new Color4(0.55, 0.8, 1.0, 0.85),
        dead: new Color4(0.2, 0.3, 0.6, 0),
        size: 0.18,
        rate: grade >= 8 ? 60 : 32,
      },
      POISON: {
        c1: new Color4(0.4, 1.0, 0.35, 0.9),
        c2: new Color4(0.65, 0.2, 0.95, 0.75),
        dead: new Color4(0.1, 0.3, 0.1, 0),
        size: 0.21,
        rate: grade >= 8 ? 48 : 26,
      },
      REBIRTH: {
        c1: new Color4(1.0, 0.9, 0.4, 1.0),
        c2: new Color4(1.0, 0.38, 0.12, 0.92),
        dead: new Color4(0.5, 0.15, 0.0, 0),
        size: 0.28,
        rate: 85,
      },
    };

    const cfg = palette[glowType];
    if (!cfg) return;

    const list: ParticleSystem[] = [];
    for (const w of weapons) {
      if (!w.isEnabled()) continue;
      const ps = new ParticleSystem(`aura_${playerId}_${w.name}`, 120, this.scene);
      ps.particleTexture = this.flareTex;
      ps.emitter = w;
      ps.minEmitBox = new Vector3(-0.04, -0.35, -0.04);
      ps.maxEmitBox = new Vector3(0.04, 0.45, 0.04);
      ps.color1 = cfg.c1;
      ps.color2 = cfg.c2;
      ps.colorDead = cfg.dead;
      ps.minSize = cfg.size * 0.55;
      ps.maxSize = cfg.size * (grade >= 9 ? 1.35 : 1.0);
      ps.minLifeTime = 0.18;
      ps.maxLifeTime = 0.42;
      ps.emitRate = cfg.rate;
      ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      ps.direction1 = new Vector3(-0.15, 0.6, -0.15);
      ps.direction2 = new Vector3(0.15, 1.2, 0.15);
      ps.minEmitPower = 0.3;
      ps.maxEmitPower = 0.85;
      ps.updateSpeed = 0.016;
      ps.start();
      list.push(ps);
    }
    this.weaponEmitters.set(playerId, list);
  }

  public removePlayerAura(playerId: string): void {
    const prev = this.weaponEmitters.get(playerId);
    if (!prev) return;
    for (const ps of prev) {
      ps.stop();
      ps.dispose(false);
    }
    this.weaponEmitters.delete(playerId);
  }

  /** Vuruş anında hedefin gövdesinde kıvılcım/kan patlaması */
  public spawnHitImpact(targetRoot: TransformNode, bigCrit = false): void {
    const ps = new ParticleSystem("hitImpact", bigCrit ? 90 : 45, this.scene);
    ps.particleTexture = this.flareTex;
    ps.emitter = targetRoot.position.add(new Vector3(0, 1.25, 0));
    ps.minEmitBox = new Vector3(-0.15, -0.15, -0.15);
    ps.maxEmitBox = new Vector3(0.15, 0.15, 0.15);
    ps.color1 = bigCrit
      ? new Color4(1.0, 0.85, 0.25, 1.0)
      : new Color4(1.0, 0.45, 0.18, 1.0);
    ps.color2 = new Color4(0.95, 0.12, 0.08, 0.9);
    ps.colorDead = new Color4(0.2, 0.0, 0.0, 0);
    ps.minSize = bigCrit ? 0.18 : 0.11;
    ps.maxSize = bigCrit ? 0.42 : 0.26;
    ps.minLifeTime = 0.15;
    ps.maxLifeTime = 0.38;
    ps.manualEmitCount = bigCrit ? 75 : 36;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.direction1 = new Vector3(-2.4, 0.8, -2.4);
    ps.direction2 = new Vector3(2.4, 3.2, 2.4);
    ps.gravity = new Vector3(0, -6.5, 0);
    ps.minEmitPower = 1.2;
    ps.maxEmitPower = bigCrit ? 3.8 : 2.4;
    ps.targetStopDuration = 0.25;
    ps.disposeOnStop = true;
    ps.start();
  }

  /** HP Pot / MP Pot / Minor Healing yükselen ışık halkası */
  public spawnHealAura(targetRoot: TransformNode, kind: "HP" | "MP"): void {
    const ps = new ParticleSystem("healAura", 80, this.scene);
    ps.particleTexture = this.flareTex;
    ps.emitter = targetRoot.position.add(new Vector3(0, 0.2, 0));
    ps.createCylinderEmitter(0.85, 0.2, 0, 0);
    if (kind === "HP") {
      ps.color1 = new Color4(0.35, 1.0, 0.55, 0.95);
      ps.color2 = new Color4(1.0, 0.35, 0.45, 0.85);
    } else {
      ps.color1 = new Color4(0.35, 0.78, 1.0, 0.95);
      ps.color2 = new Color4(0.2, 0.45, 1.0, 0.85);
    }
    ps.colorDead = new Color4(0, 0.2, 0.4, 0);
    ps.minSize = 0.14;
    ps.maxSize = 0.3;
    ps.minLifeTime = 0.35;
    ps.maxLifeTime = 0.65;
    ps.manualEmitCount = 65;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.direction1 = new Vector3(0, 2.5, 0);
    ps.direction2 = new Vector3(0, 4.2, 0);
    ps.minEmitPower = 0.8;
    ps.maxEmitPower = 1.5;
    ps.targetStopDuration = 0.35;
    ps.disposeOnStop = true;
    ps.start();
  }

  /** Magic Anvil +Basma Başarı veya Yanma Patlaması (x=0, z=-16) */
  public spawnAnvilResultBurst(success: boolean): void {
    const ps = new ParticleSystem("anvilBurst", 160, this.scene);
    ps.particleTexture = this.flareTex;
    ps.emitter = new Vector3(0, 2.2, -16);
    ps.createSphereEmitter(1.1);
    if (success) {
      ps.color1 = new Color4(1.0, 0.92, 0.35, 1.0);
      ps.color2 = new Color4(0.3, 0.85, 1.0, 0.95);
    } else {
      ps.color1 = new Color4(1.0, 0.22, 0.08, 1.0);
      ps.color2 = new Color4(0.25, 0.22, 0.22, 0.9);
    }
    ps.colorDead = new Color4(0, 0, 0, 0);
    ps.minSize = 0.22;
    ps.maxSize = 0.55;
    ps.minLifeTime = 0.4;
    ps.maxLifeTime = 0.95;
    ps.manualEmitCount = 140;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.minEmitPower = 2.0;
    ps.maxEmitPower = 5.5;
    ps.gravity = new Vector3(0, -3.5, 0);
    ps.targetStopDuration = 0.5;
    ps.disposeOnStop = true;
    ps.start();
  }
}
