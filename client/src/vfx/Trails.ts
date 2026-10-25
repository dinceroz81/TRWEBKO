import {
  Color3,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  TrailMesh,
  Vector3,
} from "@babylonjs/core";
import { VfxContext } from "./VfxContext";

interface ArcFx {
  mesh: Mesh;
  mat: StandardMaterial;
  t: number;
  dur: number;
  baseRz: number;
  sweep: number;
  s0: number;
  s1: number;
}

function crescent(scene: import("@babylonjs/core").Scene): Mesh {
  const N = 28;
  const max = 1.15; // yarım açı (rad)
  const outer: Vector3[] = [];
  const inner: Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const a = -max + (2 * max * i) / (N - 1);
    const k = Math.cos((a / max) * (Math.PI / 2)); // uçlarda 0
    const rIn = 1 - 0.3 * k;
    outer.push(new Vector3(Math.cos(a), Math.sin(a), 0));
    inner.push(new Vector3(Math.cos(a) * rIn, Math.sin(a) * rIn, 0));
  }
  const m = MeshBuilder.CreateRibbon("vfx_crescent", { pathArray: [outer, inner], sideOrientation: Mesh.DOUBLESIDE }, scene);
  // Ribbon varsayılan UV'si yol indeksine göre; U'yu yay boyunca, V'yi yay genişliği boyunca ver
  const uvs: number[] = [];
  for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) uvs.push(i / (N - 1), p);
  m.setVerticesData("uv", uvs);
  m.isPickable = false;
  m.setEnabled(false);
  return m;
}

/** Yay şeklinde kesik izi (havuzlu) + silah ucu şerit izi. */
export class Trails {
  private readonly master: Mesh;
  private readonly free: ArcFx[] = [];
  private readonly live: ArcFx[] = [];
  private readonly weaponTrails = new Map<string, { trail: TrailMesh; tip: TransformNode; until: number; fade: number }>();

  constructor(private readonly ctx: VfxContext) {
    this.master = crescent(ctx.scene);
    ctx.scene.onBeforeRenderObservable.add(() => this.tick(ctx.scene.getEngine().getDeltaTime() / 1000));
  }

  private makeArc(): ArcFx {
    const mesh = this.master.clone("vfx_arc");
    const mat = new StandardMaterial("vfx_arcMat", this.ctx.scene);
    mat.disableLighting = true;
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    mat.alphaMode = 1;
    mat.disableDepthWrite = true;
    const tex = this.ctx.factory.textures.get("slash");
    mat.emissiveTexture = tex;
    mat.opacityTexture = tex;
    mesh.material = mat;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.setEnabled(false);
    return { mesh, mat, t: 0, dur: 0.3, baseRz: 0, sweep: 0, s0: 1, s1: 1 };
  }

  /**
   * Yay kesik izi. `pos` yay merkezi; yay, `forward`'a dik düzlemde durur.
   * roll: yayın düzlemdeki dönüşü, sweep: süpürme miktarı (rad).
   */
  slashArc(pos: Vector3, forward: Vector3, color: Color3, opts: { roll: number; sweep: number; scaleX: number; scaleY: number; dur: number }): void {
    const fx = this.free.pop() ?? this.makeArc();
    fx.t = 0;
    fx.dur = opts.dur;
    fx.baseRz = opts.roll;
    fx.sweep = opts.sweep;
    fx.s0 = 0.85;
    fx.s1 = 1.1;
    fx.mat.emissiveColor = color;
    const m = fx.mesh;
    m.position.copyFrom(pos);
    m.rotation.set(0, Math.atan2(forward.x, forward.z), opts.roll);
    m.scaling.set(opts.scaleX * fx.s0, opts.scaleY * fx.s0, 1);
    (m as Mesh & { __sx: number; __sy: number }).__sx = opts.scaleX;
    (m as Mesh & { __sx: number; __sy: number }).__sy = opts.scaleY;
    m.visibility = 1;
    m.setEnabled(true);
    this.live.push(fx);
  }

  /** Silah ucundan geçici şerit izi (varlık başına tek TrailMesh, yeniden kullanılır). */
  weaponTrail(entityId: string, color: Color3, durSec: number): void {
    const e = this.ctx.entities.get(entityId);
    const w = e?.weapons[0];
    if (!w) return;
    let wt = this.weaponTrails.get(entityId);
    if (!wt) {
      const tip = new TransformNode(`vfx_tip_${entityId}`, this.ctx.scene);
      tip.parent = w;
      const top = w.getBoundingInfo().boundingBox.maximum.y;
      tip.position.set(0, Number.isFinite(top) && top > 0 ? top : 0.5, 0);
      const trail = new TrailMesh(`vfx_trail_${entityId}`, tip, this.ctx.scene, 0.12, 22, false);
      const mat = new StandardMaterial(`vfx_trailMat_${entityId}`, this.ctx.scene);
      mat.disableLighting = true;
      mat.diffuseColor = Color3.Black();
      mat.specularColor = Color3.Black();
      mat.backFaceCulling = false;
      mat.alphaMode = 1;
      mat.disableDepthWrite = true;
      mat.opacityTexture = this.ctx.factory.textures.get("beam");
      trail.material = mat;
      trail.isPickable = false;
      trail.alwaysSelectAsActiveMesh = true;
      wt = { trail, tip, until: 0, fade: 0 };
      this.weaponTrails.set(entityId, wt);
    }
    (wt.trail.material as StandardMaterial).emissiveColor = color;
    wt.trail.reset();
    wt.trail.visibility = 1;
    wt.trail.setEnabled(true);
    wt.trail.start();
    wt.until = performance.now() + durSec * 1000;
    wt.fade = 0;
  }

  removeEntity(entityId: string): void {
    const wt = this.weaponTrails.get(entityId);
    if (!wt) return;
    wt.trail.dispose(false, true);
    wt.tip.dispose();
    this.weaponTrails.delete(entityId);
  }

  private tick(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const fx = this.live[i];
      fx.t += dt;
      const p = Math.min(1, fx.t / fx.dur);
      const e = 1 - (1 - p) * (1 - p);
      const m = fx.mesh as Mesh & { __sx: number; __sy: number };
      const s = fx.s0 + (fx.s1 - fx.s0) * e;
      m.scaling.set(m.__sx * s, m.__sy * s, 1);
      m.rotation.z = fx.baseRz + fx.sweep * e;
      m.visibility = p < 0.25 ? 1 : 1 - (p - 0.25) / 0.75;
      if (p >= 1) {
        m.setEnabled(false);
        this.free.push(fx);
        this.live.splice(i, 1);
      }
    }
    if (this.weaponTrails.size) {
      const now = performance.now();
      for (const wt of this.weaponTrails.values()) {
        if (!wt.trail.isEnabled()) continue;
        if (wt.until > now) continue;
        if (wt.fade === 0) {
          wt.fade = 1;
          wt.trail.stop();
        }
        wt.fade -= dt * 6;
        if (wt.fade <= 0) wt.trail.setEnabled(false);
        else wt.trail.visibility = wt.fade;
      }
    }
  }
}
