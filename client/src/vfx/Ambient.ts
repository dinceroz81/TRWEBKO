import { Color3, Node, PointLight, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { ContinuousEmitter, RECIPES } from "./ParticleFactory";
import { VfxContext } from "./VfxContext";

type Attach = { dispose(): void };

/** Meşale ateşi, fener parıltısı, çeşme sıçraması, toz zerreleri. Düğümlere bağlanır. */
export class Ambient {
  private readonly attached = new WeakMap<Node, Attach>();
  private readonly all = new Set<Attach>();
  private scanTimer = 0;

  constructor(private readonly ctx: VfxContext) {}

  private track(node: Node | null, parts: (ContinuousEmitter | null)[]): Attach {
    const list = parts.filter((p): p is ContinuousEmitter => !!p);
    const a: Attach = {
      dispose: () => {
        for (const p of list) p.dispose();
        this.all.delete(a);
      },
    };
    this.all.add(a);
    if (node) {
      this.attached.set(node, a);
      node.onDisposeObservable.add(() => a.dispose());
    }
    return a;
  }

  private emitterFor(node: Node, offset: Vector3): TransformNode {
    const t = new TransformNode(`vfx_anchor_${node.name}`, this.ctx.scene);
    t.parent = node;
    t.position.copyFrom(offset);
    return t;
  }

  /** Meşale: alev + ince duman. `offset` düğüme göre alev konumu. */
  attachTorch(node: Node, offset = new Vector3(0, 0.1, 0)): Attach {
    const old = this.attached.get(node);
    if (old) return old;
    const anchor = this.emitterFor(node, offset);
    const f = this.ctx.factory;
    const a = this.track(node, [
      f.continuous(RECIPES.fire, anchor, 28, { capacity: 36, sizeMul: 0.9 }),
      f.continuous(RECIPES.smoke, anchor, 4, { capacity: 16, sizeMul: 0.8 }),
      f.continuous(RECIPES.spark, anchor, 3, { capacity: 12, sizeMul: 0.6 }),
    ]);
    const base = a.dispose;
    a.dispose = () => {
      base();
      anchor.dispose();
    };
    return a;
  }

  /** Fener: yumuşak titreyen sıcak parıltı. */
  attachLantern(node: Node, offset = new Vector3(0, 2.6, 0)): Attach {
    const old = this.attached.get(node);
    if (old) return old;
    const anchor = this.emitterFor(node, offset);
    const a = this.track(node, [this.ctx.factory.continuous(RECIPES.lantern, anchor, 3, { capacity: 8 })]);
    const base = a.dispose;
    a.dispose = () => {
      base();
      anchor.dispose();
    };
    return a;
  }

  /** Çeşme: yukarı fışkıran su damlacıkları + sis. */
  attachFountain(node: Node, offset = new Vector3(0, 1.2, 0)): Attach {
    const old = this.attached.get(node);
    if (old) return old;
    const anchor = this.emitterFor(node, offset);
    const f = this.ctx.factory;
    const a = this.track(node, [
      f.continuous(RECIPES.splash, anchor, 38, { capacity: 50 }),
      f.continuous(RECIPES.smoke, anchor, 3, { capacity: 12, tint: [new Color3(0.8, 0.9, 1), new Color3(0.7, 0.85, 1)], sizeMul: 0.6 }),
    ]);
    const base = a.dispose;
    a.dispose = () => {
      base();
      anchor.dispose();
    };
    return a;
  }

  /** Havada süzülen toz zerreleri: `center` çevresinde (GPU parçacık varsa GPU). */
  startDust(center: Vector3 | Node, rate = 12): Attach {
    return this.track(null, [this.ctx.factory.continuous(RECIPES.dustMote, center as Vector3, rate, { gpu: true, capacity: 120 })]);
  }

  /** Dünyadaki `torchLight_*`, `streetLantern_*`, `*fountain*` düğümlerini bulup bağlar; yeni eklenenleri periyodik tarar. */
  autoAttach(scene: Scene, intervalMs = 3000): void {
    const scan = () => {
      for (const n of scene.lights) {
        if (n instanceof PointLight && /^torchLight_/.test(n.name)) this.attachTorch(n, new Vector3(0, 0, 0));
      }
      for (const n of scene.transformNodes) {
        if (/^streetLantern_/.test(n.name) || /^ai_lantern_/.test(n.name)) this.attachLantern(n);
        else if (/fountain|cesme|çeşme/i.test(n.name) && !n.parent?.name.match(/fountain|cesme|çeşme/i)) this.attachFountain(n);
      }
    };
    window.clearInterval(this.scanTimer);
    this.scanTimer = window.setInterval(scan, intervalMs);
    scan();
  }

  dispose(): void {
    window.clearInterval(this.scanTimer);
    for (const a of [...this.all]) a.dispose();
  }
}
