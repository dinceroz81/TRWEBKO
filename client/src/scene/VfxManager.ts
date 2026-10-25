import { Color3, Mesh, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { RECIPES, VfxQuality, VfxSystem } from "../vfx";
import type { SkillTarget } from "../vfx/SkillEffects";

/**
 * VFX cephesi. Asıl iş `client/src/vfx/**` modüllerinde; burada yalnızca ArenaScene'in
 * mevcut çağrıları (updateWeaponAura, spawnHitImpact, ...) ve tek giriş noktaları var.
 */
export class VfxManager {
  /** main.ts gibi sahne referansı olmayan yerlerden erişim için. */
  static current: VfxManager | null = null;

  readonly system: VfxSystem;
  private readonly dustAnchor: Mesh;

  constructor(private readonly scene: Scene) {
    this.system = new VfxSystem(scene);
    VfxManager.current = this;
    // Çevre: meşale/fener/çeşme otomatik bağlama + oyuncuyu izleyen toz zerreleri
    this.system.ambient.autoAttach(scene);
    this.dustAnchor = new Mesh("vfx_dustAnchor", scene);
    this.dustAnchor.isPickable = false;
    this.system.ambient.startDust(this.dustAnchor);
    scene.onBeforeRenderObservable.add(() => {
      const cam = scene.activeCamera as { target?: Vector3 } | null;
      if (cam?.target) this.dustAnchor.position.copyFrom(cam.target).y += 2.5;
    });
  }

  // ---- Tek giriş noktaları (CLIENT_QUALITY_PLAN C.6) ----
  playSkillEffect(skillId: number, casterId: string, target?: SkillTarget): void {
    this.system.playSkillEffect(skillId, casterId, target);
  }
  playHit(targetId: string, crit: boolean): void {
    this.system.playHit(targetId, crit);
  }
  playAura(entityId: string, glow: string, grade: number): void {
    this.system.playAura(entityId, glow, grade);
  }
  playLevelUp(entityId: string): void {
    this.system.playLevelUp(entityId);
  }
  playDeath(entityId: string): void {
    this.system.playDeath(entityId);
  }
  /** Kalite ayarı (Düşük/Orta/Yüksek) -> toplam parçacık üst sınırı. */
  setBudget(level: VfxQuality): void {
    this.system.setBudget(level);
  }

  // ---- ArenaScene'in mevcut çağrıları (davranış korunur, yeni hatta yönlenir) ----
  public updateWeaponAura(playerId: string, weapons: Mesh[], glowType: string, grade: number): void {
    this.system.entities.registerFromWeapons(playerId, weapons);
    this.system.auras.set(playerId, weapons, glowType, grade);
  }

  public removePlayerAura(playerId: string): void {
    this.system.auras.remove(playerId);
    this.system.trails.removeEntity(playerId);
    this.system.entities.unregister(playerId);
  }

  public spawnHitImpact(targetRoot: TransformNode, bigCrit = false): void {
    this.system.hits.hit(targetRoot.getAbsolutePosition(), bigCrit);
  }

  public spawnHealAura(targetRoot: TransformNode, kind: "HP" | "MP"): void {
    let id = this.system.entities.idOf(targetRoot);
    if (!id) {
      id = `node_${targetRoot.uniqueId}`;
      this.system.entities.register(id, targetRoot);
    }
    this.system.skills.heal(id, kind);
  }

  /** Magic Anvil +basma başarı/yanma patlaması (x=0, z=-16). */
  public spawnAnvilResultBurst(success: boolean): void {
    const f = this.system.ctx.factory;
    const at = new Vector3(0, 2.2, -16);
    const tint: [Color3, Color3] = success
      ? [new Color3(1, 0.92, 0.35), new Color3(0.3, 0.85, 1)]
      : [new Color3(1, 0.22, 0.08), new Color3(0.4, 0.35, 0.35)];
    f.burst(RECIPES.spark, at, 70, { tint, powerMul: 1.6 });
    f.burst(RECIPES.star, at, 2, { tint, sizeMul: 3 });
    f.rings.ring(new Vector3(0, 0.2, -16), tint[0], 0.4, 3, 0.7);
    if (!success) f.burst(RECIPES.smoke, at, 12, {});
  }
}
