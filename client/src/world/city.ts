import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  VertexData,
} from "@babylonjs/core";
import {
  LAYOUT,
  LAYOUT_ARENA,
  LAYOUT_BUILDINGS,
  LAYOUT_GATES,
  LAYOUT_TOWERS,
  LAYOUT_WALLS,
  LayoutBuilding,
  Rect,
} from "@trwebko/shared";
import { CullManager } from "./cull";
import { groundHeight } from "./heightFallback";
import { BatchStats, Placement, Template, createBatches, getTemplate, mergeColored } from "./models";

/** Modelin dünyadaki hedef yüksekliği (m). Ayak izi (w,d) worldLayout verisinden gelir. */
const MODEL_HEIGHT: Record<string, number> = {
  bld_house: 11,
  bld_inn: 15,
  bld_blacksmith: 11,
  bld_temple: 24,
  bld_tower: 24,
  bld_gate: 19,
  prop_stall: 4.6,
  prop_fountain: 6,
  prop_lantern: 4.6,
  prop_banner: 6.5,
  prop_well: 3.2,
};

function brickTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture("cityBrickTex", size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#b99d76";
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      const w = 64;
      const shade = 0.86 + (((r * 7 + c * 13) % 5) / 5) * 0.22;
      ctx.fillStyle = `rgb(${Math.round(190 * shade)},${Math.round(160 * shade)},${Math.round(120 * shade)})`;
      ctx.fillRect(c * w + off + 1.5, r * rh + 1.5, w - 3, rh - 3);
    }
  }
  tex.update();
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

interface GeomBuf {
  p: number[];
  n: number[];
  uv: number[];
  i: number[];
}

/** Eksene hizalı kutuyu ekler; uv dünya metresi / tile (tek dokulu tiling). */
function addBox(g: GeomBuf, minX: number, maxX: number, y0: number, y1: number, minZ: number, maxZ: number, tile = 8): void {
  const faces: Array<{ n: [number, number, number]; v: number[][]; uv: (p: number[]) => [number, number] }> = [
    { n: [0, 0, 1], v: [[minX, y0, maxZ], [maxX, y0, maxZ], [maxX, y1, maxZ], [minX, y1, maxZ]], uv: (p) => [p[0] / tile, p[1] / tile] },
    { n: [0, 0, -1], v: [[maxX, y0, minZ], [minX, y0, minZ], [minX, y1, minZ], [maxX, y1, minZ]], uv: (p) => [p[0] / tile, p[1] / tile] },
    { n: [1, 0, 0], v: [[maxX, y0, maxZ], [maxX, y0, minZ], [maxX, y1, minZ], [maxX, y1, maxZ]], uv: (p) => [p[2] / tile, p[1] / tile] },
    { n: [-1, 0, 0], v: [[minX, y0, minZ], [minX, y0, maxZ], [minX, y1, maxZ], [minX, y1, minZ]], uv: (p) => [p[2] / tile, p[1] / tile] },
    { n: [0, 1, 0], v: [[minX, y1, maxZ], [maxX, y1, maxZ], [maxX, y1, minZ], [minX, y1, minZ]], uv: (p) => [p[0] / tile, p[2] / tile] },
  ];
  for (const f of faces) {
    const base = g.p.length / 3;
    for (const v of f.v) {
      g.p.push(v[0], v[1], v[2]);
      g.n.push(...f.n);
      g.uv.push(...f.uv(v));
    }
    g.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

function geomToMesh(scene: Scene, name: string, g: GeomBuf, mat: StandardMaterial): Mesh {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.p;
  vd.normals = g.n;
  vd.uvs = g.uv;
  vd.indices = g.i;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

/** LAYOUT_WALLS dikdörtgenleri: tuğla doku + mazgal (merlon) + mor sırlı üst kuşak. */
function buildWalls(scene: Scene): void {
  const H = LAYOUT.WALL_HEIGHT;
  const wallG: GeomBuf = { p: [], n: [], uv: [], i: [] };
  const merlonG: GeomBuf = { p: [], n: [], uv: [], i: [] };
  for (const r of LAYOUT_WALLS) {
    addBox(wallG, r.minX, r.maxX, 0, H, r.minZ, r.maxZ);
    const alongX = r.maxX - r.minX > r.maxZ - r.minZ;
    const len = alongX ? r.maxX - r.minX : r.maxZ - r.minZ;
    const count = Math.floor(len / 3.6);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) * (len / count);
      for (const side of [-1, 1]) {
        if (alongX) {
          const cx = r.minX + t;
          const cz = (r.minZ + r.maxZ) / 2 + side * (LAYOUT.WALL_THICK / 2 - 0.7);
          addBox(merlonG, cx - 0.9, cx + 0.9, H, H + 1.7, cz - 0.7, cz + 0.7, 4);
        } else {
          const cz = r.minZ + t;
          const cx = (r.minX + r.maxX) / 2 + side * (LAYOUT.WALL_THICK / 2 - 0.7);
          addBox(merlonG, cx - 0.7, cx + 0.7, H, H + 1.7, cz - 0.9, cz + 0.9, 4);
        }
      }
    }
  }
  const mat = new StandardMaterial("cityWallMat", scene);
  mat.diffuseTexture = brickTexture(scene);
  mat.specularColor = new Color3(0.03, 0.03, 0.03);
  geomToMesh(scene, "city_walls", wallG, mat);
  geomToMesh(scene, "city_merlons", merlonG, mat);

  // mor/turkuaz sırlı üst kuşak (sanat yönü): ince bant
  const parts: Mesh[] = [];
  const bandColor = new Color3(0.4, 0.22, 0.58);
  for (const r of LAYOUT_WALLS) {
    const b = MeshBuilder.CreateBox("band", { width: r.maxX - r.minX + 0.4, height: 0.7, depth: r.maxZ - r.minZ + 0.4 }, scene);
    b.position.set((r.minX + r.maxX) / 2, H - 0.35, (r.minZ + r.maxZ) / 2);
    b.bakeCurrentTransformIntoVertices();
    const n = b.getTotalVertices();
    const col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) col.set([bandColor.r, bandColor.g, bandColor.b, 1], i * 4);
    b.setVerticesData("color", col);
    parts.push(b);
  }
  const band = mergeColored(scene, "city_wall_band", parts);
  band.isPickable = false;
  band.freezeWorldMatrix();
}

