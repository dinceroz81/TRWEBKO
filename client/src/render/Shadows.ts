import {
  AbstractMesh,
  ArcRotateCamera,
  CascadedShadowGenerator,
  Color3,
  DirectionalLight,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { getWorldHeight } from "@trwebko/shared";
import type { QualityProfile } from "./Quality";

export interface ShadowOptions {
  /** Gölgenin kamera önünde ulaşacağı mesafe (kaskad toplamı). */
  maxDistance?: number;
  /** `addCaster` ile eklenenlerden kameraya bu mesafeden uzaktakiler gölge haritasından çıkarılır. */
  casterRange?: number;
}

interface Blob {
  target: TransformNode;
  disc: Mesh;
  radius: number;
}

/**
 * Güneş gölgesi. `CascadedShadowGenerator` ShadowGenerator'dan türediği için, bu nesne
 * eski kodun beklediği `ShadowGenerator` yerine (MoradonWorld/CharacterRig) doğrudan verilebilir.
 * Kalite değişiminde nesne korunur; kaskad sayısı/harita boyutu yerinde değiştirilir.
 */
export class Shadows {
  public readonly generator: ShadowGenerator;
  private readonly csm: CascadedShadowGenerator | null;
  private readonly registered = new Set<AbstractMesh>();
  private readonly active = new Set<AbstractMesh>();
  private readonly blobs: Blob[] = [];
  private blobSource: Mesh | null = null;
  private blobMat: StandardMaterial | null = null;
  private maxCasters = 120;
  private casterRange: number;
  private enabled = true;
  private sinceCull = 1;

  constructor(
    private readonly scene: Scene,
    private readonly sun: DirectionalLight,
    private readonly camera: ArcRotateCamera,
    opts: ShadowOptions = {}
  ) {
    this.casterRange = opts.casterRange ?? 90;
    let csm: CascadedShadowGenerator | null = null;
    try {
      csm = new CascadedShadowGenerator(2048, sun);
      csm.numCascades = 3;
      csm.shadowMaxZ = Math.min(camera.maxZ || 200, opts.maxDistance ?? 140);
      csm.lambda = 0.8;
      csm.stabilizeCascades = true;
      csm.depthClamp = true;
      csm.autoCalcDepthBounds = false;
      csm.bias = 0.0006;
      csm.normalBias = 0.02;
      csm.setDarkness(0.3);
      csm.usePercentageCloserFiltering = true;
      csm.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
      csm.transparencyShadow = true;
      this.generator = csm;
    } catch {
      // Eski/zayıf GPU: tek kademeli yumuşak gölge
      const sg = new ShadowGenerator(2048, sun);
      sg.useBlurExponentialShadowMap = true;
      sg.blurKernel = 16;
      this.generator = sg;
    }
    this.csm = csm;

    scene.onBeforeRenderObservable.add(() => this.frame(scene.getEngine().getDeltaTime() / 1000));
  }

  /** Gölge düşüren mesh ekle (kamera mesafesine göre otomatik seyreltilir). */
  addCaster(mesh: AbstractMesh, includeDescendants = true): void {
    this.registered.add(mesh);
    if (includeDescendants) {
      for (const c of mesh.getChildMeshes()) this.registered.add(c);
    }
    this.sinceCull = 1;
  }

  removeCaster(mesh: AbstractMesh, includeDescendants = true): void {
    const drop = (m: AbstractMesh): void => {
      this.registered.delete(m);
      if (this.active.delete(m)) this.generator.removeShadowCaster(m, false);
    };
    drop(mesh);
    if (includeDescendants) mesh.getChildMeshes().forEach(drop);
  }

  /** Karakter başına yedek blob gölge (kalite düşükken veya gölge kapalıyken görünür). */
  attachBlob(target: TransformNode, radius = 0.9): () => void {
    this.ensureBlobAssets();
    const disc = this.blobSource!.createInstance(`blob_${target.name}`) as unknown as Mesh;
    disc.isPickable = false;
    disc.scaling.set(radius * 2, 1, radius * 2);
    disc.setEnabled(!this.enabled);
    const blob: Blob = { target, disc, radius };
    this.blobs.push(blob);
    return () => {
      const i = this.blobs.indexOf(blob);
      if (i >= 0) this.blobs.splice(i, 1);
      disc.dispose();
    };
  }

  /** Kalite profilini uygula. */
  applyProfile(p: QualityProfile): void {
    this.maxCasters = p.maxShadowCasters;
    this.enabled = p.shadowCascades > 0;
    this.sun.shadowEnabled = this.enabled;
    if (this.enabled) {
      if (this.generator.mapSize !== p.shadowMapSize) this.generator.mapSize = p.shadowMapSize;
      if (this.csm) this.csm.numCascades = p.shadowCascades;
      this.generator.getShadowMap()!.refreshRate = 1;
    }
    for (const b of this.blobs) b.disc.setEnabled(!this.enabled);
    this.sinceCull = 1;
  }

  private ensureBlobAssets(): void {
    if (this.blobSource) return;
    const tex = new DynamicTexture("blobTex", 64, this.scene, false);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(0.6, "rgba(0,0,0,0.28)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    tex.update();
    tex.hasAlpha = true;

    const mat = new StandardMaterial("blobMat", this.scene);
    mat.diffuseTexture = tex;
    mat.opacityTexture = tex;
    mat.disableLighting = true;
    mat.emissiveColor = Color3.Black();
    mat.zOffset = -2;
    mat.fogEnabled = false;
    this.blobMat = mat;

    const src = MeshBuilder.CreateGround("blobSrc", { width: 1, height: 1 }, this.scene);
    src.material = mat;
    src.isPickable = false;
    src.setEnabled(false);
    this.blobSource = src;
  }

  private frame(dt: number): void {
    for (const b of this.blobs) {
      if (!b.disc.isEnabled()) continue;
      const p = b.target.position;
      b.disc.position.set(p.x, getWorldHeight(p.x, p.z) + 0.04, p.z);
    }

    this.sinceCull += dt;
    if (this.sinceCull < 0.5) return;
    this.sinceCull = 0;
    this.cullCasters();
  }

  private cullCasters(): void {
    if (!this.enabled) {
      for (const m of this.active) this.generator.removeShadowCaster(m, false);
      this.active.clear();
      return;
    }
    const center = this.camera.target;
    const r2 = this.casterRange * this.casterRange;
    const near: { m: AbstractMesh; d: number }[] = [];
    for (const m of this.registered) {
      if (m.isDisposed()) {
        this.registered.delete(m);
        continue;
      }
      if (!m.isEnabled() || m.getTotalVertices() === 0) continue;
      const d = Vector3.DistanceSquared(m.getAbsolutePosition(), center);
      if (d <= r2) near.push({ m, d });
    }
    near.sort((a, b) => a.d - b.d);
    const want = new Set<AbstractMesh>();
    for (let i = 0; i < near.length && i < this.maxCasters; i++) want.add(near[i].m);

    for (const m of this.active) {
      if (!want.has(m)) {
        this.generator.removeShadowCaster(m, false);
        this.active.delete(m);
      }
    }
    for (const m of want) {
      if (!this.active.has(m)) {
        this.generator.addShadowCaster(m, false);
        this.active.add(m);
      }
    }
  }

  dispose(): void {
    this.generator.dispose();
    this.blobSource?.dispose();
    this.blobMat?.dispose();
  }
}
