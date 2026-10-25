import {
  BaseTexture,
  Engine,
  Material,
  MaterialDefines,
  MaterialPluginBase,
  Mesh,
  Scene,
  StandardMaterial,
  SubMesh,
  Texture,
  UniformBuffer,
  VertexData,
  Color3,
} from "@babylonjs/core";
import { LAYOUT } from "@trwebko/shared";
import { groundHeight, groundNormal } from "./heightFallback";

/** Arazi 1800 m (±900): oynanabilir ±560 + dağ halkası. Chunk başına 3 LOD; ortada sürekli zemin. */
export const TERRAIN_HALF = 900;
const CHUNK = 150;
const LODS = [
  { seg: 40, dist: 0 },
  { seg: 20, dist: 380 },
  { seg: 10, dist: 850 },
] as const;
const SKIRT = 7;

// ---------------------------------------------------------------------------
// Splat malzemesi: StandardMaterial'e fragment eklentisi (sis, ışık, gölge alma korunur).
// Ağırlıklar dünya konumundan türetilir (meydan/çember yol taş, eksen yolları toprak, çevre çim, eğim/yükseklik kaya).
// ---------------------------------------------------------------------------
const f = (n: number) => n.toFixed(2);

const SPLAT_GLSL = /* glsl */ `
uniform sampler2D tsPath;
uniform sampler2D tsDirt;
uniform sampler2D tsGrass;
uniform sampler2D tsRock;
float tsHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tsNoise(vec2 p){
  vec2 i = floor(p); vec2 fr = fract(p); fr = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(tsHash(i), tsHash(i + vec2(1.0, 0.0)), fr.x), mix(tsHash(i + vec2(0.0, 1.0)), tsHash(i + vec2(1.0, 1.0)), fr.x), fr.y);
}
vec3 tsLayer(sampler2D t, vec2 p, float s1, float s2){
  vec3 a = texture2D(t, p / s1).rgb;
  vec3 b = texture2D(t, vec2(p.y, -p.x) / s2 + 0.37).rgb;
  float w = 0.3 + 0.45 * tsNoise(p * 0.021);
  return mix(a, b, w);
}
vec3 tsColor(vec3 wp, vec3 n){
  vec2 p = wp.xz;
  float along = max(abs(p.x), abs(p.y));
  float across = min(abs(p.x), abs(p.y));
  float r = length(p);
  float inCity = 1.0 - smoothstep(${f(LAYOUT.CITY_HALF - 6)}, ${f(LAYOUT.CITY_HALF + 14)}, along);
  float edge = (tsNoise(p * 0.3) - 0.5) * 2.2;
  float road = (1.0 - smoothstep(${f(LAYOUT.ROAD_WIDTH / 2 - 1.5)}, ${f(LAYOUT.ROAD_WIDTH / 2 + 1.0)}, across + edge * (1.0 - inCity)))
             * (1.0 - smoothstep(${f(LAYOUT.PLAYABLE_HALF - 60)}, ${f(LAYOUT.PLAYABLE_HALF - 5)}, along));
  float ring = 1.0 - smoothstep(${f(LAYOUT.RING_ROAD_WIDTH / 2 - 0.8)}, ${f(LAYOUT.RING_ROAD_WIDTH / 2 + 0.8)}, abs(r - ${f(LAYOUT.RING_ROAD_RADIUS)}));
  float plaza = 1.0 - smoothstep(${f(LAYOUT.PLAZA_RADIUS - 1.5)}, ${f(LAYOUT.PLAZA_RADIUS + 0.5)}, r);
  float stoneW = max(max(ring, plaza), road * inCity) * inCity;
  float slope = 1.0 - n.y;
  float rockW = clamp(smoothstep(0.2, 0.5, slope) + smoothstep(48.0, 110.0, wp.y), 0.0, 1.0);

  // bölge tonu: doğu kuru/turuncu, batı yeşil, güney orman koyu, kuzey gri-yeşil
  vec3 tint = vec3(1.0);
  tint = mix(tint, vec3(1.08, 0.92, 0.66), smoothstep(40.0, 260.0, p.x) * (1.0 - smoothstep(180.0, 420.0, abs(p.y))));
  tint = mix(tint, vec3(0.84, 1.04, 0.8), smoothstep(40.0, 260.0, -p.x) * (1.0 - smoothstep(180.0, 420.0, abs(p.y))));
  tint = mix(tint, vec3(0.58, 0.76, 0.62), smoothstep(60.0, 260.0, -p.y) * (1.0 - smoothstep(120.0, 300.0, abs(p.x))));
  tint = mix(tint, vec3(0.82, 0.88, 0.86), smoothstep(60.0, 260.0, p.y) * (1.0 - smoothstep(120.0, 300.0, abs(p.x))));
  tint *= 0.9 + 0.2 * tsNoise(p * 0.045);

  vec3 grass = tsLayer(tsGrass, p, 6.0, 19.0) * tint;
  vec3 dirt = tsLayer(tsDirt, p, 4.5, 15.0) * vec3(1.06, 0.97, 0.84);
  vec3 path = tsLayer(tsPath, p, 3.6, 11.0) * vec3(1.02, 0.98, 0.94);
  vec3 rock = tsLayer(tsRock, p, 24.0, 71.0) * vec3(0.9, 0.86, 0.84);

  vec3 c = mix(grass, dirt, inCity);
  float outRoad = road * (1.0 - inCity);
  float rut = (1.0 - smoothstep(0.2, 0.7, abs(across - 2.5))) * 0.22 + tsNoise(vec2(along * 0.4, across * 1.5)) * 0.06;
  c = mix(c, dirt * 1.12 * (1.0 - rut), outRoad);
  c = mix(c, path, stoneW);
  c = mix(c, rock, rockW);
  c = mix(c, vec3(0.93, 0.95, 1.0), smoothstep(150.0, 215.0, wp.y) * (1.0 - slope * 0.7));
  return c;
}
`;

class TerrainSplatPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly tex: Record<"tsPath" | "tsDirt" | "tsGrass" | "tsRock", BaseTexture>) {
    super(material, "TerrainSplat", 210, { TERRAIN_SPLAT: false });
    this._enable(true);
  }

  getClassName(): string {
    return "TerrainSplatPlugin";
  }

  prepareDefines(defines: MaterialDefines): void {
    defines["TERRAIN_SPLAT"] = true;
  }

  getSamplers(samplers: string[]): void {
    samplers.push("tsPath", "tsDirt", "tsGrass", "tsRock");
  }

  getUniforms(): { ubo?: Array<{ name: string; size: number; type: string }>; vertex?: string; fragment?: string } {
    return { ubo: [], fragment: "" };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer, _scene: Scene, _engine: Engine, _subMesh: SubMesh): void {
    for (const [k, t] of Object.entries(this.tex)) uniformBuffer.setTexture(k, t);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: SPLAT_GLSL,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: "baseColor = vec4(tsColor(vPositionW, normalW), 1.0);",
    };
  }
}

function tex(scene: Scene, url: string): Texture {
  const t = new Texture(url, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 8;
  return t;
}

export function createTerrainMaterial(scene: Scene): StandardMaterial {
  const mat = new StandardMaterial("terrainSplatMat", scene);
  mat.diffuseColor = new Color3(1, 1, 1);
  mat.specularColor = new Color3(0, 0, 0);
  mat.backFaceCulling = false; // LOD etek (skirt) yüzleri için
  new TerrainSplatPlugin(mat, {
    tsPath: tex(scene, "/assets/tex_path.png"),
    tsDirt: tex(scene, "/assets/tex_dirt.png"),
    tsGrass: tex(scene, "/assets/tex_grass.png"),
    tsRock: tex(scene, "/assets/tex_ground_stone.png"),
  });
  return mat;
}

// ---------------------------------------------------------------------------
// Chunk geometrisi
// ---------------------------------------------------------------------------
function chunkMesh(scene: Scene, name: string, x0: number, z0: number, seg: number, mat: Material): Mesh {
  const n = seg + 1;
  const step = CHUNK / seg;
  const borderIdx: number[] = [];
  for (let i = 0; i <= seg; i++) borderIdx.push(i); // j=0
  for (let j = 1; j <= seg; j++) borderIdx.push(j * n + seg);
  for (let i = seg - 1; i >= 0; i--) borderIdx.push(seg * n + i);
  for (let j = seg - 1; j >= 1; j--) borderIdx.push(j * n);
  const total = n * n + borderIdx.length;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const x = x0 + i * step;
      const z = z0 + j * step;
      positions[k * 3] = x;
      positions[k * 3 + 1] = groundHeight(x, z);
      positions[k * 3 + 2] = z;
      const nrm = groundNormal(x, z, Math.max(1.2, step * 0.5));
      normals.set(nrm, k * 3);
    }
  }
  borderIdx.forEach((src, b) => {
    const k = n * n + b;
    positions[k * 3] = positions[src * 3];
    positions[k * 3 + 1] = positions[src * 3 + 1] - SKIRT;
    positions[k * 3 + 2] = positions[src * 3 + 2];
    normals.set(normals.subarray(src * 3, src * 3 + 3), k * 3);
  });
  const indices: number[] = [];
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const bl = borderIdx.length;
  for (let b = 0; b < bl; b++) {
    const t = (b + 1) % bl;
    const a0 = borderIdx[b];
    const a1 = borderIdx[t];
    const s0 = n * n + b;
    const s1 = n * n + t;
    indices.push(a0, a1, s0, a1, s1, s0);
  }
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
  return mesh;
}