function quarterSwap(b: LayoutBuilding): { w: number; d: number } {
  const q = Math.round(b.rotY / (Math.PI / 2));
  return Math.abs(q) % 2 === 1 ? { w: b.d, d: b.w } : { w: b.w, d: b.d };
}

async function tryTemplate(scene: Scene, name: string): Promise<Template> {
  return getTemplate(scene, name);
}

/** Düello arenası: kum zemin + sütunlu alçak taş halka (4 girişli). Prosedürel. */
function buildArena(scene: Scene): void {
  const a = LAYOUT_ARENA;
  const floor = MeshBuilder.CreateDisc("arena_floor", { radius: a.r - 1, tessellation: 64 }, scene);
  floor.rotation.x = Math.PI / 2;
  floor.position.set(a.x, 0.06, a.z);
  const mat = new StandardMaterial("arenaFloorMat", scene);
  const t = new Texture("/assets/tex_dirt.png", scene);
  t.uScale = 6;
  t.vScale = 6;
  mat.diffuseTexture = t;
  mat.diffuseColor = new Color3(1.05, 0.95, 0.8);
  mat.specularColor = new Color3(0, 0, 0);
  floor.material = mat;
  floor.isPickable = false;
  floor.freezeWorldMatrix();

  const stone = new Color3(0.72, 0.64, 0.52);
  const gold = new Color3(0.9, 0.72, 0.28);
  const parts: Mesh[] = [];
  const paint = (m: Mesh, c: Color3) => {
    const n = m.getTotalVertices();
    const col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, 1], i * 4);
    m.setVerticesData("color", col);
    m.bakeCurrentTransformIntoVertices();
    parts.push(m);
  };
  const seg = 40;
  for (let k = 0; k < seg; k++) {
    const ang = (k / seg) * Math.PI * 2;
    // 4 giriş: eksen yönlerinde boşluk
    const nearAxis = Math.abs(Math.sin(ang * 2)) < 0.14;
    if (nearAxis) continue;
    const w = MeshBuilder.CreateBox("w", { width: (2 * Math.PI * a.r) / seg + 0.3, height: 3.2, depth: 2.2 }, scene);
    w.position.set(a.x + Math.cos(ang) * a.r, 1.6, a.z + Math.sin(ang) * a.r);
    w.rotation.y = -ang + Math.PI / 2;
    paint(w, stone);
  }
  for (let k = 0; k < 16; k++) {
    const ang = ((k + 0.5) / 16) * Math.PI * 2;
    if (Math.abs(Math.sin(ang * 2)) < 0.3) continue;
    const p = MeshBuilder.CreateCylinder("p", { diameter: 2.4, height: 7, tessellation: 10 }, scene);
    p.position.set(a.x + Math.cos(ang) * a.r, 3.5, a.z + Math.sin(ang) * a.r);
    paint(p, stone);
    const cap = MeshBuilder.CreateSphere("cap", { diameter: 2.8, segments: 6 }, scene);
    cap.position.set(a.x + Math.cos(ang) * a.r, 7.4, a.z + Math.sin(ang) * a.r);
    paint(cap, gold);
  }
  const ring = mergeColored(scene, "arena_ring", parts);
  ring.isPickable = false;
  ring.freezeWorldMatrix();
}

interface RoadSpot {
  x: number;
  z: number;
}

