import {
  Color3,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  SceneLoader,
  StandardMaterial,
  Vector3,
  VertexBuffer,
  VertexData,
} from "@babylonjs/core";
import { isHiddenSpot } from "@trwebko/shared";
import { CullManager } from "./cull";
import { labelRadius, registerModelLabel } from "./modelLabels";

const AI_DIR = "/models/ai/";

/** `manifest.json`'daki model adları → girdi. Dosya yoksa/okunamazsa boş (prosedürel yedek devreye girer). */
let manifestPromise: Promise<Record<string, { file: string }>> | null = null;
function getManifest(): Promise<Record<string, { file: string }>> {
  manifestPromise ??= (async () => {
    try {
      const res = await fetch(`${AI_DIR}manifest.json`);
      if (!res.ok) return {};
      const txt = (await res.text()).replace(/^﻿/, "");
      return JSON.parse(txt) as Record<string, { file: string }>;
    } catch {
      return {};
    }
  })();
  return manifestPromise;
}

/** Kaynak mesh(ler) + yerel sınırlar. Mesh'ler kendi dönüşümü pişirilmiş (kimlik) ve kapalıdır; yalnızca klonlanır. */
export interface Template {
  name: string;
  meshes: Mesh[];
  min: Vector3;
  max: Vector3;
  source: "ai" | "proc";
}

const templates = new Map<string, Promise<Template>>();

/** Model adı (örn. "bld_house") → şablon. AI GLB manifestte varsa yüklenir, yoksa prosedürel yedek. */
export function getTemplate(scene: Scene, name: string): Promise<Template> {
  let p = templates.get(name);
  if (!p) {
    p = (async () => {
      const ai = await loadAi(scene, name);
      return ai ?? buildProcedural(scene, name);
    })();
    templates.set(name, p);
  }
  return p;
}

/** Manifestteki AI modelini atlayıp her zaman prosedürel (düşük çokgen) şablonu döndürür; uzak LOD için. */
export function getProcTemplate(scene: Scene, name: string): Template {
  const key = `proc:${name}`;
  let cached = procCache.get(key);
  if (!cached) procCache.set(key, (cached = buildProcedural(scene, name)));
  return cached;
}
const procCache = new Map<string, Template>();

async function loadAi(scene: Scene, name: string): Promise<Template | null> {
  const manifest = await getManifest();
  const entry = manifest[name];
  if (!entry) return null;
  const file = entry.file.split("/").pop()!;
  try {
    const res = await SceneLoader.ImportMeshAsync("", AI_DIR, file, scene);
    const meshes = res.meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
    if (!meshes.length) {
      res.meshes.forEach((m) => m.dispose());
      return null;
    }
    for (const m of meshes) {
      m.setParent(null);
      m.bakeCurrentTransformIntoVertices();
      m.refreshBoundingInfo();
    }
    res.meshes.filter((m) => !meshes.includes(m as Mesh)).forEach((m) => m.dispose());
    for (const mat of res.meshes.map((m) => m.material)) {
      if (mat instanceof PBRMaterial) {
        // AI çıktısı dokularının alfa kanalı tam opak değil; cam gibi görünmesin
        mat.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
        mat.alpha = 1;
        mat.useAlphaFromAlbedoTexture = false;
        mat.backFaceCulling = false;
        if (name === "nat_tree_oak" && !mat.albedoTexture?.hasAlpha) mat.albedoColor = new Color3(0.82, 1, 0.7);
        mat.metallic = Math.min(mat.metallic ?? 0, 0.1);
        mat.roughness = Math.max(mat.roughness ?? 0.8, 0.8);
        mat.directIntensity = 1.15;
        mat.freeze();
      }
    }
    return finishTemplate(name, meshes, "ai");
  } catch {
    return null;
  }
}

export function finishTemplate(name: string, meshes: Mesh[], source: "ai" | "proc"): Template {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const m of meshes) {
    m.refreshBoundingInfo();
    const bb = m.getBoundingInfo().boundingBox;
    min.minimizeInPlace(bb.minimum);
    max.maximizeInPlace(bb.maximum);
    m.isPickable = false;
    m.setEnabled(false);
  }
  return { name, meshes, min, max, source };
}

// ---------------------------------------------------------------------------
// Prosedürel yedekler (model dosyası manifestte yoksa)
// ---------------------------------------------------------------------------
let procMat: StandardMaterial | null = null;
function proceduralMaterial(scene: Scene): StandardMaterial {
  if (!procMat) {
    procMat = new StandardMaterial("procWorldMat", scene);
    procMat.specularColor = new Color3(0.03, 0.03, 0.03);
    procMat.backFaceCulling = false;
  }
  return procMat;
}

