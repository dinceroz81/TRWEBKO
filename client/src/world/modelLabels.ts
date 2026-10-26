import { Matrix, Scene, Vector3 } from "@babylonjs/core";

/**
 * Geliştirici aracı: F3 ile dünyadaki bina/prop/doğa modellerinin üzerinde model adı etiketi gösterir
 * (hangisi kaldırılacak/değiştirilecek belli olsun). Yerleşim kodları `registerModelLabel` ile kayıt bırakır;
 * etiketler yalnızca kameraya yakın kayıtlar için ve en çok MAX_LABELS adet çizilir.
 */
interface Entry {
  text: string;
  x: number;
  y: number;
  z: number;
  /** Bu uzaklıktan (m) yakın kamerada görünür. */
  r: number;
}

const CELL = 40;
const MAX_LABELS = 70;
const grid = new Map<string, Entry[]>();
let maxR = 0;

const keyOf = (x: number, z: number): string => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

export function registerModelLabel(text: string, x: number, y: number, z: number, r: number): void {
  const key = keyOf(x, z);
  let cell = grid.get(key);
  if (!cell) grid.set(key, (cell = []));
  cell.push({ text, x, y, z, r });
  if (r > maxR) maxR = r;
}

/** Yerleşim boyutuna göre görünürlük yarıçapı: büyük binalar uzaktan, küçük proplar yakından etiketlenir. */
export function labelRadius(w: number, d: number, h: number): number {
  return Math.min(260, Math.max(40, Math.max(w, d, h) * 8));
}

export function installModelLabels(scene: Scene): void {
  const root = document.createElement("div");
  root.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9998;overflow:hidden;display:none";
  document.body.appendChild(root);
  const pool: HTMLDivElement[] = [];
  let on = false;
  const tmp = new Vector3();

  const label = (i: number): HTMLDivElement => {
    let el = pool[i];
    if (!el) {
      el = document.createElement("div");
      el.style.cssText =
        "position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;font:600 11px/1.2 monospace;" +
        "color:#fff;background:rgba(0,0,0,.72);border:1px solid #ffd54a;padding:1px 5px;border-radius:3px";
      root.appendChild(el);
      pool[i] = el;
    }
    return el;
  };

  window.addEventListener("keydown", (e) => {
    if (e.key !== "F3" || e.repeat) return;
    e.preventDefault();
    on = !on;
    root.style.display = on ? "block" : "none";
  });

  scene.onAfterRenderObservable.add(() => {
    if (!on) return;
    const cam = scene.activeCamera;
    if (!cam) return;
    const engine = scene.getEngine();
    const vp = cam.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    const transform = scene.getTransformMatrix();
    const cp = cam.globalPosition;

    const pick: Array<{ e: Entry; d2: number }> = [];
    const cx0 = Math.floor((cp.x - maxR) / CELL);
    const cx1 = Math.floor((cp.x + maxR) / CELL);
    const cz0 = Math.floor((cp.z - maxR) / CELL);
    const cz1 = Math.floor((cp.z + maxR) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const cell = grid.get(`${cx},${cz}`);
        if (!cell) continue;
        for (const e of cell) {
          const dx = e.x - cp.x;
          const dz = e.z - cp.z;
          const d2 = dx * dx + dz * dz;
          if (d2 <= e.r * e.r) pick.push({ e, d2 });
        }
      }
    }
    pick.sort((a, b) => a.d2 - b.d2);

    let n = 0;
    for (const { e } of pick) {
      if (n >= MAX_LABELS) break;
      Vector3.ProjectToRef(tmp.set(e.x, e.y, e.z), Matrix.IdentityReadOnly, transform, vp, tmp);
      if (tmp.z < 0 || tmp.z > 1) continue;
      const el = label(n++);
      if (el.textContent !== e.text) el.textContent = e.text;
      el.style.display = "block";
      el.style.transform = `translate(${Math.round(tmp.x)}px,${Math.round(tmp.y)}px) translate(-50%,-100%)`;
    }
    for (let i = n; i < pool.length; i++) pool[i].style.display = "none";
  });
}
