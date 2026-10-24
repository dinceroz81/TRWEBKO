import {
  Engine,
  Scene,
  ArcRotateCamera,
  Vector3,
  Color3,
  Color4,
  HemisphericLight,
  DirectionalLight,
  PointLight,
  ShadowGenerator,
  MeshBuilder,
  StandardMaterial,
  PBRMaterial,
  GlowLayer,
  Mesh,
  TransformNode,
  PointerEventTypes,
  Matrix,
} from "@babylonjs/core";
import { GAME_CONFIG, Nation, PlayerPublicState } from "@trwebko/shared";

interface PlayerVisual {
  root: TransformNode;
  bodyMesh: Mesh;
  weaponR: Mesh;
  weaponL: Mesh;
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
  private readonly playerVisuals = new Map<string, PlayerVisual>();
  private readonly nameplatesLayer: HTMLElement | null;
  private selfPlayerId: string | null = null;
  private currentTargetId: string | null = null;
  private moveMarker: Mesh;
  private targetRing: Mesh | null = null;
  private actionAnims = new Map<string, { start: number; ms: number }>();
  private actionHookAdded = false;
  private weaponGlowKey = new Map<string, string>();

  public onGroundClick?: (x: number, z: number) => void;
  public onEntityClick?: (targetId: string) => void;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.engine = new Engine(this.canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });
    this.nameplatesLayer = document.getElementById("nameplates-layer");

    this.scene = new Scene(this.engine);
    // Klasik Moradon / Ronark Land akşamüstü-gece atmosferi
    this.scene.clearColor = new Color4(0.04, 0.05, 0.09, 1.0);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.0065;
    this.scene.fogColor = new Color3(0.05, 0.06, 0.11);

    // Klasik KO Kamera Açısı (Karakteri üst-arkadan takip eden ArcRotateCamera)
    this.camera = new ArcRotateCamera(
      "koCamera",
      -Math.PI / 2,
      Math.PI / 3.1,
      20,
      new Vector3(0, 1.5, 0),
      this.scene
    );
    this.camera.lowerRadiusLimit = 7;
    this.camera.upperRadiusLimit = 42;
    this.camera.lowerBetaLimit = 0.35;
    this.camera.upperBetaLimit = Math.PI / 2.15;
    this.camera.wheelPrecision = 18;
    this.camera.panningSensibility = 0; // Klasik KO'da kamera kaydırma yoktur, karakter merkezdedir
    // Sağ tık ile kamera döndürme (Klasik KO davranışı)
    this.camera.attachControl(this.canvas, true, false);
    if (this.camera.inputs.attached.pointers) {
      const ptrInput = this.camera.inputs.attached.pointers as unknown as { buttons: number[] };
      ptrInput.buttons = [2]; // Sadece Sağ Mouse Tuşu (Right Click) kamerayı döndürür
    }

    // +8 / +9 İtem Parlama (Glow) Katmanı ve Meşale Parlamaları
    this.glowLayer = new GlowLayer("koGlowLayer", this.scene, {
      mainTextureFixedSize: 512,
      blurKernelSize: 32,
    });
    this.glowLayer.intensity = 0.75;

    // Işıklandırma (Gökyüzü + Ay/Güneş Gölgeli + Arena Meşaleleri)
    const hemiLight = new HemisphericLight("hemiLight", new Vector3(0, 1, 0), this.scene);
    hemiLight.intensity = 0.55;
    hemiLight.diffuse = new Color3(0.75, 0.82, 0.95);
    hemiLight.groundColor = new Color3(0.18, 0.15, 0.12);

    const dirLight = new DirectionalLight("sunLight", new Vector3(-0.6, -1.1, -0.5), this.scene);
    dirLight.position = new Vector3(30, 55, 25);
    dirLight.intensity = 1.4;
    dirLight.diffuse = new Color3(1.0, 0.92, 0.78);

    this.shadowGenerator = new ShadowGenerator(2048, dirLight);
    this.shadowGenerator.useBlurExponentialShadowMap = true;
    this.shadowGenerator.blurKernel = 16;

    // Arena Zemini, Sütunlar, Meşaleler ve Anvil Köşesi İnşası
    this.buildMoradonArena();
    this.moveMarker = this.createMoveClickMarker();
    this.setupPointerInput();

    // Render ve İnterpolasyon Döngüsü
    this.scene.onBeforeRenderObservable.add(() => {
      const dt = this.engine.getDeltaTime() / 1000;
      this.updatePlayersInterpolation(dt);
    });

    this.engine.runRenderLoop(() => {
      this.scene.render();
    });

    window.addEventListener("resize", () => {
      this.engine.resize();
    });
  }

  private buildMoradonArena(): void {
    const R = GAME_CONFIG.ARENA_RADIUS;

    // 1. Ana Arena Taş Zemini (PBR Materyal)
    const ground = MeshBuilder.CreateCylinder(
      "arenaGround",
      { diameter: R * 2, height: 0.6, tessellation: 64 },
      this.scene
    );
    ground.position.y = -0.3;
    ground.receiveShadows = true;
    ground.isPickable = true;

    const groundMat = new PBRMaterial("groundMat", this.scene);
    groundMat.albedoColor = new Color3(0.24, 0.21, 0.17);
    groundMat.metallic = 0.08;
    groundMat.roughness = 0.82;
    ground.material = groundMat;

    // 2. Arena İç Düello Çemberi ve Merkez KO Rünü
    const innerRing = MeshBuilder.CreateTorus(
      "innerRing",
      { diameter: 24, thickness: 0.28, tessellation: 64 },
      this.scene
    );
    innerRing.position.y = 0.02;
    innerRing.isPickable = false;

    const ringMat = new StandardMaterial("ringMat", this.scene);
    ringMat.diffuseColor = new Color3(0.85, 0.65, 0.2);
    ringMat.emissiveColor = new Color3(0.45, 0.3, 0.08);
    innerRing.material = ringMat;

    const outerRing = MeshBuilder.CreateTorus(
      "outerRing",
      { diameter: (R - 1.5) * 2, thickness: 0.4, tessellation: 72 },
      this.scene
    );
    outerRing.position.y = 0.02;
    outerRing.isPickable = false;
    outerRing.material = ringMat;

    // 3. Arena Çevresindeki 8 Klasik Taş Sütun ve Alevli Meşaleler
    const pillarCount = 8;
    const pillarMat = new PBRMaterial("pillarMat", this.scene);
    pillarMat.albedoColor = new Color3(0.32, 0.29, 0.25);
    pillarMat.metallic = 0.1;
    pillarMat.roughness = 0.75;

    const flameMat = new StandardMaterial("flameMat", this.scene);
    flameMat.emissiveColor = new Color3(1.0, 0.48, 0.1);
    flameMat.diffuseColor = new Color3(1.0, 0.6, 0.2);

    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2;
      const px = Math.cos(angle) * (R - 1.2);
      const pz = Math.sin(angle) * (R - 1.2);

      const pillar = MeshBuilder.CreateCylinder(
        `pillar_${i}`,
        { diameterTop: 1.6, diameterBottom: 2.1, height: 6.5, tessellation: 16 },
        this.scene
      );
      pillar.position.set(px, 3.25, pz);
      pillar.material = pillarMat;
      pillar.receiveShadows = true;
      this.shadowGenerator.addShadowCaster(pillar);

      // Sütun Üstü Ateş Küresi
      const torchOrb = MeshBuilder.CreateSphere(`torch_${i}`, { diameter: 0.75 }, this.scene);
      torchOrb.position.set(px, 6.8, pz);
      torchOrb.material = flameMat;

      // Sadece çift indeksli sütunlara dinamik PointLight ekleyerek GPU performansını koru
      if (i % 2 === 0) {
        const torchLight = new PointLight(`torchLight_${i}`, new Vector3(px, 7.2, pz), this.scene);
        torchLight.diffuse = new Color3(1.0, 0.55, 0.2);
        torchLight.intensity = 18;
        torchLight.range = 24;
      }
    }

    // 4. Kuzey Köşede Temsili Magic Anvil / Demirci Heppa Anıtı
    const anvilBase = MeshBuilder.CreateBox("anvilBase", { width: 2.4, height: 1.8, depth: 1.6 }, this.scene);
    anvilBase.position.set(0, 0.9, -16);
    anvilBase.material = pillarMat;
    this.shadowGenerator.addShadowCaster(anvilBase);

    const anvilCrystal = MeshBuilder.CreatePolyhedron(
      "anvilCrystal",
      { type: 1, size: 0.7 },
      this.scene
    );
    anvilCrystal.position.set(0, 2.8, -16);
    const crystalMat = new StandardMaterial("crystalMat", this.scene);
    crystalMat.emissiveColor = new Color3(0.2, 0.75, 1.0);
    anvilCrystal.material = crystalMat;

    this.scene.onBeforeRenderObservable.add(() => {
      anvilCrystal.rotation.y += 0.02;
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
    this.scene.onPointerObservable.add((pointerInfo) => {
      if (pointerInfo.type === PointerEventTypes.POINTERDOWN) {
        const evt = pointerInfo.event as PointerEvent;
        // Sol Tık (Button 0): Önce karakter/bot seçimi, değilse zemin hareketi
        if (evt.button === 0) {
          const entityPick = this.scene.pick(
            this.scene.pointerX,
            this.scene.pointerY,
            (mesh) => mesh.name.startsWith("body_")
          );
          if (entityPick?.hit && entityPick.pickedMesh) {
            const targetId = entityPick.pickedMesh.name.replace("body_", "");
            if (targetId && targetId !== this.selfPlayerId) {
              this.onEntityClick?.(targetId);
              return;
            }
          }

          const pick = this.scene.pick(
            this.scene.pointerX,
            this.scene.pointerY,
            (mesh) => mesh.name === "arenaGround"
          );
          if (pick?.hit && pick.pickedPoint) {
            const tx = pick.pickedPoint.x;
            const tz = pick.pickedPoint.z;
            this.moveMarker.position.set(tx, 0.06, tz);
            this.moveMarker.isVisible = true;
            this.onGroundClick?.(tx, tz);
          }
        }
      }
    });
  }

  /** Kamera bakış yönünün zemin düzlemindeki birim vektörü (WASD kamera-göreli hareket için). */
  public getCameraForward(): { x: number; z: number } {
    return { x: -Math.cos(this.camera.alpha), z: -Math.sin(this.camera.alpha) };
  }

  /** Sunucunun bildirdiği +seviye/parlama tipine göre silah emissive rengini ayarlar (GlowLayer parlatır). */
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
    const mat = visual.weaponR.material as StandardMaterial | null;
    if (!mat) return;
    const c = palette[glow];
    // Parlamasız silah soluk kalır; +9 (REBIRTH) en parlak
    const k = c ? (glow === "REBIRTH" ? 1.4 : 1.0) : 0.04;
    const base = c ?? [1, 1, 1];
    mat.emissiveColor = new Color3(base[0] * k, base[1] * k, base[2] * k);
  }

  /** Varlığın baş üstü ekran koordinatı (hasar yazıları için); görünmüyorsa null. */
  public projectEntity(id: string, heightOffset = 2.6): { x: number; y: number } | null {
    const visual = this.playerVisuals.get(id);
    if (!visual) return null;
    const viewport = this.camera.viewport.toGlobal(
      this.engine.getRenderWidth(),
      this.engine.getRenderHeight()
    );
    const p = Vector3.Project(
      new Vector3(visual.root.position.x, visual.root.position.y + heightOffset, visual.root.position.z),
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      viewport
    );
    return p.z >= 0 && p.z <= 1 ? { x: p.x, y: p.y } : null;
  }

  /** Sunucudan gelen ACTION için silah savurma animasyonu. */
  public playAction(id: string, animMs: number): void {
    this.actionAnims.set(id, { start: performance.now(), ms: animMs });
    if (this.actionHookAdded) return;
    this.actionHookAdded = true;
    this.scene.onBeforeRenderObservable.add(() => {
      const now = performance.now();
      for (const [vid, visual] of this.playerVisuals.entries()) {
        const a = this.actionAnims.get(vid);
        if (a) {
          const t = (now - a.start) / a.ms;
          if (t >= 1) {
            this.actionAnims.delete(vid);
            visual.weaponR.rotation.x = Math.PI / 3;
          } else {
            visual.weaponR.rotation.x = Math.PI / 3 - Math.sin(t * Math.PI) * 1.9;
          }
        }
        // Ölü varlık yere yatar
        const dead = visual.state.dead === true;
        visual.bodyMesh.rotation.z += ((dead ? Math.PI / 2 : 0) - visual.bodyMesh.rotation.z) * 0.2;
        visual.bodyMesh.position.y += ((dead ? 0.45 : 1.0) - visual.bodyMesh.position.y) * 0.2;
      }
    });
  }

  /** Z-Target halkasını seçili varlığın altına taşır; null ise gizler. */
  public setTarget(targetId: string | null): void {
    this.currentTargetId = targetId;
    if (!this.targetRing) {
      const ring = MeshBuilder.CreateTorus(
        "targetRing",
        { diameter: 2.2, thickness: 0.12, tessellation: 32 },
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
      this.applyWeaponGlow(visual, st);
      visual.targetPosition.set(st.position.x, st.position.y, st.position.z);
      visual.targetRotationY = st.rotationY;
    }

    // Ayrılan oyuncuları sahneden temizle
    for (const [id, visual] of this.playerVisuals.entries()) {
      if (!activeIds.has(id)) {
        // Hedef halkası bu varlığın çocuğuysa onunla birlikte yok olmasın
        if (this.targetRing && this.targetRing.parent === visual.root) {
          this.targetRing.parent = null;
          this.targetRing.setEnabled(false);
        }
        visual.nameplateEl.remove();
        visual.root.dispose();
        this.playerVisuals.delete(id);
      }
    }
  }

  private createPlayerVisual(state: PlayerPublicState): PlayerVisual {
    const root = new TransformNode(`player_${state.id}`, this.scene);
    root.position.set(state.position.x, state.position.y, state.position.z);
    root.rotation.y = state.rotationY;

    // Zırh Gövdesi (Karus = Koyu Kızıl/Siyah Chitin, El Morad = Gümüş/Mavi Shell)
    const bodyMesh = MeshBuilder.CreateCapsule(
      `body_${state.id}`,
      { height: 2.0, radius: 0.45 },
      this.scene
    );
    bodyMesh.parent = root;
    bodyMesh.position.y = 1.0;
    bodyMesh.isPickable = true;

    const armorMat = new PBRMaterial(`armor_${state.id}`, this.scene);
    if (state.nation === Nation.KARUS) {
      armorMat.albedoColor = new Color3(0.65, 0.14, 0.14);
    } else {
      armorMat.albedoColor = new Color3(0.18, 0.42, 0.85);
    }
    armorMat.metallic = 0.65;
    armorMat.roughness = 0.3;
    bodyMesh.material = armorMat;
    this.shadowGenerator.addShadowCaster(bodyMesh);

    // +8/+9 Rebirt Parlamalı Silahlar (GlowLayer ile parlar)
    const weaponMat = new StandardMaterial(`weaponMat_${state.id}`, this.scene);
    weaponMat.diffuseColor = new Color3(1.0, 0.8, 0.3);
    weaponMat.emissiveColor =
      state.nation === Nation.KARUS
        ? new Color3(1.0, 0.32, 0.08) // +8 Flame / Rebirth Glow
        : new Color3(0.25, 0.65, 1.0); // +8 Glacier / Lightning Glow

    const weaponR = MeshBuilder.CreateBox(
      `weaponR_${state.id}`,
      { width: 0.12, height: 1.1, depth: 0.22 },
      this.scene
    );
    weaponR.parent = root;
    weaponR.position.set(0.58, 1.1, 0.35);
    weaponR.rotation.x = Math.PI / 3;
    weaponR. isPickable = false;
    weaponR.material = weaponMat;

    const weaponL = MeshBuilder.CreateBox(
      `weaponL_${state.id}`,
      { width: 0.12, height: 1.1, depth: 0.22 },
      this.scene
    );
    weaponL.parent = root;
    weaponL.position.set(-0.58, 1.1, 0.35);
    weaponL.rotation.x = Math.PI / 3;
    weaponL.isPickable = false;
    weaponL.material = weaponMat;

    // 2D DOM Baş Üstü İsim Etiketi (Nameplate)
    const nameplateEl = document.createElement("div");
    nameplateEl.className = `ko-nameplate ${state.nation === Nation.KARUS ? "karus" : "elmorad"}`;
    nameplateEl.textContent = state.name;
    this.nameplatesLayer?.appendChild(nameplateEl);

    return {
      root,
      bodyMesh,
      weaponR,
      weaponL,
      targetPosition: root.position.clone(),
      targetRotationY: state.rotationY,
      nameplateEl,
      state,
    };
  }

  private updatePlayersInterpolation(dt: number): void {
    const lerpFactor = Math.min(1, dt * 14);
    const rw = this.engine.getRenderWidth();
    const rh = this.engine.getRenderHeight();
    const viewport = this.camera.viewport.toGlobal(rw, rh);
    const transformMatrix = this.scene.getTransformMatrix();

    for (const [id, visual] of this.playerVisuals.entries()) {
      Vector3.LerpToRef(visual.root.position, visual.targetPosition, lerpFactor, visual.root.position);

      // Açısal yumuşatma (Shortest angle lerp)
      let diff = visual.targetRotationY - visual.root.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      visual.root.rotation.y += diff * lerpFactor;

      // Kamera kendi karakterimizi takip etsin
      if (id === this.selfPlayerId) {
        this.camera.target.set(
          visual.root.position.x,
          visual.root.position.y + 1.3,
          visual.root.position.z
        );
      }

      // 3D Baş Üstü Konumunu 2D Ekran Koordinatına İzdüşür (Nameplate)
      const headPos = new Vector3(
        visual.root.position.x,
        visual.root.position.y + 2.35,
        visual.root.position.z
      );
      const projected = Vector3.Project(headPos, Matrix.Identity(), transformMatrix, viewport);
      if (projected.z >= 0 && projected.z <= 1) {
        visual.nameplateEl.style.display = "block";
        visual.nameplateEl.style.left = `${projected.x}px`;
        visual.nameplateEl.style.top = `${projected.y}px`;
        visual.nameplateEl.classList.toggle("targeted", id === this.currentTargetId);
      } else {
        visual.nameplateEl.style.display = "none";
      }
    }
  }
}
