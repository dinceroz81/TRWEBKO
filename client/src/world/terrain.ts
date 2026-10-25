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
import { LAYOUT, LAYOUT_LAKE } from "@trwebko/shared";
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
uniform sampler2D tsStoneC;
uniform sampler2D tsDirtC;
uniform sampler2D tsGrassC;
uniform sampler2D tsMudC;
uniform sampler2D tsRockC;
uniform sampler2D tsSnowC;
uniform sampler2D tsStoneN;
uniform sampler2D tsDirtN;
uniform sampler2D tsGrassN;
uniform sampler2D tsRockN;
float tsHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tsNoise(vec2 p){
  vec2 i = floor(p); vec2 fr = fract(p); fr = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(tsHash(i), tsHash(i + vec2(1.0, 0.0)), fr.x), mix(tsHash(i + vec2(0.0, 1.0)), tsHash(i + vec2(1.0, 1.0)), fr.x), fr.y);
}
// İki ölçekli (ve 90° döndürülmüş) örnekleme: tekrar desenini kırar
vec4 tsLayerC(sampler2D t, vec2 p, float s1, float s2){
  vec4 a = texture2D(t, p / s1);
  vec4 b = texture2D(t, vec2(p.y, -p.x) / s2 + 0.37);
  float w = 0.3 + 0.45 * tsNoise(p * 0.021);
  return mix(a, b, w);
}
vec3 tsLayerN(sampler2D t, vec2 p, float s1, float s2, out float ao){
  vec3 a = texture2D(t, p / s1).rgb;
  vec3 b = texture2D(t, vec2(p.y, -p.x) / s2 + 0.37).rgb;
  float w = 0.3 + 0.45 * tsNoise(p * 0.021);
  vec3 m = mix(a, b, w);
  ao = m.b;
  // ikinci örnek 90° dönük olduğundan normal xy'si yalnız birinci ölçekten alınır
  return vec3(a.xy * 2.0 - 1.0, 0.0);
}
vec4 tsRockTri(vec3 wp, vec3 n){
  vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z + 1e-4);
  vec4 cy = tsLayerC(tsRockC, wp.xz, 12.0, 37.0);
  vec4 cx = texture2D(tsRockC, wp.zy / 12.0 + 0.11);
  vec4 cz = texture2D(tsRockC, wp.xy / 12.0 + 0.53);
  return cy * b.y + cx * b.x + cz * b.z;
}
void tsSurface(vec3 wp, vec3 n, out vec3 col, out vec3 nT, out float ao){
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
  float outRoad = road * (1.0 - inCity);
  // dış ovada çim/toprak yamaları; güney ormanında çamur
  float dirtPatch = smoothstep(0.42, 0.8, tsNoise(p * 0.017 + 7.0)) * (1.0 - inCity);
  float forest = smoothstep(60.0, 260.0, -p.y) * (1.0 - smoothstep(120.0, 300.0, abs(p.x)));
  float mudW = clamp(forest * (0.45 + 0.55 * tsNoise(p * 0.03 + 3.0)) + (1.0 - smoothstep(60.0, 105.0, length(p - vec2(${f(LAYOUT_LAKE.x)}, ${f(LAYOUT_LAKE.z)})))) , 0.0, 1.0) * (1.0 - inCity);
  float snowW = smoothstep(150.0, 215.0, wp.y) * (1.0 - slope * 0.7);
  float pass = smoothstep(60.0, 260.0, p.y) * (1.0 - smoothstep(120.0, 300.0, abs(p.x)));
  snowW = max(snowW, pass * smoothstep(0.55, 0.75, tsNoise(p * 0.02 + 11.0)) * 0.35);

  // bölge tonu: doğu kuru/turuncu, batı yeşil, güney orman koyu, kuzey gri-yeşil
  vec3 tint = vec3(1.0);
  tint = mix(tint, vec3(1.14, 0.92, 0.62), smoothstep(40.0, 260.0, p.x) * (1.0 - smoothstep(180.0, 420.0, abs(p.y))));
  tint = mix(tint, vec3(0.86, 1.02, 0.78), smoothstep(40.0, 260.0, -p.x) * (1.0 - smoothstep(180.0, 420.0, abs(p.y))));
  tint = mix(tint, vec3(0.58, 0.76, 0.62), forest);
  tint = mix(tint, vec3(0.82, 0.88, 0.86), pass);
  tint *= 0.9 + 0.2 * tsNoise(p * 0.045);

  float aoS, aoD, aoG, aoR;
  vec3 grass = tsLayerC(tsGrassC, p, 6.0, 19.0).rgb * tint * 1.15;
  vec3 dirt = tsLayerC(tsDirtC, p, 4.5, 15.0).rgb * vec3(1.18, 1.08, 0.96);
  vec3 stone = tsLayerC(tsStoneC, p, 3.6, 11.0).rgb * vec3(1.5, 1.4, 1.22);
  vec3 mud = tsLayerC(tsMudC, p, 5.0, 17.0).rgb * vec3(1.2, 1.1, 1.0);
  vec3 rock = tsRockTri(wp, n).rgb * vec3(1.15, 1.05, 1.0);
  vec3 snow = tsLayerC(tsSnowC, p, 7.0, 21.0).rgb * vec3(1.1, 1.12, 1.18);
  vec3 gN = tsLayerN(tsGrassN, p, 6.0, 19.0, aoG);
  vec3 dN = tsLayerN(tsDirtN, p, 4.5, 15.0, aoD);
  vec3 sN = tsLayerN(tsStoneN, p, 3.6, 11.0, aoS);
  vec3 rN = tsLayerN(tsRockN, p, 12.0, 37.0, aoR);

  // bileşim zinciri (renk, normal, AO aynı ağırlıklarla)
  vec3 c = mix(grass, dirt, inCity);
  vec3 nn = mix(gN, dN, inCity);
  float a = mix(aoG, aoD, inCity);
  c = mix(c, dirt * 1.05, dirtPatch * 0.6); nn = mix(nn, dN, dirtPatch * 0.6); a = mix(a, aoD, dirtPatch * 0.6);
  c = mix(c, mud, mudW); nn = mix(nn, dN, mudW * 0.7); a = mix(a, aoD, mudW);
  float rut = (1.0 - smoothstep(0.2, 0.7, abs(across - 2.5))) * 0.22 + tsNoise(vec2(along * 0.4, across * 1.5)) * 0.06;
  c = mix(c, dirt * 1.12 * (1.0 - rut), outRoad); nn = mix(nn, dN, outRoad); a = mix(a, aoD, outRoad);
  // şehir içi: açık-koyu toprak lekeleri ve dağınık kaldırım taşı yamaları (düz renk görünümünü kırar)
  float blot = tsNoise(p * 0.11 + 2.0) * 0.6 + tsNoise(p * 0.37) * 0.4;
  c *= mix(1.0, 0.8 + 0.5 * blot, inCity);
  float cobbles = smoothstep(0.58, 0.74, tsNoise(p * 0.045 + 9.0)) * inCity * (1.0 - plaza);
  c = mix(c, stone * 0.92, cobbles * 0.85); nn = mix(nn, sN, cobbles * 0.85); a = mix(a, aoS, cobbles * 0.85);
  c = mix(c, stone, stoneW); nn = mix(nn, sN, stoneW); a = mix(a, aoS, stoneW);
  c = mix(c, rock, rockW); nn = mix(nn, rN, rockW); a = mix(a, aoR, rockW);
  c = mix(c, snow, snowW * (1.0 - stoneW));
  col = c;
  nT = nn * clamp(n.y * 1.4 - 0.3, 0.0, 1.0); // dik yüzeylerde yukarı-bakış normal haritasını kapat
  ao = a;
}
vec3 tsPerturb(vec3 n, vec3 t){
  vec3 T = normalize(vec3(1.0, 0.0, 0.0) - n * n.x);
  vec3 B = cross(n, T);
  vec2 xy = t.xy * 1.15;
  return normalize(n + T * xy.x + B * xy.y);
}
`;

type TerrainSampler =
  | "tsStoneC" | "tsDirtC" | "tsGrassC" | "tsMudC" | "tsRockC" | "tsSnowC"
  | "tsStoneN" | "tsDirtN" | "tsGrassN" | "tsRockN";
const SAMPLERS: TerrainSampler[] = [
  "tsStoneC", "tsDirtC", "tsGrassC", "tsMudC", "tsRockC", "tsSnowC", "tsStoneN", "tsDirtN", "tsGrassN", "tsRockN",
];

class TerrainSplatPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly tex: Record<TerrainSampler, BaseTexture>) {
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
    samplers.push(...SAMPLERS);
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
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        vec3 tsCol; vec3 tsN; float tsAo;
        tsSurface(vPositionW, normalW, tsCol, tsN, tsAo);
        normalW = tsPerturb(normalW, tsN);
        baseColor = vec4(tsCol * mix(1.0, tsAo, 0.4), 1.0);`,
    };
  }
}

const PACK = "/assets/pbr_packed/";
function tex(scene: Scene, url: string): Texture {
  const t = new Texture(url, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 8;
  return t;
}

export function createTerrainMaterial(scene: Scene): StandardMaterial {
  const existing = scene.getMaterialByName("terrainSplatMat");
  if (existing instanceof StandardMaterial) return existing;
  const mat = new StandardMaterial("terrainSplatMat", scene);
  mat.diffuseColor = new Color3(1, 1, 1);
  mat.specularColor = new Color3(0, 0, 0);
  mat.backFaceCulling = false; // LOD etek (skirt) yüzleri için
  const t = {} as Record<TerrainSampler, BaseTexture>;
  for (const k of SAMPLERS) {
    const layer = k.slice(2, -1).toLowerCase(); // tsStoneC -> stone
    t[k] = tex(scene, `${PACK}terrain_${layer}_${k.endsWith("C") ? "cr" : "na"}.webp`);
  }
  new TerrainSplatPlugin(mat, t);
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
