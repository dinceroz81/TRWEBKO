import { Matrix, Mesh, Quaternion, Scene, Vector3, VertexData } from "@babylonjs/core";
import { Placement, Template, placementMatrix } from "./models";

/**
 * Dinamik thin-instance akışı: şablon başına TEK geometri, kameraya mesafeye göre (minDist..maxDist) seçilen
 * örnekler her ~0,25 sn'de (kamera 12 m'den fazla gidince) arabelleğe yazılır. Hücre başına geometri kopyası yok
 * (bellek), kademeler örnek bazında kesin ayrılır (hücre sınırı kayması yok).
 */
export interface StreamTier {
  tpl: Template;
  minDist: number;
  maxDist: number;
  /** Yerleşimler dünya matrisine çevrilmiş halde: [x, z, matrix16] */
  items: Array<{ x: number; z: number; m: Matrix }>;
}

class Stream {
  private readonly meshes: Mesh[] = [];
  private readonly buf: Float32Array;
  private count = -1;

  constructor(scene: Scene, tag: string, private readonly tier: StreamTier) {
    this.buf = new Float32Array(Math.max(1, tier.items.length) * 16);
    for (const src of tier.tpl.meshes) {
      const m = new Mesh(`wb_${tag}`, scene);
      VertexData.ExtractFromMesh(src).applyToMesh(m);
      m.material = src.material;
      m.thinInstanceSetBuffer("matrix", this.buf, 16, false);
      m.thinInstanceCount = 0;
      m.isPickable = false;
      m.alwaysSelectAsActiveMesh = true;
      m.doNotSyncBoundingInfo = true;
      m.setEnabled(false);
      this.meshes.push(m);
    }
  }

  update(cx: number, cz: number): number {
    const { items, minDist, maxDist } = this.tier;
    const lo = minDist * minDist;
    const hi = maxDist * maxDist;
    let n = 0;
    const buf = this.buf;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const dx = it.x - cx;
      const dz = it.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < lo || d2 >= hi) continue;
      it.m.copyToArray(buf, n * 16);
      n++;
    }
    for (const m of this.meshes) {
      m.thinInstanceCount = n;
      if (n > 0) m.thinInstanceBufferUpdated("matrix");
      const on = n > 0;
      if (m.isEnabled(false) !== on) m.setEnabled(on);
    }
    this.count = n;
    return n;
  }

  get visible(): number {
    return Math.max(0, this.count);
  }
}

export class Streamer {
  private readonly streams: Stream[] = [];
  private lastX = Infinity;
  private lastZ = Infinity;
  private acc = 0;

  constructor(private readonly scene: Scene) {
    scene.onBeforeRenderObservable.add(() => {
      this.acc += scene.getEngine().getDeltaTime();
      if (this.acc < 250) return;
      this.acc = 0;
      this.update(false);
    });
  }

  add(tag: string, tier: StreamTier): void {
    if (!tier.items.length) return;
    this.streams.push(new Stream(this.scene, tag, tier));
  }

  update(force: boolean): void {
    const cam = this.scene.activeCamera;
    if (!cam) return;
    const p = cam.globalPosition;
    if (!force && Math.hypot(p.x - this.lastX, p.z - this.lastZ) < 12) return;
    this.lastX = p.x;
    this.lastZ = p.z;
    for (const s of this.streams) s.update(p.x, p.z);
  }

  get instanceCount(): number {
    let n = 0;
    for (const s of this.streams) n += s.visible;
    return n;
  }
}

const UP = Vector3.Up();

/** Şablonun YEREL orijini (x,y,z)'ye oturan, s ölçekli ve rotY döndürülmüş matris (ağaç/kaya kökü yerde). */
export function originMatrix(x: number, y: number, z: number, rotY: number, s: number): Matrix {
  return Matrix.Compose(new Vector3(s, s, s), Quaternion.RotationAxis(UP, rotY), new Vector3(x, y, z));
}

/** Şablonun bbox'ını Placement kutusuna sığdıran (merkezli) matris. */
export function fitMatrix(tpl: Template, p: Placement): Matrix {
  return placementMatrix(tpl, p);
}
