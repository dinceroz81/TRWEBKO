import { PBRMaterial, Scene, Texture } from "@babylonjs/core";

const DIR = "/assets/pbr_packed/";

function tex(scene: Scene, file: string): Texture {
  const t = new Texture(DIR + file, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 8;
  return t;
}

/**
 * `tools/pack_pbr.py` çıktısı (ambientCG CC0): `<key>_color.jpg`, `<key>_normal.jpg`, `orm_<key>.jpg` (R=AO, G=pürüzlülük).
 * Mipmap + anisotropik filtre açık; IBL (HDRI) ile aydınlanır.
 */
export function pbrPacked(scene: Scene, name: string, key: string): PBRMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoTexture = tex(scene, `${key}_color.jpg`);
  m.bumpTexture = tex(scene, `${key}_normal.jpg`);
  m.metallicTexture = tex(scene, `orm_${key}.jpg`);
  m.useAmbientOcclusionFromMetallicTextureRed = true;
  m.useRoughnessFromMetallicTextureGreen = true;
  m.useMetallnessFromMetallicTextureBlue = true;
  m.metallic = 1;
  m.roughness = 1;
  m.directIntensity = 1.15;
  return m;
}
