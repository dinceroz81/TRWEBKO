import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  SceneLoader,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
} from "@babylonjs/core";
import { CharacterClass, Nation, PlayerPublicState } from "@trwebko/shared";

export interface ArticulatedJoints {
  pelvis: TransformNode;
  torso: TransformNode;
  head: TransformNode;
  shoulderR: TransformNode;
  shoulderL: TransformNode;
  legR: TransformNode;
  legL: TransformNode;
  cape: Mesh;
  walkPhase: number;
}

/**
 * Faz 7: Eklem Animasyonlu (Articulated Rig) 3D Şövalye ve Yaratık Görsel Oluşturucu.
 * - Yürüme/Koşma sırasında bacaklar (legL/legR), kollar (shoulderL/R), gövde (torso) ve pelerin (cape) hareket eder.
 * - Saldırı sırasında gövde burkulması + sağ/sol kol kılıç/hançer savurma animasyonu çalışır.
 * - Kukla/Yaratık (dummy_*) varlıkları boynuzlu KO Boss / Chaos Warrior görünümü alır.
 */
export class CharacterRigBuilder {
  constructor(
    private readonly scene: Scene,
    private readonly shadowGenerator: ShadowGenerator
  ) {}

  public createRig(state: PlayerPublicState): {
    root: TransformNode;
    bodyMesh: Mesh;
    weaponR: Mesh;
    weaponL: Mesh;
    joints: ArticulatedJoints;
  } {
    const isMonsterOrDummy = state.id.startsWith("dummy_");
    const root = new TransformNode(`player_${state.id}`, this.scene);
    root.position.set(state.position.x, state.position.y, state.position.z);
    root.rotation.y = state.rotationY;

    // Sol Tık (Pick) Hedef Seçim Kapsülü (Görünmez collider, boyutu tam karakteri kapsar)
    const bodyMesh = MeshBuilder.CreateCapsule(
      `body_${state.id}`,
      { height: 2.15, radius: 0.52 },
      this.scene
    );
    bodyMesh.parent = root;
    bodyMesh.position.y = 1.05;
    bodyMesh.visibility = 0;
    bodyMesh.isPickable = true;

    // Zırh ve Metal Materyalleri
    const armorMat = new PBRMaterial(`armor_${state.id}`, this.scene);
    if (isMonsterOrDummy) {
      armorMat.albedoColor =
        state.nation === Nation.KARUS
          ? new Color3(0.45, 0.08, 0.12)
          : new Color3(0.14, 0.25, 0.52);
    } else if (state.nation === Nation.KARUS) {
      armorMat.albedoColor = new Color3(0.72, 0.14, 0.14);
    } else {
      armorMat.albedoColor = new Color3(0.18, 0.46, 0.88);
    }
    armorMat.metallic = 0.72;
    armorMat.roughness = 0.26;

    const darkSteelMat = new PBRMaterial(`steel_${state.id}`, this.scene);
    darkSteelMat.albedoColor = new Color3(0.24, 0.26, 0.3);
    darkSteelMat.metallic = 0.82;
    darkSteelMat.roughness = 0.32;

    const goldMat = new StandardMaterial(`gold_${state.id}`, this.scene);
    goldMat.diffuseColor = new Color3(0.92, 0.74, 0.24);
    goldMat.emissiveColor = new Color3(0.25, 0.18, 0.04);

    // 1. Pelvis (Kalça Eklemi)
    const pelvis = new TransformNode(`pelvis_${state.id}`, this.scene);
    pelvis.parent = root;
    pelvis.position.y = 0.92;

    // 2. Sol ve Sağ Bacak Eklemleri (Zırhlı Dizlik + Çizme)
    const legL = this.createArmoredLeg(`legL_${state.id}`, pelvis, -0.22, armorMat, darkSteelMat);
    const legR = this.createArmoredLeg(`legR_${state.id}`, pelvis, 0.22, armorMat, darkSteelMat);

    // 3. Torso (Üst Gövde Eklemi)
    const torso = new TransformNode(`torso_${state.id}`, this.scene);
    torso.parent = pelvis;
    torso.position.y = 0.12;

    const chestPlate = MeshBuilder.CreateCylinder(
      `chest_${state.id}`,
      { diameterTop: 0.76, diameterBottom: 0.54, height: 0.78, tessellation: 10 },
      this.scene
    );
    chestPlate.parent = torso;
    chestPlate.position.y = 0.38;
    chestPlate.scaling.z = 0.68;
    chestPlate.material = armorMat;
    chestPlate.isPickable = false;
    this.shadowGenerator.addShadowCaster(chestPlate);

    // 4. Baş & Miğfer (Yaratık/Dummy ise Boynuzlu Boss Miğferi)
    const head = new TransformNode(`head_${state.id}`, this.scene);
    head.parent = torso;
    head.position.y = 0.92;

    const helm = MeshBuilder.CreateSphere(
      `helm_${state.id}`,
      { diameter: 0.44, segments: 12 },
      this.scene
    );
    helm.parent = head;
    helm.material = darkSteelMat;
    helm.isPickable = false;

    const visor = MeshBuilder.CreateBox(
      `visor_${state.id}`,
      { width: 0.28, height: 0.07, depth: 0.12 },
      this.scene
    );
    visor.parent = head;
    visor.position.set(0, 0.02, 0.19);
    visor.material = goldMat;
    visor.isPickable = false;

    if (isMonsterOrDummy) {
      // Boynuzlu KO Boss / Chaos Şövalye Boynuzları
      for (const side of [-1, 1]) {
        const horn = MeshBuilder.CreateCylinder(
          `horn_${state.id}_${side}`,
          { diameterTop: 0.02, diameterBottom: 0.12, height: 0.48, tessellation: 8 },
          this.scene
        );
        horn.parent = head;
        horn.position.set(side * 0.22, 0.2, 0.04);
        horn.rotation.z = -side * 0.55;
        horn.rotation.x = -0.25;
        horn.material = goldMat;
        horn.isPickable = false;
      }
      root.scaling.setAll(1.12);
    }

    // 5. Pelerin (Koşarken arkaya dalgalanır)
    const cape = MeshBuilder.CreatePlane(
      `cape_${state.id}`,
      { width: 0.72, height: 1.15, sideOrientation: Mesh.DOUBLESIDE },
      this.scene
    );
    cape.parent = torso;
    cape.position.set(0, 0.22, -0.26);
    cape.rotation.x = 0.14;
    cape.isPickable = false;
    const capeMat = new StandardMaterial(`capeMat_${state.id}`, this.scene);
    capeMat.diffuseColor =
      state.nation === Nation.KARUS
        ? new Color3(0.55, 0.08, 0.08)
        : new Color3(0.12, 0.32, 0.72);
    cape.material = capeMat;

    // 6. Sağ ve Sol Omuz / Kol Eklemleri + Silah Yuvaları
    const shoulderR = this.createArmoredArm(
      `shoulderR_${state.id}`,
      torso,
      0.46,
      armorMat,
      darkSteelMat,
      goldMat
    );
    const shoulderL = this.createArmoredArm(
      `shoulderL_${state.id}`,
      torso,
      -0.46,
      armorMat,
      darkSteelMat,
      goldMat
    );

    const weaponMat = new StandardMaterial(`weaponMat_${state.id}`, this.scene);
    weaponMat.diffuseColor = new Color3(0.88, 0.85, 0.78);
    weaponMat.emissiveColor = new Color3(0.06, 0.06, 0.06);

    const weaponR = MeshBuilder.CreateBox(
      `weaponR_${state.id}`,
      { width: 0.06, height: 0.85, depth: 0.12 },
      this.scene
    );
    weaponR.parent = shoulderR;
    weaponR.position.set(0.05, -0.42, 0.32);
    weaponR.rotation.x = Math.PI / 2.6;
    weaponR.isPickable = false;
    weaponR.material = weaponMat;

    const weaponL = MeshBuilder.CreateBox(
      `weaponL_${state.id}`,
      { width: 0.06, height: 0.85, depth: 0.12 },
      this.scene
    );
    weaponL.parent = shoulderL;
    weaponL.position.set(-0.05, -0.42, 0.32);
    weaponL.rotation.x = Math.PI / 2.6;
    weaponL.isPickable = false;
    weaponL.material = weaponMat;
    if (state.charClass !== CharacterClass.ROGUE) {
      weaponL.setEnabled(false);
    }

    // 7. Clean-Room .gltf Chitin Shell Zırh ve Shard/Raptor Silah Modellerini Eklemlere Bağla
    void this.attachGltfToJoints(
      root,
      torso,
      weaponR,
      weaponL,
      armorMat,
      weaponMat,
      state.charClass
    );

    return {
      root,
      bodyMesh,
      weaponR,
      weaponL,
      joints: {
        pelvis,
        torso,
        head,
        shoulderR,
        shoulderL,
        legR,
        legL,
        cape,
        walkPhase: Math.random() * Math.PI * 2,
      },
    };
  }

