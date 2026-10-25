import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  VertexBuffer,
} from "@babylonjs/core";
import { LAYOUT, LAYOUT_DECOR, LAYOUT_LAKE, LAYOUT_ZONES, LayoutZone, getLayoutZone } from "@trwebko/shared";
import { CullManager } from "./cull";
import { axisRoadWeight, groundHeight, groundNormal } from "./heightFallback";
import { BatchStats, Placement, Template, createBatches, getProcTemplate, getTemplate, mergeColored } from "./models";
import { rng } from "./noise";

type DecorZoneId = keyof typeof LAYOUT_DECOR.treesPerHa;

function validSpot(x: number, z: number, rockOk: boolean): boolean {
  const cheb = Math.max(Math.abs(x), Math.abs(z));
  if (cheb < LAYOUT.CITY_HALF + 14) return false;
  if (cheb > LAYOUT.PLAYABLE_HALF + 30) return false;
  if (axisRoadWeight(x, z, LAYOUT.ROAD_WIDTH / 2 + 3) > 0.02) return false;
  if (Math.hypot(x - LAYOUT_LAKE.x, z - LAYOUT_LAKE.z) < LAYOUT_LAKE.r + 6) return false;
  const h = groundHeight(x, z);
  if (!rockOk && h > 42) return false;
  return true;
}

interface Spot {
  x: number;
  z: number;
  y: number;
  zone: LayoutZone;
}

/** Bölge başına ha yoğunluğuna göre aday noktalar. */
function sampleZone(zone: LayoutZone, perHa: number, seed: number, rockOk: boolean): Spot[] {
  const r = rng(seed);
  const w = zone.rect.maxX - zone.rect.minX;
  const d = zone.rect.maxZ - zone.rect.minZ;
  const attempts = Math.round((perHa * (w * d)) / 10000);
  const out: Spot[] = [];
  for (let i = 0; i < attempts; i++) {
    const x = zone.rect.minX + r() * w;
    const z = zone.rect.minZ + r() * d;
    if (getLayoutZone(x, z).id !== zone.id) continue;
    if (!validSpot(x, z, rockOk)) continue;
    if (!rockOk && groundNormal(x, z)[1] < 0.84) continue;
    out.push({ x, z, y: groundHeight(x, z), zone });
  }
  return out;
}

function heightPlacement(tpl: Template, p: { x: number; y: number; z: number; rotY: number }, h: number, wob: number): Placement {
  const aspectX = (tpl.max.x - tpl.min.x) / Math.max(1e-4, tpl.max.y - tpl.min.y);
  const aspectZ = (tpl.max.z - tpl.min.z) / Math.max(1e-4, tpl.max.y - tpl.min.y);
  return { x: p.x, y: p.y - 0.15, z: p.z, rotY: p.rotY, w: h * aspectX * wob, d: h * aspectZ * wob, h };
}

export async function buildOutskirts(scene: Scene, cull: CullManager, stats: BatchStats): Promise<void> {
  const [oak, pine, rocks] = await Promise.all([
    getTemplate(scene, "nat_tree_oak"),
    getTemplate(scene, "nat_tree_pine"),
    getTemplate(scene, "nat_rocks"),
  ]);
  const oakFar = getProcTemplate(scene, "nat_tree_oak");
  const pineFar = getProcTemplate(scene, "nat_tree_pine");
  const rocksFar = getProcTemplate(scene, "nat_rocks");
  const bushTpl = getProcTemplate(scene, "bush");
  const tuftTpl = getProcTemplate(scene, "tuft");

  const rockList: Placement[] = [];
  const bushList: Placement[] = [];
  const tuftList: Placement[] = [];
  const oakP: Placement[] = [];
  const pineP: Placement[] = [];

  const r = rng(7);
  const zones = LAYOUT_ZONES.filter((z) => z.id in LAYOUT_DECOR.treesPerHa);
  zones.forEach((zone, zi) => {
    const id = zone.id as DecorZoneId;
    const pineShare = id === "dark_forest" ? 0.7 : id === "mountain_pass" ? 0.9 : id === "borderlands" ? 0.55 : id === "karus_fields" ? 0.25 : 0.1;
    // Ağaçlar
    for (const s of sampleZone(zone, LAYOUT_DECOR.treesPerHa[id], 100 + zi, false)) {
      const isPine = r() < pineShare;
      const h = isPine ? 11 + r() * 7 : 8.5 + r() * 5.5;
      const base = { x: s.x, y: s.y, z: s.z, rotY: r() * Math.PI * 2 };
      const wob = 0.9 + r() * 0.25;
      (isPine ? pineP : oakP).push(heightPlacement(isPine ? pine : oak, base, h, wob));
    }
    // Kayalar (dik yamaçlara da konur)
    for (const s of sampleZone(zone, LAYOUT_DECOR.rocksPerHa[id], 200 + zi, true)) {
      const h = 1.6 + r() * 3.4 + (id === "borderlands" || id === "mountain_pass" ? r() * 2 : 0);
      rockList.push(heightPlacement(rocks, { x: s.x, y: s.y, z: s.z, rotY: r() * Math.PI * 2 }, h, 1 + r() * 0.5));
    }
    // Çalılar ve çim tutamları (yalnız yakın mesafede çizilir)
    for (const s of sampleZone(zone, id === "dark_forest" ? 55 : 30, 300 + zi, false)) {
      const hh = 0.9 + r() * 1.2;
      bushList.push({ x: s.x, y: s.y - 0.1, z: s.z, rotY: r() * 6.28, w: hh * 1.8, d: hh * 1.8, h: hh });
    }
    for (const s of sampleZone(zone, id === "mountain_pass" ? 160 : 520, 400 + zi, false)) {
      const hh = 0.35 + r() * 0.4;
      tuftList.push({ x: s.x, y: s.y - 0.02, z: s.z, rotY: r() * 6.28, w: hh * 1.1, d: hh * 1.1, h: hh });
    }
  });

  const NEAR = 190;
  const FAR = 560;
  createBatches(scene, cull, "oak", [{ tpl: oak, minDist: 0, maxDist: NEAR }, { tpl: oakFar, minDist: NEAR, maxDist: FAR }], oakP, 100, stats);
  createBatches(scene, cull, "pine", [{ tpl: pine, minDist: 0, maxDist: NEAR }, { tpl: pineFar, minDist: NEAR, maxDist: FAR }], pineP, 100, stats);
  createBatches(scene, cull, "rock", [{ tpl: rocks, minDist: 0, maxDist: 150 }, { tpl: rocksFar, minDist: 150, maxDist: 420 }], rockList, 100, stats);
  createBatches(scene, cull, "bush", [{ tpl: bushTpl, minDist: 0, maxDist: 130 }], bushList, 100, stats);
  createBatches(scene, cull, "tuft", [{ tpl: tuftTpl, minDist: 0, maxDist: 80 }], tuftList, 80, stats);
}

