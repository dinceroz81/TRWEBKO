import { AbstractMesh, TransformNode } from "@babylonjs/core";

export interface ProceduralOptions {
  /** İskeletsiz AI modeller: bobbing/eğilme/atılma/yıkılma tam uygulanır. İskeletlilerde yalnızca sarsıntı + giriş/çıkış. */
  skeletal: boolean;
  /** Ölünce sönümlenip gizlenen varlıklar (yaratıklar). Oyuncular yerde yatar. */
  fadeOnDeath: boolean;
}

const DEATH_FADE_DELAY_S = 3.0;
const DEATH_FADE_S = 1.4;
const SPAWN_FADE_S = 0.6;

/**
 * Modelin pivotuna (`glbPivot`) uygulanan prosedürel katman:
 * - iskeletsiz modellerde yürüme sekmesi, öne eğilme, saldırı atılması, ölünce yıkılma
 * - her modelde isabet sarsıntısı, spawn belirme, ölü yaratık sönümlemesi (visibility)
 */
export class ProceduralMotion {
  private phase = Math.random() * Math.PI * 2;
  private attackT = -1;
  private attackDur = 1;
  private hitT = 0;
  private dead = false;
  private deadTime = 0;
  private spawnT = -1;
  private meshes: AbstractMesh[] = [];
  private lastVisibility = 1;

  constructor(
    private readonly pivot: TransformNode,
    private readonly opts: ProceduralOptions
  ) {}

  public setMeshes(meshes: AbstractMesh[]): void {
    this.meshes = meshes;
  }

  public startAttack(ms: number): void {
    this.attackT = 0;
    this.attackDur = Math.max(0.1, ms / 1000);
  }

  public startHit(): void {
    this.hitT = 1;
  }

  public die(instant: boolean): void {
    this.dead = true;
    this.deadTime = instant ? DEATH_FADE_DELAY_S + DEATH_FADE_S : 0;
    this.attackT = -1;
    if (instant && !this.opts.skeletal) {
      this.pivot.rotation.z = Math.PI / 2;
      this.pivot.position.y = 0.25;
    }
  }

  public respawn(): void {
    this.dead = false;
    this.deadTime = 0;
    this.spawnT = -1;
    this.pivot.rotation.set(0, 0, 0);
    this.pivot.position.set(0, 0, 0);
    this.setVisibility(1);
  }

  public update(dt: number, moving: boolean, speed: number): void {
    const p = this.pivot;

    // Spawn: belirme + hafif ölçek patlaması
    let spawnScale = 1;
    if (this.spawnT >= 0) {
      this.spawnT += dt;
      const k = Math.min(1, this.spawnT / SPAWN_FADE_S);
      this.setVisibility(k);
      spawnScale = 0.85 + 0.15 * k;
      if (k >= 1) this.spawnT = -1;
    }
    p.scaling.setAll(spawnScale);

    // İsabet sarsıntısı (geri tepme + titreme)
    let flinchZ = 0;
    let flinchX = 0;
    if (this.hitT > 0) {
      this.hitT = Math.max(0, this.hitT - dt * 5);
      flinchZ = -this.hitT * 0.14;
      flinchX = Math.sin(this.hitT * 28) * 0.04 * this.hitT;
    }

    if (this.dead) {
      this.deadTime += dt;
      if (!this.opts.skeletal) {
        p.rotation.z += (Math.PI / 2 - p.rotation.z) * Math.min(1, dt * 9);
        p.position.y += (0.25 - p.position.y) * Math.min(1, dt * 9);
      }
      if (this.opts.fadeOnDeath && this.deadTime > DEATH_FADE_DELAY_S) {
        this.setVisibility(Math.max(0, 1 - (this.deadTime - DEATH_FADE_DELAY_S) / DEATH_FADE_S));
      }
      return;
    }

    if (this.opts.skeletal) {
      p.position.z = flinchZ;
      p.position.x = flinchX;
      this.advanceAttack(dt);
      return;
    }

    // --- İskeletsiz modeller: tam prosedürel hareket ---
    if (moving) {
      this.phase += dt * (9 + Math.min(8, speed * 1.2));
      const s = Math.sin(this.phase);
      p.position.y = Math.abs(s) * 0.14;
      p.rotation.z = s * 0.085;
      p.rotation.x = 0.1 + Math.min(0.12, speed * 0.02);
    } else {
      this.phase += dt * 2.4;
      const breath = Math.sin(this.phase);
      p.position.y = Math.max(0, breath * 0.025);
      p.rotation.z *= 0.82;
      p.rotation.x = breath * 0.025;
    }

    const attackProgress = this.advanceAttack(dt);
    if (attackProgress !== null) {
      const lunge = Math.sin(attackProgress * Math.PI);
      p.position.z = lunge * 0.42 + flinchZ;
      p.rotation.x = lunge * 0.38;
      p.rotation.y = Math.sin(attackProgress * Math.PI * 2) * 0.32;
    } else {
      p.position.z = p.position.z * 0.82 + flinchZ * 0.18;
      p.rotation.y *= 0.82;
    }
    p.position.x = flinchX;
  }

  private advanceAttack(dt: number): number | null {
    if (this.attackT < 0) return null;
    this.attackT += dt / this.attackDur;
    if (this.attackT >= 1) {
      this.attackT = -1;
      return null;
    }
    return this.attackT;
  }

  private setVisibility(v: number): void {
    if (Math.abs(v - this.lastVisibility) < 0.01) return;
    this.lastVisibility = v;
    for (const m of this.meshes) m.visibility = v;
  }
}