function colored(m: Mesh, c: Color3): Mesh {
  const n = m.getTotalVertices();
  const col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, 1], i * 4);
  m.setVerticesData(VertexBuffer.ColorKind, col);
  return m;
}

export function mergeColored(scene: Scene, name: string, parts: Mesh[]): Mesh {
  const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, false)!;
  merged.name = name;
  merged.material = proceduralMaterial(scene);
  return merged;
}

function gableRoof(scene: Scene, w: number, d: number, h: number): Mesh {
  const hw = w / 2;
  const hd = d / 2;
  const positions = [
    -hw, 0, -hd, -hw, h, 0, hw, h, 0, hw, 0, -hd,
    hw, 0, hd, hw, h, 0, -hw, h, 0, -hw, 0, hd,
    -hw, 0, hd, -hw, h, 0, -hw, 0, -hd,
    hw, 0, -hd, hw, h, 0, hw, 0, hd,
  ];
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 11, 12, 13];
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh("gable", scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.applyToMesh(mesh);
  return mesh;
}

function procBuilding(scene: Scene, wall: Color3, roof: Color3): Mesh[] {
  const body = colored(MeshBuilder.CreateBox("b", { width: 1, height: 0.55, depth: 1 }, scene), wall);
  body.position.y = 0.275;
  const r = colored(gableRoof(scene, 1.08, 1.08, 0.42), roof);
  r.position.y = 0.55;
  const door = colored(MeshBuilder.CreateBox("d", { width: 0.16, height: 0.28, depth: 0.05 }, scene), new Color3(0.24, 0.14, 0.08));
  door.position.set(0, 0.14, 0.5);
  return [body, r, door];
}

