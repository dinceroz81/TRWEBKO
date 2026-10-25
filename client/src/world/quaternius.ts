import {
  Color3,
  Material,
  Matrix,
  Mesh,
  PBRMaterial,
  Quaternion,
  Scene,
  SceneLoader,
  Vector3,
  VertexData,
} from "@babylonjs/core";
import { Template, finishTemplate } from "./models";

/**
 * Quaternius (CC0) modüler parçalar. Dosyalar `tools/pack_quaternius.py` ile web için küçültülmüş
 * kopyalardan (`/models/qweb/<grup>/<Parça>.gltf`, WebP doku) yüklenir; yalnızca kullanılan parçalar istenir.
 * Parça adları kaynakta düz string olarak geçmelidir (paketleme betiği kodu tarar).
 */
export type QGroup = "medieval_village" | "fantasy_props" | "stylized_nature";
export interface QPart {
  g: QGroup;
  n: string;
}
export const mv = (n: string): QPart => ({ g: "medieval_village", n });
export const fp = (n: string): QPart => ({ g: "fantasy_props", n });
export const sn = (n: string): QPart => ({ g: "stylized_nature", n });

const BASE = "/models/qweb/";

interface PartGeo {
  vd: VertexData;
  mat: Material;
  matName: string;
}

const partCache = new Map<string, Promise<PartGeo[] | null>>();
const matCache = new Map<string, Material>();

function loadPart(scene: Scene, p: QPart): Promise<PartGeo[] | null> {
  const key = `${p.g}/${p.n}`;
  let pr = partCache.get(key);
  if (!pr) {
    pr = (async () => {
      try {
        const res = await SceneLoader.ImportMeshAsync("", `${BASE}${p.g}/`, `${p.n}.gltf`, scene);
        const out: PartGeo[] = [];
        for (const m of res.meshes) {
          if (!(m instanceof Mesh) || m.getTotalVertices() === 0 || !m.material) continue;
          m.setParent(null);
          m.bakeCurrentTransformIntoVertices();
          const vd = VertexData.ExtractFromMesh(m, false, false);
          vd.colors = null;
          vd.uvs2 = null;
          vd.uvs3 = null;
          vd.tangents = null;
          const mk = `${p.g}/${m.material.name}`;
          let canon = matCache.get(mk);
          if (!canon) {
            canon = m.material;
            if (canon instanceof PBRMaterial) {
              canon.directIntensity = 1.1;
              canon.environmentIntensity = 1;
              if (!/glass|leaf|leaves|grass|petal|flower/i.test(canon.name)) {
                canon.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
                canon.alpha = 1;
              }
            }
            matCache.set(mk, canon);
          } else if (canon !== m.material) {
            m.material.dispose(false, true);
          }
          out.push({ vd, mat: canon, matName: m.material === canon ? canon.name : canon.name });
        }
        res.meshes.forEach((m) => m.dispose());
        return out.length ? out : null;
      } catch {
        return null;
      }
    })();
    partCache.set(key, pr);
  }
  return pr;
}

export interface QItem {
  part: QPart;
  x: number;
  y?: number;
  z: number;
  rotY?: number;
  /** Tekdüze ölçek (varsayılan 1). */
  s?: number;
}

/** Malzeme adı (regex) → albedo çarpanı. Çatı/bayrak rengini çeşitlendirmek için. */
export type QTint = Array<[RegExp, Color3]>;

const tintCache = new Map<string, Material>();

function tinted(mat: Material, tint: QTint | undefined): Material {
  if (!tint || !(mat instanceof PBRMaterial)) return mat;
  const hit = tint.find(([re]) => re.test(mat.name));
  if (!hit) return mat;
  const key = `${mat.uniqueId}:${hit[1].toHexString()}`;
  let t = tintCache.get(key);
  if (!t) {
    const c = mat.clone(`${mat.name}_t${hit[1].toHexString()}`) as PBRMaterial;
    c.albedoColor = mat.albedoColor.multiply(hit[1]);
    t = c;
    tintCache.set(key, t);
  }
  return t;
}

/** Parçaları tek şablona birleştirir (malzeme başına bir mesh). Herhangi bir parça yüklenemezse null döner. */
export async function composeTemplate(scene: Scene, name: string, items: QItem[], tint?: QTint): Promise<Template | null> {
  const uniq = new Map<string, QPart>();
  for (const it of items) uniq.set(`${it.part.g}/${it.part.n}`, it.part);
  const loaded = new Map<string, PartGeo[]>();
  await Promise.all(
    [...uniq.entries()].map(async ([k, p]) => {
      const g = await loadPart(scene, p);
      if (g) loaded.set(k, g);
    })
  );
  const groups = new Map<Material, VertexData[]>();
  let any = false;
  for (const it of items) {
    const geo = loaded.get(`${it.part.g}/${it.part.n}`);
    if (!geo) continue;
    const m = Matrix.Compose(
      new Vector3(it.s ?? 1, it.s ?? 1, it.s ?? 1),
      Quaternion.RotationAxis(Vector3.Up(), it.rotY ?? 0),
      new Vector3(it.x, it.y ?? 0, it.z)
    );
    for (const pg of geo) {
      const vd = new VertexData();
      vd.positions = pg.vd.positions!.slice();
      vd.normals = pg.vd.normals!.slice();
      if (pg.vd.uvs) vd.uvs = pg.vd.uvs.slice();
      vd.indices = pg.vd.indices!.slice();
      vd.transform(m);
      const mat = tinted(pg.mat, tint);
      let list = groups.get(mat);
      if (!list) groups.set(mat, (list = []));
      list.push(vd);
      any = true;
    }
  }
  if (!any) return null;
  const meshes: Mesh[] = [];
  let i = 0;
  for (const [mat, list] of groups) {
    const merged = list.length > 1 ? list[0].merge(list.slice(1), true) : list[0];
    const mesh = new Mesh(`q_${name}_${i++}`, scene);
    merged.applyToMesh(mesh);
    mesh.material = mat;
    meshes.push(mesh);
  }
  return finishTemplate(name, meshes, "ai");
}

/** Tek parçalık şablon (ağaç, kaya, çalı...). */
export function singleTemplate(scene: Scene, name: string, part: QPart, s = 1, tint?: QTint): Promise<Template | null> {
  return composeTemplate(scene, name, [{ part, x: 0, z: 0, s }], tint);
}
