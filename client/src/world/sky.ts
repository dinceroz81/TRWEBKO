import { Color3, GlowLayer, Mesh, MeshBuilder, Scene, StandardMaterial, Texture } from "@babylonjs/core";

/** Alacakaranlık gökyüzü kubbesi (tex_sky_dusk.png) + dünyaya uygun sis. */
export function buildSky(scene: Scene): Mesh {
  // ArenaScene'in eski kubbesi yerine geçer
  scene.getMeshByName("skyDome")?.dispose();

  const dome = MeshBuilder.CreateSphere(
    "worldSkyDome",
    { diameter: 900, segments: 32, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  dome.isPickable = false;
  dome.infiniteDistance = true;
  const mat = new StandardMaterial("worldSkyMat", scene);
  mat.backFaceCulling = false;
  mat.disableLighting = true;
  mat.fogEnabled = false;
  const tex = new Texture("/assets/tex_sky_dusk.png", scene);
  tex.vScale = -1;
  mat.emissiveTexture = tex;
  dome.material = mat;
  for (const layer of scene.effectLayers) {
    if (layer instanceof GlowLayer) layer.addExcludedMesh(dome);
  }

  // Sis: ufuktaki gün batımı tonuna yakın; uzaktaki dağlar gökyüzüne karışsın
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0072;
  scene.fogColor = new Color3(0.27, 0.21, 0.3);
  scene.clearColor.set(0.27, 0.21, 0.3, 1);
  return dome;
}