  private createArmoredLeg(
    name: string,
    pelvis: TransformNode,
    offsetX: number,
    armorMat: PBRMaterial,
    steelMat: PBRMaterial
  ): TransformNode {
    const hip = new TransformNode(name, this.scene);
    hip.parent = pelvis;
    hip.position.set(offsetX, 0, 0);

    const thigh = MeshBuilder.CreateCylinder(
      `${name}_thigh`,
      { diameterTop: 0.25, diameterBottom: 0.19, height: 0.46, tessellation: 8 },
      this.scene
    );
    thigh.parent = hip;
    thigh.position.y = -0.23;
    thigh.material = steelMat;
    thigh.isPickable = false;

    const greave = MeshBuilder.CreateCylinder(
      `${name}_greave`,
      { diameterTop: 0.21, diameterBottom: 0.16, height: 0.44, tessellation: 8 },
      this.scene
    );
    greave.parent = hip;
    greave.position.y = -0.64;
    greave.material = armorMat;
    greave.isPickable = false;

    const boot = MeshBuilder.CreateBox(
      `${name}_boot`,
      { width: 0.19, height: 0.14, depth: 0.32 },
      this.scene
    );
    boot.parent = hip;
    boot.position.set(0, -0.86, 0.05);
    boot.material = steelMat;
    boot.isPickable = false;

    return hip;
  }

