import {
  Color3,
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
const GRASS_TILE_M = 6; // çimen dokusunun kapladığı metre

export interface Terrain {
  ground: Mesh;
  plaza: Mesh;
}

/** Yükseklik haritasından özel mesh arazi + şehir meydanı sıcak toprak/kum zemini. Zemin tıklaması için ad "arenaGround". */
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
  const grass = new Color3(0.88, 1.0, 0.84);
  const dry = new Color3(1.0, 0.94, 0.72);
  const dirt = new Color3(0.84, 0.68, 0.48);
  const rock = new Color3(0.68, 0.65, 0.68);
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
  const grassTex = new Texture("/assets/tex_grass.png", scene);
  grassTex.wrapU = Texture.WRAP_ADDRESSMODE;
  grassTex.wrapV = Texture.WRAP_ADDRESSMODE;
  mat.diffuseTexture = grassTex;
  mat.specularColor = new Color3(0.02, 0.02, 0.02);
  mat.freeze();
  ground.material = mat;

  // Şehir meydanı ana zemini: sıcak sarı-kahve sıkıştırılmış toprak/kum (tex_dirt.png - ART_DIRECTION.md)
  const plaza = MeshBuilder.CreateDisc("plazaStone", { radius: WORLD.CITY_RADIUS - 0.4, tessellation: 72 }, scene);
  plaza.rotation.x = Math.PI / 2;
  plaza.position.y = 0.012;
  plaza.isPickable = false;
  plaza.receiveShadows = true;
  const dirtTex = new Texture("/assets/tex_dirt.png", scene);
  dirtTex.wrapU = Texture.WRAP_ADDRESSMODE;
  dirtTex.wrapV = Texture.WRAP_ADDRESSMODE;
  dirtTex.uScale = 18;
  dirtTex.vScale = 18;
  const plazaMat = new StandardMaterial("plazaMat", scene);
  plazaMat.diffuseTexture = dirtTex;
  plazaMat.diffuseColor = new Color3(0.96, 0.9, 0.8);
  plazaMat.specularColor = new Color3(0.04, 0.04, 0.04);
  plaza.material = plazaMat;
  plaza.freezeWorldMatrix();

  return { ground, plaza };
}
