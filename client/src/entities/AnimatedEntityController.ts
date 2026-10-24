import {
  AbstractMesh,
  AnimationGroup,
  AssetContainer,
  Mesh,
  Scene,
  SceneLoader,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { CharacterClass, PlayerPublicState } from "@trwebko/shared";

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
  rotYOffset: number;
}

const CONTAINER_CACHE = new Map<string, Promise<AssetContainer | null>>();

/**
 * M2 (MASTER_PLAN & AI3D_EVAL):
 * 1) Önce `/models/characters/*.glb` veya `/models/monsters/*.glb` (iskeletli CC0 modelleri),
 * 2) Yoksa `/models/ai/knight.glb` ve `/models/ai/wolf.glb` (RTX 5060 Ti TRELLIS.2 AI 3D modelleri) yükler.
 * 3) `AssetContainer` önbelleği ile aynı GLB'yi belleğe yalnız 1 kez yükler ve `instantiateModelsToScene` ile çoğaltır.
 * 4) İskeletsiz AI 3D modellerde (`animations: 0`) koşma zıplaması, sağa-sola adım salınımı, ileri atılma (lunge)
 *    ve nefes alma prosedürel kök animasyonlarını çalıştırır.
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

    // Kurt / Lycan / Bulcan / Dummy_1-2 -> Önce monsters/lycan.glb, yoksa ai/wolf.glb
    if (
      name.includes("wolf") ||
      name.includes("lycan") ||
      name.includes("bulcan") ||
      id.includes("wolf") ||
      id.includes("lycan") ||
      id === "dummy_1" ||
      id === "dummy_2"
    ) {
      return [
        { folder: "/models/monsters/", file: "lycan.glb", targetHeight: 1.55, rotYOffset: 0 },
        { folder: "/models/ai/", file: "wolf.glb", targetHeight: 1.45, rotYOffset: -Math.PI / 2 },
      ];
    }

    // Worm / Kecoon -> Özel GLB varsa yükle, yoksa eklemli Worm/Kecoon rig'i çalışsın
    if (name.includes("worm") || id.includes("worm")) {
      return [{ folder: "/models/monsters/", file: "worm.glb", targetHeight: 1.3, rotYOffset: 0 }];
    }
    if (name.includes("kecoon") || id.includes("kecoon")) {
      return [
        { folder: "/models/monsters/", file: "kecoon.glb", targetHeight: 1.5, rotYOffset: 0 },
      ];
    }

    // Oyuncu Karakterleri & Şövalye Kuklaları -> Önce iskeletli CC0, yoksa TRELLIS.2 ai/knight.glb
    const charFile = this.state.charClass === CharacterClass.ROGUE ? "rogue.glb" : "warrior.glb";
    return [
      { folder: "/models/characters/", file: charFile, targetHeight: 2.1, rotYOffset: 0 },
      { folder: "/models/ai/", file: "knight.glb", targetHeight: 2.15, rotYOffset: Math.PI },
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
        const headRes = await fetch(key, { method: "HEAD" });
        if (!headRes.ok) return null;
        const ct = headRes.headers.get("content-type") ?? "";
        if (ct.includes("text/html")) return null;
        return await SceneLoader.LoadAssetContainerAsync(folder, file, scene);
      } catch {
        return null;
      }
    })();

    CONTAINER_CACHE.set(key, promise);
    return promise;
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

      // Tüm alt meshleri gölgeye ekle ve tıklamayı ana kapsüle bırak
      const childMeshes = modelNode.getChildMeshes(false);
      for (const m of childMeshes) {
        m.isPickable = false;
        if (m instanceof Mesh && m.getTotalVertices() > 0) {
          this.shadowGenerator.addShadowCaster(m);
        }
      }

      // Boyutu ve taban yüksekliğini (ayaklar y=0) otomatik normalize et
      this.normalizeBounds(modelNode, childMeshes, cand.targetHeight, cand.rotYOffset);

      // İskelet animasyon gruplarını eşle
      for (const ag of instantiated.animationGroups) {
        ag.stop();
        const n = ag.name.toLowerCase();
        if (n.includes("idle") || n.includes("stand") || n.includes("wait")) {
          this.clips.idle = ag;
        } else if (n.includes("run") || n.includes("walk") || n.includes("move")) {
          this.clips.run = ag;
        } else if (
          n.includes("attack") ||
          n.includes("slash") ||
          n.includes("hit") ||
          n.includes("bite")
        ) {
          this.clips.attack = ag;
        } else if (n.includes("dead") || n.includes("die") || n.includes("death")) {
          this.clips.dead = ag;
        }
      }

      if (!this.clips.idle && instantiated.animationGroups.length > 0) {
        this.clips.idle = instantiated.animationGroups[0];
      }

      this.hasSkeletalClips = instantiated.animationGroups.length > 0;
      this.modelPivot = pivot;
      this.hasGlbModel = true;

      // Prosedürel yedek gövdeyi gizle
      this.fallbackRoot.setEnabled(false);
      this.playState("IDLE", true);
      return;
    }
  }

  private normalizeBounds(
    modelNode: TransformNode,
    meshes: AbstractMesh[],
    targetHeight: number,
    rotYOffset: number
  ): void {
    if (meshes.length === 0) return;
    modelNode.computeWorldMatrix(true);
    let min = new Vector3(Infinity, Infinity, Infinity);
    let max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const m of meshes) {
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
