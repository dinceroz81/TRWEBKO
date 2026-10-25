import {
  Color3,
  Color4,
  DynamicTexture,
  GPUParticleSystem,
  Mesh,
  MeshBuilder,
  Node,
  ParticleSystem,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from "@babylonjs/core";
import { VfxBudget } from "./VfxBudget";

export type TexName = "glow" | "star" | "spark" | "smoke" | "flame" | "ring" | "slash" | "beam" | "rune";
const TEX_NAMES: TexName[] = ["glow", "star", "spark", "smoke", "flame", "ring", "slash", "beam", "rune"];
const TEX_SIZE = 128;

type Draw = (ctx: CanvasRenderingContext2D, s: number) => void;

const radial = (stops: [number, string][]): Draw => (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
};

/** Dosya yoksa kullanılan prosedürel yedek dokular. */
const PROCEDURAL: Record<TexName, Draw> = {
  glow: radial([[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,255,255,0.55)"], [0.7, "rgba(255,255,255,0.12)"], [1, "rgba(255,255,255,0)"]]),
  smoke: radial([[0, "rgba(255,255,255,0.55)"], [0.5, "rgba(255,255,255,0.28)"], [1, "rgba(255,255,255,0)"]]),
  flame: (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s * 0.62, 2, s / 2, s * 0.55, s * 0.5);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.4, "rgba(255,255,255,0.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.scale(0.65, 1);
    ctx.translate(-s / 2, -s / 2);
    ctx.fillRect(0, 0, s, s);
    ctx.restore();
  },
  star: (ctx, s) => {
    const c = s / 2;
    radial([[0, "rgba(255,255,255,1)"], [0.18, "rgba(255,255,255,0.6)"], [0.5, "rgba(255,255,255,0)"]])(ctx, s);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (const [w, h] of [[s * 0.9, 3], [3, s * 0.9]] as const) {
      const g = ctx.createLinearGradient(c - w / 2, c - h / 2, c + w / 2, c + h / 2);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(c - w / 2, c - h / 2, w, h);
    }
  },
  spark: (ctx, s) => {
    radial([[0, "rgba(255,255,255,1)"], [0.15, "rgba(255,255,255,0.85)"], [0.45, "rgba(255,255,255,0.1)"], [1, "rgba(255,255,255,0)"]])(ctx, s);
  },
  ring: (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.55, "rgba(255,255,255,0.9)");
    g.addColorStop(0.75, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  },
  slash: (ctx, s) => {
    // U ekseni boyunca ortada parlak, uçlarda sönen ve V'de yumuşak kenarlı şerit
    const gx = ctx.createLinearGradient(0, 0, s, 0);
    gx.addColorStop(0, "rgba(255,255,255,0)");
    gx.addColorStop(0.6, "rgba(255,255,255,0.85)");
    gx.addColorStop(1, "rgba(255,255,255,1)");
    ctx.fillStyle = gx;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = "destination-in";
    const gy = ctx.createLinearGradient(0, 0, 0, s);
    gy.addColorStop(0, "rgba(255,255,255,0)");
    gy.addColorStop(0.5, "rgba(255,255,255,1)");
    gy.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gy;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = "source-over";
  },
  beam: (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = "destination-in";
    const v = ctx.createLinearGradient(0, 0, 0, s);
    v.addColorStop(0, "rgba(255,255,255,0.1)");
    v.addColorStop(0.5, "rgba(255,255,255,1)");
    v.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = "source-over";
  },
  rune: (ctx, s) => {
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 3;
    const c = s / 2;
    ctx.beginPath();
    ctx.arc(c, c, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(c + Math.cos(a) * s * 0.36, c + Math.sin(a) * s * 0.36);
    }
    ctx.closePath();
    ctx.stroke();
  },
};

/** Parçacık/mesh dokuları: `assets/vfx/manifest.json` listesindeki PNG'ler varsa onlar, yoksa prosedürel. */
export class VfxTextures {
  private readonly tex = new Map<TexName, Texture>();

  constructor(private readonly scene: Scene) {
    for (const n of TEX_NAMES) this.tex.set(n, this.makeProcedural(n));
    void this.loadFiles();
  }

  get(name: TexName): Texture {
    return this.tex.get(name)!;
  }

  private makeProcedural(name: TexName): Texture {
    const dt = new DynamicTexture(`vfx_${name}`, TEX_SIZE, this.scene, true);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    PROCEDURAL[name](ctx, TEX_SIZE);
    dt.hasAlpha = true;
    dt.update();
    return dt;
  }

  /** Manifestte yer alan dosya dokularıyla yedekleri değiştirir (yeni patlamalar kullanır). */
  private async loadFiles(): Promise<void> {
    try {
      const res = await fetch("/assets/vfx/manifest.json", { cache: "no-cache" });
      if (!res.ok) return;
      const m = (await res.json()) as { textures?: string[] };
      for (const file of m.textures ?? []) {
        const name = file.replace(/\.png$/i, "") as TexName;
        if (!this.tex.has(name)) continue;
        const t = new Texture(`/assets/vfx/${file}`, this.scene, false, true, Texture.TRILINEAR_SAMPLINGMODE, () => {
          t.hasAlpha = true;
          const old = this.tex.get(name);
          this.tex.set(name, t);
          // Pool'daki mevcut sistemlerin dokusunu güncelle
          for (const ps of this.scene.particleSystems) {
            if (ps.particleTexture === old) ps.particleTexture = t;
          }
          old?.dispose();
        });
      }
    } catch {
      /* manifest yok -> prosedürel dokular kalır */
    }
  }
}

export type Emitter = Vector3 | Mesh | Node;

/** Bir parçacık tarifi: bir kez tanımlanır, havuzdan yeniden kullanılır. */
export interface Recipe {
  key: string;
  tex: TexName;
  capacity: number;
  color1: [number, number, number, number];
  color2: [number, number, number, number];
  colorDead: [number, number, number, number];
  size: [number, number];
  life: [number, number];
  power: [number, number];
  dir1: [number, number, number];
  dir2: [number, number, number];
  gravity?: [number, number, number];
  emitBox?: [number, number, number]; // yarı boyutlar
  cylinder?: { radius: number; height: number };
  angularSpeed?: [number, number];
  scaleSpeed?: [number, number]; // startSize büyüme
  blend?: "ADD" | "STANDARD";
  stretched?: boolean;
}

const c4 = (a: [number, number, number, number]) => new Color4(a[0], a[1], a[2], a[3]);
const v3 = (a: [number, number, number]) => new Vector3(a[0], a[1], a[2]);

export const RECIPES = {
  fire: { key: "fire", tex: "flame", capacity: 60, color1: [1, 0.75, 0.2, 0.9], color2: [1, 0.3, 0.05, 0.8], colorDead: [0.25, 0.03, 0, 0], size: [0.25, 0.55], life: [0.35, 0.7], power: [0.3, 0.8], dir1: [-0.15, 1, -0.15], dir2: [0.15, 1.8, 0.15], emitBox: [0.05, 0, 0.05], angularSpeed: [-1, 1], blend: "ADD" },
  smoke: { key: "smoke", tex: "smoke", capacity: 50, color1: [0.35, 0.33, 0.3, 0.45], color2: [0.2, 0.2, 0.2, 0.35], colorDead: [0.1, 0.1, 0.1, 0], size: [0.5, 1.1], life: [0.9, 1.7], power: [0.2, 0.5], dir1: [-0.25, 0.6, -0.25], dir2: [0.25, 1.4, 0.25], emitBox: [0.2, 0.1, 0.2], angularSpeed: [-0.6, 0.6], scaleSpeed: [0.4, 0.9], blend: "STANDARD" },
  spark: { key: "spark", tex: "spark", capacity: 70, color1: [1, 0.9, 0.5, 1], color2: [1, 0.45, 0.12, 0.9], colorDead: [0.4, 0.05, 0, 0], size: [0.08, 0.22], life: [0.2, 0.5], power: [1.5, 4], dir1: [-2.4, 0.6, -2.4], dir2: [2.4, 3.2, 2.4], gravity: [0, -7, 0], emitBox: [0.12, 0.12, 0.12], blend: "ADD" },
  dust: { key: "dust", tex: "smoke", capacity: 60, color1: [0.62, 0.52, 0.38, 0.5], color2: [0.5, 0.42, 0.3, 0.4], colorDead: [0.4, 0.34, 0.25, 0], size: [0.5, 1.0], life: [0.6, 1.3], power: [1.5, 3.2], dir1: [-1, 0.15, -1], dir2: [1, 0.7, 1], emitBox: [0.3, 0, 0.3], angularSpeed: [-0.8, 0.8], scaleSpeed: [0.5, 1.1], blend: "STANDARD" },
  column: { key: "column", tex: "beam", capacity: 70, color1: [1, 1, 1, 0.9], color2: [1, 1, 1, 0.7], colorDead: [1, 1, 1, 0], size: [0.18, 0.4], life: [0.7, 1.3], power: [1.2, 2.4], dir1: [-0.05, 1, -0.05], dir2: [0.05, 1.8, 0.05], cylinder: { radius: 0.6, height: 0.05 }, blend: "ADD" },
  rise: { key: "rise", tex: "glow", capacity: 70, color1: [1, 1, 1, 0.95], color2: [1, 1, 1, 0.8], colorDead: [1, 1, 1, 0], size: [0.12, 0.28], life: [0.6, 1.0], power: [0.8, 1.6], dir1: [0, 2, 0], dir2: [0, 3.2, 0], cylinder: { radius: 0.85, height: 0.2 }, blend: "ADD" },
  star: { key: "star", tex: "star", capacity: 30, color1: [1, 1, 0.8, 1], color2: [1, 0.9, 0.5, 1], colorDead: [1, 0.6, 0.1, 0], size: [0.5, 1.2], life: [0.12, 0.25], power: [0, 0.2], dir1: [-0.1, 0, -0.1], dir2: [0.1, 0.2, 0.1], emitBox: [0.1, 0.1, 0.1], scaleSpeed: [0.8, 1.6], blend: "ADD" },
  arrow: { key: "arrow", tex: "beam", capacity: 40, color1: [0.95, 0.95, 0.85, 0.9], color2: [0.8, 0.85, 1, 0.8], colorDead: [0.5, 0.6, 0.9, 0], size: [0.45, 0.7], life: [0.26, 0.3], power: [20, 24], dir1: [0, -1, 0], dir2: [0, -1, 0], emitBox: [2.6, 0.3, 2.6], stretched: true, blend: "ADD" },
  aura: { key: "aura", tex: "glow", capacity: 60, color1: [1, 1, 1, 1], color2: [1, 1, 1, 0.8], colorDead: [1, 1, 1, 0], size: [0.1, 0.24], life: [0.2, 0.5], power: [0.3, 0.9], dir1: [-0.2, 0.6, -0.2], dir2: [0.2, 1.3, 0.2], emitBox: [0.04, 0.4, 0.04], blend: "ADD" },
  dustMote: { key: "dustMote", tex: "glow", capacity: 120, color1: [1, 0.95, 0.75, 0.35], color2: [1, 0.9, 0.6, 0.25], colorDead: [1, 0.9, 0.6, 0], size: [0.04, 0.09], life: [5, 9], power: [0.05, 0.2], dir1: [-0.3, 0.05, -0.3], dir2: [0.3, 0.25, 0.3], emitBox: [14, 3, 14], blend: "ADD" },
  splash: { key: "splash", tex: "spark", capacity: 50, color1: [0.7, 0.9, 1, 0.9], color2: [0.45, 0.7, 1, 0.8], colorDead: [0.3, 0.5, 0.9, 0], size: [0.06, 0.14], life: [0.5, 0.9], power: [1.2, 2.4], dir1: [-0.5, 3, -0.5], dir2: [0.5, 4.5, 0.5], gravity: [0, -9, 0], emitBox: [0.08, 0, 0.08], blend: "ADD" },
  lantern: { key: "lantern", tex: "glow", capacity: 8, color1: [1, 0.8, 0.4, 0.5], color2: [1, 0.6, 0.2, 0.4], colorDead: [1, 0.5, 0.1, 0], size: [0.7, 1.1], life: [1.2, 1.8], power: [0, 0.02], dir1: [0, 0.02, 0], dir2: [0, 0.05, 0], emitBox: [0.02, 0.02, 0.02], blend: "ADD" },
} satisfies Record<string, Recipe>;

export type RecipeName = keyof typeof RECIPES;

/** Tarif -> ParticleSystem kurulumu ve havuzlu patlama (burst) üretimi. */
export class ParticleFactory {
  readonly textures: VfxTextures;
  private readonly free = new Map<string, ParticleSystem[]>();
  private readonly active: { ps: ParticleSystem; until: number; recipe: Recipe }[] = [];
  private readonly stray = new Set<ParticleSystem>(); // sürekli emitörler (bütçe sayılır)
  private _useGpu: boolean;

  constructor(readonly scene: Scene, readonly budget: VfxBudget) {
    this.textures = new VfxTextures(scene);
    this.rings = new RingPool(this);
    this._useGpu = GPUParticleSystem.IsSupported;
    scene.onBeforeRenderObservable.add(() => this.recycle());
    budget.onChange(() => {
      for (const ps of this.stray) {
        const base = (ps as unknown as { __rate?: number }).__rate;
        if (base !== undefined) ps.emitRate = base * budget.scale;
      }
    });
  }

  private configure(ps: ParticleSystem | GPUParticleSystem, r: Recipe): void {
    ps.particleTexture = this.textures.get(r.tex);
    ps.color1 = c4(r.color1);
    ps.color2 = c4(r.color2);
    ps.colorDead = c4(r.colorDead);
    ps.minSize = r.size[0];
    ps.maxSize = r.size[1];
    ps.minLifeTime = r.life[0];
    ps.maxLifeTime = r.life[1];
    ps.minEmitPower = r.power[0];
    ps.maxEmitPower = r.power[1];
    ps.direction1 = v3(r.dir1);
    ps.direction2 = v3(r.dir2);
    ps.gravity = r.gravity ? v3(r.gravity) : Vector3.Zero();
    ps.blendMode = r.blend === "STANDARD" ? ParticleSystem.BLENDMODE_STANDARD : ParticleSystem.BLENDMODE_ADD;
    (ps as ParticleSystem).billboardMode = r.stretched ? ParticleSystem.BILLBOARDMODE_STRETCHED : ParticleSystem.BILLBOARDMODE_ALL;
    const sx = r.stretched ? 0.22 : 1;
    const sy = r.stretched ? 3.5 : 1;
    ps.minScaleX = ps.maxScaleX = sx;
    ps.minScaleY = ps.maxScaleY = sy;
    ps.minAngularSpeed = r.angularSpeed?.[0] ?? 0;
    ps.maxAngularSpeed = r.angularSpeed?.[1] ?? 0;
    ps.removeSizeGradient(0);
    ps.removeSizeGradient(1);
    if (r.scaleSpeed) {
      ps.addSizeGradient(0, 1);
      ps.addSizeGradient(1, 1 + (r.scaleSpeed[0] + r.scaleSpeed[1]));
    }
    const sp = ps as ParticleSystem;
    if (r.cylinder && sp instanceof ParticleSystem) {
      // Silindir emitörü yönü yok sayar; yalnızca halka üzerinde konum üret, yönü direction1/2 belirler
      const { radius, height } = r.cylinder;
      sp.startPositionFunction = (m, pos) => {
        const a = Math.random() * Math.PI * 2;
        const rr = radius * Math.sqrt(Math.random());
        Vector3.TransformCoordinatesFromFloatsToRef(Math.cos(a) * rr, Math.random() * height, Math.sin(a) * rr, m, pos);
      };
    } else if (sp instanceof ParticleSystem) {
      sp.startPositionFunction = undefined as unknown as ParticleSystem["startPositionFunction"];
    }
    const b = r.emitBox ?? [0, 0, 0];
    ps.minEmitBox = new Vector3(-b[0], -b[1], -b[2]);
    ps.maxEmitBox = new Vector3(b[0], b[1], b[2]);
    ps.isLocal = false;
  }

  private build(r: Recipe, name: string): ParticleSystem {
    const ps = new ParticleSystem(name, r.capacity, this.scene);
    this.configure(ps, r);
    ps.updateSpeed = 0.02;
    return ps;
  }

  /**
   * Havuzdan bir sistem alıp tek seferlik patlama oynatır.
   * `tint` verilirse tarifin renkleri geçici olarak değiştirilir.
   */
  burst(
    recipe: Recipe,
    at: Emitter,
    count: number,
    opts: { tint?: [Color3, Color3]; sizeMul?: number; powerMul?: number; dir1?: Vector3; dir2?: Vector3; offset?: Vector3 } = {}
  ): ParticleSystem | null {
    const n = Math.max(1, Math.round(count * this.budget.scale));
    let ps = this.free.get(recipe.key)?.pop();
    if (!ps) {
      if (!this.budget.tryReserve(recipe.capacity)) return null;
      ps = this.build(recipe, `vfx_${recipe.key}`);
    }
    this.configure(ps, recipe); // tint/boyut ayarları her kullanımda sıfırlanır
    if (opts.tint) {
      ps.color1 = new Color4(opts.tint[0].r, opts.tint[0].g, opts.tint[0].b, recipe.color1[3]);
      ps.color2 = new Color4(opts.tint[1].r, opts.tint[1].g, opts.tint[1].b, recipe.color2[3]);
      ps.colorDead = new Color4(opts.tint[1].r * 0.4, opts.tint[1].g * 0.4, opts.tint[1].b * 0.4, 0);
    }
    if (opts.sizeMul) {
      ps.minSize *= opts.sizeMul;
      ps.maxSize *= opts.sizeMul;
    }
    if (opts.powerMul) {
      ps.minEmitPower *= opts.powerMul;
      ps.maxEmitPower *= opts.powerMul;
    }
    if (opts.dir1) ps.direction1 = opts.dir1;
    if (opts.dir2) ps.direction2 = opts.dir2;
    // Sabit konum: node ise o anki dünya konumu (efekt takip etmez); Vector3 ise kopya
    const pos = at instanceof Vector3 ? at.clone() : (at as Mesh).getAbsolutePosition().clone();
    if (opts.offset) pos.addInPlace(opts.offset);
    ps.emitter = pos;
    ps.emitRate = 0;
    ps.manualEmitCount = n;
    ps.start();
    const hold = ps.maxLifeTime + 0.15;
    this.active.push({ ps, until: performance.now() + hold * 1000, recipe });
    return ps;
  }

  private recycle(): void {
    if (this.active.length === 0) return;
    const now = performance.now();
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      if (a.until > now) continue;
      a.ps.stop();
      a.ps.reset();
      a.ps.manualEmitCount = 0;
      let list = this.free.get(a.recipe.key);
      if (!list) this.free.set(a.recipe.key, (list = []));
      // Havuz taşarsa fazlalığı yok et ve bütçeyi iade et
      if (list.length >= 6) {
        a.ps.dispose(false);
        this.budget.release(a.recipe.capacity);
      } else list.push(a.ps);
      this.active.splice(i, 1);
    }
  }

  /** Sürekli emitör (meşale, aura, toz zerresi). `dispose()` bütçeyi iade eder. */
  continuous(
    recipe: Recipe,
    emitter: Emitter,
    rate: number,
    opts: { tint?: [Color3, Color3]; sizeMul?: number; gpu?: boolean; capacity?: number } = {}
  ): ContinuousEmitter | null {
    const cap = opts.capacity ?? recipe.capacity;
    if (!this.budget.tryReserve(cap)) return null;
    const r: Recipe = { ...recipe, capacity: cap };
    let ps: ParticleSystem | GPUParticleSystem;
    if (opts.gpu && this._useGpu) {
      ps = new GPUParticleSystem(`vfx_gpu_${recipe.key}`, { capacity: cap }, this.scene);
    } else {
      ps = new ParticleSystem(`vfx_c_${recipe.key}`, cap, this.scene);
    }
    this.configure(ps, r);
    if (opts.tint) {
      ps.color1 = new Color4(opts.tint[0].r, opts.tint[0].g, opts.tint[0].b, recipe.color1[3]);
      ps.color2 = new Color4(opts.tint[1].r, opts.tint[1].g, opts.tint[1].b, recipe.color2[3]);
      ps.colorDead = new Color4(opts.tint[1].r * 0.4, opts.tint[1].g * 0.4, opts.tint[1].b * 0.4, 0);
    }
    if (opts.sizeMul) {
      ps.minSize *= opts.sizeMul;
      ps.maxSize *= opts.sizeMul;
    }
    ps.emitter = emitter as Vector3;
    ps.emitRate = rate * this.budget.scale;
    (ps as unknown as { __rate: number }).__rate = rate;
    ps.start();
    this.stray.add(ps as ParticleSystem);
    return {
      ps,
      dispose: () => {
        if (!this.stray.delete(ps as ParticleSystem)) return;
        ps.stop();
        ps.dispose(false);
        this.budget.release(cap);
      },
    };
  }

  /** Düz, yere yatan halka/disk (şok dalgası, seviye halkası). */
  readonly rings: RingPool;
}

export interface ContinuousEmitter {
  ps: ParticleSystem | GPUParticleSystem;
  dispose(): void;
}

interface RingFx {
  mesh: Mesh;
  mat: StandardMaterial;
  t: number;
  dur: number;
  from: number;
  to: number;
  color: Color3;
  rise: number;
}

/** Havuzlu yatay halka mesh'leri + dikey ışık sütunu silindirleri; tek bir tick ile canlandırılır. */
export class RingPool {
  private readonly freeRing: RingFx[] = [];
  private readonly freeCol: RingFx[] = [];
  private readonly live: { fx: RingFx; col: boolean }[] = [];

  constructor(private readonly f: ParticleFactory) {
    f.scene.onBeforeRenderObservable.add(() => this.tick(f.scene.getEngine().getDeltaTime() / 1000));
  }

  private make(col: boolean): RingFx {
    const scene = this.f.scene;
    const mesh = col
      ? MeshBuilder.CreateCylinder("vfx_col", { diameterTop: 1, diameterBottom: 1.4, height: 1, tessellation: 20, subdivisions: 1, cap: Mesh.NO_CAP }, scene)
      : MeshBuilder.CreateGround("vfx_ring", { width: 1, height: 1 }, scene);
    mesh.isPickable = false;
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.renderingGroupId = 0;
    const mat = new StandardMaterial(col ? "vfx_colMat" : "vfx_ringMat", scene);
    mat.disableLighting = true;
    mat.emissiveColor = Color3.White();
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    mat.alphaMode = 1; // ALPHA_ADD
    mat.disableDepthWrite = true;
    mat.opacityTexture = this.f.textures.get(col ? "beam" : "ring");
    mat.emissiveTexture = mat.opacityTexture;
    mat.useAlphaFromDiffuseTexture = false;
    mesh.material = mat;
    mesh.setEnabled(false);
    return { mesh, mat, t: 0, dur: 1, from: 1, to: 1, color: Color3.White(), rise: 0 };
  }

  ring(pos: Vector3, color: Color3, fromR: number, toR: number, dur: number): void {
    const fx = this.freeRing.pop() ?? this.make(false);
    this.start(fx, false, pos, color, fromR, toR, dur, 0);
  }

  column(pos: Vector3, color: Color3, radius: number, height: number, dur: number): void {
    const fx = this.freeCol.pop() ?? this.make(true);
    fx.mesh.scaling.set(radius, height, radius);
    this.start(fx, true, pos, color, radius, radius * 0.6, dur, 0);
    fx.mesh.position.y = pos.y + height / 2;
    fx.rise = height;
  }

  private start(fx: RingFx, col: boolean, pos: Vector3, color: Color3, from: number, to: number, dur: number, rise: number) {
    fx.t = 0;
    fx.dur = dur;
    fx.from = from;
    fx.to = to;
    fx.rise = rise;
    fx.color = color;
    fx.mat.emissiveColor = color;
    fx.mesh.position.copyFrom(pos);
    if (!col) fx.mesh.position.y += 0.08;
    fx.mesh.visibility = 1;
    fx.mesh.setEnabled(true);
    this.live.push({ fx, col });
  }

  private tick(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const { fx, col } = this.live[i];
      fx.t += dt;
      const p = Math.min(1, fx.t / fx.dur);
      const ease = 1 - (1 - p) * (1 - p);
      const k = fx.from + (fx.to - fx.from) * ease;
      if (col) {
        // Sütun: genişliği daralır, yukarı doğru solar
        fx.mesh.scaling.x = fx.mesh.scaling.z = k * (p < 0.15 ? p / 0.15 : 1);
        fx.mesh.visibility = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
      } else {
        fx.mesh.scaling.set(k * 2, 1, k * 2);
        fx.mesh.visibility = 1 - p * p;
      }
      if (p >= 1) {
        fx.mesh.setEnabled(false);
        (col ? this.freeCol : this.freeRing).push(fx);
        this.live.splice(i, 1);
      }
    }
  }
}
