import { Color3, GlowLayer, Mesh, Scene, ShadowGenerator, TransformNode } from "@babylonjs/core";
import { WORLD_BOUNDS } from "@trwebko/shared";
import { buildCity } from "./city";
import { CullManager } from "./cull";
import { groundHeight } from "./heightFallback";
import { BatchStats } from "./models";
import { buildLake, buildMountainRing, buildOutskirts } from "./outskirts";
import { buildSky } from "./sky";
import { buildTerrain } from "./terrain";

export { WORLD_BOUNDS };
export { groundHeight as getGroundHeight } from "./heightFallback";

export interface WorldHandle {
  cull: CullManager;
  stats: BatchStats;
  /** Modeller (GLB) yüklenip örnekler yerleştirildiğinde çözülür. */
  ready: Promise<void>;
}

const WORLD_MESH = /^(arenaGround|city_|arena_|lake_|mountain_|wb_)/;

/**
 * KO ölçekli dünya (1200 m): chunk/LOD'lu splat arazi, surlar/kuleler/kapılar, AI modelli şehir (instancing),
 * dış dünya dekoru, göl, dağ halkası, sis ve gökyüzü. `LAYOUT_*` verisinden kurulur.
 * Oyuncu köklerinin (`player_<id>`) y'sini her kare araziye oturtur.
 */
export function buildWorld(scene: Scene, _shadowGenerator?: ShadowGenerator, glowLayer?: GlowLayer): WorldHandle {
  scene.getMeshByName("arenaGround")?.dispose();

  // Parlama katmanı bütün dünya mesh'lerini yeniden çizmesin (bütçe): dünya mesh'lerini hariç tut.
  const glowObs = glowLayer
    ? scene.onNewMeshAddedObservable.add((m) => {
        if (WORLD_MESH.test(m.name) && m instanceof Mesh) glowLayer.addExcludedMesh(m);
      })
    : null;

  // Sis: uzaklık kırpma ve dağ silueti için
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0014;
  scene.fogColor = new Color3(0.62, 0.6, 0.68);
  if (scene.activeCamera) scene.activeCamera.maxZ = 2600;

  buildSky(scene);
  buildTerrain(scene);
  buildLake(scene);
  buildMountainRing(scene);

  const cull = new CullManager(scene);
  const stats: BatchStats = { meshes: 0, instances: 0 };
  const ready = Promise.all([buildCity(scene, cull, stats), buildOutskirts(scene, cull, stats)])
    .then(() => {
      cull.update();
    })
    .catch((e) => {
      console.error("[world] kurulum hatası", e);
    })
    .finally(() => {
      if (glowObs) scene.onNewMeshAddedObservable.remove(glowObs);
    });

  // ArenaScene oyuncu kökleri `player_<id>` adlı TransformNode'dur; interpolasyondan sonra y'yi araziye oturt.
  scene.onBeforeCameraRenderObservable.add(() => {
    for (const n of scene.transformNodes) {
      if (n.name.startsWith("player_")) adjustToGround(n);
    }
  });

  return { cull, stats, ready };
}

function adjustToGround(node: TransformNode): void {
  const lying = node.rotation.z > 0.8; // ölü varlık yatıyor (ArenaScene.playAction)
  node.position.y = groundHeight(node.position.x, node.position.z) + (lying ? 0.35 : 0);
}
