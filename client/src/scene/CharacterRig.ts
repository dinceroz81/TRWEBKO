import {
  Color3,
  Material,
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

export type RigArchetype = "KNIGHT" | "WORM" | "KECOON" | "LYCAN";

export interface ArticulatedJoints {
  archetype: RigArchetype;
  pelvis: TransformNode;
  torso: TransformNode;
  head: TransformNode;
  shoulderR: TransformNode;
  shoulderL: TransformNode;
  legR: TransformNode;
  legL: TransformNode;
  cape: Mesh;
  wormSegments?: TransformNode[];
  walkPhase: number;
}

/**
 * Faz 7 (M2): Eklem Animasyonlu 3D Şövalye (Warrior/Rogue) ve Klasik Moradon Yaratıkları
 * (Worm, Kecoon, Lycan/Bulcan, Chaos Boss) Oluşturucu.
 */
export class CharacterRigBuilder {
  constructor(
    private readonly scene: Scene,
    private readonly shadowGenerator: ShadowGenerator
  ) {}

  public detectArchetype(state: PlayerPublicState): RigArchetype {
    const id = state.id.toLowerCase();
    const name = state.name.toLowerCase();
    const mType = (state.monsterType ?? "").toLowerCase();
    if (name.includes("worm") || id.includes("worm") || mType.includes("worm")) {
      return "WORM";
    }
    if (
      name.includes("kecoon") ||
      name.includes("goblin") ||
      id.includes("kecoon") ||
      id.includes("goblin") ||
      mType === "goblin"
    ) {
      return "KECOON";
    }
    if (
      name.includes("lycan") ||
      name.includes("wolf") ||
      name.includes("kurt") ||
      name.includes("bulcan") ||
      name.includes("bulture") ||
      id.includes("lycan") ||
      id.includes("bulcan") ||
      mType === "wolf"
    ) {
      return "LYCAN";
    }
    return "KNIGHT";
  }

  public createRig(state: PlayerPublicState): {
    root: TransformNode;
    bodyMesh: Mesh;
    weaponR: Mesh;
    weaponL: Mesh;
    joints: ArticulatedJoints;
  } {
    const archetype = this.detectArchetype(state);
    if (archetype === "WORM") {
      return this.createWormRig(state);
    }
    if (archetype === "KECOON") {
      return this.createKecoonRig(state);
    }
    if (archetype === "LYCAN") {
      return this.createLycanRig(state);
    }
    return this.createKnightRig(state);
  }

  /** Klasik Moradon Giant Worm / Earth Worm (Kıvrılarak sürünen 6 boğumlu yaratık) */
  private createWormRig(state: PlayerPublicState): {
    root: TransformNode;
    bodyMesh: Mesh;
    weaponR: Mesh;
    weaponL: Mesh;
    joints: ArticulatedJoints;
  } {
    const root = new TransformNode(`player_${state.id}`, this.scene);
    root.position.set(state.position.x, state.position.y, state.position.z);
    root.rotation.y = state.rotationY;

    const bodyMesh = MeshBuilder.CreateCapsule(
      `body_${state.id}`,
      { height: 1.8, radius: 0.65 },
      this.scene
    );
    bodyMesh.parent = root;
    bodyMesh.position.y = 0.75;
    bodyMesh.visibility = 0;
    bodyMesh.isPickable = true;

    const wormSkinMat = new PBRMaterial(`wormSkin_${state.id}`, this.scene);
    wormSkinMat.albedoColor = new Color3(0.68, 0.24, 0.28);
    wormSkinMat.metallic = 0.15;
    wormSkinMat.roughness = 0.32; // Parlak nemli solucan derisi

    const ringMat = new PBRMaterial(`wormRing_${state.id}`, this.scene);
    ringMat.albedoColor = new Color3(0.42, 0.12, 0.16);
    ringMat.metallic = 0.2;
    ringMat.roughness = 0.45;

    const fangMat = new StandardMaterial(`wormFang_${state.id}`, this.scene);
    fangMat.diffuseColor = new Color3(0.92, 0.88, 0.74);
    fangMat.emissiveColor = new Color3(0.2, 0.18, 0.1);

    const pelvis = new TransformNode(`pelvis_${state.id}`, this.scene);
    pelvis.parent = root;
    pelvis.position.y = 0.45;

    const torso = new TransformNode(`torso_${state.id}`, this.scene);
    torso.parent = pelvis;

    const head = new TransformNode(`head_${state.id}`, this.scene);
    head.parent = torso;
    head.position.set(0, 0.45, 0.55);

    const wormSegments: TransformNode[] = [];
    const segRadii = [0.72, 0.82, 0.76, 0.64, 0.5, 0.34];
    for (let i = 0; i < segRadii.length; i++) {
      const segNode = new TransformNode(`wormSeg_${state.id}_${i}`, this.scene);
      segNode.parent = pelvis;
      segNode.position.set(0, i === 0 ? 0.28 : 0.08, 0.52 - i * 0.38);

      const sphere = MeshBuilder.CreateSphere(
        `wormMesh_${state.id}_${i}`,
        { diameterX: segRadii[i] * 1.15, diameterY: segRadii[i], diameterZ: segRadii[i] * 1.1, segments: 10 },
        this.scene
      );
      sphere.parent = segNode;
      sphere.material = i % 2 === 0 ? wormSkinMat : ringMat;
      sphere.isPickable = false;
      this.shadowGenerator.addShadowCaster(sphere);
      wormSegments.push(segNode);
    }

    // Kıskaç Dişler (Mandibles)
    for (const side of [-1, 1]) {
      const mandible = MeshBuilder.CreateCylinder(
        `wormMandible_${state.id}_${side}`,
        { diameterTop: 0.02, diameterBottom: 0.14, height: 0.42, tessellation: 8 },
        this.scene
      );
      mandible.parent = wormSegments[0];
      mandible.position.set(side * 0.24, 0.02, 0.38);
      mandible.rotation.x = Math.PI / 2.4;
      mandible.rotation.z = side * 0.35;
      mandible.material = fangMat;
      mandible.isPickable = false;
    }

    const dummyLimb = new TransformNode(`dummyLimb_${state.id}`, this.scene);
    dummyLimb.parent = pelvis;
    const dummyMesh = MeshBuilder.CreateBox(`dummyW_${state.id}`, { size: 0.05 }, this.scene);
    dummyMesh.parent = dummyLimb;
    dummyMesh.setEnabled(false);

    return {
      root,
      bodyMesh,
      weaponR: dummyMesh,
      weaponL: dummyMesh,
      joints: {
        archetype: "WORM",
        pelvis,
        torso,
        head,
        shoulderR: wormSegments[0],
        shoulderL: wormSegments[1],
        legR: dummyLimb,
        legL: dummyLimb,
        cape: dummyMesh,
        wormSegments,
        walkPhase: Math.random() * Math.PI * 2,
      },
    };
  }

  /** Klasik Moradon Kecoon (Kambur zırhlı goblin/sırtlan savaşçı, kalkanlı ve palalı) */
  private createKecoonRig(state: PlayerPublicState): {
    root: TransformNode;
    bodyMesh: Mesh;
    weaponR: Mesh;
    weaponL: Mesh;
    joints: ArticulatedJoints;
  } {
    const root = new TransformNode(`player_${state.id}`, this.scene);
    root.position.set(state.position.x, state.position.y, state.position.z);
    root.rotation.y = state.rotationY;

    const bodyMesh = MeshBuilder.CreateCapsule(
      `body_${state.id}`,
      { height: 1.85, radius: 0.5 },
      this.scene
    );
    bodyMesh.parent = root;
    bodyMesh.position.y = 0.9;
    bodyMesh.visibility = 0;
    bodyMesh.isPickable = true;

    const skinMat = new PBRMaterial(`kecoonSkin_${state.id}`, this.scene);
    skinMat.albedoColor = new Color3(0.46, 0.55, 0.26);
    skinMat.metallic = 0.08;
    skinMat.roughness = 0.72;

    const shellMat = new PBRMaterial(`kecoonShell_${state.id}`, this.scene);
    shellMat.albedoColor = new Color3(0.48, 0.32, 0.16);
    shellMat.metallic = 0.35;
    shellMat.roughness = 0.55;

    const eyeMat = new StandardMaterial(`kecoonEye_${state.id}`, this.scene);
    eyeMat.emissiveColor = new Color3(1.0, 0.82, 0.15);

    const pelvis = new TransformNode(`pelvis_${state.id}`, this.scene);
    pelvis.parent = root;
    pelvis.position.y = 0.72;

    const legL = this.createArmoredLeg(`legL_${state.id}`, pelvis, -0.2, shellMat, skinMat);
    const legR = this.createArmoredLeg(`legR_${state.id}`, pelvis, 0.2, shellMat, skinMat);
    legL.scaling.y = 0.78;
    legR.scaling.y = 0.78;

    const torso = new TransformNode(`torso_${state.id}`, this.scene);
    torso.parent = pelvis;
    torso.position.y = 0.08;

    // Kambur Sırt Zırhı
    const hunch = MeshBuilder.CreateSphere(
      `kecoonHunch_${state.id}`,
      { diameterX: 0.78, diameterY: 0.75, diameterZ: 0.82, segments: 10 },
      this.scene
    );
    hunch.parent = torso;
    hunch.position.set(0, 0.36, -0.06);
    hunch.material = shellMat;
    hunch.isPickable = false;
    this.shadowGenerator.addShadowCaster(hunch);

    const head = new TransformNode(`head_${state.id}`, this.scene);
    head.parent = torso;
    head.position.set(0, 0.68, 0.24);

    const skull = MeshBuilder.CreateSphere(
      `kecoonSkull_${state.id}`,
      { diameterX: 0.46, diameterY: 0.42, diameterZ: 0.52, segments: 10 },
      this.scene
    );
    skull.parent = head;
    skull.material = skinMat;
    skull.isPickable = false;

    // Sivri Kecoon Kulakları ve Parlayan Gözler
    for (const side of [-1, 1]) {
      const ear = MeshBuilder.CreateCylinder(
        `kecoonEar_${state.id}_${side}`,
        { diameterTop: 0.02, diameterBottom: 0.16, height: 0.42, tessellation: 6 },
        this.scene
      );
      ear.parent = head;
      ear.position.set(side * 0.28, 0.12, -0.04);
      ear.rotation.z = -side * 0.85;
      ear.material = skinMat;
      ear.isPickable = false;

      const eye = MeshBuilder.CreateSphere(
        `kecoonEye_${state.id}_${side}`,
        { diameter: 0.09, segments: 6 },
        this.scene
      );
      eye.parent = head;
      eye.position.set(side * 0.11, 0.05, 0.22);
      eye.material = eyeMat;
      eye.isPickable = false;
    }

    const shoulderR = this.createArmoredArm(
      `shoulderR_${state.id}`,
      torso,
      0.42,
      shellMat,
      skinMat,
      eyeMat
    );
    const shoulderL = this.createArmoredArm(
      `shoulderL_${state.id}`,
      torso,
      -0.42,
      shellMat,
      skinMat,
      eyeMat
    );

    // Sağ Elde Kısa Pala, Sol Elde Yuvarlak Kalkan
    const weaponR = MeshBuilder.CreateBox(
      `weaponR_${state.id}`,
      { width: 0.06, height: 0.68, depth: 0.14 },
      this.scene
    );
    weaponR.parent = shoulderR;
    weaponR.position.set(0.04, -0.36, 0.26);
    weaponR.rotation.x = Math.PI / 2.5;
    weaponR.material = shellMat;
    weaponR.isPickable = false;

    const shieldL = MeshBuilder.CreateCylinder(
      `weaponL_${state.id}`,
      { diameter: 0.62, height: 0.08, tessellation: 14 },
      this.scene
    );
    shieldL.parent = shoulderL;
    shieldL.position.set(-0.14, -0.28, 0.18);
    shieldL.rotation.z = Math.PI / 2;
    shieldL.material = shellMat;
    shieldL.isPickable = false;

    const cape = MeshBuilder.CreatePlane(`cape_${state.id}`, { width: 0.1, height: 0.1 }, this.scene);
    cape.parent = torso;
    cape.setEnabled(false);

    return {
      root,
      bodyMesh,
      weaponR,
      weaponL: shieldL,
      joints: {
        archetype: "KECOON",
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

  /** Klasik Moradon Lycan / Dire Wolf / Bulcan (Pençeli kurt-adam / canavar) */
  private createLycanRig(state: PlayerPublicState): {
    root: TransformNode;
    bodyMesh: Mesh;
    weaponR: Mesh;
    weaponL: Mesh;
    joints: ArticulatedJoints;
  } {
    const root = new TransformNode(`player_${state.id}`, this.scene);
    root.position.set(state.position.x, state.position.y, state.position.z);
    root.rotation.y = state.rotationY;

    const bodyMesh = MeshBuilder.CreateCapsule(
      `body_${state.id}`,
      { height: 2.2, radius: 0.56 },
      this.scene
    );
    bodyMesh.parent = root;
    bodyMesh.position.y = 1.1;
    bodyMesh.visibility = 0;
    bodyMesh.isPickable = true;

    const furMat = new PBRMaterial(`lycanFur_${state.id}`, this.scene);
    furMat.albedoColor = new Color3(0.28, 0.22, 0.18);
    furMat.metallic = 0.05;
    furMat.roughness = 0.88;

    const clawMat = new StandardMaterial(`lycanClaw_${state.id}`, this.scene);
    clawMat.diffuseColor = new Color3(0.9, 0.86, 0.78);
    clawMat.emissiveColor = new Color3(0.22, 0.05, 0.05);

    const eyeMat = new StandardMaterial(`lycanEye_${state.id}`, this.scene);
    eyeMat.emissiveColor = new Color3(1.0, 0.18, 0.12);

    const pelvis = new TransformNode(`pelvis_${state.id}`, this.scene);
    pelvis.parent = root;
    pelvis.position.y = 0.95;

    const legL = this.createArmoredLeg(`legL_${state.id}`, pelvis, -0.24, furMat, furMat);
    const legR = this.createArmoredLeg(`legR_${state.id}`, pelvis, 0.24, furMat, furMat);

    const torso = new TransformNode(`torso_${state.id}`, this.scene);
    torso.parent = pelvis;
    torso.position.y = 0.12;

    const chest = MeshBuilder.CreateCylinder(
      `lycanChest_${state.id}`,
      { diameterTop: 0.86, diameterBottom: 0.52, height: 0.88, tessellation: 10 },
      this.scene
    );
    chest.parent = torso;
    chest.position.y = 0.42;
    chest.rotation.x = 0.24;
    chest.material = furMat;
    chest.isPickable = false;
    this.shadowGenerator.addShadowCaster(chest);

    const head = new TransformNode(`head_${state.id}`, this.scene);
    head.parent = torso;
    head.position.set(0, 0.92, 0.22);

    const wolfHead = MeshBuilder.CreateSphere(
      `lycanHead_${state.id}`,
      { diameter: 0.48, segments: 10 },
      this.scene
    );
    wolfHead.parent = head;
    wolfHead.material = furMat;
    wolfHead.isPickable = false;

    // Kurt Çenesi (Snout) ve Dik Kulaklar
    const snout = MeshBuilder.CreateCylinder(
      `lycanSnout_${state.id}`,
      { diameterTop: 0.18, diameterBottom: 0.3, height: 0.36, tessellation: 8 },
      this.scene
    );
    snout.parent = head;
    snout.position.set(0, -0.04, 0.26);
    snout.rotation.x = Math.PI / 2;
    snout.material = furMat;
    snout.isPickable = false;

    for (const side of [-1, 1]) {
      const ear = MeshBuilder.CreateCylinder(
        `lycanEar_${state.id}_${side}`,
        { diameterTop: 0.02, diameterBottom: 0.14, height: 0.28, tessellation: 6 },
        this.scene
      );
      ear.parent = head;
      ear.position.set(side * 0.16, 0.26, -0.04);
      ear.material = furMat;
      ear.isPickable = false;

      const eye = MeshBuilder.CreateSphere(
        `lycanEye_${state.id}_${side}`,
        { diameter: 0.08, segments: 6 },
        this.scene
      );
      eye.parent = head;
      eye.position.set(side * 0.1, 0.06, 0.22);
      eye.material = eyeMat;
      eye.isPickable = false;
    }

    // Kurt Kuyruğu
    const tail = MeshBuilder.CreateCylinder(
      `cape_${state.id}`,
      { diameterTop: 0.06, diameterBottom: 0.18, height: 0.75, tessellation: 8 },
      this.scene
    );
    tail.parent = torso;
    tail.position.set(0, 0.05, -0.35);
    tail.rotation.x = 0.85;
    tail.material = furMat;
    tail.isPickable = false;

    const shoulderR = this.createArmoredArm(
      `shoulderR_${state.id}`,
      torso,
      0.48,
      furMat,
      furMat,
      clawMat
    );
    const shoulderL = this.createArmoredArm(
      `shoulderL_${state.id}`,
      torso,
      -0.48,
      furMat,
      furMat,
      clawMat
    );

    const clawR = MeshBuilder.CreateBox(
      `weaponR_${state.id}`,
      { width: 0.12, height: 0.45, depth: 0.16 },
      this.scene
    );
    clawR.parent = shoulderR;
    clawR.position.set(0, -0.45, 0.15);
    clawR.rotation.x = Math.PI / 3;
    clawR.material = clawMat;
    clawR.isPickable = false;

    const clawL = MeshBuilder.CreateBox(
      `weaponL_${state.id}`,
      { width: 0.12, height: 0.45, depth: 0.16 },
      this.scene
    );
    clawL.parent = shoulderL;
    clawL.position.set(0, -0.45, 0.15);
    clawL.rotation.x = Math.PI / 3;
    clawL.material = clawMat;
    clawL.isPickable = false;

    return {
      root,
      bodyMesh,
      weaponR: clawR,
      weaponL: clawL,
      joints: {
        archetype: "LYCAN",
        pelvis,
        torso,
        head,
        shoulderR,
        shoulderL,
        legR,
        legL,
        cape: tail,
        walkPhase: Math.random() * Math.PI * 2,
      },
    };
  }

  /** Şövalye (Karus & El Morad Warrior / Rogue + Chaos Boss Dummy) */
  private createKnightRig(state: PlayerPublicState): {
    root: TransformNode;
    bodyMesh: Mesh;
    weaponR: Mesh;
    weaponL: Mesh;
    joints: ArticulatedJoints;
  } {
    const isBossDummy = state.id.startsWith("dummy_");
    const root = new TransformNode(`player_${state.id}`, this.scene);
    root.position.set(state.position.x, state.position.y, state.position.z);
    root.rotation.y = state.rotationY;

    const bodyMesh = MeshBuilder.CreateCapsule(
      `body_${state.id}`,
      { height: 2.15, radius: 0.52 },
      this.scene
    );
    bodyMesh.parent = root;
    bodyMesh.position.y = 1.05;
    bodyMesh.visibility = 0;
    bodyMesh.isPickable = true;

    const armorMat = new StandardMaterial(`armor_${state.id}`, this.scene);
    if (isBossDummy) {
      armorMat.diffuseColor = new Color3(0.65, 0.12, 0.18);
      armorMat.emissiveColor = new Color3(0.2, 0.04, 0.06);
    } else if (state.nation === Nation.KARUS) {
      armorMat.diffuseColor = new Color3(0.88, 0.16, 0.16);
      armorMat.emissiveColor = new Color3(0.24, 0.04, 0.04);
    } else {
      armorMat.diffuseColor = new Color3(0.2, 0.48, 0.96);
      armorMat.emissiveColor = new Color3(0.05, 0.12, 0.28);
    }
    armorMat.specularColor = new Color3(0.85, 0.9, 0.98);
    armorMat.specularPower = 32;

    const darkSteelMat = new StandardMaterial(`steel_${state.id}`, this.scene);
    darkSteelMat.diffuseColor = new Color3(0.36, 0.4, 0.48);
    darkSteelMat.emissiveColor = new Color3(0.1, 0.11, 0.14);
    darkSteelMat.specularColor = new Color3(0.8, 0.85, 0.95);
    darkSteelMat.specularPower = 48;

    const goldMat = new StandardMaterial(`gold_${state.id}`, this.scene);
    goldMat.diffuseColor = new Color3(0.96, 0.82, 0.26);
    goldMat.emissiveColor = new Color3(0.35, 0.28, 0.08);
    goldMat.specularColor = new Color3(1, 0.95, 0.7);
    goldMat.specularPower = 64;

    const pelvis = new TransformNode(`pelvis_${state.id}`, this.scene);
    pelvis.parent = root;
    pelvis.position.y = 0.92;

    const legL = this.createArmoredLeg(`legL_${state.id}`, pelvis, -0.22, armorMat, darkSteelMat);
    const legR = this.createArmoredLeg(`legR_${state.id}`, pelvis, 0.22, armorMat, darkSteelMat);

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

    if (isBossDummy) {
      for (const side of [-1, 1]) {
        const horn = MeshBuilder.CreateCylinder(
          `horn_${state.id}_${side}`,
          { diameterTop: 0.02, diameterBottom: 0.13, height: 0.52, tessellation: 8 },
          this.scene
        );
        horn.parent = head;
        horn.position.set(side * 0.22, 0.22, 0.04);
        horn.rotation.z = -side * 0.55;
        horn.rotation.x = -0.25;
        horn.material = goldMat;
        horn.isPickable = false;
      }
      pelvis.scaling.setAll(1.08);
    }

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
        archetype: "KNIGHT",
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
    armorMat: Material,
    steelMat: Material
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
    armorMat: Material,
    steelMat: Material,
    goldMat: Material
  ): TransformNode {
    const shoulder = new TransformNode(name, this.scene);
    shoulder.parent = torso;
    shoulder.position.set(offsetX, 0.66, 0);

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
    armorMat: Material,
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
        const hideArmor =
          Boolean((torso.metadata as { glbActive?: boolean } | null)?.glbActive) ||
          Boolean((root.metadata as { glbActive?: boolean } | null)?.glbActive);
        for (const m of armorRes.meshes) {
          m.isPickable = false;
          if (hideArmor) m.isVisible = false;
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
        const hideWeapon =
          Boolean((torso.metadata as { glbActive?: boolean } | null)?.glbActive) ||
          Boolean((root.metadata as { glbActive?: boolean } | null)?.glbActive);
        weaponR.visibility = 0;
        for (const m of rightRes.meshes) {
          m.isPickable = false;
          if (hideWeapon) m.isVisible = false;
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
          const hideWeapon =
            Boolean((torso.metadata as { glbActive?: boolean } | null)?.glbActive) ||
            Boolean((root.metadata as { glbActive?: boolean } | null)?.glbActive);
          weaponL.visibility = 0;
          for (const m of leftRes.meshes) {
            m.isPickable = false;
            if (hideWeapon) m.isVisible = false;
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
