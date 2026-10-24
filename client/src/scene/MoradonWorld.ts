import {
  Color3,
  DynamicTexture,
  GlowLayer,
  Mesh,
  MeshBuilder,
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
 * Faz 6 (docs/ART_DIRECTION.md uyumlu Moradon Şehri & Av Alanı):
 * - Sıcak sarı-kahve toprak/kum ana meydan + `tex_ground_stone.png` taş kaldırım yollar.
 * - Egzotik/Doğu etkili Moradon mimarisi: mor, mavi ve turkuaz soğan kubbeler, sivri çatı alemleri, altın işlemeler,
 *   bayrak direkleri ve fenerler.
 * - Şehri çevreleyen kayalık ve karlı dağ silueti halkası + dış çayır/ağaç av alanı.
 */
export class MoradonWorld {
  constructor(
    private readonly scene: Scene,
    private readonly shadowGenerator: ShadowGenerator,
    private readonly glowLayer: GlowLayer
  ) {}

  public build(): void {
    const R = GAME_CONFIG.ARENA_RADIUS; // 42m iç şehir meydanı yarıçapı

    // 1. Gökyüzü Kubbesi (ComfyUI tex_sky_dusk.png - sıcak gün ışığı tonlu)
    const skyDome = MeshBuilder.CreateSphere(
      "skyDome",
      { diameter: 950, segments: 32, sideOrientation: Mesh.BACKSIDE },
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

    // 2. Prosedürel El Boyaması Stil Dokular (Sıcak Toprak/Kum, Çimen, Kale Taşı, Mermer)
    const sandEarthTex = this.createWarmSandEarthTexture();
    const grassTex = this.createGrassTexture();
    const wallTex = this.createCastleWallTexture();
    const marbleTex = this.createMarbleTexture();

    // 3. Ana Moradon Meydan Zemini (Sıcak Sarı-Kahve Toprak/Kum - Tıklanabilir: arenaGround)
    const ground = MeshBuilder.CreateCylinder(
      "arenaGround",
      { diameter: R * 2 + 2, height: 0.6, tessellation: 72 },
      this.scene
    );
    ground.position.y = -0.3;
    ground.receiveShadows = true;
    ground.isPickable = true;

    const groundMat = new PBRMaterial("groundMat", this.scene);
    groundMat.albedoTexture = sandEarthTex;
    groundMat.albedoColor = new Color3(0.96, 0.88, 0.74);
    groundMat.metallic = 0.02;
    groundMat.roughness = 0.9;
    ground.material = groundMat;

    // 4. Şehir İçi Taş Kaldırım Yollar (`tex_ground_stone.png` yalnızca yollarda - ART_DIRECTION.md)
    this.buildCobblestoneRoadsAndPlaza(R, marbleTex);

    // 5. Dış Moradon Çayırları ve Tepeleri (280m x 280m Heightmap Terrain)
    this.buildOuterTerrain(R, grassTex);

    // 6. Şehri Çevreleyen Kayalık ve Karlı Dağ Silueti Halkası (ART_DIRECTION.md)
    this.buildMountainSilhouetteRing();

    // 7. Kale Surları, 4 Kemerli Kapı ve Soğan Kubbeli/Sivri Çatılı 8 Kule (Mor/Mavi/Turkuaz + Altın Alem)
    this.buildCastleWallsAndOrnateTowers(R, wallTex, marbleTex);

    // 8. Kuzey Büyük Moradon Merdivenleri, Kubbeli İç Kale Sarayı ve Bayrak Direkleri
    this.buildNorthPalaceAndStairs(R, wallTex, marbleTex);

    // 9. Magic Anvil & Demirci Heppa Tapınağı (x=0, z=-16)
    this.buildMagicAnvilShrine(marbleTex);

    // 10. Doğu Warp Gate & Batı Kubbeli Han / Sundries Pavyonu
    this.buildWarpGateAndDomedBazaar(marbleTex, wallTex);

    // 11. Dış Av Alanı Ağaçları ve Kayalar
    this.buildOuterTreesAndRocks(R);
  }

  /** Sıcak sarı-kahve el boyaması hissi veren Moradon toprak/kum dokusu */
  private createWarmSandEarthTexture(): DynamicTexture {
    const dt = new DynamicTexture("warmSandEarthTex", 256, this.scene, true);
    const ctx = dt.getContext();
    ctx.fillStyle = "#b8935e";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 67) % 256;
      const y = (i * 131) % 256;
      ctx.fillStyle = i % 3 === 0 ? "#c7a36e" : i % 3 === 1 ? "#a37e49" : "#cfad78";
      ctx.fillRect(x, y, 4, 4);
    }
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = 14;
    dt.vScale = 14;
    dt.update();
    return dt;
  }

  private createGrassTexture(): DynamicTexture {
    const dt = new DynamicTexture("moradonGrassTex", 256, this.scene, true);
    const ctx = dt.getContext();
    ctx.fillStyle = "#3f6a2e";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillStyle = i % 3 === 0 ? "#4f7d38" : i % 3 === 1 ? "#335723" : "#688c3e";
      ctx.fillRect(x, y, 3, 5);
    }
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = 24;
    dt.vScale = 24;
    dt.update();
    return dt;
  }

  private createCastleWallTexture(): DynamicTexture {
    const dt = new DynamicTexture("castleWallTex", 256, this.scene, true);
    const ctx = dt.getContext();
    ctx.fillStyle = "#8a7658";
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const rowH = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      ctx.fillStyle = "#594933";
      ctx.fillRect(0, y, 256, 2);
      const cols = 4;
      const colW = 256 / cols;
      const offset = (r % 2) * (colW / 2);
      for (let c = 0; c <= cols; c++) {
        const x = (c * colW + offset) % 256;
        const shade = 122 + ((r * 17 + c * 31) % 28);
        ctx.fillStyle = `rgb(${shade + 18}, ${shade + 4}, ${shade - 18})`;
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
    ctx.fillStyle = "#e8dec8";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(175, 148, 105, 0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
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

  private buildCobblestoneRoadsAndPlaza(R: number, _marbleTex: DynamicTexture): void {
    const roadTex = new Texture("/assets/tex_ground_stone.png", this.scene);
    roadTex.uScale = 8;
    roadTex.vScale = 2;

    const roadMat = new PBRMaterial("cobbleRoadMat", this.scene);
    roadMat.albedoTexture = roadTex;
    roadMat.albedoColor = new Color3(0.95, 0.88, 0.78);
    roadMat.metallic = 0.05;
    roadMat.roughness = 0.82;

    // Kuzey-Güney ve Doğu-Batı Taş Kaldırım Şehir Yolları
    const nsRoad = MeshBuilder.CreateGround(
      "nsCobbleRoad",
      { width: 6.2, height: R * 1.92 },
      this.scene
    );
    nsRoad.position.set(0, 0.015, 0);
    nsRoad.isPickable = false;
    nsRoad.receiveShadows = true;
    nsRoad.material = roadMat;

    const ewRoad = MeshBuilder.CreateGround(
      "ewCobbleRoad",
      { width: R * 1.92, height: 5.6 },
      this.scene
    );
    ewRoad.position.set(0, 0.012, 0);
    ewRoad.isPickable = false;
    ewRoad.receiveShadows = true;
    ewRoad.material = roadMat;

    // Altın İşlemeli Meydan Çemberi ve Bayrak Direkleri
    const goldMat = new StandardMaterial("goldTrimMat", this.scene);
    goldMat.diffuseColor = new Color3(0.95, 0.76, 0.24);
    goldMat.emissiveColor = new Color3(0.32, 0.22, 0.05);

    const innerRing = MeshBuilder.CreateTorus(
      "innerRing",
      { diameter: 22, thickness: 0.26, tessellation: 64 },
      this.scene
    );
    innerRing.position.y = 0.025;
    innerRing.isPickable = false;
    innerRing.material = goldMat;

    // Meydan çevresinde 4 süslü Bayrak Direği ve Fener (ART_DIRECTION.md)
    const bannerColors = [
      new Color3(0.52, 0.2, 0.75), // Mor
      new Color3(0.14, 0.58, 0.65), // Turkuaz
      new Color3(0.78, 0.18, 0.18), // Kırmızı
      new Color3(0.18, 0.42, 0.82), // Mavi
    ];
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const fx = Math.cos(ang) * 12.5;
      const fz = Math.sin(ang) * 12.5;

      const pole = MeshBuilder.CreateCylinder(
        `flagPole_${i}`,
        { diameterTop: 0.12, diameterBottom: 0.22, height: 6.8, tessellation: 8 },
        this.scene
      );
      pole.position.set(fx, 3.4, fz);
      pole.material = goldMat;
      pole.isPickable = false;

      const flagMat = new StandardMaterial(`plazaFlagMat_${i}`, this.scene);
      flagMat.diffuseColor = bannerColors[i];
      flagMat.emissiveColor = bannerColors[i].scale(0.25);

      const pennant = MeshBuilder.CreatePlane(
        `plazaPennant_${i}`,
        { width: 1.4, height: 2.6, sideOrientation: Mesh.DOUBLESIDE },
        this.scene
      );
      pennant.position.set(fx + 0.7, 5.2, fz);
      pennant.material = flagMat;
      pennant.isPickable = false;
    }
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
    terrainMat.albedoColor = new Color3(0.92, 0.94, 0.8);
    terrainMat.metallic = 0.02;
    terrainMat.roughness = 0.92;
    terrain.material = terrainMat;
    terrain.receiveShadows = true;
    terrain.isPickable = false;
  }

  /** Şehri 360 derece çevreleyen uzak kayalık ve karlı dağ silueti (ART_DIRECTION.md) */
  private buildMountainSilhouetteRing(): void {
    const rockMat = new StandardMaterial("mountainRockMat", this.scene);
    rockMat.diffuseColor = new Color3(0.38, 0.35, 0.42);
    rockMat.specularColor = new Color3(0.05, 0.05, 0.06);

    const snowMat = new StandardMaterial("mountainSnowMat", this.scene);
    snowMat.diffuseColor = new Color3(0.92, 0.94, 0.98);
    snowMat.emissiveColor = new Color3(0.18, 0.2, 0.25);

    const peakCount = 28;
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2;
      const dist = 165 + (i % 3) * 18;
      const mx = Math.cos(ang) * dist;
      const mz = Math.sin(ang) * dist;
      const h = 38 + ((i * 13) % 28);
      const w = 42 + ((i * 7) % 18);

      const peak = MeshBuilder.CreateCylinder(
        `mountainPeak_${i}`,
        { diameterTop: 2.2, diameterBottom: w, height: h, tessellation: 7 },
        this.scene
      );
      peak.position.set(mx, h * 0.45, mz);
      peak.rotation.y = i * 0.7;
      peak.material = rockMat;
      peak.isPickable = false;

      // Karlı Zirve Başlığı
      const snowCap = MeshBuilder.CreateCylinder(
        `mountainSnow_${i}`,
        { diameterTop: 1.8, diameterBottom: w * 0.42, height: h * 0.36, tessellation: 7 },
        this.scene
      );
      snowCap.position.set(mx, h * 0.76, mz);
      snowCap.rotation.y = i * 0.7;
      snowCap.material = snowMat;
      snowCap.isPickable = false;
    }
  }

  /** Egzotik Mor/Mavi/Turkuaz Soğan Kubbe + Altın Alem (Finial) Oluşturucu */
  private addOrnateOnionDome(
    name: string,
    parentPos: Vector3,
    domeRadius: number,
    roofMat: StandardMaterial,
    goldMat: StandardMaterial
  ): void {
    // Soğan Kubbe Gövdesi
    const bulb = MeshBuilder.CreateSphere(
      `${name}_bulb`,
      {
        diameterX: domeRadius * 2.1,
        diameterY: domeRadius * 1.65,
        diameterZ: domeRadius * 2.1,
        segments: 12,
      },
      this.scene
    );
    bulb.position.copyFrom(parentPos);
    bulb.material = roofMat;
    bulb.isPickable = false;
    this.shadowGenerator.addShadowCaster(bulb);

    // Sivri Çatı Ucu (Külah)
    const spire = MeshBuilder.CreateCylinder(
      `${name}_spire`,
      {
        diameterTop: 0.08,
        diameterBottom: domeRadius * 1.15,
        height: domeRadius * 1.4,
        tessellation: 12,
      },
      this.scene
    );
    spire.position.set(parentPos.x, parentPos.y + domeRadius * 1.1, parentPos.z);
    spire.material = roofMat;
    spire.isPickable = false;

    // Altın Alem (Finial)
    const finial = MeshBuilder.CreateSphere(
      `${name}_finial`,
      { diameter: domeRadius * 0.35, segments: 8 },
      this.scene
    );
    finial.position.set(parentPos.x, parentPos.y + domeRadius * 1.9, parentPos.z);
    finial.material = goldMat;
    finial.isPickable = false;
  }

  private buildCastleWallsAndOrnateTowers(
    R: number,
    wallTex: DynamicTexture,
    marbleTex: DynamicTexture
  ): void {
    const wallMat = new PBRMaterial("castleWallMat", this.scene);
    wallMat.albedoTexture = wallTex;
    wallMat.metallic = 0.06;
    wallMat.roughness = 0.82;

    const marbleMat = new PBRMaterial("gateMarbleMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.12;
    marbleMat.roughness = 0.48;

    const goldMat = new StandardMaterial("towerGoldMat", this.scene);
    goldMat.diffuseColor = new Color3(0.96, 0.78, 0.25);
    goldMat.emissiveColor = new Color3(0.3, 0.22, 0.05);

    // ART_DIRECTION.md: Mor, Mavi ve Turkuaz Çatı Materyalleri
    const purpleRoofMat = new StandardMaterial("purpleRoofMat", this.scene);
    purpleRoofMat.diffuseColor = new Color3(0.45, 0.2, 0.68);
    purpleRoofMat.specularColor = new Color3(0.25, 0.15, 0.35);

    const tealRoofMat = new StandardMaterial("tealRoofMat", this.scene);
    tealRoofMat.diffuseColor = new Color3(0.12, 0.58, 0.62);
    tealRoofMat.specularColor = new Color3(0.15, 0.35, 0.35);

    const blueRoofMat = new StandardMaterial("blueRoofMat", this.scene);
    blueRoofMat.diffuseColor = new Color3(0.16, 0.38, 0.76);
    blueRoofMat.specularColor = new Color3(0.15, 0.25, 0.4);

    const roofMats = [purpleRoofMat, tealRoofMat, blueRoofMat];

    const flameMat = new StandardMaterial("flameMat", this.scene);
    flameMat.emissiveColor = new Color3(1.0, 0.58, 0.15);
    flameMat.diffuseColor = new Color3(1.0, 0.7, 0.25);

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
        const gateRoot = new TransformNode(`gate_${i}`, this.scene);
        gateRoot.position.set(mx, 0, mz);
        gateRoot.rotation.y = -midA + Math.PI / 2;

        const lintel = MeshBuilder.CreateBox(
          `gateLintel_${i}`,
          { width: segLen * 0.95, height: 2.4, depth: 2.6 },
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
        const wall = MeshBuilder.CreateBox(
          `castleWall_${i}`,
          { width: segLen * 1.02, height: 6.0, depth: 1.8 },
          this.scene
        );
        wall.position.set(mx, 3.0, mz);
        wall.rotation.y = -midA + Math.PI / 2;
        wall.material = wallMat;
        wall.receiveShadows = true;
        this.shadowGenerator.addShadowCaster(wall);
      }

      // Her 2 segmentte bir Soğan Kubbeli Kule + Fener
      if (i % 2 === 1) {
        const tx = Math.cos(a1) * (wallRadius - 0.4);
        const tz = Math.sin(a1) * (wallRadius - 0.4);
        const tower = MeshBuilder.CreateCylinder(
          `watchTower_${i}`,
          { diameterTop: 3.5, diameterBottom: 4.0, height: 8.8, tessellation: 16 },
          this.scene
        );
        tower.position.set(tx, 4.4, tz);
        tower.material = wallMat;
        tower.receiveShadows = true;
        this.shadowGenerator.addShadowCaster(tower);

        // Kule Üstü Soğan Kubbe (Mor / Turkuaz / Mavi)
        const rMat = roofMats[(i >> 1) % roofMats.length];
        this.addOrnateOnionDome(`towerDome_${i}`, new Vector3(tx, 9.6, tz), 2.1, rMat, goldMat);

        // İç Avluya Bakan Meşale Feneri
        const lx = Math.cos(a1) * (wallRadius - 2.6);
        const lz = Math.sin(a1) * (wallRadius - 2.6);
        const lantern = MeshBuilder.CreateSphere(`torch_${i}`, { diameter: 0.72 }, this.scene);
        lantern.position.set(lx, 5.4, lz);
        lantern.material = flameMat;

        if (i % 4 === 1) {
          const torchLight = new PointLight(
            `torchLight_${i}`,
            new Vector3(lx, 5.8, lz),
            this.scene
          );
          torchLight.diffuse = new Color3(1.0, 0.68, 0.3);
          torchLight.intensity = 18;
          torchLight.range = 30;
        }
      }
    }
  }

  private buildNorthPalaceAndStairs(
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
    wallMat.metallic = 0.08;
    wallMat.roughness = 0.78;

    const goldMat = new StandardMaterial("palaceGoldMat", this.scene);
    goldMat.diffuseColor = new Color3(0.96, 0.78, 0.25);
    goldMat.emissiveColor = new Color3(0.32, 0.22, 0.05);

    const purpleDomeMat = new StandardMaterial("palacePurpleDomeMat", this.scene);
    purpleDomeMat.diffuseColor = new Color3(0.48, 0.22, 0.72);

    const tealDomeMat = new StandardMaterial("palaceTealDomeMat", this.scene);
    tealDomeMat.diffuseColor = new Color3(0.12, 0.6, 0.64);

    // 8 Basamaklı Geniş Moradon Merdiveni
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

    // Üst Saray Terası + Merkez Büyük Mor Soğan Kubbe
    const terrace = MeshBuilder.CreateBox(
      "keepTerrace",
      { width: 19, height: 4.2, depth: 6.5 },
      this.scene
    );
    terrace.position.set(0, 2.1, -(R - 4.5));
    terrace.material = marbleMat;
    terrace.receiveShadows = true;
    this.shadowGenerator.addShadowCaster(terrace);

    this.addOrnateOnionDome(
      "palaceMainDome",
      new Vector3(0, 6.2, -(R - 4.5)),
      3.4,
      purpleDomeMat,
      goldMat
    );

    const karusBannerMat = new StandardMaterial("karusBannerMat", this.scene);
    karusBannerMat.diffuseColor = new Color3(0.78, 0.14, 0.14);
    karusBannerMat.emissiveColor = new Color3(0.25, 0.04, 0.04);

    const elmoradBannerMat = new StandardMaterial("elmoradBannerMat", this.scene);
    elmoradBannerMat.diffuseColor = new Color3(0.16, 0.42, 0.88);
    elmoradBannerMat.emissiveColor = new Color3(0.04, 0.12, 0.3);

    for (const side of [-1, 1]) {
      const keepTower = MeshBuilder.CreateCylinder(
        `keepTower_${side}`,
        { diameterTop: 4.4, diameterBottom: 5.0, height: 12.5, tessellation: 16 },
        this.scene
      );
      keepTower.position.set(side * 9.8, 6.25, -(R - 5.5));
      keepTower.material = wallMat;
      this.shadowGenerator.addShadowCaster(keepTower);

      this.addOrnateOnionDome(
        `keepSideDome_${side}`,
        new Vector3(side * 9.8, 13.4, -(R - 5.5)),
        2.5,
        tealDomeMat,
        goldMat
      );

      const banner = MeshBuilder.CreatePlane(
        `royalBanner_${side}`,
        { width: 1.8, height: 4.6, sideOrientation: Mesh.DOUBLESIDE },
        this.scene
      );
      banner.position.set(side * 9.8, 7.8, -(R - 2.8));
      banner.material = side < 0 ? karusBannerMat : elmoradBannerMat;
    }
  }

  private buildMagicAnvilShrine(marbleTex: DynamicTexture): void {
    const marbleMat = new PBRMaterial("anvilDaisMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.18;
    marbleMat.roughness = 0.38;

    const goldMat = new StandardMaterial("anvilGoldMat", this.scene);
    goldMat.diffuseColor = new Color3(0.96, 0.78, 0.25);
    goldMat.emissiveColor = new Color3(0.32, 0.22, 0.05);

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

    const ironMat = new PBRMaterial("anvilIronMat", this.scene);
    ironMat.albedoColor = new Color3(0.24, 0.26, 0.3);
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
      obelisk.material = goldMat;
      this.shadowGenerator.addShadowCaster(obelisk);
    }

    this.scene.onBeforeRenderObservable.add(() => {
      const t = performance.now() * 0.002;
      anvilCrystal.rotation.y += 0.025;
      anvilCrystal.position.y = 3.4 + Math.sin(t) * 0.18;
    });
  }

  private buildWarpGateAndDomedBazaar(
    marbleTex: DynamicTexture,
    _wallTex: DynamicTexture
  ): void {
    const marbleMat = new PBRMaterial("warpMarbleMat", this.scene);
    marbleMat.albedoTexture = marbleTex;
    marbleMat.metallic = 0.16;
    marbleMat.roughness = 0.4;

    const goldMat = new StandardMaterial("bazaarGoldMat", this.scene);
    goldMat.diffuseColor = new Color3(0.96, 0.78, 0.25);
    goldMat.emissiveColor = new Color3(0.3, 0.2, 0.05);

    const tealDomeMat = new StandardMaterial("bazaarTealMat", this.scene);
    tealDomeMat.diffuseColor = new Color3(0.12, 0.58, 0.62);

    // 1. Doğu Warp Gate (x=20, z=-10)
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
    warpArch.material = goldMat;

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

    // 2. Batı Kubbeli Moradon Hanı / Sundries Pavyonu (x=-20, z=-10)
    const stallFloor = MeshBuilder.CreateCylinder(
      "merchantFloor",
      { diameter: 6.6, height: 0.38, tessellation: 12 },
      this.scene
    );
    stallFloor.position.set(-20, 0.19, -10);
    stallFloor.material = marbleMat;

    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      const col = MeshBuilder.CreateCylinder(
        `bazaarCol_${p}`,
        { diameter: 0.42, height: 3.6, tessellation: 10 },
        this.scene
      );
      col.position.set(-20 + Math.cos(a) * 2.6, 2.0, -10 + Math.sin(a) * 2.6);
      col.material = marbleMat;
    }

    this.addOrnateOnionDome(
      "bazaarDome",
      new Vector3(-20, 4.4, -10),
      2.7,
      tealDomeMat,
      goldMat
    );
  }

  private buildOuterTreesAndRocks(innerR: number): void {
    const trunkMat = new StandardMaterial("treeTrunkMat", this.scene);
    trunkMat.diffuseColor = new Color3(0.42, 0.27, 0.15);

    const leafMat = new StandardMaterial("treeLeafMat", this.scene);
    leafMat.diffuseColor = new Color3(0.24, 0.52, 0.22);
    leafMat.specularColor = new Color3(0.05, 0.08, 0.05);

    const rockMat = new StandardMaterial("outerRockMat", this.scene);
    rockMat.diffuseColor = new Color3(0.52, 0.48, 0.42);

    const treeCount = 48;
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.08;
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
