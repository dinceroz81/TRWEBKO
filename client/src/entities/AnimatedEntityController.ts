import {
  AbstractMesh,
  Mesh,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { Nation, PlayerPublicState } from "@trwebko/shared";
import { resolveClips } from "./animation/clipResolver";
import { CandidateModel, resolveModelCandidates, resolveWeapons, usesNationLook } from "./animation/classModelMap";
import { EntityAnimator } from "./animation/EntityAnimator";
import { loadCachedContainer } from "./animation/modelCache";
import { applyNationLook } from "./animation/NationLook";
import { WeaponSocket } from "./animation/WeaponSocket";

/**
 * Varlık görünümü sahibi: iskeletli CC0 modeli (`/models/characters|monsters`) ya da AI modeli (`/models/ai`)
 * yükler, ulus rengini/silahları uygular ve animasyonu `EntityAnimator`'a devreder.
 * `ArenaScene` yalnızca `onAction/onHit/update/setWeaponGlow/despawn` çağırır.
 */
export class AnimatedEntityController {
  private animator: EntityAnimator | null = null;
  private socket: WeaponSocket | null = null;
  private hasGlbModel = false;
  private modelPivot: TransformNode | null = null;
  private disposed = false;
  private pendingDead = false;
  private lastStateDead: boolean | undefined;
  private pending: { glow?: string; grade?: number } = {};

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

  /** Demo/ayar: silah soketine erişim. */
  public get debugSocket(): WeaponSocket | null {
    return this.socket;
  }

  /** Hata ayıklama/demo: aktif animasyon durumu. */
  public get animState(): string {
    return this.animator?.currentState ?? "LOADING";
  }

  /** Elindeki silah kökleri (boş `Mesh`); `VfxManager.updateWeaponAura` için. Silah yoksa boş dizi. */
  public get weaponRoots(): Mesh[] {
    return this.socket?.weaponRoots ?? [];
  }

  /** Sunucudan ACTION: skill'e göre klip seçer, süreyi `animMs`'e sığdırır. */
  public onAction(skillId: number, animMs: number): void {
    this.animator?.onAction(skillId, animMs);
  }

  /** Sunucudan DAMAGE (bu varlık hedef). */
  public onHit(_crit = false): void {
    this.animator?.onHit();
  }

  /** ENTITY_DIED / ENTITY_RESPAWN ya da WORLD_STATE `dead` bayrağı. */
  public setDead(dead: boolean): void {
    this.pendingDead = dead;
    this.animator?.setDead(dead);
  }

  public setWeaponGlow(glow: string | undefined, grade: number | undefined): void {
    this.pending = { glow, grade };
    this.socket?.setGlow(glow, grade);
  }

  /** Her karede (interpolasyondan sonra) çağrılır. */
  public update(dt: number, dead: boolean): void {
    if (!this.animator) return;
    // WORLD_STATE bayrağı yalnızca değiştiğinde işlenir; ENTITY_DIED/RESPAWN ile verilen anlık durumu ezmez
    if (dead !== this.lastStateDead) {
      this.lastStateDead = dead;
      this.animator.setDead(dead);
    }
    this.animator.update(dt);
  }

  /**
   * Varlık dünyadan kalkarken kısa sönümleme; bitince `done` çağrılır (kök dispose'u çağırana ait).
   * GLB yoksa hemen çağrılır. Kendi gözlemcisiyle sürülür; çağıranın güncelleme döngüsüne ihtiyaç duymaz.
   */
  public despawn(done: () => void): void {
    const pivot = this.modelPivot;
    if (!this.hasGlbModel || !pivot || this.disposed) {
      done();
      return;
    }
    const meshes = pivot.getChildMeshes(false);
    let t = 0;
    const obs = this.scene.onBeforeRenderObservable.add(() => {
      t += this.scene.getEngine().getDeltaTime() / 1000;
      const k = Math.max(0, 1 - t / 0.5);
      for (const m of meshes) m.visibility = Math.min(m.visibility, k);
      pivot.scaling.setAll(0.9 + 0.1 * k);
      if (k <= 0) {
        this.scene.onBeforeRenderObservable.remove(obs);
        done();
      }
    });
  }

  private async loadBestAvailableGlb(): Promise<void> {
    const candidates = resolveModelCandidates(this.state);
    for (const cand of candidates) {
      const container = await loadCachedContainer(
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
        m.isVisible = true;
        m.visibility = 1;
        if (m instanceof Mesh && m.getTotalVertices() > 0) {
          this.shadowGenerator.addShadowCaster(m);
        }
      }

      const groups = instantiated.animationGroups;
      for (const ag of groups) {
        ag.stop();
      }
      const resolved = groups.length > 0 ? resolveClips(groups) : null;
      const skeletal = resolved !== null;

      if (usesNationLook(this.state, cand)) {
        applyNationLook(modelNode, this.state.nation, cand.file);
      }

      // Boyutu ve taban yüksekliğini (ayaklar y=0) otomatik normalize et
      this.normalizeBounds(
        modelNode,
        childMeshes,
        cand.targetHeight,
        cand.nativeSkinnedHeight,
        cand.rotYOffset,
        skeletal
      );

      this.modelPivot = pivot;
      this.hasGlbModel = true;

      // Prosedürel yedek gövde/meshleri yalnızca yaratıklar için gizle; oyuncu zırhı her zaman korunur
      if (this.state.nation === Nation.MONSTER) {
        this.root.metadata = { glbActive: true };
        this.fallbackRoot.metadata = { glbActive: true };
        for (const tn of this.root.getChildTransformNodes(false)) {
          if (tn !== pivot && !tn.isDescendantOf(pivot)) {
            tn.metadata = { glbActive: true };
          }
        }
        for (const fm of this.root.getChildMeshes(false)) {
          if (fm !== pivot && !fm.isDescendantOf(pivot)) {
            fm.isVisible = false;
            fm.setEnabled(false);
          }
        }
      }

      // Silah soketi (yalnızca iskeletli insansı karakterler)
      const weapons = skeletal ? resolveWeapons(this.state, cand) : [];
      if (weapons.length > 0) {
        this.socket = new WeaponSocket(this.scene, modelNode, this.state.id);
        this.socket.setGlow(this.pending.glow, this.pending.grade);
        void this.socket.equip(weapons);
      }

      this.animator = new EntityAnimator({
        scene: this.scene,
        root: this.root,
        pivot,
        clips: resolved,
        fadeOnDeath: this.state.nation === Nation.MONSTER,
        socket: this.socket,
      });
      this.animator.setDead(this.pendingDead || this.state.dead === true);
      this.animator.appear();
      console.log(`[ANIM_LOADED] ${this.state.id} GLB model ${cand.file} loaded! Child meshes under root:`, this.root.getChildMeshes(false).map(m => m.name));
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


    if (isSkinned && nativeSkinnedHeight && nativeSkinnedHeight > 0) {
      const scale = targetHeight / nativeSkinnedHeight;
      modelNode.scaling.setAll(scale);
      modelNode.rotation.y = rotYOffset;
      modelNode.position.set(0, 0, 0);
      return;
    }

    // Yerel sınırlar: minimum/maximum kullanarak modelin kendi yerel boyutlarını ölçüyoruz
    // bi.minimumWorld / maximumWorld kullanılırsa, oyuncunun dünya koordinatı yerel konuma eklenir ve karakter uçar!
    let min = new Vector3(Infinity, Infinity, Infinity);
    let max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const m of meshes) {
      if (m.getTotalVertices() === 0) continue;
      const bi = m.getBoundingInfo().boundingBox;
      min = Vector3.Minimize(min, bi.minimum);
      max = Vector3.Maximize(max, bi.maximum);
    }

    if (!Number.isFinite(min.y) || !Number.isFinite(max.y)) {
      min = new Vector3(-0.5, 0, -0.5);
      max = new Vector3(0.5, targetHeight, 0.5);
    }

    const rawHeight = Math.max(0.1, max.y - min.y);
    const scale = targetHeight / rawHeight;
    modelNode.scaling.setAll(scale);
    modelNode.rotation.y = rotYOffset;
    const centerX = (min.x + max.x) * 0.5;
    const centerZ = (min.z + max.z) * 0.5;
    modelNode.position.set(-centerX * scale, -min.y * scale, -centerZ * scale);
  }


  public dispose(): void {
    this.disposed = true;
    this.animator?.dispose();
    this.socket?.dispose();
    this.modelPivot?.dispose();
  }
}