// ---------------------------------------------------------------------------
// Göl
// ---------------------------------------------------------------------------
export function buildLake(scene: Scene): void {
  const water = MeshBuilder.CreateDisc("lake_water", { radius: LAYOUT_LAKE.r + 22, tessellation: 64 }, scene);
  water.rotation.x = Math.PI / 2;
  water.position.set(LAYOUT_LAKE.x, -1.5, LAYOUT_LAKE.z);
  water.isPickable = false;
  const mat = new StandardMaterial("lakeMat", scene);
  mat.emissiveColor = new Color3(0.03, 0.16, 0.2);
  mat.specularColor = new Color3(0.9, 0.95, 1);
  mat.specularPower = 90;
  mat.alpha = 0.82;
  mat.backFaceCulling = false;

  // Yumuşak dalga dokusu (dikişsiz sinüs); bump yerine diffuse ile kaydırılır, uzaktan aliasing yapmaz
  const size = 256;
  const waves = new DynamicTexture("lakeWaves", size, scene, true);
  const ctx = waves.getContext() as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = 0.5 + 0.22 * Math.sin((x / size) * Math.PI * 8) * Math.cos((y / size) * Math.PI * 6) + 0.18 * Math.sin(((x + y) / size) * Math.PI * 12);
      const i = (y * size + x) * 4;
      img.data[i] = Math.round(70 + v * 70);
      img.data[i + 1] = Math.round(150 + v * 70);
      img.data[i + 2] = Math.round(185 + v * 60);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  waves.update();
  waves.wrapU = Texture.WRAP_ADDRESSMODE;
  waves.wrapV = Texture.WRAP_ADDRESSMODE;
  waves.uScale = waves.vScale = 14;
  waves.anisotropicFilteringLevel = 8;
  mat.diffuseTexture = waves;
  mat.diffuseColor = new Color3(0.8, 0.95, 1);
  scene.onBeforeRenderObservable.add(() => {
    const t = performance.now() / 1000;
    waves.uOffset = t * 0.012;
    waves.vOffset = Math.sin(t * 0.3) * 0.02;
  });
  water.material = mat;
}

// ---------------------------------------------------------------------------
// Çevre dağ halkası: düşük çokgen, düz gölgeli kaya siluetleri (sis ile birlikte)
// ---------------------------------------------------------------------------
export function buildMountainRing(scene: Scene): void {
  const r = rng(99);
  const peaks: Mesh[] = [];
  const count = 70;
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2 + (r() - 0.5) * 0.06;
    const dist = 640 + r() * 200;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const h = 90 + r() * 150;
    const base = 60 + r() * 70;
    const cone = MeshBuilder.CreateCylinder("peak", { diameterTop: base * 0.04, diameterBottom: base * 2, height: h, tessellation: 9, subdivisions: 4 }, scene);
    const pos = cone.getVerticesData(VertexBuffer.PositionKind)!;
    const col = new Float32Array((pos.length / 3) * 4);
    for (let i = 0; i < pos.length; i += 3) {
      const t = (pos[i + 1] + h / 2) / h; // 0 taban, 1 tepe
      const jitter = 0.78 + r() * 0.45;
      pos[i] *= jitter;
      pos[i + 2] *= jitter;
      pos[i + 1] += (r() - 0.5) * h * 0.07;
      const snow = Math.min(1, Math.max(0, (t - 0.6) * 4));
      const rock = 0.5 + r() * 0.12;
      const c = i / 3;
      col[c * 4] = rock * (1 - snow) + 0.94 * snow;
      col[c * 4 + 1] = rock * 0.95 * (1 - snow) + 0.96 * snow;
      col[c * 4 + 2] = rock * 0.98 * (1 - snow) + 1.0 * snow;
      col[c * 4 + 3] = 1;
    }
    cone.setVerticesData(VertexBuffer.PositionKind, pos);
    cone.setVerticesData(VertexBuffer.ColorKind, col);
    cone.position.set(x, groundHeight(x, z) + h / 2 - 25, z);
    cone.rotation.y = r() * 6.28;
    cone.bakeCurrentTransformIntoVertices();
    peaks.push(cone);
  }
  const ring = mergeColored(scene, "mountain_ring", peaks);
  ring.convertToFlatShadedMesh();
  ring.isPickable = false;
  ring.alwaysSelectAsActiveMesh = true;
  ring.freezeWorldMatrix();
}
