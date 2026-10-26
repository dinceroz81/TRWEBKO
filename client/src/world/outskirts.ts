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
import { isHiddenSpot, LAYOUT, LAYOUT_DECOR, LAYOUT_LAKE, LAYOUT_ZONES, LayoutZone, getLayoutZone } from "@trwebko/shared";
import { CullManager } from "./cull";
import { axisRoadWeight, groundHeight, groundNormal } from "./heightFallback";
import { BatchStats, Placement, Template, getProcTemplate, getTemplate, mergeColored, placementMatrix } from "./models";
import { registerModelLabel } from "./modelLabels";
import { sn, singleTemplate } from "./quaternius";
import { Streamer, originMatrix } from "./streamer";
import { rng } from "./noise";
import { createTerrainMaterial } from "./terrain";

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

/** Bbox merkezli kutuya sığdırma yerleşimi (AI/prosedürel kademeler için). */
function heightPlacement(tpl: Template, p: { x: number; y: number; z: number; rotY: number }, h: number, wob: number): Placement {
  const aspectX = (tpl.max.x - tpl.min.x) / Math.max(1e-4, tpl.max.y - tpl.min.y);
  const aspectZ = (tpl.max.z - tpl.min.z) / Math.max(1e-4, tpl.max.y - tpl.min.y);
  return { x: p.x, y: p.y - 0.15, z: p.z, rotY: p.rotY, w: h * aspectX * wob, d: h * aspectZ * wob, h };
}

interface Inst {
  x: number;
  y: number;
  z: number;
  rotY: number;
  h: number;
  wob: number;
}

type Zid = keyof typeof LAYOUT_DECOR.treesPerHa;

/** Bölgeye göre ağaç türü ağırlıkları (Karanlık Orman'da ölü/çarpık, ovada yaprak döken, geçitte çam). */
const TREE_MIX: Record<Zid, Array<[string, number]>> = {
  karus_fields: [["common", 0.62], ["pine", 0.18], ["dead", 0.2]],
  elmorad_fields: [["common", 0.84], ["pine", 0.16]],
  mountain_pass: [["pine", 0.8], ["dead", 0.1], ["common", 0.1]],
  dark_forest: [["dead", 0.4], ["pine", 0.28], ["twisted", 0.12], ["common", 0.2]],
  borderlands: [["pine", 0.4], ["dead", 0.4], ["common", 0.2]],
};

interface Species {
  q: Array<Template | null>;
  /** AI orta kademe (yoksa prosedürel orta kademe) */
  mid: Template | null;
  far: Template;
  hMin: number;
  hMax: number;
}

const STREAM_TREE = [
  { id: "common", parts: ["CommonTree_1", "CommonTree_2", "CommonTree_3"], ai: "nat_tree_oak", far: "nat_tree_oak", h: [9, 14] },
  { id: "pine", parts: ["Pine_1", "Pine_2", "Pine_3"], ai: "nat_tree_pine", far: "nat_tree_pine", h: [11, 18] },
  { id: "dead", parts: ["DeadTree_1", "DeadTree_2", "DeadTree_3"], ai: null, far: "nat_tree_dead", h: [8, 13] },
  { id: "twisted", parts: ["TwistedTree_1", "TwistedTree_2"], ai: null, far: "nat_tree_dead", h: [10, 15] },
] as const;

