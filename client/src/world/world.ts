import { GlowLayer, PointLight, Scene, TransformNode } from "@babylonjs/core";
import { WORLD_BOUNDS, getWorldHeight } from "@trwebko/shared";
import { buildCity } from "./city";
import { buildSky } from "./sky";
import { buildTerrain } from "./terrain";

export { WORLD_BOUNDS };

/** (x, z) noktasındaki arazi yüksekliği. Görsel amaçlıdır; sunucu şimdilik düz zemin varsayar. */
export function getGroundHeight(x: number, z: number): number {
  return getWorldHeight(x, z);
}

/**
 * M1 dünyası: arazi + şehir (sur, kapı, bina, meşale) + ağaç/kaya + gökyüzü/sis.
 * Eski yuvarlak arena zeminini kaldırır; sütun/halka süsleri ve Anvil kalır.
 * Oyuncu görsellerinin y'sini her kare `getGroundHeight` ile ayarlar (sunucu y'sine güvenilmez).
 */
export function buildWorld(scene: Scene): void {
  scene.getMeshByName("arenaGround")?.dispose();
  buildTerrain(scene);
  buildSky(scene);
  const city = buildCity(scene);
  // Sütun meşalelerinin PointLight'ı sur/kule yüzeylerini yakıyor; şehir taşlarını bu ışıklardan hariç tut.
  for (const gl of scene.effectLayers) {
    if (gl instanceof GlowLayer) city.litSensitive.forEach((m) => gl.addExcludedMesh(m));
  }
  for (const l of scene.lights) {
    if (l instanceof PointLight) l.excludedMeshes.push(...city.litSensitive);
  }

  const t0 = performance.now();
  scene.onBeforeRenderObservable.add(() => city.update((performance.now() - t0) / 1000));

  // ArenaScene oyuncu kökleri `player_<id>` adlı TransformNode'dur; interpolasyondan sonra y'yi araziye oturt.
  scene.onBeforeCameraRenderObservable.add(() => {
    for (const n of scene.transformNodes) {
      if (!n.name.startsWith("player_")) continue;
      adjustToGround(n);
    }
  });
}

function adjustToGround(node: TransformNode): void {
  const lying = node.rotation.z > 0.8; // ölü varlık yatıyor (ArenaScene.playAction)
  node.position.y = getGroundHeight(node.position.x, node.position.z) + (lying ? 0.35 : 0);
}
