import { Color3, GlowLayer, Mesh, MeshBuilder, Scene, StandardMaterial, Texture } from "@babylonjs/core";

/** Parlak mavi-beyaz bulutlu Moradon gökyüzü ve karlı dağ panoraması (tex_sky_mountains.png) + sıcak gün ışığı sisi. */
export function buildSky(scene: Scene): Mesh {
  scene.getMeshByName("skyDome")?.dispose();
  scene.getMeshByName("worldSkyDome")?.dispose();

  const dome = MeshBuilder.CreateSphere(
    "worldSkyDome",
    { diameter: 950, segments: 32, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  dome.isPickable = false;
  dome.infiniteDistance = true;
  const mat = new StandardMaterial("worldSkyMat", scene);
  mat.backFaceCulling = false;
  mat.disableLighting = true;
  mat.fogEnabled = false;
  const tex = new Texture("/assets/tex_sky_mountains.png", scene);
  tex.vScale = -1;
  mat.emissiveTexture = tex;
  dome.material = mat;
  for (const layer of scene.effectLayers) {
    if (layer instanceof GlowLayer) layer.addExcludedMesh(dome);
  }

  // Sıcak gün ışığı ufuk sisi (ART_DIRECTION.md)
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.002;
  scene.fogColor = new Color3(0.58, 0.56, 0.64);
  scene.clearColor.set(0.45, 0.56, 0.74, 1);
  return dome;
}