export async function buildOutskirts(scene: Scene, cull: CullManager, stats: BatchStats, streamer: Streamer): Promise<void> {
  void cull;
  const sp = new Map<string, Species>();
  await Promise.all(
    STREAM_TREE.map(async (t) => {
      const q = await Promise.all(t.parts.map((n) => singleTemplate(scene, `q_${n}`, sn(n))));
      const mid = t.ai ? await getTemplate(scene, t.ai) : null;
      sp.set(t.id, { q, mid, far: getProcTemplate(scene, t.far), hMin: t.h[0], hMax: t.h[1] });
    })
  );
  const [rockQ, bushQ, grassQ, flowerQ, fernQ] = await Promise.all([
    Promise.all(["Rock_Medium_1", "Rock_Medium_2", "Rock_Medium_3"].map((n) => singleTemplate(scene, `q_${n}`, sn(n)))),
    Promise.all(["Bush_Common", "Bush_Common_Flowers"].map((n) => singleTemplate(scene, `q_${n}`, sn(n)))),
    Promise.all(["Grass_Common_Tall", "Grass_Wispy_Tall"].map((n) => singleTemplate(scene, `q_${n}`, sn(n)))),
    Promise.all(["Flower_3_Group", "Flower_4_Group"].map((n) => singleTemplate(scene, `q_${n}`, sn(n)))),
    singleTemplate(scene, "q_Fern_1", sn("Fern_1")),
  ]);
  const rocksFar = getProcTemplate(scene, "nat_rocks");
  const rocksAi = await getTemplate(scene, "nat_rocks");
  const bushProc = getProcTemplate(scene, "bush");
  const tuftProc = getProcTemplate(scene, "tuft");

  // örnek listeleri: tür -> varyant -> yerleşimler
  const trees = new Map<string, Inst[][]>();
  for (const [id, s] of sp) trees.set(id, s.q.map(() => []));
  const rockList: Inst[][] = rockQ.map(() => []);
  const bushList: Inst[][] = bushQ.map(() => []);
  const grassList: Inst[][] = grassQ.map(() => []);
  const flowerList: Inst[][] = flowerQ.map(() => []);
  const fernList: Inst[] = [];

  const r = rng(7);
  const pick = <T,>(a: T[]): number => Math.min(a.length - 1, Math.floor(r() * a.length));
  const zones = LAYOUT_ZONES.filter((z) => z.id in LAYOUT_DECOR.treesPerHa);
  zones.forEach((zone, zi) => {
    const id = zone.id as Zid;
    const mix = TREE_MIX[id];
    for (const s of sampleZone(zone, LAYOUT_DECOR.treesPerHa[id], 100 + zi, false)) {
      let u = r();
      let kind = mix[mix.length - 1][0];
      for (const [k, w] of mix) {
        if (u < w) { kind = k; break; }
        u -= w;
      }
      const spc = sp.get(kind)!;
      const v = pick(spc.q);
      trees.get(kind)![v].push({ x: s.x, y: s.y, z: s.z, rotY: r() * Math.PI * 2, h: spc.hMin + r() * (spc.hMax - spc.hMin), wob: 0.9 + r() * 0.25 });
    }
    // Kayalar (dik yamaçlara da konur)
    for (const s of sampleZone(zone, LAYOUT_DECOR.rocksPerHa[id], 200 + zi, true)) {
      const h = 1.6 + r() * 3.4 + (id === "borderlands" || id === "mountain_pass" ? r() * 2.4 : 0);
      rockList[pick(rockList)].push({ x: s.x, y: s.y, z: s.z, rotY: r() * Math.PI * 2, h, wob: 1 + r() * 0.5 });
    }
    // Çalılar
    for (const s of sampleZone(zone, id === "dark_forest" ? 55 : 30, 300 + zi, false)) {
      bushList[pick(bushList)].push({ x: s.x, y: s.y, z: s.z, rotY: r() * 6.28, h: 1.1 + r() * 1.3, wob: 1 });
    }
    // Çim tutamları
    for (const s of sampleZone(zone, id === "mountain_pass" ? 160 : 520, 400 + zi, false)) {
      grassList[pick(grassList)].push({ x: s.x, y: s.y, z: s.z, rotY: r() * 6.28, h: 0.55 + r() * 0.75, wob: 1 });
    }
    // Çiçekler (ovalar), eğrelti (orman)
    if (id === "elmorad_fields" || id === "karus_fields") {
      for (const s of sampleZone(zone, id === "elmorad_fields" ? 90 : 35, 500 + zi, false)) {
        flowerList[pick(flowerList)].push({ x: s.x, y: s.y, z: s.z, rotY: r() * 6.28, h: 0.6 + r() * 0.5, wob: 1 });
      }
    }
    if (id === "dark_forest" || id === "mountain_pass") {
      for (const s of sampleZone(zone, 70, 600 + zi, false)) {
        fernList.push({ x: s.x, y: s.y, z: s.z, rotY: r() * 6.28, h: 0.9 + r() * 0.7, wob: 1 });
      }
    }
  });

  /** Kökü yerde, doğal boyuta göre (h hedef yükseklik) ölçekli yerleşimler. */
  const rooted = (tpl: Template, list: Inst[]) =>
    list.map((i) => {
      const nat = Math.max(1e-3, tpl.max.y - tpl.min.y);
      const s = i.h / nat;
      return { x: i.x, z: i.z, m: originMatrix(i.x, i.y - 0.15, i.z, i.rotY, s) };
    });
  const fitted = (tpl: Template, list: Inst[]) =>
    list.map((i) => ({ x: i.x, z: i.z, m: placementMatrix(tpl, heightPlacement(tpl, i, i.h, i.wob)) }));
  const tally = (tier: { items: unknown[] }) => {
    stats.instances += tier.items.length;
    stats.meshes += 1;
  };
  const addTier = (tag: string, tpl: Template, allItems: Array<{ x: number; z: number; m: ReturnType<typeof originMatrix> }>, minDist: number, maxDist: number) => {
    const items = allItems.filter((it) => !isHiddenSpot(it.x, it.z));
    const tier = { tpl, minDist, maxDist, items };
    if (!/(_far|_mid)$|^rock_ai$/.test(tag)) {
      for (const it of items) registerModelLabel(`${tpl.name} [${tpl.source}]`, it.x, it.m.m[13] + 2, it.z, 35);
    }
    streamer.add(tag, tier);
    tally(tier);
  };

  for (const [id, lists] of trees) {
    const spc = sp.get(id)!;
    const dense = id === "dead" || id === "twisted" || id === "pine";
    const NEAR = dense ? 85 : 120;
    const MID = 230;
    const FAR = 560;
    const all = lists.flat();
    lists.forEach((list, v) => {
      const q = spc.q[v];
      if (q) addTier(`${id}${v}`, q, rooted(q, list), 0, NEAR);
      else if (spc.mid) addTier(`${id}${v}_ai`, spc.mid, fitted(spc.mid, list), 0, MID);
    });
    const anyQ = spc.q.some((q) => q);
    const midStart = anyQ ? NEAR : 0;
    // orta kademe: yoğun ormanda doğrudan prosedürel (üçgen bütçesi), seyrek ovada AI modeli
    if (spc.mid && anyQ && !dense) addTier(`${id}_mid`, spc.mid, fitted(spc.mid, all), midStart, MID);
    const farStart = spc.mid && anyQ && !dense ? MID : midStart;
    addTier(`${id}_far`, spc.far, fitted(spc.far, all), farStart, FAR);
  }

  rockQ.forEach((q, v) => {
    if (q) addTier(`rock${v}`, q, rooted(q, rockList[v]), 0, 170);
  });
  const rocksAll = rockList.flat();
  const rockMid = rockQ.some((q) => q) ? 170 : 0;
  addTier("rock_ai", rocksAi, fitted(rocksAi, rocksAll), rockMid, rockQ.some((q) => q) ? 260 : 150);
  addTier("rock_far", rocksFar, fitted(rocksFar, rocksAll), rockQ.some((q) => q) ? 260 : 150, 420);

  bushQ.forEach((q, v) => {
    if (q) addTier(`bush${v}`, q, rooted(q, bushList[v]), 0, 75);
  });
  addTier("bush_far", bushProc, fitted(bushProc, bushList.flat().map((b) => ({ ...b, h: b.h * 0.9, wob: 1.7 }))), bushQ.some((q) => q) ? 75 : 0, 140);

  grassQ.forEach((q, v) => {
    if (q) addTier(`grass${v}`, q, rooted(q, grassList[v]), 0, 50);
  });
  addTier("tuft_far", tuftProc, fitted(tuftProc, grassList.flat().map((g) => ({ ...g, h: g.h * 0.55, wob: 1.3 }))), grassQ.some((q) => q) ? 50 : 0, 90);
  flowerQ.forEach((q, v) => {
    if (q) addTier(`flower${v}`, q, rooted(q, flowerList[v]), 0, 60);
  });
  if (fernQ) addTier("fern", fernQ, rooted(fernQ, fernList.map((f) => ({ ...f, h: f.h }))), 0, 70);
  streamer.update(true);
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
  ring.material = createTerrainMaterial(scene); // arazi ile aynı kaya/kar PBR dokuları (dünya konumlu, üç düzlemli)
  ring.isPickable = false;
  ring.alwaysSelectAsActiveMesh = true;
  ring.freezeWorldMatrix();
}