export interface TerrainHandle {
  /** Tüm chunk'lar kuruldu mu */
  ready: boolean;
  chunkCount: number;
}

/**
 * Parçalı (chunk) + LOD'lu arazi. Yakın merkez 3x3 chunk eşzamanlı, kalanı kare başına birkaç chunk olarak kurulur.
 * Zemin tıklaması için LOD0 mesh'leri "arenaGround" adını taşır (ArenaScene pick koşulu).
 */
export function buildTerrain(scene: Scene): TerrainHandle {
  const mat = createTerrainMaterial(scene);
  const handle: TerrainHandle = { ready: false, chunkCount: 0 };
  const queue: Array<[number, number]> = [];
  const cn = (TERRAIN_HALF * 2) / CHUNK;
  for (let cj = 0; cj < cn; cj++) {
    for (let ci = 0; ci < cn; ci++) queue.push([ci, cj]);
  }
  const mid = (cn - 1) / 2;
  queue.sort((a, b) => Math.hypot(a[0] - mid, a[1] - mid) - Math.hypot(b[0] - mid, b[1] - mid));

  const make = ([ci, cj]: [number, number]) => {
    const x0 = -TERRAIN_HALF + ci * CHUNK;
    const z0 = -TERRAIN_HALF + cj * CHUNK;
    const main = chunkMesh(scene, "arenaGround", x0, z0, LODS[0].seg, mat);
    main.isPickable = true;
    for (let l = 1; l < LODS.length; l++) {
      const lod = chunkMesh(scene, "arenaGroundLod", x0, z0, LODS[l].seg, mat);
      main.addLODLevel(LODS[l].dist, lod);
    }
    handle.chunkCount++;
  };

  for (let i = 0; i < 9 && queue.length; i++) make(queue.shift()!);
  if (!queue.length) handle.ready = true;
  const obs = scene.onBeforeRenderObservable.add(() => {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 6) make(queue.shift()!);
    if (!queue.length) {
      handle.ready = true;
      scene.onBeforeRenderObservable.remove(obs);
    }
  });
  return handle;
}
