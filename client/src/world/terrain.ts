import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  VertexData,
  VertexBuffer,
} from "@babylonjs/core";
import { WORLD, getWorldHeight, worldFbm, worldRoadWeight } from "@trwebko/shared";

const GRID = 160; // 160x160 hücre (~1.5 m)
const GRASS_TILE_M = 7; // çimen dokusunun kapladığı metre

/** Döşenebilir (periyodik) değer gürültüsünden çimen/toprak dokusu. */
function createGrassTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture("terrainGrassTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const period = 8;
  const lattice: number[] = [];
  let s = 12345;
  for (let i = 0; i < period * period; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    lattice.push(s / 4294967296);
  }
  const L = (x: number, y: number) => lattice[(((y % period) + period) % period) * period + (((x % period) + period) % period)];
  const noise = (u: number, v: number, f: number) => {
    const x = u * f;
    const y = v * f;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = L(ix, iy);
    const b = L(ix + 1, iy);
    const c = L(ix, iy + 1);
    const d = L(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Periyodik olması için frekanslar `period` bölenleri (1, 2, 4, 8 ile ölçeklenir)
      const n = noise(u, v, 1) * 0.45 + noise(u, v, 2) * 0.3 + noise(u, v, 4) * 0.2 + noise(u, v, 8) * 0.15;
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const grain = 0.88 + 0.24 * (s / 4294967296); // piksel başına çimen tanesi
      const k = (0.62 + n * 0.62) * grain;
      const i = (y * size + x) * 4;
      img.data[i] = Math.min(255, 118 * k);
      img.data[i + 1] = Math.min(255, 160 * k);
      img.data[i + 2] = Math.min(255, 76 * k);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update();
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

export interface Terrain {
  ground: Mesh;
  plaza: Mesh;
}

/** Yükseklik haritasından özel mesh arazi + şehir meydanı taş zemini. Zemin tıklaması için ad "arenaGround". */
export function buildTerrain(scene: Scene): Terrain {
  const half = WORLD.SIZE / 2;
  const step = WORLD.SIZE / GRID;
  const n = GRID + 1;

  const positions = new Float32Array(n * n * 3);
  const uvs = new Float32Array(n * n * 2);
  const colors = new Float32Array(n * n * 4);
  const indices: number[] = [];

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + i * step;
      const z = -half + j * step;
      const idx = j * n + i;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = getWorldHeight(x, z);
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = x / GRASS_TILE_M;
      uvs[idx * 2 + 1] = z / GRASS_TILE_M;
    }
  }
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices.push(a, b, c, b, d, c); // Yukarı (+Y) bakan üçgenler (sol-elli sistem)
    }
  }

  const normals = new Float32Array(positions.length);
  VertexData.ComputeNormals(positions, indices, normals);

  // Köşe renkleri: çimen / toprak / kaya / yol karışımı
  const grass = new Color3(0.82, 1.0, 0.78);
  const dry = new Color3(1.0, 0.93, 0.62);
  const dirt = new Color3(0.78, 0.6, 0.42);
  const rock = new Color3(0.62, 0.6, 0.62);
  const tmp = new Color3();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const idx = j * n + i;
      const x = positions[idx * 3];
      const y = positions[idx * 3 + 1];
      const z = positions[idx * 3 + 2];
      const slope = 1 - normals[idx * 3 + 1]; // 0 düz, büyük = dik
      const patch = worldFbm(x * 0.07, z * 0.07, 3, 7);
      Color3.LerpToRef(grass, dry, Math.min(1, Math.max(0, (patch - 0.35) * 2.2)), tmp);
      Color3.LerpToRef(tmp, rock, Math.min(1, Math.max(0, (slope - 0.12) * 5 + (y - 14) * 0.04)), tmp);
      const road = worldRoadWeight(x, z);
      Color3.LerpToRef(tmp, dirt, road * 0.9, tmp);
      // Surların hemen dışı: toprak zemin kuşağı
      const r = Math.hypot(x, z);
      if (r > WORLD.CITY_RADIUS && r < WORLD.CITY_RADIUS + 7) {
        Color3.LerpToRef(tmp, dirt, 0.65 * (1 - (r - WORLD.CITY_RADIUS) / 7), tmp);
      }
      const shade = 0.92 + 0.16 * worldFbm(x * 0.4, z * 0.4, 2, 33);
      colors[idx * 4] = tmp.r * shade;
      colors[idx * 4 + 1] = tmp.g * shade;
      colors[idx * 4 + 2] = tmp.b * shade;
      colors[idx * 4 + 3] = 1;
    }
  }

  const ground = new Mesh("arenaGround", scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.colors = colors;
  vd.applyToMesh(ground);
  ground.setVerticesData(VertexBuffer.ColorKind, colors, false);
  ground.receiveShadows = true;
  ground.isPickable = true;
  ground.freezeWorldMatrix();

  const mat = new StandardMaterial("terrainMat", scene);
  mat.diffuseTexture = createGrassTexture(scene);
  mat.specularColor = new Color3(0.02, 0.02, 0.02);
  mat.freeze();
  ground.material = mat;

  // Şehir meydanı: ComfyUI taş dokusu (tıklama için görünmez altındaki arazi kullanılır)
  const plaza = MeshBuilder.CreateDisc("plazaStone", { radius: WORLD.CITY_RADIUS - 0.4, tessellation: 72 }, scene);
  plaza.rotation.x = Math.PI / 2;
  plaza.position.y = 0.012;
  plaza.isPickable = false;
  plaza.receiveShadows = true;
  const stone = new Texture("/assets/tex_ground_stone.png", scene);
  stone.uScale = 12;
  stone.vScale = 12;
  const plazaMat = new StandardMaterial("plazaMat", scene);
  plazaMat.diffuseTexture = stone;
  plazaMat.diffuseColor = new Color3(0.9, 0.86, 0.8);
  plazaMat.specularColor = new Color3(0.06, 0.06, 0.06);
  plaza.material = plazaMat;
  plaza.freezeWorldMatrix();

  return { ground, plaza };
}
