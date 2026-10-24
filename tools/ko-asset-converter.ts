/**
 * TRWEBKO - Faz 5: Clean-Room KO Varlık Dönüştürücü (.n3pmesh / .n3shape -> .gltf)
 * ve Prosedürel Clean-Room glTF 2.0 Model Üreticisi (Shard Dagger, Raptor Spear, Chitin Shell Armor).
 *
 * KULLANIM:
 *   npx tsx tools/ko-asset-converter.ts --demo
 *   npx tsx tools/ko-asset-converter.ts <girdi.n3pmesh> [çıktı_klasörü]
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, extname, resolve } from "node:path";

export interface RawMeshGeometry {
  name: string;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
}

class MeshBuilderHelper {
  private pos: number[] = [];
  private norm: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];

  public addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number
  ): void {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const corners = [
      [cx - hx, cy - hy, cz - hz],
      [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz],
      [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz],
      [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz],
      [cx - hx, cy + hy, cz + hz],
    ];
    const faces: Array<{ verts: number[]; n: [number, number, number] }> = [
      { verts: [4, 5, 6, 7], n: [0, 0, 1] },
      { verts: [1, 0, 3, 2], n: [0, 0, -1] },
      { verts: [3, 7, 6, 2], n: [0, 1, 0] },
      { verts: [0, 1, 5, 4], n: [0, -1, 0] },
      { verts: [5, 1, 2, 6], n: [1, 0, 0] },
      { verts: [0, 4, 7, 3], n: [-1, 0, 0] },
    ];
    for (const f of faces) {
      const base = this.pos.length / 3;
      for (let i = 0; i < 4; i++) {
        const c = corners[f.verts[i]];
        this.pos.push(c[0], c[1], c[2]);
        this.norm.push(f.n[0], f.n[1], f.n[2]);
        this.uv.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  public addDiamondBlade(
    cx: number,
    baseY: number,
    tipY: number,
    cz: number,
    halfWidthX: number,
    halfThickZ: number
  ): void {
    const midY = baseY + (tipY - baseY) * 0.65;
    const base = this.pos.length / 3;
    const pts: Array<[number, number, number, number, number, number]> = [
      [cx, tipY, cz, 0, 1, 0], // 0: Uç
      [cx - halfWidthX, midY, cz, -1, 0, 0], // 1: Sol kanat
      [cx + halfWidthX, midY, cz, 1, 0, 0], // 2: Sağ kanat
      [cx, midY, cz + halfThickZ, 0, 0, 1], // 3: Ön sırt
      [cx, midY, cz - halfThickZ, 0, 0, -1], // 4: Arka sırt
      [cx, baseY, cz, 0, -1, 0], // 5: Taban
    ];
    for (const p of pts) {
      this.pos.push(p[0], p[1], p[2]);
      this.norm.push(p[3], p[4], p[5]);
      this.uv.push(0.5, 0.5);
    }
    const tris = [
      0, 1, 3, 0, 3, 2, 0, 2, 4, 0, 4, 1,
      5, 3, 1, 5, 2, 3, 5, 4, 2, 5, 1, 4,
    ];
    for (const t of tris) {
      this.idx.push(base + t);
    }
  }

  public build(name: string): RawMeshGeometry {
    return {
      name,
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.norm),
      uvs: new Float32Array(this.uv),
      indices: new Uint16Array(this.idx),
    };
  }
}

/** 1. İkonik Shard Dagger (Çift Çatallı Rogue Hançeri) */
function createShardDaggerMesh(): RawMeshGeometry {
  const b = new MeshBuilderHelper();
  // Kabza (Grip) & Pommel
  b.addBox(0, -0.22, 0, 0.08, 0.32, 0.08);
  b.addBox(0, -0.4, 0, 0.14, 0.1, 0.14);
  // Çapraz Siperlik (Crossguard)
  b.addBox(0, -0.04, 0, 0.42, 0.07, 0.12);
  // İkiz Shard Bıçak Çatalları (Sol ve Sağ) + Merkez Kristal Çekirdek
  b.addDiamondBlade(-0.09, -0.02, 1.08, 0, 0.09, 0.05);
  b.addDiamondBlade(0.09, -0.02, 1.08, 0, 0.09, 0.05);
  b.addDiamondBlade(0, 0.05, 1.25, 0, 0.12, 0.065);
  return b.build("cleanroom_shard_dagger");
}

