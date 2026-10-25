import { AbstractMesh, Color3, Mesh, MeshBuilder, PBRMaterial, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { loadCachedContainer } from "./modelCache";

export type WeaponId = "sword" | "dagger" | "greatsword" | "axe" | "wpn_shield" | "wpn_staff" | "wpn_bow" | "wpn_scythe";
export type Hand = "right" | "left";

export interface WeaponSpec {
  id: WeaponId;
  hand: Hand;
  /** Silahın uzun ekseninin istenen dünya uzunluğu (m). */
  lengthM: number;
}

/** Kaynak dosyalar: CC0 Quaternius silahları (`/models/weapons`) ve AI silahları (`/models/ai`). */
const SOURCES: Record<WeaponId, { folder: string; file: string }> = {
  sword: { folder: "/models/weapons/", file: "sword.glb" },
  dagger: { folder: "/models/weapons/", file: "sword.glb" },
  greatsword: { folder: "/models/weapons/", file: "greatsword.glb" },
  axe: { folder: "/models/weapons/", file: "axe.glb" },
  wpn_shield: { folder: "/models/ai/", file: "wpn_shield.glb" },
  wpn_staff: { folder: "/models/ai/", file: "wpn_staff.glb" },
  wpn_bow: { folder: "/models/ai/", file: "wpn_bow.glb" },
  wpn_scythe: { folder: "/models/ai/", file: "wpn_scythe.glb" },
};

/**
 * Silah modeli → el kemiği hizası. `euler` (rad) silahın "iş ucunu" avuçtan dışarı yöneltir,
 * `offset` ham model birimindedir (avuç tutamağın üzerine gelsin), `rawLength` ham uzun eksen boyudur.
 * Değerler `/_viewer/anim.html` ile gözle ayarlanmıştır.
 */
export interface GripFix {
  euler: [number, number, number];
  offset: [number, number, number];
  rawLength: number;
}

export const GRIP: Record<WeaponId, GripFix> = {
  sword: { euler: [Math.PI / 2, 0, 0], offset: [0, 0.55, 0], rawLength: 2 },
  dagger: { euler: [Math.PI / 2, 0, 0], offset: [0, 0, 0], rawLength: 2 },
  greatsword: { euler: [Math.PI / 2, 0, 0], offset: [0, 0.55, 0], rawLength: 2 },
  axe: { euler: [Math.PI / 2, 0, 0], offset: [0, 0.5, 0], rawLength: 2 },
  wpn_shield: { euler: [0, 0, 0], offset: [0, 0, 0], rawLength: 1.0 },
  wpn_staff: { euler: [0, 0, 0], offset: [0, 0.2, 0], rawLength: 0.92 },
  wpn_bow: { euler: [0, 0, 0], offset: [0, 0, 0], rawLength: 1.2 },
  wpn_scythe: { euler: [0, 0, 0], offset: [0, 0.2, 0], rawLength: 0.9 },
};

const BONE_PATTERNS: Record<Hand, RegExp[]> = {
  right: [/(^|_)fist\.r$/i, /(^|_)wrist\.r$/i, /(^|_)middlehand\.r$/i, /(^|_)palm\.r$/i, /(^|_)hand\.r$/i],
  left: [/(^|_)fist\.l$/i, /(^|_)wrist\.l$/i, /(^|_)middlehand\.l$/i, /(^|_)palm\.l$/i, /(^|_)hand\.l$/i],
};

const GLOW_COLORS: Record<string, [number, number, number]> = {
  FLAME: [1.0, 0.32, 0.08],
  GLACIER: [0.25, 0.65, 1.0],
  LIGHTNING: [0.95, 0.9, 0.25],
  POISON: [0.35, 1.0, 0.35],
  REBIRTH: [1.0, 0.82, 0.35],
};

interface Equipped {
  spec: WeaponSpec;
  grip: Mesh;
  holder: TransformNode;
  meshes: AbstractMesh[];
  materials: PBRMaterial[];
}

/**
 * İskeletli modelin el kemiğine (Wrist/Fist/Palm .R/.L) `wpn_*.glb` AI silahlarını bağlar;
 * +7/+8/+9 için emissive parlama (zamanla nabız atar). Silah kökleri `Mesh` (boş) olduğundan
 * `VfxManager.updateWeaponAura(...)` doğrudan bunları alabilir.
 */
export class WeaponSocket {
  private readonly equipped = new Map<Hand, Equipped>();
  private glow = "NONE";
  private grade = 0;
  private time = Math.random() * 10;
  private disposed = false;

  constructor(
    private readonly scene: Scene,
    private readonly modelNode: TransformNode,
    private readonly entityId: string
  ) {}

  public static findHandNode(modelNode: TransformNode, hand: Hand): TransformNode | null {
    const nodes = modelNode.getChildTransformNodes(false);
    for (const re of BONE_PATTERNS[hand]) {
      const hit = nodes.find((n) => re.test(n.name));
      if (hit) return hit;
    }
    return null;
  }

  public get weaponRoots(): Mesh[] {
    return [...this.equipped.values()].map((e) => e.grip);
  }

  public get hasWeapons(): boolean {
    return this.equipped.size > 0;
  }

  public async equip(specs: WeaponSpec[]): Promise<void> {
    for (const spec of specs) {
      const bone = WeaponSocket.findHandNode(this.modelNode, spec.hand);
      if (!bone) continue;
      const src = SOURCES[spec.id];
      const container = await loadCachedContainer(this.scene, src.folder, src.file, { brighten: false });
      if (this.disposed || !container) return;
      const inst = container.instantiateModelsToScene((n) => `${this.entityId}_${spec.hand}_${n}`, true);
      if (inst.rootNodes.length === 0) continue;

      const grip = new Mesh(`${this.entityId}_grip_${spec.hand}`, this.scene);
      grip.parent = bone;
      const holder = new TransformNode(`${this.entityId}_holder_${spec.hand}`, this.scene);
      holder.parent = grip;
      for (const rn of inst.rootNodes) rn.parent = holder;

      const meshes = holder.getChildMeshes(false);
      const materials: PBRMaterial[] = [];
      for (const m of meshes) {
        m.isPickable = false;
        m.alwaysSelectAsActiveMesh = true;
        if (m.material instanceof PBRMaterial) materials.push(m.material);
      }

      const old = this.equipped.get(spec.hand);
      old?.grip.dispose(false, true);
      this.equipped.set(spec.hand, { spec, grip, holder, meshes, materials });
    }
    this.calibrate();
    this.applyGlow();
  }

  /** Kemik dünya ölçeği (armatür ölçekleri güvenilmez) ve model ölçeği hesaba katılıp silah gerçek boyda ayarlanır. */
  public calibrate(): void {
    for (const e of this.equipped.values()) {
      const gf = GRIP[e.spec.id];
      e.holder.rotation.set(gf.euler[0], gf.euler[1], gf.euler[2]);
      e.holder.position.set(gf.offset[0], gf.offset[1], gf.offset[2]);
      const parent = e.grip.parent as TransformNode | null;
      if (!parent) continue;
      parent.computeWorldMatrix(true);
      const ws = new Vector3();
      parent.getWorldMatrix().decompose(ws);
      const fix = GRIP[e.spec.id];
      const s = e.spec.lengthM / fix.rawLength;
      e.grip.scaling.set(
        s / Math.max(1e-4, Math.abs(ws.x)),
        s / Math.max(1e-4, Math.abs(ws.y)),
        s / Math.max(1e-4, Math.abs(ws.z))
      );
    }
  }

  /** `weaponGlow`/`weaponGrade` (sunucudan) → emissive. Aynı değerde tekrar çağrı ucuzdur. */
  public setGlow(glow: string | undefined, grade: number | undefined): void {
    const g = glow ?? "NONE";
    const gr = grade ?? 0;
    if (g === this.glow && gr === this.grade) return;
    this.glow = g;
    this.grade = gr;
    this.applyGlow();
  }

  /** Ayar yardımcısı: kavrama çerçevesinin eksenlerini çizer (X kırmızı, Y yeşil, Z mavi). */
  public showAxes(): void {
    for (const e of this.equipped.values()) {
      const axes: [Vector3, Color3][] = [
        [new Vector3(1, 0, 0), new Color3(1, 0, 0)],
        [new Vector3(0, 1, 0), new Color3(0, 1, 0)],
        [new Vector3(0, 0, 1), new Color3(0.2, 0.4, 1)],
      ];
      for (const [dir, color] of axes) {
        const line = MeshBuilder.CreateLines("axis", { points: [Vector3.Zero(), dir.scale(1.2)] }, this.scene);
        line.color = color;
        line.parent = e.grip;
        line.isPickable = false;
      }
    }
  }

  public update(dt: number): void {
    if (this.grade < 7 || !GLOW_COLORS[this.glow] || this.equipped.size === 0) return;
    this.time += dt;
    const pulse = 0.8 + 0.2 * Math.sin(this.time * 4.2);
    this.writeEmissive(pulse);
  }

  public dispose(): void {
    this.disposed = true;
    for (const e of this.equipped.values()) {
      for (const mat of e.materials) mat.dispose();
      e.grip.dispose(false, true);
    }
    this.equipped.clear();
  }

  private applyGlow(): void {
    if (this.grade >= 7 && GLOW_COLORS[this.glow]) this.writeEmissive(1);
    else this.writeEmissive(0);
  }

  private writeEmissive(pulse: number): void {
    const c = GLOW_COLORS[this.glow];
    const on = pulse > 0 && this.grade >= 7 && !!c;
    const k = this.glow === "REBIRTH" ? 1.5 : this.grade >= 8 ? 1.15 : 0.9;
    for (const e of this.equipped.values()) {
      if (e.spec.id === "wpn_shield") continue;
      for (const mat of e.materials) {
        if (on) {
          mat.emissiveColor.set(c[0] * k * pulse, c[1] * k * pulse, c[2] * k * pulse);
        } else {
          mat.emissiveColor.set(0, 0, 0);
        }
      }
    }
  }
}


