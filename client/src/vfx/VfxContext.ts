import { Mesh, Node, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { CameraShake } from "./CameraShake";
import { ParticleFactory } from "./ParticleFactory";
import { VfxBudget } from "./VfxBudget";

export interface EntityRef {
  root: TransformNode;
  weapons: Mesh[];
}

interface Entry {
  root?: TransformNode;
  weapons: Mesh[];
}

/** Silahtan zincirin en üstüne çık (silah soketi sonradan değişse de doğru kök bulunur). */
function topOf(n: Node): TransformNode {
  let top: Node = n;
  while (top.parent) top = top.parent;
  return top as TransformNode;
}

/** Varlık kimliği -> sahne düğümü eşlemesi (ArenaScene'e dokunmadan silah mesh'lerinden türetilir). */
export class EntityRegistry {
  private readonly map = new Map<string, Entry>();

  /** Silah mesh'lerinin en üst atasını varlık kökü kabul eder. */
  registerFromWeapons(id: string, weapons: Mesh[]): void {
    if (!weapons.some(Boolean)) return;
    this.map.set(id, { weapons });
  }
  register(id: string, root: TransformNode, weapons: Mesh[] = []): void {
    this.map.set(id, { root, weapons });
  }
  unregister(id: string): void {
    this.map.delete(id);
  }
  get(id: string): EntityRef | undefined {
    const e = this.map.get(id);
    if (!e) return undefined;
    const root = e.root ?? (e.weapons[0] ? topOf(e.weapons[0]) : undefined);
    return root ? { root, weapons: e.weapons } : undefined;
  }
  position(id: string): Vector3 | null {
    const e = this.get(id);
    return e ? e.root.getAbsolutePosition().clone() : null;
  }
  /** Bakış yönü (rotationY: atan2(dx, dz) -> ileri = (sin, cos)). */
  forward(id: string): Vector3 {
    const e = this.get(id);
    const r = e ? e.root.rotation.y : 0;
    return new Vector3(Math.sin(r), 0, Math.cos(r));
  }
  idOf(root: Node): string | null {
    for (const id of this.map.keys()) if (this.get(id)?.root === root) return id;
    return null;
  }
}

export interface VfxContext {
  scene: Scene;
  budget: VfxBudget;
  factory: ParticleFactory;
  shake: CameraShake;
  entities: EntityRegistry;
}