/** 2. İkonik Raptor Spear (Hilal Kanatlı Warrior Mızrağı / Polearm) */
function createRaptorSpearMesh(): RawMeshGeometry {
  const b = new MeshBuilderHelper();
  // Uzun Mızrak Gövdesi (Shaft)
  b.addBox(0, 0.15, 0, 0.07, 1.75, 0.07);
  // Alt Denge Topuzu
  b.addBox(0, -0.75, 0, 0.13, 0.14, 0.13);
  // Boğaz Halkası
  b.addBox(0, 0.65, 0, 0.24, 0.09, 0.12);
  // Raptor Hilal Balta Kanatları (Sol ve Sağ Geniş Kanatlar)
  b.addDiamondBlade(-0.22, 0.55, 1.35, 0, 0.22, 0.055);
  b.addDiamondBlade(0.22, 0.55, 1.35, 0, 0.22, 0.055);
  // Merkez Uzun Delici Mızrak Ucu
  b.addDiamondBlade(0, 0.65, 1.72, 0, 0.15, 0.075);
  return b.build("cleanroom_raptor_spear");
}

/** 3. Klasik Chitin Shell Zırh Gövdesi (Omuzluklu / Pauldron Şövalye Zırhı) */
function createChitinShellMesh(): RawMeshGeometry {
  const b = new MeshBuilderHelper();
  // Bacaklar (Greaves / Boots)
  b.addBox(-0.2, 0.42, 0, 0.24, 0.84, 0.26);
  b.addBox(0.2, 0.42, 0, 0.24, 0.84, 0.26);
  // Gövde Zırhı (Pauldron / Chestplate)
  b.addBox(0, 1.18, 0, 0.68, 0.78, 0.38);
  // Kanatlı Shell Omuzluklar (Shoulder Pads)
  b.addDiamondBlade(-0.48, 1.25, 1.78, 0, 0.22, 0.24);
  b.addDiamondBlade(0.48, 1.25, 1.78, 0, 0.22, 0.24);
  // Miğfer (Helmet) ve Sorguç (Crest)
  b.addBox(0, 1.78, 0, 0.36, 0.38, 0.36);
  b.addDiamondBlade(0, 1.85, 2.22, -0.05, 0.08, 0.22);
  return b.build("cleanroom_chitin_shell");
}

export function parseN3PMesh(buffer: Buffer, fallbackName = "ko_mesh"): RawMeshGeometry {
  let offset = 0;
  const nameLen = buffer.readInt32LE(offset);
  offset += 4;

  let name = fallbackName;
  if (nameLen > 0 && nameLen < 256 && offset + nameLen <= buffer.length) {
    name = buffer.subarray(offset, offset + nameLen).toString("utf8").replace(/\0/g, "");
    offset += nameLen;
  }

  const maxVertices = buffer.readInt32LE(offset + 8);
  const maxIndices = buffer.readInt32LE(offset + 12);
  offset += 24;

  if (maxVertices <= 0 || maxVertices > 65535 || maxIndices <= 0 || maxIndices > 200000) {
    throw new Error(`Geçersiz veya desteklenmeyen N3PMesh başlığı (v=${maxVertices}, i=${maxIndices})`);
  }

  const positions = new Float32Array(maxVertices * 3);
  const normals = new Float32Array(maxVertices * 3);
  const uvs = new Float32Array(maxVertices * 2);

  for (let i = 0; i < maxVertices; i++) {
    positions[i * 3 + 0] = buffer.readFloatLE(offset + 0);
    positions[i * 3 + 1] = buffer.readFloatLE(offset + 4);
    positions[i * 3 + 2] = buffer.readFloatLE(offset + 8);
    normals[i * 3 + 0] = buffer.readFloatLE(offset + 12);
    normals[i * 3 + 1] = buffer.readFloatLE(offset + 16);
    normals[i * 3 + 2] = buffer.readFloatLE(offset + 20);
    uvs[i * 2 + 0] = buffer.readFloatLE(offset + 24);
    uvs[i * 2 + 1] = buffer.readFloatLE(offset + 28);
    offset += 32;
  }

  const indices = new Uint16Array(maxIndices);
  for (let i = 0; i < maxIndices; i++) {
    indices[i] = buffer.readUInt16LE(offset);
    offset += 2;
  }

  return { name, positions, normals, uvs, indices };
}

