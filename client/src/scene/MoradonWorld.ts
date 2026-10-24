import {
  Color3,
  Color4,
  DynamicTexture,
  GlowLayer,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  PBRMaterial,
  PointLight,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  VertexData,
} from "@babylonjs/core";
import { GAME_CONFIG } from "@trwebko/shared";

/**
 * Faz 6: Gerçek Moradon Kalesi, Büyük Merdivenler, 4 Kemerli Kale Kapısı,
 * Magic Anvil Tapınağı, Warp Gate, NPC Pavyonu ve Dış Av Alanı (Heightmap Arazi + Ağaçlar + Nehir).
 */
export class MoradonWorld {
  constructor(
    private readonly scene: Scene,
    private readonly shadowGenerator: ShadowGenerator,
    private readonly glowLayer: GlowLayer
  ) {}

  public build(): void {
    const R = GAME_CONFIG.ARENA_RADIUS; // 42m iç kale avlusu yarıçapı

    // 1. Alacakaranlık Gökyüzü Kubbesi (ComfyUI tex_sky_dusk.png)
    const skyDome = MeshBuilder.CreateSphere(
      "skyDome",
      { diameter: 900, segments: 32, sideOrientation: Mesh.BACKSIDE },
      this.scene
    );
    skyDome.isPickable = false;
    skyDome.infiniteDistance = true;

    const skyMat = new StandardMaterial("skyDomeMat", this.scene);
    skyMat.backFaceCulling = false;
    skyMat.disableLighting = true;
    skyMat.fogEnabled = false;
    const skyTex = new Texture("/assets/tex_sky_dusk.png", this.scene);
    skyTex.vScale = -1;
    skyMat.emissiveTexture = skyTex;
    skyDome.material = skyMat;
    this.glowLayer.addExcludedMesh(skyDome);

    // 2. Prosedürel Yüksek Çözünürlüklü Dokular (Çimen, Kale Duvarı, Mermer, Kraliyet Halısı)
    const grassTex = this.createGrassTexture();
    const wallTex = this.createCastleWallTexture();
    const marbleTex = this.createMarbleTexture();

    // 3. Ana Moradon Kale Avlusu Taş Zemini (Tıklanabilir Hareket Zemini: arenaGround)
    const ground = MeshBuilder.CreateCylinder(
      "arenaGround",
      { diameter: R * 2 + 2, height: 0.6, tessellation: 72 },
      this.scene
    );
    ground.position.y = -0.3;
    ground.receiveShadows = true;
    ground.isPickable = true;

    const groundMat = new PBRMaterial("groundMat", this.scene);
    const groundTex = new Texture("/assets/tex_ground_stone.png", this.scene);
    groundTex.uScale = 16;
    groundTex.vScale = 16;
    groundMat.albedoTexture = groundTex;
    groundMat.albedoColor = new Color3(0.88, 0.83, 0.76);
    groundMat.metallic = 0.06;
    groundMat.roughness = 0.78;
    ground.material = groundMat;

    // 4. Dış Moradon Çayırları ve Tepeleri (260m x 260m Heightmap Terrain)
    this.buildOuterTerrain(R, grassTex);

    // 5. İç Avlu Kraliyet Halısı (Güney Kapısından Kuzey Merdivenlerine & Anvil'e)
    this.buildCourtyardPathsAndRings(R, marbleTex);

    // 6. Kale Surları, 4 Kemerli Kapı (Kuzey/Güney/Doğu/Batı) ve 8 Meşaleli Burç Kulesi
    this.buildCastleWallsAndGates(R, wallTex, marbleTex);

    // 7. Kuzey Büyük Moradon Merdivenleri & İç Kale Cephesi
    this.buildNorthGrandStairs(R, wallTex, marbleTex);

    // 8. Magic Anvil & Demirci Heppa Tapınağı (x=0, z=-16)
    this.buildMagicAnvilShrine(marbleTex);

    // 9. Doğu Warp Gate (Colony Zone / Ronark Land Işınlanma Kapısı) & Batı Sundries NPC Pavyonu
    this.buildWarpGateAndMerchantStall(marbleTex, wallTex);

    // 10. Dış Av Alanı Ağaçları, Kayalar ve Nehir
    this.buildOuterTreesAndRocks(R);
  }