/** Yol boyu fener ve bayrak konumları (iç şehirde 30 m, dışarıda 60 m aralık). */
function roadProps(): { lanterns: RoadSpot[]; banners: Array<RoadSpot & { rot: number }> } {
  const lanterns: RoadSpot[] = [];
  const banners: Array<RoadSpot & { rot: number }> = [];
  const off = LAYOUT.ROAD_WIDTH / 2 + 1.6;
  const C = LAYOUT.CITY_HALF;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const px = -dz;
    const pz = dx; // yola dik
    const rot = Math.atan2(px, pz);
    for (let t = 60; t <= C - 8; t += 30) {
      for (const s of [-1, 1]) lanterns.push({ x: dx * t + px * off * s, z: dz * t + pz * off * s });
    }
    for (let t = C + 30; t <= LAYOUT.PLAYABLE_HALF - 20; t += 60) {
      for (const s of [-1, 1]) lanterns.push({ x: dx * t + px * off * s, z: dz * t + pz * off * s });
    }
    for (let t = 75; t <= C - 20; t += 30) {
      for (const s of [-1, 1]) banners.push({ x: dx * t + px * (off + 2.4) * s, z: dz * t + pz * (off + 2.4) * s, rot });
    }
  }
  // çember yol
  const R = LAYOUT.RING_ROAD_RADIUS + LAYOUT.RING_ROAD_WIDTH / 2 + 1.6;
  const n = Math.round((2 * Math.PI * R) / 30);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    const x = Math.cos(a) * R;
    const z = Math.sin(a) * R;
    if (Math.abs(x) < 14 || Math.abs(z) < 14) continue; // eksen yolları kesişimi
    lanterns.push({ x, z });
  }
  // meydan çevresi bayrakları
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    banners.push({ x: Math.cos(a) * 41, z: Math.sin(a) * 41, rot: -a + Math.PI / 2 });
  }
  return { lanterns, banners };
}

export async function buildCity(scene: Scene, cull: CullManager, stats: BatchStats): Promise<void> {
  buildWalls(scene);
  buildArena(scene);

  const byModel = new Map<string, Placement[]>();
  const add = (model: string, p: Placement) => {
    let l = byModel.get(model);
    if (!l) byModel.set(model, (l = []));
    l.push(p);
  };

  // Binalar (ayak izine göre ölçek, model rotY)
  for (const b of LAYOUT_BUILDINGS) {
    if (!b.model || b.kind === "ARENA") continue;
    const fp = quarterSwap(b);
    const h = MODEL_HEIGHT[b.model] ?? 10;
    add(b.model, {
      x: b.x, y: groundHeight(b.x, b.z), z: b.z, rotY: b.rotY,
      w: b.kind === "FOUNTAIN" ? 12 : fp.w * 0.96,
      d: b.kind === "FOUNTAIN" ? 12 : fp.d * 0.96,
      h: b.kind === "TEMPLE" ? h * 1.0 : h,
    });
  }
  // Kuleler
  for (const t of LAYOUT_TOWERS) {
    add("bld_tower", { x: t.x, y: 0, z: t.z, rotY: Math.atan2(t.x, t.z), w: t.r * 2.3, d: t.r * 2.3, h: t.r > 8 ? 27 : 22 });
  }
  // Kapılar (model-yerel x ekseni = açıklık)
  for (const g of LAYOUT_GATES) {
    add("bld_gate", { x: g.x, y: 0, z: g.z, rotY: g.rotY, w: LAYOUT.GATE_HALF * 2 + 10, d: LAYOUT.WALL_THICK + 4, h: MODEL_HEIGHT.bld_gate });
  }
  // Kuyular (meydan çevresi)
  for (const [x, z] of [[40, 40], [-40, 40]]) add("prop_well", { x, y: 0, z, rotY: 0, w: 5, d: 5, h: MODEL_HEIGHT.prop_well });
  // Fener ve bayraklar
  const rp = roadProps();
  for (const l of rp.lanterns) add("prop_lantern", { x: l.x, y: groundHeight(l.x, l.z), z: l.z, rotY: 0, w: 1.9, d: 1.9, h: MODEL_HEIGHT.prop_lantern });
  for (const b of rp.banners) add("prop_banner", { x: b.x, y: groundHeight(b.x, b.z), z: b.z, rotY: b.rot, w: 3.4, d: 1.2, h: MODEL_HEIGHT.prop_banner });
  // Kapı yanı bayrakları
  for (const g of LAYOUT_GATES) {
    const tx = Math.cos(g.rotY);
    const tz = -Math.sin(g.rotY);
    for (const s of [-1, 1]) {
      add("prop_banner", { x: g.x + tx * 21 * s + Math.sin(g.rotY) * -4, z: g.z + tz * 21 * s + Math.cos(g.rotY) * -4, y: 0, rotY: g.rotY, w: 3.8, d: 1.3, h: 8 });
    }
  }

  await Promise.all(
    [...byModel.entries()].map(async ([model, list]) => {
      const tpl = await tryTemplate(scene, model);
      createBatches(scene, cull, model, [{ tpl, minDist: 0, maxDist: model.startsWith("prop_l") || model === "prop_banner" ? 300 : 900 }], list, 140, stats);
    })
  );
}