export function exportToEmbeddedGltf(geom: RawMeshGeometry): string {
  const posBytes = Buffer.from(geom.positions.buffer, geom.positions.byteOffset, geom.positions.byteLength);
  const normBytes = Buffer.from(geom.normals.buffer, geom.normals.byteOffset, geom.normals.byteLength);
  const uvBytes = Buffer.from(geom.uvs.buffer, geom.uvs.byteOffset, geom.uvs.byteLength);
  const idxBytes = Buffer.from(geom.indices.buffer, geom.indices.byteOffset, geom.indices.byteLength);

  const pad = idxBytes.length % 4 === 0 ? Buffer.alloc(0) : Buffer.alloc(4 - (idxBytes.length % 4));
  const combined = Buffer.concat([posBytes, normBytes, uvBytes, idxBytes, pad]);

  const minPos = [Infinity, Infinity, Infinity];
  const maxPos = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < geom.positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = geom.positions[i + k];
      if (v < minPos[k]) minPos[k] = v;
      if (v > maxPos[k]) maxPos[k] = v;
    }
  }

  const gltf = {
    asset: { version: "2.0", generator: "TRWEBKO Clean-Room Asset Converter" },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: geom.name }],
    meshes: [
      {
        name: geom.name,
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
          },
        ],
      },
    ],
    buffers: [
      {
        uri: `data:application/octet-stream;base64,${combined.toString("base64")}`,
        byteLength: combined.length,
      },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.length, target: 34962 },
      { buffer: 0, byteOffset: posBytes.length, byteLength: normBytes.length, target: 34962 },
      { buffer: 0, byteOffset: posBytes.length + normBytes.length, byteLength: uvBytes.length, target: 34962 },
      {
        buffer: 0,
        byteOffset: posBytes.length + normBytes.length + uvBytes.length,
        byteLength: idxBytes.length,
        target: 34963,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: geom.positions.length / 3,
        type: "VEC3",
        min: minPos,
        max: maxPos,
      },
      { bufferView: 1, componentType: 5126, count: geom.normals.length / 3, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: geom.uvs.length / 2, type: "VEC2" },
      { bufferView: 3, componentType: 5123, count: geom.indices.length, type: "SCALAR" },
    ],
  };

  return JSON.stringify(gltf, null, 2);
}

function main() {
  const arg = process.argv[2] || "--demo";
  const outDir = resolve(process.cwd(), process.argv[3] || "client/public/models");
  mkdirSync(outDir, { recursive: true });

  if (arg === "--demo") {
    const models: Array<{ file: string; geom: RawMeshGeometry }> = [
      { file: "shard_dagger.gltf", geom: createShardDaggerMesh() },
      { file: "raptor_spear.gltf", geom: createRaptorSpearMesh() },
      { file: "chitin_shell.gltf", geom: createChitinShellMesh() },
    ];
    for (const m of models) {
      const p = resolve(outDir, m.file);
      writeFileSync(p, exportToEmbeddedGltf(m.geom), "utf8");
      console.log(`[TRWEBKO-Converter] Üretildi -> ${p}`);
    }
    return;
  }

  const inputPath = resolve(process.cwd(), arg);
  if (!existsSync(inputPath)) {
    console.error(`[TRWEBKO-Converter] Dosya bulunamadı: ${inputPath}`);
    process.exit(1);
  }

  const ext = extname(inputPath).toLowerCase();
  const base = basename(inputPath, ext);
  const buf = readFileSync(inputPath);
  const geom = parseN3PMesh(buf, base);
  const outPath = resolve(outDir, `${base}.gltf`);
  writeFileSync(outPath, exportToEmbeddedGltf(geom), "utf8");
  console.log(`[TRWEBKO-Converter] Dönüştürüldü: ${inputPath} -> ${outPath}`);
}

main();