function buildProcedural(scene: Scene, name: string): Template {
  const stone = new Color3(0.62, 0.55, 0.46);
  const purple = new Color3(0.42, 0.22, 0.58);
  const teal = new Color3(0.14, 0.52, 0.55);
  const gold = new Color3(0.86, 0.68, 0.25);
  const wood = new Color3(0.4, 0.26, 0.15);
  let parts: Mesh[];
  switch (name) {
    case "bld_tower": {
      const shaft = colored(MeshBuilder.CreateCylinder("s", { diameter: 0.8, height: 0.72, tessellation: 12 }, scene), stone);
      shaft.position.y = 0.36;
      const top = colored(MeshBuilder.CreateCylinder("t", { diameterTop: 0, diameterBottom: 1, height: 0.3, tessellation: 12 }, scene), teal);
      top.position.y = 0.87;
      parts = [shaft, top];
      break;
    }
    case "bld_gate": {
      const l = colored(MeshBuilder.CreateBox("l", { width: 0.2, height: 0.8, depth: 0.5 }, scene), stone);
      l.position.set(-0.4, 0.4, 0);
      const r = l.clone("r");
      r.position.x = 0.4;
      const top = colored(MeshBuilder.CreateBox("tp", { width: 1, height: 0.2, depth: 0.55 }, scene), purple);
      top.position.y = 0.9;
      parts = [l, r, top];
      break;
    }
    case "bld_temple":
      parts = procBuilding(scene, new Color3(0.82, 0.76, 0.66), purple);
      break;
    case "bld_inn":
      parts = procBuilding(scene, new Color3(0.78, 0.66, 0.5), teal);
      break;
    case "bld_blacksmith":
      parts = procBuilding(scene, new Color3(0.55, 0.5, 0.46), new Color3(0.3, 0.2, 0.2));
      break;
    case "bld_house":
      parts = procBuilding(scene, new Color3(0.8, 0.7, 0.55), new Color3(0.6, 0.25, 0.2));
      break;
    case "prop_fountain": {
      const basin = colored(MeshBuilder.CreateCylinder("f", { diameter: 1, height: 0.3, tessellation: 20 }, scene), stone);
      basin.position.y = 0.15;
      const col = colored(MeshBuilder.CreateCylinder("c", { diameter: 0.2, height: 0.8, tessellation: 10 }, scene), gold);
      col.position.y = 0.55;
      parts = [basin, col];
      break;
    }
    case "prop_stall": {
      const table = colored(MeshBuilder.CreateBox("t", { width: 1, height: 0.3, depth: 0.6 }, scene), wood);
      table.position.y = 0.15;
      const canopy = colored(MeshBuilder.CreateBox("c", { width: 1.1, height: 0.06, depth: 0.9 }, scene), purple);
      canopy.position.y = 0.95;
      const p1 = colored(MeshBuilder.CreateCylinder("p", { diameter: 0.05, height: 0.95, tessellation: 5 }, scene), wood);
      p1.position.set(-0.48, 0.47, 0.3);
      const p2 = p1.clone("p2");
      p2.position.x = 0.48;
      parts = [table, canopy, p1, p2];
      break;
    }
    case "prop_lantern": {
      const pole = colored(MeshBuilder.CreateCylinder("p", { diameter: 0.1, height: 0.85, tessellation: 6 }, scene), wood);
      pole.position.y = 0.42;
      const lamp = colored(MeshBuilder.CreateSphere("l", { diameter: 0.3, segments: 6 }, scene), new Color3(1, 0.78, 0.35));
      lamp.position.y = 0.9;
      parts = [pole, lamp];
      break;
    }
    case "prop_banner": {
      const pole = colored(MeshBuilder.CreateCylinder("p", { diameter: 0.04, height: 1, tessellation: 5 }, scene), wood);
      pole.position.y = 0.5;
      const cloth = colored(MeshBuilder.CreateBox("c", { width: 0.4, height: 0.55, depth: 0.02 }, scene), purple);
      cloth.position.set(0.22, 0.68, 0);
      parts = [pole, cloth];
      break;
    }
    case "prop_well": {
      const ring = colored(MeshBuilder.CreateCylinder("w", { diameter: 1, height: 0.5, tessellation: 12 }, scene), stone);
      ring.position.y = 0.25;
      parts = [ring];
      break;
    }
    case "nat_tree_oak": {
      const tr = colored(MeshBuilder.CreateCylinder("t", { diameterTop: 0.1, diameterBottom: 0.16, height: 0.5, tessellation: 6 }, scene), wood);
      tr.position.y = 0.25;
      const cr = colored(MeshBuilder.CreateSphere("c", { diameter: 0.9, segments: 5 }, scene), new Color3(0.28, 0.5, 0.24));
      cr.position.y = 0.72;
      parts = [tr, cr];
      break;
    }
    case "nat_tree_dead": {
      const bark = new Color3(0.32, 0.25, 0.2);
      const tr = colored(MeshBuilder.CreateCylinder("t", { diameterTop: 0.05, diameterBottom: 0.16, height: 0.85, tessellation: 5 }, scene), bark);
      tr.position.y = 0.42;
      const b1 = colored(MeshBuilder.CreateCylinder("b1", { diameterTop: 0.01, diameterBottom: 0.05, height: 0.45, tessellation: 4 }, scene), bark);
      b1.rotation.z = 0.9;
      b1.position.set(0.14, 0.62, 0);
      const b2 = colored(MeshBuilder.CreateCylinder("b2", { diameterTop: 0.01, diameterBottom: 0.05, height: 0.4, tessellation: 4 }, scene), bark);
      b2.rotation.z = -0.8;
      b2.position.set(-0.12, 0.7, 0.04);
      parts = [tr, b1, b2];
      break;
    }
    case "nat_tree_pine": {
      const tr = colored(MeshBuilder.CreateCylinder("t", { diameterTop: 0.08, diameterBottom: 0.14, height: 0.3, tessellation: 6 }, scene), wood);
      tr.position.y = 0.15;
      const c1 = colored(MeshBuilder.CreateCylinder("c1", { diameterTop: 0, diameterBottom: 0.7, height: 0.55, tessellation: 7 }, scene), new Color3(0.16, 0.38, 0.22));
      c1.position.y = 0.55;
      const c2 = colored(MeshBuilder.CreateCylinder("c2", { diameterTop: 0, diameterBottom: 0.5, height: 0.5, tessellation: 7 }, scene), new Color3(0.18, 0.42, 0.24));
      c2.position.y = 0.85;
      parts = [tr, c1, c2];
      break;
    }
    case "nat_rocks": {
      const r = colored(MeshBuilder.CreateIcoSphere("r", { radius: 0.5, subdivisions: 1, flat: true }, scene), new Color3(0.55, 0.53, 0.52));
      r.scaling.y = 0.75;
      r.bakeCurrentTransformIntoVertices();
      r.position.y = 0.3;
      parts = [r];
      break;
    }
    case "bush": {
      const b = colored(MeshBuilder.CreateIcoSphere("b", { radius: 0.5, subdivisions: 1, flat: true }, scene), new Color3(0.3, 0.5, 0.22));
      b.scaling.y = 0.7;
      b.bakeCurrentTransformIntoVertices();
      b.position.y = 0.3;
      parts = [b];
      break;
    }
    case "tuft": {
      parts = [grassTuft(scene)];
      break;
    }
    default:
      parts = procBuilding(scene, stone, purple);
  }
  parts.forEach((p) => p.bakeCurrentTransformIntoVertices());
  return finishTemplate(name, [mergeColored(scene, `proc_${name}`, parts)], "proc");
}

