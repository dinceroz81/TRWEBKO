import { Color3, Material, Mesh, PBRMaterial, StandardMaterial, TransformNode } from "@babylonjs/core";
import { Nation } from "@trwebko/shared";

interface Palette {
  cloth: Color3;
  leather: Color3;
  metal: Color3;
}

/** Karus: kırmızı-siyah, ham demir. El Morad: mavi-gümüş, parlak metal. */
const PALETTES: Partial<Record<Nation, Palette>> = {
  [Nation.KARUS]: {
    cloth: new Color3(0.62, 0.07, 0.06),
    leather: new Color3(0.06, 0.055, 0.06),
    metal: new Color3(0.2, 0.19, 0.21),
  },
  [Nation.EL_MORAD]: {
    cloth: new Color3(0.14, 0.3, 0.78),
    leather: new Color3(0.2, 0.24, 0.34),
    metal: new Color3(0.82, 0.85, 0.9),
  },
};

type Role = "cloth" | "leather" | "metal" | "keep";

const KEEP = /skin|eye|hair|pupil|white|teeth|tongue|mouth|brow|gold|beige|wood|lightgreen|face/i;
const METAL = /metal|steel|iron|armor|armour|silver|grey|gray|darkgrey|lightgrey/i;
const LEATHER = /brown|leather|boot|belt|dark|black|pants|sock/i;
const CLOTH = /blue|red|shirt|cloth|cape|detail|main|primary|secondary|green|character_main|undershirt|material/i;

function classify(name: string): Role {
  if (KEEP.test(name)) return "keep";
  if (METAL.test(name)) return "metal";
  if (LEATHER.test(name)) return "leather";
  if (CLOTH.test(name)) return "cloth";
  return "keep";
}

const VARIANT_CACHE = new Map<string, Material>();

function tinted(mat: Material, nation: Nation, role: Exclude<Role, "keep">, key: string): Material {
  const cacheKey = `${key}:${nation}:${mat.name}`;
  const hit = VARIANT_CACHE.get(cacheKey);
  if (hit) return hit;
  const pal = PALETTES[nation]!;
  const color = pal[role];
  const clone = mat.clone(`${mat.name}_${nation}`) ?? mat;
  if (clone instanceof PBRMaterial) {
    clone.albedoColor = color.clone();
    if (role === "metal") {
      clone.metallic = nation === Nation.EL_MORAD ? 0.35 : 0.2;
      clone.roughness = nation === Nation.EL_MORAD ? 0.4 : 0.7;
    }
  } else if (clone instanceof StandardMaterial) {
    clone.diffuseColor = color.clone();
  }
  VARIANT_CACHE.set(cacheKey, clone);
  return clone;
}

/**
 * Aynı iskeletli modelden materyal renk değişimiyle ulus görünümü. Varyantlar (model, ulus, materyal)
 * başına bir kez klonlanır ve aynı modeli kullanan tüm varlıklar paylaşır.
 */
export function applyNationLook(modelNode: TransformNode, nation: Nation, modelKey: string): void {
  if (!PALETTES[nation]) return;
  for (const m of modelNode.getChildMeshes(false)) {
    if (!(m instanceof Mesh) || !m.material) continue;
    const role = classify(m.material.name);
    if (role === "keep") continue;
    m.material = tinted(m.material, nation, role, modelKey);
  }
}