  private createGrassTexture(): DynamicTexture {
    const dt = new DynamicTexture("moradonGrassTex", 256, this.scene, true);
    const ctx = dt.getContext();
    ctx.fillStyle = "#2b4c24";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillStyle = i % 3 === 0 ? "#38612d" : i % 3 === 1 ? "#223d1c" : "#4b6b32";
      ctx.fillRect(x, y, 2, 5);
    }
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = 28;
    dt.vScale = 28;
    dt.update();
    return dt;
  }

  private createCastleWallTexture(): DynamicTexture {
    const dt = new DynamicTexture("castleWallTex", 256, this.scene, true);
    const ctx = dt.getContext();
    ctx.fillStyle = "#5a534a";
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const rowH = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      ctx.fillStyle = "#332e29";
      ctx.fillRect(0, y, 256, 2);
      const cols = 4;
      const colW = 256 / cols;
      const offset = (r % 2) * (colW / 2);
      for (let c = 0; c <= cols; c++) {
        const x = (c * colW + offset) % 256;
        const shade = 78 + ((r * 17 + c * 31) % 26);
        ctx.fillStyle = `rgb(${shade + 6}, ${shade}, ${shade - 8})`;
        ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      }
    }
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = 3;
    dt.vScale = 2;
    dt.update();
    return dt;
  }

  private createMarbleTexture(): DynamicTexture {
    const dt = new DynamicTexture("marbleTex", 256, this.scene, true);
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = "#d9d1c2";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(150, 135, 110, 0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 29) % 256, 0);
      ctx.bezierCurveTo(80, 90, 180, 160, ((i + 5) * 41) % 256, 256);
      ctx.stroke();
    }
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = 4;
    dt.vScale = 4;
    dt.update();
    return dt;
  }

  private buildOuterTerrain(innerR: number, grassTex: DynamicTexture): void {
    const size = 280;
    const subdiv = 72;
    const terrain = new Mesh("moradonOuterTerrain", this.scene);
    const positions: number[] = [];
    const indices: number[] = [];
    const uvs: number[] = [];

    for (let z = 0; z <= subdiv; z++) {
      for (let x = 0; x <= subdiv; x++) {
        const wx = (x / subdiv - 0.5) * size;
        const wz = (z / subdiv - 0.5) * size;
        const dist = Math.hypot(wx, wz);

        let wy = -0.35;
        if (dist > innerR + 1.5) {
          const t = Math.min(1, (dist - (innerR + 1.5)) / 38);
          // 4 Ana kapıdan çıkan yollar düz kalsın (Kuzey/Güney/Doğu/Batı koridorları)
          const roadCorridor = Math.min(Math.abs(wx), Math.abs(wz));
          const roadFlatten = Math.min(1, Math.max(0, (roadCorridor - 5) / 10));
          const hill =
            (Math.sin(wx * 0.045) * Math.cos(wz * 0.045) * 6.5 +
              Math.sin(wx * 0.09 + 1.2) * 2.8 +
              4.2) *
            t *
            roadFlatten;
          wy = -0.35 + hill;
        }
        positions.push(wx, wy, wz);
        uvs.push(x / subdiv, z / subdiv);
      }
    }

    for (let z = 0; z < subdiv; z++) {
      for (let x = 0; x < subdiv; x++) {
        const row1 = z * (subdiv + 1);
        const row2 = (z + 1) * (subdiv + 1);
        indices.push(row1 + x, row1 + x + 1, row2 + x);
        indices.push(row1 + x + 1, row2 + x + 1, row2 + x);
      }
    }

    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const vd = new VertexData();
    vd.positions = positions;
    vd.indices = indices;
    vd.normals = normals;
    vd.uvs = uvs;
    vd.applyToMesh(terrain);

    const terrainMat = new PBRMaterial("outerTerrainMat", this.scene);
    terrainMat.albedoTexture = grassTex;
    terrainMat.albedoColor = new Color3(0.85, 0.9, 0.78);
    terrainMat.metallic = 0.02;
    terrainMat.roughness = 0.92;
    terrain.material = terrainMat;
    terrain.receiveShadows = true;
    terrain.isPickable = false;
  }

  private buildCourtyardPathsAndRings(R: number, marbleTex: DynamicTexture): void {
    // Kraliyet Halısı (Güney kapısından Anvil ve Kuzey merdivenlerine)
    const carpet = MeshBuilder.CreateGround(
      "royalCarpet",
      { width: 5.2, height: R * 1.75 },
      this.scene
    );
    carpet.position.set(0, 0.015, 2);
    carpet.isPickable = false;
    const carpetMat = new StandardMaterial("carpetMat", this.scene);
    carpetMat.diffuseColor = new Color3(0.58, 0.1, 0.12);
    carpetMat.specularColor = new Color3(0.15, 0.1, 0.08);
    carpet.material = carpetMat;

    // Halı Altın Kenar Şeritleri
    const goldTrimMat = new StandardMaterial("goldTrimMat", this.scene);
    goldTrimMat.diffuseColor = new Color3(0.88, 0.68, 0.22);
    goldTrimMat.emissiveColor = new Color3(0.28, 0.2, 0.05);

    for (const side of [-2.5, 2.5]) {
      const trim = MeshBuilder.CreateGround(
        `carpetTrim_${side}`,
        { width: 0.22, height: R * 1.75 },
        this.scene
      );
      trim.position.set(side, 0.02, 2);
      trim.isPickable = false;
      trim.material = goldTrimMat;
    }

    // Doğu-Batı Mermer Yolu (Sundries <-> Warp Gate)
    const crossWalk = MeshBuilder.CreateGround(
      "crossWalk",
      { width: R * 1.85, height: 4.4 },
      this.scene
    );
    crossWalk.position.set(0, 0.012, 0);
    crossWalk.isPickable = false;
    const marbleMat = new PBRMaterial("courtyardMarbleMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.12;
    marbleMat.roughness = 0.45;
    crossWalk.material = marbleMat;

    // İç Düello Çemberi ve Merkez KO Rünü
    const innerRing = MeshBuilder.CreateTorus(
      "innerRing",
      { diameter: 22, thickness: 0.26, tessellation: 64 },
      this.scene
    );
    innerRing.position.y = 0.025;
    innerRing.isPickable = false;
    innerRing.material = goldTrimMat;
  }

  private buildCastleWallsAndGates(
    R: number,
    wallTex: DynamicTexture,
    marbleTex: DynamicTexture
  ): void {
    const wallMat = new PBRMaterial("castleWallMat", this.scene);
    wallMat.albedoTexture = wallTex;
    wallMat.metallic = 0.08;
    wallMat.roughness = 0.82;

    const marbleMat = new PBRMaterial("gateMarbleMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.15;
    marbleMat.roughness = 0.5;

    const flameMat = new StandardMaterial("flameMat", this.scene);
    flameMat.emissiveColor = new Color3(1.0, 0.52, 0.12);
    flameMat.diffuseColor = new Color3(1.0, 0.65, 0.2);

    // 16 Segmente bölünmüş kale suru; 4 ana yönde (0, 4, 8, 12) büyük kemerli kapı boşluğu bırak
    const segCount = 16;
    const wallRadius = R - 0.5;
    for (let i = 0; i < segCount; i++) {
      const a1 = (i / segCount) * Math.PI * 2;
      const a2 = ((i + 1) / segCount) * Math.PI * 2;
      const midA = (a1 + a2) / 2;
      const mx = Math.cos(midA) * wallRadius;
      const mz = Math.sin(midA) * wallRadius;
      const segLen = 2 * wallRadius * Math.sin(Math.PI / segCount);

      const isGateSegment = i % 4 === 0;
      if (isGateSegment) {
        // Kemerli Kale Kapısı Üst Lentosu ve Yan Kuleleri
        const gateRoot = new TransformNode(`gate_${i}`, this.scene);
        gateRoot.position.set(mx, 0, mz);
        gateRoot.rotation.y = -midA + Math.PI / 2;

        const lintel = MeshBuilder.CreateBox(
          `gateLintel_${i}`,
          { width: segLen * 0.95, height: 2.6, depth: 2.6 },
          this.scene
        );
        lintel.parent = gateRoot;
        lintel.position.y = 6.8;
        lintel.material = marbleMat;
        this.shadowGenerator.addShadowCaster(lintel);

        for (const side of [-1, 1]) {
          const pier = MeshBuilder.CreateBox(
            `gatePier_${i}_${side}`,
            { width: 2.4, height: 8.2, depth: 2.8 },
            this.scene
          );
          pier.parent = gateRoot;
          pier.position.set(side * (segLen * 0.42), 4.1, 0);
          pier.material = wallMat;
          this.shadowGenerator.addShadowCaster(pier);
        }
      } else {
        // Normal Kale Sur Duvarı + Mazgallar (Battlements)
        const wall = MeshBuilder.CreateBox(
          `castleWall_${i}`,
          { width: segLen * 1.02, height: 6.2, depth: 1.8 },
          this.scene
        );
        wall.position.set(mx, 3.1, mz);
        wall.rotation.y = -midA + Math.PI / 2;
        wall.material = wallMat;
        wall.receiveShadows = true;
        this.shadowGenerator.addShadowCaster(wall);
      }

      // Her 2 segmentte bir Burç Kulesi + Meşale
      if (i % 2 === 1) {
        const tx = Math.cos(a1) * (wallRadius - 0.4);
        const tz = Math.sin(a1) * (wallRadius - 0.4);
        const tower = MeshBuilder.CreateCylinder(
          `watchTower_${i}`,
          { diameterTop: 3.4, diameterBottom: 3.9, height: 9.2, tessellation: 16 },
          this.scene
        );
        tower.position.set(tx, 4.6, tz);
        tower.material = wallMat;
        tower.receiveShadows = true;
        this.shadowGenerator.addShadowCaster(tower);

        const torchOrb = MeshBuilder.CreateSphere(`torch_${i}`, { diameter: 0.9 }, this.scene);
        torchOrb.position.set(tx, 9.6, tz);
        torchOrb.material = flameMat;

        if (i % 4 === 1) {
          const torchLight = new PointLight(
            `torchLight_${i}`,
            new Vector3(tx, 10.2, tz),
            this.scene
          );
          torchLight.diffuse = new Color3(1.0, 0.58, 0.22);
          torchLight.intensity = 24;
          torchLight.range = 32;
        }
      }
    }
  }

  private buildNorthGrandStairs(
    R: number,
    wallTex: DynamicTexture,
    marbleTex: DynamicTexture
  ): void {
    const marbleMat = new PBRMaterial("stairsMarbleMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.14;
    marbleMat.roughness = 0.42;

    const wallMat = new PBRMaterial("keepWallMat", this.scene);
    wallMat.albedoTexture = wallTex;
    wallMat.metallic = 0.1;
    wallMat.roughness = 0.78;

    // 8 Basamaklı Geniş Moradon Merdiveni (z = -25 .. -35)
    const steps = 8;
    for (let s = 0; s < steps; s++) {
      const step = MeshBuilder.CreateBox(
        `moradonStep_${s}`,
        { width: 16 - s * 0.3, height: 0.45, depth: 1.25 },
        this.scene
      );
      step.position.set(0, 0.225 + s * 0.42, -25 - s * 1.15);
      step.material = marbleMat;
      step.receiveShadows = true;
      step.isPickable = false;
    }

    // Üst Teras ve İkiz Kale Kulesi
    const terrace = MeshBuilder.CreateBox(
      "keepTerrace",
      { width: 18, height: 3.6, depth: 6 },
      this.scene
    );
    terrace.position.set(0, 1.8, -(R - 4.5));
    terrace.material = marbleMat;
    terrace.receiveShadows = true;
    this.shadowGenerator.addShadowCaster(terrace);

    // Karus (Sol - Kırmızı) ve El Morad (Sağ - Mavi) Kraliyet Sancakları
    const karusBannerMat = new StandardMaterial("karusBannerMat", this.scene);
    karusBannerMat.diffuseColor = new Color3(0.75, 0.12, 0.12);
    karusBannerMat.emissiveColor = new Color3(0.25, 0.04, 0.04);

    const elmoradBannerMat = new StandardMaterial("elmoradBannerMat", this.scene);
    elmoradBannerMat.diffuseColor = new Color3(0.14, 0.38, 0.85);
    elmoradBannerMat.emissiveColor = new Color3(0.04, 0.12, 0.3);

    for (const side of [-1, 1]) {
      const keepTower = MeshBuilder.CreateBox(
        `keepTower_${side}`,
        { width: 4.8, height: 13.5, depth: 4.8 },
        this.scene
      );
      keepTower.position.set(side * 9.5, 6.75, -(R - 5.5));
      keepTower.material = wallMat;
      this.shadowGenerator.addShadowCaster(keepTower);

      const banner = MeshBuilder.CreatePlane(
        `royalBanner_${side}`,
        { width: 1.8, height: 4.6, sideOrientation: Mesh.DOUBLESIDE },
        this.scene
      );
      banner.position.set(side * 9.5, 8.2, -(R - 3.0));
      banner.material = side < 0 ? karusBannerMat : elmoradBannerMat;
    }
  }

  private buildMagicAnvilShrine(marbleTex: DynamicTexture): void {
    const marbleMat = new PBRMaterial("anvilDaisMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.2;
    marbleMat.roughness = 0.38;

    // 3 Katlı Sekizgen Mermer Anvil Platformu (x=0, z=-16)
    for (let tier = 0; tier < 3; tier++) {
      const dais = MeshBuilder.CreateCylinder(
        `anvilDais_${tier}`,
        { diameter: 7.2 - tier * 1.6, height: 0.32, tessellation: 8 },
        this.scene
      );
      dais.position.set(0, 0.16 + tier * 0.32, -16);
      dais.material = marbleMat;
      dais.receiveShadows = true;
    }

    // Örs Gövdesi
    const ironMat = new PBRMaterial("anvilIronMat", this.scene);
    ironMat.albedoColor = new Color3(0.22, 0.24, 0.28);
    ironMat.metallic = 0.85;
    ironMat.roughness = 0.28;

    const anvilBase = MeshBuilder.CreateBox(
      "anvilBase",
      { width: 2.2, height: 1.4, depth: 1.4 },
      this.scene
    );
    anvilBase.position.set(0, 1.65, -16);
    anvilBase.material = ironMat;
    this.shadowGenerator.addShadowCaster(anvilBase);

    const anvilHorn = MeshBuilder.CreateCylinder(
      "anvilHorn",
      { diameterTop: 0.2, diameterBottom: 1.1, height: 1.4, tessellation: 12 },
      this.scene
    );
    anvilHorn.rotation.z = Math.PI / 2;
    anvilHorn.position.set(1.4, 2.05, -16);
    anvilHorn.material = ironMat;

    // Dönen Mavi/Altın Magic Anvil Kristali + 4 Köşe Rün Dikilitaşı
    const anvilCrystal = MeshBuilder.CreatePolyhedron(
      "anvilCrystal",
      { type: 1, size: 0.78 },
      this.scene
    );
    anvilCrystal.position.set(0, 3.4, -16);
    const crystalMat = new StandardMaterial("crystalMat", this.scene);
    crystalMat.emissiveColor = new Color3(0.25, 0.82, 1.0);
    crystalMat.diffuseColor = new Color3(0.6, 0.95, 1.0);
    anvilCrystal.material = crystalMat;

    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const ox = Math.cos(ang) * 3.1;
      const oz = -16 + Math.sin(ang) * 3.1;
      const obelisk = MeshBuilder.CreateCylinder(
        `anvilObelisk_${c}`,
        { diameterTop: 0.28, diameterBottom: 0.52, height: 3.4, tessellation: 6 },
        this.scene
      );
      obelisk.position.set(ox, 2.0, oz);
      obelisk.material = marbleMat;
      this.shadowGenerator.addShadowCaster(obelisk);
    }

    this.scene.onBeforeRenderObservable.add(() => {
      const t = performance.now() * 0.002;
      anvilCrystal.rotation.y += 0.025;
      anvilCrystal.position.y = 3.4 + Math.sin(t) * 0.18;
    });
  }

  private buildWarpGateAndMerchantStall(
    marbleTex: DynamicTexture,
    wallTex: DynamicTexture
  ): void {
    const marbleMat = new PBRMaterial("warpMarbleMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.18;
    marbleMat.roughness = 0.4;

    // 1. Doğu Warp Gate (x=20, z=-10) - Ronark Land / CZ Işınlanma Kapısı
    const warpPad = MeshBuilder.CreateCylinder(
      "warpPad",
      { diameter: 5.4, height: 0.4, tessellation: 24 },
      this.scene
    );
    warpPad.position.set(20, 0.2, -10);
    warpPad.material = marbleMat;

    const warpArch = MeshBuilder.CreateTorus(
      "warpArch",
      { diameter: 4.2, thickness: 0.38, tessellation: 36 },
      this.scene
    );
    warpArch.position.set(20, 2.4, -10);
    warpArch.rotation.x = Math.PI / 2;
    warpArch.rotation.z = Math.PI / 6;
    warpArch.material = marbleMat;

    const portalDisc = MeshBuilder.CreateDisc(
      "warpPortalDisc",
      { radius: 1.85, tessellation: 32, sideOrientation: Mesh.DOUBLESIDE },
      this.scene
    );
    portalDisc.position.set(20, 2.4, -10);
    portalDisc.rotation.y = Math.PI / 6;
    const portalMat = new StandardMaterial("portalMat", this.scene);
    portalMat.emissiveColor = new Color3(0.18, 0.68, 1.0);
    portalMat.alpha = 0.58;
    portalDisc.material = portalMat;

    // 2. Batı Sundries / Inn Hostess Pavyonu (x=-20, z=-10)
    const woodMat = new PBRMaterial("merchantWoodMat", this.scene);
    woodMat.albedoTexture = wallTex;
    woodMat.albedoColor = new Color3(0.55, 0.36, 0.2);
    woodMat.metallic = 0.05;
    woodMat.roughness = 0.85;

    const roofMat = new StandardMaterial("merchantRoofMat", this.scene);
    roofMat.diffuseColor = new Color3(0.65, 0.18, 0.14);

    const stallFloor = MeshBuilder.CreateBox(
      "merchantFloor",
      { width: 5.5, height: 0.35, depth: 4.2 },
      this.scene
    );
    stallFloor.position.set(-20, 0.18, -10);
    stallFloor.material = marbleMat;

    const stallRoof = MeshBuilder.CreateCylinder(
      "merchantRoof",
      { diameterTop: 0.2, diameterBottom: 6.8, height: 2.2, tessellation: 4 },
      this.scene
    );
    stallRoof.position.set(-20, 4.1, -10);
    stallRoof.rotation.y = Math.PI / 4;
    stallRoof.material = roofMat;
    this.shadowGenerator.addShadowCaster(stallRoof);
  }

  private buildOuterTreesAndRocks(innerR: number): void {
    const trunkMat = new StandardMaterial("treeTrunkMat", this.scene);
    trunkMat.diffuseColor = new Color3(0.36, 0.23, 0.13);

    const leafMat = new StandardMaterial("treeLeafMat", this.scene);
    leafMat.diffuseColor = new Color3(0.18, 0.42, 0.18);
    leafMat.specularColor = new Color3(0.05, 0.08, 0.05);

    const rockMat = new StandardMaterial("outerRockMat", this.scene);
    rockMat.diffuseColor = new Color3(0.42, 0.4, 0.37);

    // Kale surlarının dışındaki çayır ve tepelere 48 adet çam/meşe ağacı ve kaya yerleştir
    const treeCount = 48;
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.08;
      // 4 ana kapı koridorunu açık bırak
      if (Math.abs(Math.sin(ang * 2)) < 0.18) continue;

      const dist = innerR + 7 + ((i * 19) % 58);
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const baseH = Math.max(0, (dist - innerR) * 0.08);

      const trunk = MeshBuilder.CreateCylinder(
        `treeTrunk_${i}`,
        { diameterTop: 0.45, diameterBottom: 0.75, height: 3.2, tessellation: 8 },
        this.scene
      );
      trunk.position.set(tx, baseH + 1.4, tz);
      trunk.material = trunkMat;
      trunk.isPickable = false;

      const foliage1 = MeshBuilder.CreateCylinder(
        `treeLeaf1_${i}`,
        { diameterTop: 0.2, diameterBottom: 3.8, height: 4.2, tessellation: 9 },
        this.scene
      );
      foliage1.position.set(tx, baseH + 4.2, tz);
      foliage1.material = leafMat;
      foliage1.isPickable = false;

      const foliage2 = MeshBuilder.CreateCylinder(
        `treeLeaf2_${i}`,
        { diameterTop: 0.1, diameterBottom: 2.9, height: 3.4, tessellation: 9 },
        this.scene
      );
      foliage2.position.set(tx, baseH + 6.1, tz);
      foliage2.material = leafMat;
      foliage2.isPickable = false;

      if (i % 3 === 0) {
        const rock = MeshBuilder.CreatePolyhedron(
          `outerRock_${i}`,
          { type: 2, size: 0.9 + (i % 3) * 0.35 },
          this.scene
        );
        rock.position.set(tx + 2.2, baseH + 0.4, tz - 1.5);
        rock.material = rockMat;
        rock.isPickable = false;
      }
    }
  }
}