  private createArmoredArm(
    name: string,
    torso: TransformNode,
    offsetX: number,
    armorMat: PBRMaterial,
    steelMat: PBRMaterial,
    goldMat: StandardMaterial
  ): TransformNode {
    const shoulder = new TransformNode(name, this.scene);
    shoulder.parent = torso;
    shoulder.position.set(offsetX, 0.66, 0);

    // Kanatlı Chitin Omuzluk (Pauldron)
    const pauldron = MeshBuilder.CreateSphere(
      `${name}_pauldron`,
      { diameterX: 0.34, diameterY: 0.26, diameterZ: 0.32, segments: 8 },
      this.scene
    );
    pauldron.parent = shoulder;
    pauldron.position.y = 0.05;
    pauldron.material = armorMat;
    pauldron.isPickable = false;

    const wing = MeshBuilder.CreateBox(
      `${name}_wing`,
      { width: 0.18, height: 0.06, depth: 0.26 },
      this.scene
    );
    wing.parent = shoulder;
    wing.position.set(offsetX > 0 ? 0.14 : -0.14, 0.14, -0.02);
    wing.rotation.z = offsetX > 0 ? 0.45 : -0.45;
    wing.material = goldMat;
    wing.isPickable = false;

    const vambrace = MeshBuilder.CreateCylinder(
      `${name}_arm`,
      { diameterTop: 0.18, diameterBottom: 0.14, height: 0.52, tessellation: 8 },
      this.scene
    );
    vambrace.parent = shoulder;
    vambrace.position.y = -0.26;
    vambrace.material = steelMat;
    vambrace.isPickable = false;

    return shoulder;
  }

  private async attachGltfToJoints(
    root: TransformNode,
    torso: TransformNode,
    weaponR: Mesh,
    weaponL: Mesh,
    armorMat: PBRMaterial,
    weaponMat: StandardMaterial,
    charClass: CharacterClass
  ): Promise<void> {
    try {
      const armorRes = await SceneLoader.ImportMeshAsync(
        "",
        "/models/",
        "chitin_shell.gltf",
        this.scene
      );
      if (!root.isDisposed()) {
        for (const m of armorRes.meshes) {
          m.isPickable = false;
          if (m instanceof Mesh && m.getTotalVertices() > 0) {
            m.material = armorMat;
            this.shadowGenerator.addShadowCaster(m);
          }
        }
        const armorRoot = armorRes.meshes[0];
        armorRoot.parent = torso;
        armorRoot.position.set(0, -1.02, 0);
        armorRoot.scaling.set(0.95, 0.95, 0.95);
      } else {
        armorRes.meshes.forEach((m) => m.dispose());
      }

      const weaponFile =
        charClass === CharacterClass.ROGUE ? "shard_dagger.gltf" : "raptor_spear.gltf";
      const rightRes = await SceneLoader.ImportMeshAsync(
        "",
        "/models/",
        weaponFile,
        this.scene
      );
      if (!root.isDisposed()) {
        weaponR.visibility = 0;
        for (const m of rightRes.meshes) {
          m.isPickable = false;
          if (m instanceof Mesh && m.getTotalVertices() > 0) {
            m.material = weaponMat;
            this.shadowGenerator.addShadowCaster(m);
          }
        }
        rightRes.meshes[0].parent = weaponR;
        rightRes.meshes[0].position.set(0, 0, 0);
      } else {
        rightRes.meshes.forEach((m) => m.dispose());
      }

      if (charClass === CharacterClass.ROGUE) {
        const leftRes = await SceneLoader.ImportMeshAsync(
          "",
          "/models/",
          "shard_dagger.gltf",
          this.scene
        );
        if (!root.isDisposed()) {
          weaponL.visibility = 0;
          for (const m of leftRes.meshes) {
            m.isPickable = false;
            if (m instanceof Mesh && m.getTotalVertices() > 0) {
              m.material = weaponMat;
              this.shadowGenerator.addShadowCaster(m);
            }
          }
          leftRes.meshes[0].parent = weaponL;
          leftRes.meshes[0].position.set(0, 0, 0);
        } else {
          leftRes.meshes.forEach((m) => m.dispose());
        }
      }
    } catch (err) {
      console.warn("[CharacterRig] glTF model yükleme uyarısı:", err);
    }
  }
}
