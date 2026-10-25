import {
  AbstractMesh,
  AnimationGroup,
  AssetContainer,
  Mesh,
  PBRMaterial,
  Scene,
  SceneLoader,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { CharacterClass, Nation, PlayerPublicState } from "@trwebko/shared";

export type EntityAnimState = "IDLE" | "RUN" | "ATTACK" | "DEAD";

interface LoadedClips {
  idle?: AnimationGroup;
  run?: AnimationGroup;
  attack?: AnimationGroup;
  dead?: AnimationGroup;
}

interface CandidateModel {
  folder: string;
  file: string;
  targetHeight: number;
  nativeSkinnedHeight?: number;
  rotYOffset: number;
}

const CONTAINER_CACHE = new Map<string, Promise<AssetContainer | null>>();

/**
 * M2 (MASTER_PLAN & client/public/models/manifest.json):
 * 1) Önce `/models/characters/*.glb` ve `/models/monsters/*.glb` (iskeletli CC0 Quaternius modelleri),
 * 2) Yoksa `/models/ai/*.glb` (RTX 5060 Ti TRELLIS.2 AI 3D modelleri) yükler.
 * 3) `AssetContainer` önbelleği ile aynı GLB'yi belleğe yalnız 1 kez yükler ve `instantiateModelsToScene` ile çoğaltır.
 * 4) İskeletli modellerde `manifest.json` içindeki `approxHeightMeters` değerine göre ölçekler ve `alwaysSelectAsActiveMesh`
 *    ile `gltfpack` `inverseBindMatrix` kırpılmasını önler; iskeletsiz AI 3D modellerde prosedürel kök animasyonu çalıştırır.
 */
export class AnimatedEntityController {
  private clips: LoadedClips = {};
  private currentState: EntityAnimState = "IDLE";
  private hasGlbModel = false;
  private hasSkeletalClips = false;
  private modelPivot: TransformNode | null = null;
  private phase = Math.random() * Math.PI * 2;
  private disposed = false;

  constructor(
    private readonly scene: Scene,
    private readonly shadowGenerator: ShadowGenerator,
    private readonly root: TransformNode,
    private readonly fallbackRoot: TransformNode,
    private readonly state: PlayerPublicState
  ) {
    void this.loadBestAvailableGlb();
  }

  public get isUsingGlbRig(): boolean {
    return this.hasGlbModel;
  }

  private resolveCandidates(): CandidateModel[] {
    const id = this.state.id.toLowerCase();
    const name = this.state.name.toLowerCase();
    const mType = (this.state.monsterType ?? "").toLowerCase();

    // Kurt / Lycan / Bulcan -> Önce iskeletli monsters/wolf.glb (native 2.70m), yoksa ai/wolf.glb
    if (
      mType === "wolf" ||
      name.includes("wolf") ||
      name.includes("lycan") ||
      name.includes("bulcan") ||
      name.includes("kurt") ||
      id.includes("wolf") ||
      id.includes("lycan")
    ) {
      return [
        {
          folder: "/models/monsters/",
          file: "wolf.glb",
          targetHeight: 1.25,
          nativeSkinnedHeight: 2.7,
          rotYOffset: 0,
        },
        { folder: "/models/ai/", file: "wolf.glb", targetHeight: 1.45, rotYOffset: -Math.PI / 2 },
      ];
    }

    // Worm / Slime -> monsters/slime_green.glb (native 1.91m)
    if (
      mType === "worm" ||
      mType === "slime" ||
      name.includes("worm") ||
      name.includes("slime") ||
      id.includes("worm")
    ) {
      return [
        {
          folder: "/models/monsters/",
          file: "slime_green.glb",
          targetHeight: 1.05,
          nativeSkinnedHeight: 1.91,
          rotYOffset: 0,
        },
      ];
    }

    // Kecoon / Goblin -> monsters/goblin.glb (native 2.95m), yoksa ai/mon_goblin.glb
    if (
      mType === "goblin" ||
      name.includes("kecoon") ||
      name.includes("goblin") ||
      id.includes("kecoon") ||
      id.includes("goblin")
    ) {
      return [
        {
          folder: "/models/monsters/",
          file: "goblin.glb",
          targetHeight: 1.45,
          nativeSkinnedHeight: 2.95,
          rotYOffset: 0,
        },
        { folder: "/models/ai/", file: "mon_goblin.glb", targetHeight: 1.45, rotYOffset: Math.PI },
      ];
    }

    // Skeleton / İskelet -> monsters/skeleton.glb (native 5.00m), yoksa ai/mon_skeleton.glb
    if (
      mType === "skeleton" ||
      name.includes("skeleton") ||
      name.includes("iskelet") ||
      id.includes("skeleton")
    ) {
      return [
        {
          folder: "/models/monsters/",
          file: "skeleton.glb",
          targetHeight: 1.95,
          nativeSkinnedHeight: 5.0,
          rotYOffset: 0,
        },
        { folder: "/models/ai/", file: "mon_skeleton.glb", targetHeight: 1.95, rotYOffset: Math.PI },
      ];
    }

    // Dev Örümcek / Spider -> ai/mon_spider.glb
    if (
      mType === "spider" ||
      name.includes("spider") ||
      name.includes("örümcek") ||
      name.includes("orumcek") ||
      id.includes("spider")
    ) {
      return [
        { folder: "/models/ai/", file: "mon_spider.glb", targetHeight: 1.35, rotYOffset: Math.PI },
      ];
    }

    // Yaban Domuzu / Boar -> ai/mon_boar.glb
    if (mType === "boar" || name.includes("boar") || name.includes("domuz") || id.includes("boar")) {
      return [
        { folder: "/models/ai/", file: "mon_boar.glb", targetHeight: 1.25, rotYOffset: Math.PI },
      ];
    }

    // Orc / Uruk / Brute / Karus Mankeni -> monsters/orc_brute.glb (native 3.06m), yoksa ai/mon_orc.glb
    if (
      mType === "orc" ||
      name.includes("orc") ||
      name.includes("ork") ||
      name.includes("uruk") ||
      name.includes("brute") ||
      id.includes("orc") ||
      (this.state.isNpc && this.state.nation === Nation.KARUS)
    ) {
      return [
        {
          folder: "/models/monsters/",
          file: "orc_brute.glb",
          targetHeight: 2.1,
          nativeSkinnedHeight: 3.06,
          rotYOffset: 0,
        },
        { folder: "/models/ai/", file: "mon_orc.glb", targetHeight: 2.15, rotYOffset: Math.PI },
      ];
    }

    // Zombie / Ghoul -> monsters/zombie.glb (native 1.19m)
    if (
      mType === "zombie" ||
      mType === "ghoul" ||
      name.includes("zombie") ||
      name.includes("ghoul") ||
      id.includes("zombie")
    ) {
      return [
        {
          folder: "/models/monsters/",
          file: "zombie.glb",
          targetHeight: 1.85,
          nativeSkinnedHeight: 1.19,
          rotYOffset: 0,
        },
        { folder: "/models/ai/", file: "mon_ghoul.glb", targetHeight: 1.9, rotYOffset: Math.PI },
      ];
    }

    // Demon / Boss -> monsters/demon.glb (native 2.94m)
    if (mType === "demon" || name.includes("demon") || name.includes("boss") || id.includes("demon")) {
      return [
        {
          folder: "/models/monsters/",
          file: "demon.glb",
          targetHeight: 2.25,
          nativeSkinnedHeight: 2.94,
          rotYOffset: 0,
        },
      ];
    }

    // Dragon / Wyvern -> monsters/dragon.glb (native 2.83m)
    if (mType === "dragon" || name.includes("dragon") || name.includes("wyvern") || id.includes("dragon")) {
      return [
        {
          folder: "/models/monsters/",
          file: "dragon.glb",
          targetHeight: 2.5,
          nativeSkinnedHeight: 2.83,
          rotYOffset: 0,
        },
      ];
    }

    // Oyuncu Karakterleri: Rogue -> characters/rogue.glb (native 2.75m), Warrior -> characters/monarch.glb (native 1.88m)
    if (this.state.charClass === CharacterClass.ROGUE) {
      return [
        {
          folder: "/models/characters/",
          file: "rogue.glb",
          targetHeight: 1.88,
          nativeSkinnedHeight: 2.75,
          rotYOffset: 0,
        },
        { folder: "/models/ai/", file: "chr_rogue.glb", targetHeight: 1.95, rotYOffset: Math.PI },
      ];
    }

    if (this.state.isNpc && this.state.nation === Nation.EL_MORAD) {
      return [
        {
          folder: "/models/characters/",
          file: "adventurer.glb",
          targetHeight: 1.92,
          nativeSkinnedHeight: 1.83,
          rotYOffset: 0,
        },
        {
          folder: "/models/characters/",
          file: "monarch.glb",
          targetHeight: 1.95,
          nativeSkinnedHeight: 1.88,
          rotYOffset: 0,
        },
      ];
    }

    return [
      {
        folder: "/models/characters/",
        file: "monarch.glb",
        targetHeight: 1.95,
        nativeSkinnedHeight: 1.88,
        rotYOffset: 0,
      },
      {
        folder: "/models/characters/",
        file: "adventurer.glb",
        targetHeight: 1.9,
        nativeSkinnedHeight: 1.83,
        rotYOffset: 0,
      },
      { folder: "/models/ai/", file: "chr_warrior.glb", targetHeight: 2.05, rotYOffset: Math.PI },
      { folder: "/models/ai/", file: "knight.glb", targetHeight: 2.05, rotYOffset: Math.PI },
    ];
  }

  private static loadCachedContainer(
    scene: Scene,
    folder: string,
    file: string
  ): Promise<AssetContainer | null> {
    const key = `${folder}${file}`;
    const existing = CONTAINER_CACHE.get(key);
    if (existing) return existing;

    const promise = (async (): Promise<AssetContainer | null> => {
      try {
        const bustUrl = `${key}?v=3`;
        const headRes = await fetch(bustUrl, { method: "HEAD", cache: "no-store" });
        if (!headRes.ok) return null;
        const ct = headRes.headers.get("content-type") ?? "";
        if (ct.includes("text/html")) return null;
        const container = await SceneLoader.LoadAssetContainerAsync(
          folder,
          `${file}?v=3`,
          scene,
          null,
          ".glb"
        );
        // gltfpack düz renkli PBR materyallerinde IBL olmadan metalik zırhların simsiyah görünmesini önle
        for (const mat of container.materials) {
          if (mat instanceof PBRMaterial) {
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
      } catch {
        return null;
      }
    })();

    CONTAINER_CACHE.set(key, promise);
    return promise;
  }

  /**
   * `manifest.json` içindeki klip listesine göre öncelik sırasıyla en uygun animasyonu seçer;
   * `Idle_Gun_Shoot` veya `Idle_HitReact` gibi istenmeyen alt klipleri dışlar.
   */
  private static pickBestClip(
    groups: AnimationGroup[],
    priorities: string[],
    excludes: string[] = []
  ): AnimationGroup | undefined {
    const cleanGroups = groups.filter((ag) => {
      const lower = ag.name.toLowerCase();
      return !excludes.some((ex) => lower.includes(ex));
    });

    for (const pat of priorities) {
      const found = cleanGroups.find((ag) => ag.name.toLowerCase().includes(pat));
      if (found) return found;
    }
    return undefined;
  }

  private async loadBestAvailableGlb(): Promise<void> {
    const candidates = this.resolveCandidates();
    for (const cand of candidates) {
      const container = await AnimatedEntityController.loadCachedContainer(
        this.scene,
        cand.folder,
        cand.file
      );
      if (this.disposed || this.root.isDisposed()) return;
      if (!container) continue;

      const instantiated = container.instantiateModelsToScene(
        (sourceName) => `${this.state.id}_${sourceName}`,
        false
      );
      if (instantiated.rootNodes.length === 0) continue;

      const pivot = new TransformNode(`glbPivot_${this.state.id}`, this.scene);
      pivot.parent = this.root;

      const modelNode = new TransformNode(`glbModel_${this.state.id}`, this.scene);
      modelNode.parent = pivot;

      for (const rn of instantiated.rootNodes) {
        rn.parent = modelNode;
      }

      const childMeshes = modelNode.getChildMeshes(false);
      for (const m of childMeshes) {
        m.isPickable = false;
        m.alwaysSelectAsActiveMesh = true;
        if (m instanceof Mesh && m.getTotalVertices() > 0) {
          this.shadowGenerator.addShadowCaster(m);
        }
      }

      const groups = instantiated.animationGroups;
      for (const ag of groups) {
        ag.stop();
      }

      this.clips.idle = AnimatedEntityController.pickBestClip(
        groups,
        ["idle_sword", "attacking_idle", "skeleton_idle", "man_idle", "flying_idle", "|idle", "idle"],
        ["gun", "shoot", "hit", "jump", "duck"]
      );
      this.clips.run = AnimatedEntityController.pickBestClip(
        groups,
        [
          "|run",
          "skeleton_running",
          "man_run",
          "gallop",
          "fast_flying",
          "dragon_flying",
          "bat_flying",
          "run",
          "walk",
        ],
        ["gun", "shoot", "back", "left", "right", "jump", "attack"]
      );
      this.clips.attack = AnimatedEntityController.pickBestClip(
        groups,
        [
          "sword_slash",
          "man_swordslash",
          "dagger_attack",
          "skeleton_attack",
          "dragon_attack",
          "bat_attack",
          "idle_attack",
          "bite_front",
          "|attack",
          "attack",
          "weapon",
          "punch",
          "headbutt",
        ],
        ["recieve", "react", "idle_gun"]
      );
      this.clips.dead = AnimatedEntityController.pickBestClip(
        groups,
        ["|death", "skeleton_death", "man_death", "dragon_death", "bat_death", "death", "dead", "die"],
        []
      );

      if (!this.clips.idle && groups.length > 0) {
        this.clips.idle = groups[0];
      }

      this.hasSkeletalClips = groups.length > 0;

      // Boyutu ve taban yüksekliğini (ayaklar y=0) otomatik normalize et
      this.normalizeBounds(
        modelNode,
        childMeshes,
        cand.targetHeight,
        cand.nativeSkinnedHeight,
        cand.rotYOffset,
        this.hasSkeletalClips
      );

      this.modelPivot = pivot;
      this.hasGlbModel = true;

      // Prosedürel yedek gövde ve silah meshlerini gizle (GLB karakterlerin kendi elinde 3B silahı vardır)
      this.root.metadata = { glbActive: true };
      this.fallbackRoot.metadata = { glbActive: true };
      for (const tn of this.fallbackRoot.getChildTransformNodes(false)) {
        tn.metadata = { glbActive: true };
      }
      for (const fm of this.fallbackRoot.getChildMeshes(false)) {
        fm.isVisible = false;
      }
      this.playState("IDLE", true);
      return;
    }
  }

  private normalizeBounds(
    modelNode: TransformNode,
    meshes: AbstractMesh[],
    targetHeight: number,
    nativeSkinnedHeight: number | undefined,
    rotYOffset: number,
    isSkinned: boolean
  ): void {
    if (meshes.length === 0) return;

    // İskeletli CC0 Quaternius modellerinde `gltfpack` her parçanın (`Feet`, `Legs`, `Body`, `Head`)
    // konum/ölçeğini `inverseBindMatrices` içine gömdüğü için GPU'da tam `approxHeightMeters` boyunda çizilir.
    if (isSkinned && nativeSkinnedHeight && nativeSkinnedHeight > 0) {
      const scale = targetHeight / nativeSkinnedHeight;
      modelNode.scaling.setAll(scale);
      modelNode.rotation.y = rotYOffset;
      modelNode.position.set(0, 0, 0);
      return;
    }

    modelNode.computeWorldMatrix(true);
    let min = new Vector3(Infinity, Infinity, Infinity);
    let max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const m of meshes) {
      if (m.getTotalVertices() === 0) continue;
      m.computeWorldMatrix(true);
      const bi = m.getBoundingInfo().boundingBox;
      min = Vector3.Minimize(min, bi.minimumWorld);
      max = Vector3.Maximize(max, bi.maximumWorld);
    }

    const rawHeight = Math.max(0.1, max.y - min.y);
    const scale = targetHeight / rawHeight;
    modelNode.scaling.setAll(scale);
    modelNode.rotation.y = rotYOffset;
    const centerX = (min.x + max.x) * 0.5;
    const centerZ = (min.z + max.z) * 0.5;
    modelNode.position.set(-centerX * scale, -min.y * scale, -centerZ * scale);
  }

  public playState(next: EntityAnimState, force = false): void {
    if (!this.hasGlbModel || !this.hasSkeletalClips) return;
    if (!force && this.currentState === next) return;
    this.currentState = next;

    const all = [this.clips.idle, this.clips.run, this.clips.attack, this.clips.dead];
    for (const c of all) {
      if (c && c.isPlaying) c.stop();
    }

    if (next === "DEAD" && this.clips.dead) {
      this.clips.dead.start(false, 1.0);
    } else if (next === "ATTACK" && this.clips.attack) {
      this.clips.attack.start(false, 1.25);
    } else if (next === "RUN" && this.clips.run) {
      this.clips.run.start(true, 1.15);
    } else if (this.clips.idle) {
      this.clips.idle.start(true, 1.0);
    }
  }

  /**
   * TRELLIS.2 gibi iskeletsiz (`animations: 0`) yüksek detaylı GLB modeller için
   * canlı prosedürel hareket, saldırı atılması (lunge) ve nefes alma animasyonu.
   */
  public updateProceduralMotion(
    dt: number,
    isMoving: boolean,
    attackProgress: number | null,
    dead: boolean
  ): void {
    if (!this.hasGlbModel || this.hasSkeletalClips || !this.modelPivot) return;

    if (dead) {
      this.modelPivot.rotation.z += (Math.PI / 2 - this.modelPivot.rotation.z) * 0.2;
      this.modelPivot.position.y += (0.25 - this.modelPivot.position.y) * 0.2;
      return;
    }

    if (isMoving) {
      this.phase += dt * 13.5;
      const s = Math.sin(this.phase);
      this.modelPivot.position.y = Math.abs(s) * 0.14;
      this.modelPivot.rotation.z = s * 0.085;
      this.modelPivot.rotation.x = 0.14;
    } else {
      this.phase += dt * 2.4;
      const breath = Math.sin(this.phase);
      this.modelPivot.position.y = Math.max(0, breath * 0.025);
      this.modelPivot.rotation.z *= 0.82;
      this.modelPivot.rotation.x = breath * 0.025;
    }

    if (attackProgress !== null) {
      const lunge = Math.sin(attackProgress * Math.PI);
      this.modelPivot.position.z = lunge * 0.42;
      this.modelPivot.rotation.x = lunge * 0.38;
      this.modelPivot.rotation.y = Math.sin(attackProgress * Math.PI * 2) * 0.32;
    } else {
      this.modelPivot.position.z *= 0.82;
      this.modelPivot.rotation.y *= 0.82;
    }
  }

  public dispose(): void {
    this.disposed = true;
    const all = [this.clips.idle, this.clips.run, this.clips.attack, this.clips.dead];
    for (const c of all) {
      c?.dispose();
    }
    this.modelPivot?.dispose();
  }
}