function grassTuft(scene: Scene): Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const blades = 5;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI;
    const dx = Math.cos(a) * 0.5;
    const dz = Math.sin(a) * 0.5;
    const b = positions.length / 3;
    positions.push(-dx, 0, -dz, dx, 0, dz, dx * 0.15, 1, dz * 0.15);
    colors.push(0.2, 0.34, 0.12, 1, 0.2, 0.34, 0.12, 1, 0.42, 0.6, 0.22, 1);
    indices.push(b, b + 1, b + 2);
  }
  const m = new Mesh("tuft", scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.colors = colors;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  for (let i = 0; i < normals.length; i += 3) {
    normals[i] = 0;
    normals[i + 1] = 1;
    normals[i + 2] = 0; // yukarı normal: yaprak ışığı zemin gibi alır
  }
  vd.normals = normals;
  vd.applyToMesh(m);
  return m;
}

// ---------------------------------------------------------------------------
// Instancing: hücre (cell) başına thin-instance mesh + mesafe kırpma
// ---------------------------------------------------------------------------
export interface Placement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  /** Hedef dünya boyutu (metre): modelin yerel kutusu bu boyuta ölçeklenir. */
  w: number;
  h: number;
  d: number;
}

export interface Tier {
  tpl: Template;
  minDist: number;
  maxDist: number;
}

/** Modelin yerel kutusu (tabanı y=0, xz merkezli) hedef w/h/d'ye ölçeklenir, döndürülür, taşınır. */
export function placementMatrix(tpl: Template, p: Placement): Matrix {
  const sx = p.w / Math.max(1e-4, tpl.max.x - tpl.min.x);
  const sy = p.h / Math.max(1e-4, tpl.max.y - tpl.min.y);
  const sz = p.d / Math.max(1e-4, tpl.max.z - tpl.min.z);
  const cx = (tpl.min.x + tpl.max.x) / 2;
  const cz = (tpl.min.z + tpl.max.z) / 2;
  return Matrix.Translation(-cx, -tpl.min.y, -cz)
    .multiply(Matrix.Scaling(sx, sy, sz))
    .multiply(Matrix.Compose(Vector3.One(), Quaternion.RotationAxis(Vector3.Up(), p.rotY), new Vector3(p.x, p.y, p.z)));
}

export interface BatchStats {
  meshes: number;
  instances: number;
}

/** Yerleşimleri `cell` metrelik hücrelere böler; her hücre/kademe için tek thin-instance mesh üretir. */
export function createBatches(
  scene: Scene,
  cull: CullManager,
  tag: string,
  tiers: Tier[],
  placements: Placement[],
  cell: number,
  stats?: BatchStats
): Mesh[] {
  placements = placements.filter((p) => !isHiddenSpot(p.x, p.z));
  const buckets = new Map<string, Placement[]>();
  for (const p of placements) {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = []));
    b.push(p);
  }
  const out: Mesh[] = [];
  const main = tiers[0]?.tpl;
  if (main) {
    const text = main.name === tag ? `${tag} [${main.source}]` : `${tag} · ${main.name} [${main.source}]`;
    for (const p of placements) registerModelLabel(text, p.x, p.y + p.h, p.z, labelRadius(p.w, p.d, p.h));
  }
  for (const [key, list] of buckets) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of list) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const radius = Math.hypot(maxX - minX, maxZ - minZ) / 2 + 10;
    tiers.forEach((tier, ti) => {
      for (const src of tier.tpl.meshes) {
        // Her hücre kendi geometrisine sahip olur: thin-instance dünya matrisi tamponları klonlar arasında
        // paylaşılan geometriye yazıldığında örnek sayısı büyük olan hücrelerde taşan okuma bozuk (sonsuz) köşe üretiyordu.
        const m = new Mesh(`wb_${tag}_${key}_${ti}`, scene);
        VertexData.ExtractFromMesh(src).applyToMesh(m);
        m.material = src.material;
        const buf = new Float32Array(list.length * 16);
        list.forEach((p, i) => placementMatrix(tier.tpl, p).copyToArray(buf, i * 16));
        m.thinInstanceSetBuffer("matrix", buf, 16, true);
        m.thinInstanceRefreshBoundingInfo(true);
        m.isPickable = false;
        m.doNotSyncBoundingInfo = true;
        cull.add(m, cx, cz, radius, tier.minDist, tier.maxDist);
        out.push(m);
        if (stats) {
          stats.meshes++;
          stats.instances += list.length;
        }
      }
    });
  }
  return out;
}
