import {
  ArcRotateCamera,
  Color3,
  Color4,
  Engine,
  GlowLayer,
  Matrix,
  Mesh,
  MeshBuilder,
  PointerEventTypes,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { Nation, PlayerPublicState } from "@trwebko/shared";
import { AnimatedEntityController } from "../entities/AnimatedEntityController";
import { ArticulatedJoints, CharacterRigBuilder } from "./CharacterRig";
import { initRender, type RenderHandle } from "../render";
import { groundHeight as getWorldHeight } from "../world/heightFallback";
import { buildWorld } from "../world/world";
import { VfxManager } from "./VfxManager";

interface PlayerVisual {
  root: TransformNode;
  bodyMesh: Mesh;
  weaponR: Mesh;
  weaponL: Mesh;
  joints: ArticulatedJoints;
  animCtrl: AnimatedEntityController;
  auraRoots: number;
  targetPosition: Vector3;
  targetRotationY: number;
  nameplateEl: HTMLDivElement;
  state: PlayerPublicState;
}

export class ArenaScene {
  public readonly engine: Engine;
  public readonly scene: Scene;
  public readonly camera: ArcRotateCamera;
  private readonly shadowGenerator: ShadowGenerator;
  private readonly glowLayer: GlowLayer;
  public readonly render: RenderHandle;
  private readonly rigBuilder: CharacterRigBuilder;
  private readonly vfx: VfxManager;
  private readonly playerVisuals = new Map<string, PlayerVisual>();
  private readonly nameplatesLayer: HTMLElement | null;
  private selfPlayerId: string | null = null;
  private currentTargetId: string | null = null;
  private moveMarker: Mesh;
  private targetRing: Mesh | null = null;
  private actionAnims = new Map<string, { start: number; ms: number }>();
  private weaponGlowKey = new Map<string, string>();
  private lootChests = new Map<string, { root: TransformNode; box: Mesh; lid: Mesh; lightRing: Mesh; hit: Mesh }>();
  private animatedBanners: Array<{ cloth: Mesh; baseRotY: number; phase: number }> = [];

  // --- Hold-to-Move (Sol Tık Basılı Tutarak Sürekli Hareket) & Çift Tık Hedef Saldırı ---
  private isHoldingLeft: boolean = false;
  private holdTargetX: number = 0;
  private holdTargetZ: number = 0;
  private lastHoldMoveSentAt: number = 0;
  private lastClickedEntityId: string | null = null;
  private lastEntityClickTime: number = 0;

  public onGroundClick?: (x: number, z: number) => void;
  public onEntityClick?: (targetId: string) => void;
  public onEntityDoubleClick?: (targetId: string) => void;
  public onLootClick?: (lootId: string) => void;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.engine = new Engine(this.canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });
    this.nameplatesLayer = document.getElementById("nameplates-layer");

    this.scene = new Scene(this.engine);
    (window as any).__SCENE = this.scene;
    (window as any).__ARENA = this;

    // Klasik KO Kamera Açısı (Karakteri üst-arkadan takip eden ArcRotateCamera)
    this.camera = new ArcRotateCamera(
      "koCamera",
      -Math.PI / 2,
      Math.PI / 2.52,
      7.2,
      new Vector3(0, 1.35, 0),
      this.scene
    );

    this.camera.lowerRadiusLimit = 2.0;
    this.camera.upperRadiusLimit = 18.0;
    this.camera.lowerBetaLimit = 0.22;
    this.camera.upperBetaLimit = Math.PI / 2.08;
    this.camera.wheelPrecision = 24;
    this.camera.panningSensibility = 0;
    this.camera.inertia = 0.72;
    this.camera.attachControl(this.canvas, true, false);

    if (this.camera.inputs.attached.pointers) {
      const ptrInput = this.camera.inputs.attached.pointers as unknown as { buttons: number[] };
      ptrInput.buttons = [2]; // Sadece Sağ Mouse Tuşu kamerayı döndürür
    }

    // +7 / +8 / +9 İtem Parlama (Glow) Katmanı ve Meşale Parlamaları
    this.glowLayer = new GlowLayer("koGlowLayer", this.scene, {
      mainTextureFixedSize: 512,
      blurKernelSize: 32,
    });
    this.glowLayer.intensity = 0.78;

    // Işık döngüsü, gölge, IBL, post-process ve kalite: client/src/render/** (tek giriş noktası)
    this.render = initRender(this.scene, this.camera, { quality: "auto" });
    this.shadowGenerator = this.render.shadowGenerator;


    // KO ölçekli dünya (client/src/world): arazi, şehir, dış dünya, göl, dağlar, sis
    buildWorld(this.scene, this.shadowGenerator, this.glowLayer);

    this.rigBuilder = new CharacterRigBuilder(this.scene, this.shadowGenerator);
    this.vfx = new VfxManager(this.scene);

    this.moveMarker = this.createMoveClickMarker();
    this.setupPointerInput();
    this.setupAnimatedBanners();

    // Render, İnterpolasyon ve İskelet/Eklem Animasyon Döngüsü
    this.scene.onBeforeRenderObservable.add(() => {
      const dt = this.engine.getDeltaTime() / 1000;
      this.updatePlayersInterpolation(dt);
      for (const chest of this.lootChests.values()) {
        chest.lightRing.rotation.y += dt * 1.8;
      }

      // Bayrakların rüzgârla gerçekçi ve birbirinden bağımsız (faz farklı) dalgalanması
      const nowSec = performance.now() / 1000;
      for (const b of this.animatedBanners) {
        const windA = Math.sin(nowSec * 2.6 + b.phase) * 0.22 + Math.cos(nowSec * 4.1 + b.phase * 1.4) * 0.08;
        const windB = Math.sin(nowSec * 3.3 + b.phase * 0.9) * 0.09;
        b.cloth.rotation.y = b.baseRotY + windA;
        b.cloth.rotation.z = windB;
        b.cloth.scaling.x = 1.0 + Math.sin(nowSec * 4.6 + b.phase) * 0.04;
      }

      // Sol tık basılı tutularak sürekli kayma (Hold-to-move): ~18 pkt/sn (55ms)
      if (this.isHoldingLeft) {
        const now = performance.now();
        if (now - this.lastHoldMoveSentAt >= 55) {
          this.lastHoldMoveSentAt = now;
          this.onGroundClick?.(this.holdTargetX, this.holdTargetZ);
        }
      }
    });

    this.engine.runRenderLoop(() => {
      this.scene.render();
    });

    window.addEventListener("resize", () => {
      this.engine.resize();
    });
  }

  private createMoveClickMarker(): Mesh {
    const marker = MeshBuilder.CreateTorus(
      "moveMarker",
      { diameter: 1.2, thickness: 0.1, tessellation: 24 },
      this.scene
    );
    marker.position.y = 0.05;
    marker.isPickable = false;
    marker.isVisible = false;

    const mat = new StandardMaterial("moveMarkerMat", this.scene);
    mat.emissiveColor = new Color3(0.2, 0.95, 0.35);
    marker.material = mat;
    return marker;
  }

  public hideMoveMarker(): void {
    this.moveMarker.isVisible = false;
  }

  private setupPointerInput(): void {
    const canvas = this.canvas;

    this.scene.onPointerObservable.add((pointerInfo) => {
      if (pointerInfo.type === PointerEventTypes.POINTERDOWN) {
        const evt = pointerInfo.event as PointerEvent;
        if (evt.button === 0) {
          // 1. Tıklanan nesne bir Ganimet Sandığı mı?
          const lootPick = this.scene.pick(
            this.scene.pointerX,
            this.scene.pointerY,
            (mesh) => mesh.name.startsWith("loot_")
          );
          if (lootPick?.hit && lootPick.pickedMesh) {
            this.isHoldingLeft = false;
            const raw = lootPick.pickedMesh.name;
            const match = raw.match(/^loot_(?:box|lid|ring|hit)_(.+)$/);
            if (match && match[1]) {
              this.onLootClick?.(match[1]);
              return;
            }
          }

          // 2. Tıklanan nesne bir Karakter / Canavar mı?
          const entityPick = this.scene.pick(
            this.scene.pointerX,
            this.scene.pointerY,
            (mesh) => mesh.name.startsWith("body_")
          );
          if (entityPick?.hit && entityPick.pickedMesh) {
            this.isHoldingLeft = false;
            const targetId = entityPick.pickedMesh.name.replace("body_", "");
            if (targetId && targetId !== this.selfPlayerId) {
              const now = performance.now();
              const isDoubleClick =
                targetId === this.lastClickedEntityId && now - this.lastEntityClickTime < 380;
              this.lastClickedEntityId = targetId;
              this.lastEntityClickTime = now;
              if (isDoubleClick) {
                this.onEntityDoubleClick?.(targetId);
              } else {
                this.onEntityClick?.(targetId);
              }
              return;
            }
          }

          // 3. Zemine tıklama (Hareket ve Basılı Tutarak Kayma)
          const pick = this.scene.pick(
            this.scene.pointerX,
            this.scene.pointerY,
            (mesh) => mesh.name === "arenaGround"
          );
          if (pick?.hit && pick.pickedPoint) {
            const tx = pick.pickedPoint.x;
            const tz = pick.pickedPoint.z;
            this.isHoldingLeft = true;
            this.holdTargetX = tx;
            this.holdTargetZ = tz;
            this.moveMarker.position.set(tx, getWorldHeight(tx, tz) + 0.06, tz);
            this.moveMarker.isVisible = true;
            this.lastHoldMoveSentAt = performance.now();
            this.onGroundClick?.(tx, tz);
          }
        }
      } else if (pointerInfo.type === PointerEventTypes.POINTERMOVE) {
        if (this.isHoldingLeft) {
          const pick = this.scene.pick(
            this.scene.pointerX,
            this.scene.pointerY,
            (mesh) => mesh.name === "arenaGround"
          );
          if (pick?.hit && pick.pickedPoint) {
            this.holdTargetX = pick.pickedPoint.x;
            this.holdTargetZ = pick.pickedPoint.z;
            this.moveMarker.position.set(
              this.holdTargetX,
              getWorldHeight(this.holdTargetX, this.holdTargetZ) + 0.06,
              this.holdTargetZ
            );
            this.moveMarker.isVisible = true;
            const now = performance.now();
            if (now - this.lastHoldMoveSentAt >= 55) {
              this.lastHoldMoveSentAt = now;
              this.onGroundClick?.(this.holdTargetX, this.holdTargetZ);
            }
          }
        }
      } else if (pointerInfo.type === PointerEventTypes.POINTERUP) {
        const evt = pointerInfo.event as PointerEvent;
        if (evt.button === 0) {
          this.isHoldingLeft = false;
        }
      }
    });

    // Pencere dışına çıkıldığında veya blur olunca hold-to-move durdur
    const stopHold = () => {
      this.isHoldingLeft = false;
    };
    canvas.addEventListener("pointerleave", stopHold);
    canvas.addEventListener("pointercancel", stopHold);
    window.addEventListener("blur", stopHold);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopHold();
    });
  }

  public getCameraForward(): { x: number; z: number } {
    return { x: -Math.cos(this.camera.alpha), z: -Math.sin(this.camera.alpha) };
  }

  /** +7/+8/+9 silah parlama rengi + canlı element partikül alevi */
  private applyWeaponGlow(visual: PlayerVisual, st: PlayerPublicState): void {
    const glow = st.weaponGlow ?? "NONE";
    const grade = st.weaponGrade ?? 0;
    const key = `${glow}:${grade}`;
    if (this.weaponGlowKey.get(st.id) === key) return;
    this.weaponGlowKey.set(st.id, key);

    const palette: Record<string, [number, number, number]> = {
      FLAME: [1.0, 0.32, 0.08],
      GLACIER: [0.25, 0.65, 1.0],
      LIGHTNING: [0.95, 0.9, 0.25],
      POISON: [0.35, 1.0, 0.35],
      REBIRTH: [1.0, 0.82, 0.35],
    };
    visual.animCtrl.setWeaponGlow(st.weaponGlow, st.weaponGrade);
    const mat = visual.weaponR.material as StandardMaterial | null;
    if (mat) {
      const c = palette[glow];
      const k = c ? (glow === "REBIRTH" ? 1.45 : 1.05) : 0.05;
      const base = c ?? [1, 1, 1];
      mat.emissiveColor = new Color3(base[0] * k, base[1] * k, base[2] * k);
    }

    // Canlı Element Partiküllerini Silahlara Bağla
    const socketed = visual.animCtrl.weaponRoots;
    this.vfx.updateWeaponAura(st.id, socketed.length > 0 ? socketed : [visual.weaponR, visual.weaponL], glow, grade);
  }

  public projectEntity(id: string, heightOffset = 2.6): { x: number; y: number } | null {
    const visual = this.playerVisuals.get(id);
    if (!visual) return null;
    const viewport = this.camera.viewport.toGlobal(
      this.engine.getRenderWidth(),
      this.engine.getRenderHeight()
    );
    const p = Vector3.Project(
      new Vector3(
        visual.root.position.x,
        visual.root.position.y + heightOffset,
        visual.root.position.z
      ),
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      viewport
    );
    return p.z >= 0 && p.z <= 1 ? { x: p.x, y: p.y } : null;
  }

  /** Saldırı animasyonu başlatır */
  public playAction(id: string, animMs: number, skillId = 0): void {
    this.actionAnims.set(id, { start: performance.now(), ms: animMs });
    this.playerVisuals.get(id)?.animCtrl.onAction(skillId, animMs);
  }

  /** ENTITY_DIED / ENTITY_RESPAWN: ölüm/spawn animasyonunu hemen sürer (WORLD_STATE `dead` ile uyumlu). */
  public setEntityDead(id: string, dead: boolean): void {
    this.playerVisuals.get(id)?.animCtrl.setDead(dead);
  }

  /** Vuruş kıvılcımı / kan partikülü */
  public playHitVfx(targetId: string, crit: boolean): void {
    const visual = this.playerVisuals.get(targetId);
    if (visual) {
      this.vfx.spawnHitImpact(visual.root, crit);
      visual.animCtrl.onHit(crit);
    }
  }

  /** Minor / HP Pot / MP Pot yükselen ışık halkası */
  public playHealVfx(targetId: string, kind: "HP" | "MP"): void {
    const visual = this.playerVisuals.get(targetId);
    if (visual) {
      this.vfx.spawnHealAura(visual.root, kind);
    }
  }

  /** Magic Anvil +basma başarı/yanma ışık patlaması */
  public playAnvilVfx(success: boolean): void {
    this.vfx.spawnAnvilResultBurst(success);
  }

  public setTarget(targetId: string | null): void {
    this.currentTargetId = targetId;
    if (!this.targetRing) {
      const ring = MeshBuilder.CreateTorus(
        "targetRing",
        { diameter: 2.3, thickness: 0.13, tessellation: 36 },
        this.scene
      );
      ring.isPickable = false;
      const mat = new StandardMaterial("targetRingMat", this.scene);
      mat.emissiveColor = new Color3(1.0, 0.15, 0.15);
      ring.material = mat;
      this.targetRing = ring;
    }
    const visual = targetId ? this.playerVisuals.get(targetId) : undefined;
    if (visual) {
      this.targetRing.parent = visual.root;
      this.targetRing.position.set(0, 0.06, 0);
      this.targetRing.setEnabled(true);
    } else {
      this.targetRing.parent = null;
      this.targetRing.setEnabled(false);
    }
  }

  public syncWorldState(selfId: string | null, states: PlayerPublicState[]): void {
    this.selfPlayerId = selfId;
    const activeIds = new Set<string>();

    for (const st of states) {
      activeIds.add(st.id);
      let visual = this.playerVisuals.get(st.id);
      if (!visual) {
        visual = this.createPlayerVisual(st);
        this.playerVisuals.set(st.id, visual);
      }
      visual.state = st;
      this.updateNameplate(visual, st);
      this.applyWeaponGlow(visual, st);
      visual.targetPosition.set(st.position.x, getWorldHeight(st.position.x, st.position.z), st.position.z);
      visual.targetRotationY = st.rotationY;
    }

    for (const [id, visual] of this.playerVisuals.entries()) {
      if (!activeIds.has(id)) {
        if (this.targetRing && this.targetRing.parent === visual.root) {
          this.targetRing.parent = null;
          this.targetRing.setEnabled(false);
        }
        this.vfx.removePlayerAura(id);
        visual.nameplateEl.remove();
        this.playerVisuals.delete(id);
        visual.animCtrl.despawn(() => {
          visual.animCtrl.dispose();
          visual.root.dispose();
        });
      }
    }
  }

  private updateNameplate(visual: PlayerVisual, state: PlayerPublicState): void {
    const isMonster = state.nation === Nation.MONSTER;
    const isDummy = state.id.startsWith("dummy_") || state.name.toLowerCase().includes("manken");
    const lvl = state.level ?? (isDummy ? 1 : undefined);
    const lvlPrefix = lvl !== undefined ? `[Lv.${lvl}] ` : "";
    const nameText = `${lvlPrefix}${state.name}`;

    let typeClass = "elmorad";
    if (isMonster) typeClass = "monster";
    else if (isDummy) typeClass = "dummy";
    else if (state.nation === Nation.KARUS) typeClass = "karus";

    visual.nameplateEl.className = `ko-nameplate ${typeClass}`;

    const hpPct = state.maxHp > 0 ? Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100)) : 100;
    visual.nameplateEl.innerHTML = `
      <div class="nameplate-title">${nameText}</div>
      <div class="nameplate-hp-track">
        <div class="nameplate-hp-fill" style="width: ${hpPct.toFixed(1)}%;"></div>
      </div>
    `;
  }

  private createPlayerVisual(state: PlayerPublicState): PlayerVisual {
    const rig = this.rigBuilder.createRig(state);
    const animCtrl = new AnimatedEntityController(
      this.scene,
      this.shadowGenerator,
      rig.root,
      rig.joints.pelvis,
      state
    );

    const nameplateEl = document.createElement("div");
    this.nameplatesLayer?.appendChild(nameplateEl);

    const visual: PlayerVisual = {
      root: rig.root,
      bodyMesh: rig.bodyMesh,
      weaponR: rig.weaponR,
      weaponL: rig.weaponL,
      joints: rig.joints,
      animCtrl,
      auraRoots: 0,
      targetPosition: rig.root.position.clone(),
      targetRotationY: state.rotationY,
      nameplateEl,
      state,
    };

    this.updateNameplate(visual, state);
    return visual;
  }

  private updatePlayersInterpolation(dt: number): void {
    const lerpFactor = Math.min(1, dt * 14);
    const rw = this.engine.getRenderWidth();
    const rh = this.engine.getRenderHeight();
    const viewport = this.camera.viewport.toGlobal(rw, rh);
    const transformMatrix = this.scene.getTransformMatrix();
    const now = performance.now();

    for (const [id, visual] of this.playerVisuals.entries()) {
      // Hız büyüklüğü (Yürüme / Koşma animasyonunu tetikler)
      const dx = visual.targetPosition.x - visual.root.position.x;
      const dz = visual.targetPosition.z - visual.root.position.z;
      const moveDist = Math.hypot(dx, dz);
      const isMoving = moveDist > 0.035 && !visual.state.dead;

      Vector3.LerpToRef(
        visual.root.position,
        visual.targetPosition,
        lerpFactor,
        visual.root.position
      );

      let diff = visual.targetRotationY - visual.root.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      visual.root.rotation.y += diff * lerpFactor;

      // İskelet / Eklem Animasyonu (Yürüme, Nefes Alma, Pelerin Dalgalanması ve Kılıç Savurma)
      const j = visual.joints;
      if (j.archetype === "WORM" && j.wormSegments) {
        j.walkPhase += dt * (isMoving ? 9.5 : 4.2);
        for (let idx = 0; idx < j.wormSegments.length; idx++) {
          const seg = j.wormSegments[idx];
          const wave = Math.sin(j.walkPhase - idx * 0.9);
          seg.position.x = wave * (isMoving ? 0.22 : 0.08);
          seg.position.y = (idx === 0 ? 0.32 : 0.08) + Math.abs(wave) * 0.14;
        }
      } else if (isMoving) {
        j.walkPhase += dt * 11.5;
        const swing = Math.sin(j.walkPhase);
        const basePelvisY = j.archetype === "KECOON" ? 0.72 : 0.92;
        j.legL.rotation.x = swing * 0.68;
        j.legR.rotation.x = -swing * 0.68;
        j.shoulderL.rotation.x = -swing * 0.45;
        j.shoulderR.rotation.x = swing * 0.45;
        j.pelvis.position.y = basePelvisY + Math.abs(Math.cos(j.walkPhase)) * 0.06;
        j.torso.rotation.x = 0.1; // Koşarken hafif öne eğilme
        j.cape.rotation.x = 0.48 + Math.sin(j.walkPhase * 2) * 0.12;
      } else {
        j.walkPhase += dt * 2.2;
        const idleBreath = Math.sin(j.walkPhase);
        const basePelvisY = j.archetype === "KECOON" ? 0.72 : 0.92;
        j.legL.rotation.x *= 0.82;
        j.legR.rotation.x *= 0.82;
        j.shoulderL.rotation.x = idleBreath * 0.04;
        j.shoulderR.rotation.x = -idleBreath * 0.04;
        j.pelvis.position.y = basePelvisY + idleBreath * 0.015;
        j.torso.rotation.x *= 0.85;
        j.cape.rotation.x = 0.14 + idleBreath * 0.04;
      }

      // Saldırı (Skill / R) Kılıç & Gövde Savurma Animasyonu
      const act = this.actionAnims.get(id);
      let attackProgress: number | null = null;
      if (act) {
        const t = (now - act.start) / act.ms;
        if (t >= 1) {
          this.actionAnims.delete(id);
          j.torso.rotation.y = 0;
        } else {
          attackProgress = t;
          const slash = Math.sin(t * Math.PI);
          j.shoulderR.rotation.x = -slash * 1.95;
          j.shoulderL.rotation.x = -slash * 1.35;
          j.torso.rotation.y = Math.sin(t * Math.PI * 2) * 0.42;
        }
      } else {
        j.torso.rotation.y *= 0.85;
      }

      // Klip durumu, silah soketi ve prosedürel hareket tek cepheden sürülür (entities/animation)
      const dead = visual.state.dead === true;
      visual.animCtrl.update(dt, dead);
      const socketed = visual.animCtrl.weaponRoots.length;
      if (socketed !== visual.auraRoots) {
        visual.auraRoots = socketed;
        this.weaponGlowKey.delete(id);
        this.applyWeaponGlow(visual, visual.state);
      }

      const groundY = getWorldHeight(visual.root.position.x, visual.root.position.z);
      if (!visual.animCtrl.isUsingGlbRig) {
        visual.root.rotation.z += ((dead ? Math.PI / 2 : 0) - visual.root.rotation.z) * 0.2;
        visual.root.position.y = groundY + (dead ? 0.35 : 0.0);
      } else {
        visual.root.position.y = groundY;
      }

      if (id === this.selfPlayerId) {
        const targetPos = new Vector3(
          visual.root.position.x,
          visual.root.position.y + 1.35,
          visual.root.position.z
        );

        const currentTarget = this.camera.target;
        if (!currentTarget || Vector3.Distance(currentTarget, targetPos) > 25) {
          this.camera.target.copyFrom(targetPos);
        } else {
          // Akıcı ve yumuşak kamera takibi: setTarget yerine target.copyFrom kullanılır;
          // böylece Babylon'un beta/radius açılarını yeniden hesaplayarak kamerayı zemine çökertmesi önlenir.
          const lerpFactor = Math.min(1.0, dt * 14);
          const nextTarget = Vector3.Lerp(currentTarget, targetPos, lerpFactor);
          this.camera.target.copyFrom(nextTarget);
        }
      }



      // Baş Üstü Nameplate 2D Projeksiyonu
      const heightOffset = visual.state.nation === Nation.MONSTER ? 1.85 : 2.42;
      const headPos = new Vector3(
        visual.root.position.x,
        visual.root.position.y + heightOffset,
        visual.root.position.z
      );
      const projected = Vector3.Project(headPos, Matrix.Identity(), transformMatrix, viewport);

      if (projected.z >= 0 && projected.z <= 1) {
        const isSelf = id === this.selfPlayerId;
        const isTargeted = id === this.currentTargetId;

        // Kendi oyuncumuz ile aradaki mesafe
        const selfPos = this.selfPlayerId ? this.playerVisuals.get(this.selfPlayerId)?.root.position : null;
        const dist = selfPos ? Vector3.Distance(selfPos, visual.root.position) : 0;

        // Yaklaşınca görünme kuralı:
        // - Kendi karakterimiz: her zaman görünür.
        // - Seçili hedef (Z-Target veya tık): 40m'ye kadar görünür.
        // - Düşman yaratıklar, mankenler ve diğer oyuncular: YALNIZCA YAKLAŞINCA (<= 18 metre) görünür!
        const NEAR_DISTANCE = 18.0;
        const shouldShow = isSelf || isTargeted || dist <= NEAR_DISTANCE;

        if (shouldShow) {
          visual.nameplateEl.style.display = "flex";
          visual.nameplateEl.style.left = `${projected.x}px`;
          visual.nameplateEl.style.top = `${projected.y}px`;
          visual.nameplateEl.classList.toggle("targeted", isTargeted);

          // 12m - 18m arasında yumuşak yaklaşma opaklığı (fade)
          if (!isSelf && !isTargeted && dist > 12) {
            const alpha = 1.0 - (dist - 12) / (NEAR_DISTANCE - 12);
            visual.nameplateEl.style.opacity = Math.max(0.1, alpha).toFixed(2);
          } else {
            visual.nameplateEl.style.opacity = "1";
          }
        } else {
          visual.nameplateEl.style.display = "none";
        }
      } else {
        visual.nameplateEl.style.display = "none";
      }
    }
  }

  /** M3/M5: Yere düşen sarı Knight Online ganimet sandıklarını (Loot Chest) 3D olarak sahnede gösterir */
  public updateLootChests(lootList: readonly { id: string; x: number; z: number }[]): void {
    const activeIds = new Set(lootList.map((l) => l.id));

    // Alınmış veya silinmiş sandıkları temizle
    for (const [id, chest] of this.lootChests) {
      if (!activeIds.has(id)) {
        chest.box.dispose();
        chest.lid.dispose();
        chest.lightRing.dispose();
        chest.hit.dispose();
        chest.root.dispose();
        this.lootChests.delete(id);
      }
    }

    // Yeni ganimet sandıklarını sahnede oluştur
    for (const loot of lootList) {
      if (this.lootChests.has(loot.id)) continue;

      const root = new TransformNode(`loot_root_${loot.id}`, this.scene);
      const groundY = getWorldHeight(loot.x, loot.z);
      root.position.set(loot.x, groundY + 0.22, loot.z);

      // KO Sarı Sandık Gövdesi
      const box = MeshBuilder.CreateBox(`loot_box_${loot.id}`, { width: 0.65, height: 0.35, depth: 0.45 }, this.scene);
      box.parent = root;
      box.position.y = 0;

      const goldMat = new StandardMaterial(`loot_gold_${loot.id}`, this.scene);
      goldMat.diffuseColor = new Color3(0.95, 0.75, 0.15);
      goldMat.emissiveColor = new Color3(0.45, 0.32, 0.05);
      goldMat.specularColor = new Color3(1, 0.9, 0.5);
      box.material = goldMat;

      // Sandık Kapağı
      const lid = MeshBuilder.CreateBox(`loot_lid_${loot.id}`, { width: 0.7, height: 0.12, depth: 0.5 }, this.scene);
      lid.parent = root;
      lid.position.y = 0.22;
      const lidMat = new StandardMaterial(`loot_lid_mat_${loot.id}`, this.scene);
      lidMat.diffuseColor = new Color3(0.8, 0.55, 0.1);
      lidMat.emissiveColor = new Color3(0.35, 0.22, 0.04);
      lid.material = lidMat;

      // Parıldayan Işık Halkası
      const lightRing = MeshBuilder.CreateTorus(`loot_ring_${loot.id}`, { diameter: 0.95, thickness: 0.04, tessellation: 24 }, this.scene);
      lightRing.parent = root;
      lightRing.position.y = -0.15;
      const ringMat = new StandardMaterial(`loot_ring_mat_${loot.id}`, this.scene);
      ringMat.emissiveColor = new Color3(1, 0.85, 0.2);
      lightRing.material = ringMat;

      // Genişletilmiş Tıklama Alanı (Uzaktan ve tepeden kolay tıklanabilmesi için)
      const hit = MeshBuilder.CreateCylinder(`loot_hit_${loot.id}`, { diameter: 2.2, height: 1.6 }, this.scene);
      hit.parent = root;
      hit.position.y = 0.5;
      hit.visibility = 0;
      hit.isPickable = true;

      this.lootChests.set(loot.id, { root, box, lid, lightRing, hit });
    }
  }

  /** Gerçekçi ve farklı fazlarda rüzgârla dalgalanan otantik Moradon bayrakları */
  private setupAnimatedBanners(): void {
    const bannerSpots: Array<{ x: number; z: number; rotY: number; nation: "karus" | "elmorad" }> = [
      // Doğu Kapısı
      { x: 46.5, z: 5.5, rotY: Math.PI / 2, nation: "karus" },
      { x: 46.5, z: -5.5, rotY: Math.PI / 2, nation: "elmorad" },
      // Batı Kapısı
      { x: -46.5, z: 5.5, rotY: -Math.PI / 2, nation: "elmorad" },
      { x: -46.5, z: -5.5, rotY: -Math.PI / 2, nation: "karus" },
      // Kuzey Kapısı
      { x: 5.5, z: 46.5, rotY: 0, nation: "karus" },
      { x: -5.5, z: 46.5, rotY: 0, nation: "elmorad" },
      // Güney Kapısı
      { x: 5.5, z: -46.5, rotY: Math.PI, nation: "elmorad" },
      { x: -5.5, z: -46.5, rotY: Math.PI, nation: "karus" },
      // Meydan Çevresi
      { x: 10, z: 12, rotY: Math.PI / 4, nation: "karus" },
      { x: -10, z: 12, rotY: -Math.PI / 4, nation: "elmorad" },
      { x: 10, z: -10, rotY: (Math.PI * 3) / 4, nation: "elmorad" },
      { x: -10, z: -10, rotY: -(Math.PI * 3) / 4, nation: "karus" },
      // Anvil Yanı
      { x: 3.5, z: -16, rotY: Math.PI / 2, nation: "karus" },
      { x: -3.5, z: -16, rotY: -Math.PI / 2, nation: "elmorad" },
    ];

    const poleMat = new StandardMaterial("flagPoleMat", this.scene);
    poleMat.diffuseColor = new Color3(0.35, 0.22, 0.12);
    poleMat.specularColor = new Color3(0.2, 0.2, 0.2);

    const karusMat = new StandardMaterial("flagKarusMat", this.scene);
    karusMat.diffuseColor = new Color3(0.72, 0.12, 0.12);
    karusMat.emissiveColor = new Color3(0.22, 0.04, 0.04);
    karusMat.backFaceCulling = false;

    const elmoradMat = new StandardMaterial("flagElmoradMat", this.scene);
    elmoradMat.diffuseColor = new Color3(0.12, 0.32, 0.72);
    elmoradMat.emissiveColor = new Color3(0.04, 0.1, 0.22);
    elmoradMat.backFaceCulling = false;

    for (const spot of bannerSpots) {
      const root = new TransformNode(`flag_root_${spot.x}_${spot.z}`, this.scene);
      const groundY = getWorldHeight(spot.x, spot.z);
      root.position.set(spot.x, groundY, spot.z);

      // Direk
      const pole = MeshBuilder.CreateCylinder(`flag_pole_${spot.x}_${spot.z}`, { diameter: 0.09, height: 4.8, tessellation: 8 }, this.scene);
      pole.parent = root;
      pole.position.y = 2.4;
      pole.material = poleMat;
      pole.isPickable = false;

      // Bayrak Kumaşı (Direğe bağlı uç origin pivot)
      const cloth = MeshBuilder.CreatePlane(`flag_cloth_${spot.x}_${spot.z}`, { width: 1.35, height: 2.1, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
      cloth.parent = root;
      cloth.setPivotPoint(new Vector3(-0.675, 0, 0));
      cloth.position.set(0.675, 3.4, 0);
      cloth.rotation.y = spot.rotY;
      cloth.material = spot.nation === "karus" ? karusMat : elmoradMat;
      cloth.isPickable = false;

      // Her bayrak için konuma bağlı benzersiz faz ofseti (hepsi aynı anda dalgalanmasın)
      const phase = ((spot.x * 17.13 + spot.z * 31.79) % 1000) * 0.01;

      this.animatedBanners.push({
        cloth,
        baseRotY: spot.rotY,
        phase,
      });
    }
  }
}
