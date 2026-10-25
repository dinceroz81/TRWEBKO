import { AssetContainer, PBRMaterial, Scene, SceneLoader } from "@babylonjs/core";

const CONTAINER_CACHE = new Map<string, Promise<AssetContainer | null>>();

export interface ContainerOptions {
  /** gltfpack düz renkli PBR materyallerinde IBL olmadan simsiyah görünmeyi önleyen parlaklık düzeltmesi. */
  brighten?: boolean;
}

/**
 * Aynı GLB'yi belleğe yalnız bir kez yükler (`AssetContainer` önbelleği); varlıklar
 * `instantiateModelsToScene` ile çoğaltılır. Dosya yoksa (Vite SPA fallback'i HTML döner) `null`.
 */
export function loadCachedContainer(
  scene: Scene,
  folder: string,
  file: string,
  opts: ContainerOptions = { brighten: true }
): Promise<AssetContainer | null> {
  const key = `${folder}${file}`;
  const existing = CONTAINER_CACHE.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<AssetContainer | null> => {
    try {
      const bustUrl = `${key}?v=3`;
      const headRes = await fetch(bustUrl, { method: "HEAD", cache: "no-store" });
      if (!headRes.ok) {
        console.warn(`[MODEL_CACHE] HEAD failed for ${bustUrl} (${headRes.status})`);
        return null;
      }
      const ct = headRes.headers.get("content-type") ?? "";
      if (ct.includes("text/html")) {
        console.warn(`[MODEL_CACHE] Got text/html for ${bustUrl}`);
        return null;
      }
      const container = await SceneLoader.LoadAssetContainerAsync(folder, file, scene, null, ".glb");
      console.log(`[MODEL_CACHE] Successfully loaded container for ${key}, meshes: ${container.meshes.length}`);
      if (opts.brighten) {
        for (const mat of container.materials) {
          if (!(mat instanceof PBRMaterial)) continue;
          mat.metallic = Math.min(mat.metallic ?? 0.2, 0.25);
          mat.roughness = Math.max(mat.roughness ?? 0.65, 0.55);
          if (!mat.albedoTexture && mat.albedoColor) {
            const c = mat.albedoColor;
            if (c.r + c.g + c.b < 0.75) {
              mat.albedoColor.set(
                Math.min(1, Math.pow(Math.max(0.04, c.r), 0.58) * 1.15),
                Math.min(1, Math.pow(Math.max(0.04, c.g), 0.58) * 1.15),
                Math.min(1, Math.pow(Math.max(0.04, c.b), 0.58) * 1.15)
              );
            }
          }
        }
      }
      return container;
    } catch (e) {
      console.error(`[MODEL_CACHE_ERR] Failed loading ${key}:`, e);
      return null;
    }
  })();

  CONTAINER_CACHE.set(key, promise);
  return promise;
}
