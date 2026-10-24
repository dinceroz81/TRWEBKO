import {
  AnimationGroup,
  Mesh,
  Scene,
  SceneLoader,
  ShadowGenerator,
  TransformNode,
} from "@babylonjs/core";
import { CharacterClass, PlayerPublicState } from "@trwebko/shared";

export type EntityAnimState = "IDLE" | "RUN" | "ATTACK" | "DEAD";

interface LoadedClips {
  idle?: AnimationGroup;
  run?: AnimationGroup;
  attack?: AnimationGroup;
  dead?: AnimationGroup;
}

/**
 * M2 (MASTER_PLAN): İskelet animasyonlu (.glb / .gltf) karakter ve yaratık yükleyici.
 * - `cloud/assets` veya yerel AI 3D tarafından `/models/characters/*.glb` ya da `/models/monsters/*.glb`
 *   altına bırakılan gerçek iskeletli GLB modellerini yükler ve `AnimationGroup` (Idle/Run/Attack/Dead) yönetir.
 * - İlgili GLB dosyası henüz diskte yoksa sessizce prosedürel eklemli `CharacterRig`'e (fallback) geri düşer.
 */
export class AnimatedEntityController {
  private clips: LoadedClips = {};
  private currentState: EntityAnimState = "IDLE";
  private hasGlbRig = false;
  private disposed = false;

  constructor(
    private readonly scene: Scene,
    private readonly shadowGenerator: ShadowGenerator,
    private readonly root: TransformNode,
    private readonly fallbackRoot: TransformNode,
    private readonly state: PlayerPublicState
  ) {
    void this.tryLoadCharacterOrMonsterGlb();
  }

  public get isUsingGlbRig(): boolean {
    return this.hasGlbRig;
  }

  private resolveCandidateGlbPath(): { folder: string; file: string } | null {
    const id = this.state.id.toLowerCase();
    const name = this.state.name.toLowerCase();

    if (id.startsWith("mob_") || name.includes("worm")) {
      return { folder: "/models/monsters/", file: "worm.glb" };
    }
    if (name.includes("kecoon")) {
      return { folder: "/models/monsters/", file: "kecoon.glb" };
    }
    if (name.includes("lycan") || name.includes("wolf")) {
      return { folder: "/models/monsters/", file: "lycan.glb" };
    }
    if (id.startsWith("dummy_")) {
      return { folder: "/models/monsters/", file: "dummy_knight.glb" };
    }
    if (this.state.charClass === CharacterClass.ROGUE) {
      return { folder: "/models/characters/", file: "rogue.glb" };
    }
    return { folder: "/models/characters/", file: "warrior.glb" };
  }

  private async tryLoadCharacterOrMonsterGlb(): Promise<void> {
    const candidate = this.resolveCandidateGlbPath();
    if (!candidate) return;

    try {
      // Önce HEAD ile dosyanın gerçekten var olup olmadığını kontrol et (404 konsol kirliliğini önler)
      const headRes = await fetch(`${candidate.folder}${candidate.file}`, { method: "HEAD" });
      if (!headRes.ok) return;
      const contentType = headRes.headers.get("content-type") ?? "";
      // Vite SPA fallback index.html döndürürse yükleme yapma
      if (contentType.includes("text/html")) return;

      const res = await SceneLoader.ImportMeshAsync(
        "",
        candidate.folder,
        candidate.file,
        this.scene
      );
      if (this.disposed || this.root.isDisposed()) {
        res.meshes.forEach((m) => m.dispose());
        return;
      }

      if (res.meshes.length === 0) return;

      const glbRoot = res.meshes[0];
      glbRoot.parent = this.root;
      glbRoot.position.set(0, 0, 0);

      for (const m of res.meshes) {
        m.isPickable = false;
        if (m instanceof Mesh && m.getTotalVertices() > 0) {
          this.shadowGenerator.addShadowCaster(m);
        }
      }

      for (const ag of res.animationGroups) {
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
          n.includes("punch")
        ) {
          this.clips.attack = ag;
        } else if (n.includes("dead") || n.includes("die") || n.includes("death")) {
          this.clips.dead = ag;
        }
      }

      if (!this.clips.idle && res.animationGroups.length > 0) {
        this.clips.idle = res.animationGroups[0];
      }

      // GLB başarıyla yüklendiyse prosedürel gövdeyi gizle
      this.fallbackRoot.setEnabled(false);
      this.hasGlbRig = true;
      this.playState("IDLE", true);
    } catch {
      // GLB henüz yoksa sessizce prosedürel eklemli CharacterRig kullanılmaya devam eder
    }
  }

  public playState(next: EntityAnimState, force = false): void {
    if (!this.hasGlbRig) return;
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

  public dispose(): void {
    this.disposed = true;
    const all = [this.clips.idle, this.clips.run, this.clips.attack, this.clips.dead];
    for (const c of all) {
      c?.dispose();
    }
  }
}
