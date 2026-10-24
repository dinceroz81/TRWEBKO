/**
 * TRWEBKO - Faz 5: Clean-Room KO Varlık Dönüştürücü İskeleti (.n3pmesh / .n3shape -> .gltf)
 *
 * KULLANIM:
 *   npx tsx tools/ko-asset-converter.ts <girdi.n3pmesh | klasör> [çıktı_klasörü]
 *   npx tsx tools/ko-asset-converter.ts --demo   (Örnek prosedürel Shard/Raptor .gltf modeli üretir)
 *
 * NOT: Telif/lisans kuralları gereği depoya orijinal KO ikili dosyaları (.n3chr, .n3shape, .dxt)
 * dahil edilmez. Kullanıcı kendi yerel istemci klasörünü gösterdiğinde bu araç ikili (binary)
 * tepe noktası (vertex) ve üçgen (index) tamponlarını okuyup standart glTF 2.0 formatına dönüştürür.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, extname, resolve } from "node:path";

export interface RawMeshGeometry {
  name: string;
  positions: Float32Array; // [x, y, z, ...]
  normals: Float32Array; // [nx, ny, nz, ...]
  uvs: Float32Array; // [u, v, ...]
  indices: Uint16Array; // [i0, i1, i2, ...]
}

/**
 * Klasik N3PMesh ikili (binary) format okuyucu (Clean-Room spesifikasyonu):
 * Header:
 *   int32 nameLen + char[nameLen]
 *   int32 collapseCount, int32 totalIndexChanges
 *   int32 maxNumVertices, int32 maxNumIndices
 *   int32 minNumVertices, int32 minNumIndices
 *   Vertices: maxNumVertices * 32 byte (x, y, z, nx, ny, nz, u, v - float32 * 8)
 *   Indices : maxNumIndices * 2 byte (uint16)
 */
export function parseN3PMesh(buffer: Buffer, fallbackName = "ko_mesh"): RawMeshGeometry {
  let offset = 0;
  const nameLen = buffer.readInt32LE(offset);
  offset += 4;

  let name = fallbackName;
  if (nameLen > 0 && nameLen < 256 && offset + nameLen <= buffer.length) {
    name = buffer.subarray(offset, offset + nameLen).toString("utf8").replace(/\0/g, "");
    offset += nameLen;
  }

  const _numCollapses = buffer.readInt32LE(offset);
  const _totalIndexChanges = buffer.readInt32LE(offset + 4);
  const maxVertices = buffer.readInt32LE(offset + 8);
  const maxIndices = buffer.readInt32LE(offset + 12);
  offset += 24; // 6 adet int32 alanını geç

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

/**
 * RawMeshGeometry verisini gömülü (embedded base64) standart glTF 2.0 (.gltf) JSON dosyasına dönüştürür.
 * Babylon.js `@babylonjs/loaders` ile doğrudan yüklenebilir.
 */
export function exportToEmbeddedGltf(geom: RawMeshGeometry): string {
  const posBytes = Buffer.from(geom.positions.buffer, geom.positions.byteOffset, geom.positions.byteLength);
  const normBytes = Buffer.from(geom.normals.buffer, geom.normals.byteOffset, geom.normals.byteLength);
  const uvBytes = Buffer.from(geom.uvs.buffer, geom.uvs.byteOffset, geom.uvs.byteLength);
  const idxBytes = Buffer.from(geom.indices.buffer, geom.indices.byteOffset, geom.indices.byteLength);

  // 4-byte hizalama (padding)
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

/**
 * Clean-Room Test/Demo: Orijinal dosya olmadan da Faz 5 `.gltf` yükleyicisini test etmek için
 * prosedürel bir "Shard Dagger" kristali/bıçağı geometrisi üretir.
 */
function createDemoShardGeometry(): RawMeshGeometry {
  // 6 köşeli elmas kesim hançer bıçağı
  const positions = new Float32Array([
    0, 1.15, 0, // 0: Uç (Tip)
    -0.16, 0.25, 0, // 1: Sol kenar
    0.16, 0.25, 0, // 2: Sağ kenar
    0, 0.25, 0.07, // 3: Ön sırt
    0, 0.25, -0.07, // 4: Arka sırt
    0, -0.25, 0, // 5: Kabza tabanı
  ]);
  const normals = new Float32Array([
    0, 1, 0,
    -1, 0, 0,
    1, 0, 0,
    0, 0, 1,
    0, 0, -1,
    0, -1, 0,
  ]);
  const uvs = new Float32Array([0.5, 1, 0, 0.5, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0]);
  const indices = new Uint16Array([
    0, 1, 3, 0, 3, 2, 0, 2, 4, 0, 4, 1,
    5, 3, 1, 5, 2, 3, 5, 4, 2, 5, 1, 4,
  ]);
  return { name: "cleanroom_shard_dagger", positions, normals, uvs, indices };
}

function main() {
  const arg = process.argv[2] || "--demo";
  const outDir = resolve(process.cwd(), process.argv[3] || "client/public/models");
  mkdirSync(outDir, { recursive: true });

  if (arg === "--demo") {
    const geom = createDemoShardGeometry();
    const outPath = resolve(outDir, "shard_dagger.gltf");
    writeFileSync(outPath, exportToEmbeddedGltf(geom), "utf8");
    console.log(`[TRWEBKO-Converter] Clean-Room Demo glTF üretildi -> ${outPath}`);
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
