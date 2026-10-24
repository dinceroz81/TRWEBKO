import {
  AssetContainer,
  Color3,
  DynamicTexture,
  GlowLayer,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  PointLight,
  Scene,
  SceneLoader,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import {
  WORLD,
  WORLD_BUILDINGS,
  WORLD_GATES,
  WORLD_SPAWNS,
  WorldBuilding,
  getWorldHeight,
  worldFbm,
  worldRng,
  worldRoadWeight,
} from "@trwebko/shared";
import { buildSky } from "../world/sky";
import { buildTerrain } from "../world/terrain";

interface AiManifestEntry {
  file: string;
  kind: string;
  faces?: number;
  mb?: number;
}

const PROP_CONTAINER_CACHE = new Map<string, Promise<AssetContainer | null>>();

/**
 * Birleştirilmiş Moradon Şehri & Av Alanı (M1 + M2 + docs/ART_DIRECTION.md):
 * - `buildTerrain(scene)` (240m×240m paylaşımlı `getWorldHeight(x, z)` arazi + `tex_grass.png` + `tex_dirt.png` sıcak toprak meydan)
 * - `buildSky(scene)` (`tex_sky_mountains.png` parlak mavi-beyaz bulutlu gökyüzü ve dağ panoraması)
 * - 1:1 ölçekli `tex_path.png` ve `tex_ground_stone.png` taş kaldırım yollar
 * - Mor/Mavi/Turkuaz soğan kubbeli sur kuleleri, Kuzey Büyük Merdiven & Saray, Magic Anvil tapınağı, Doğu Warp Gate, Batı Pazar Yeri
 * - `WORLD_BUILDINGS` halkası + `/models/ai/manifest.json` (`bld_*`, `prop_*`, `nat_*`) canlı GLB yükleyici
 * - `/models/props/*.glb` (CC0 Quaternius/Kenney ağaç, kaya, çadır, kamp ateşi, sandık, fıçı, dikilitaş) yerleşimi
 */
export class MoradonWorld {
  private readonly loadedAiSwapKeys = new Set<string>();
  private readonly buildingPlaceholders = new Map<string, TransformNode>();
  private readonly bannerPlaceholders: TransformNode[] = [];
  private readonly lanternPlaceholders: TransformNode[] = [];

  constructor(
    private readonly scene: Scene,
    private readonly shadowGenerator: ShadowGenerator,
    private readonly glowLayer: GlowLayer
  ) {}

  public build(): void {
    const R = WORLD.CITY_RADIUS; // 48m sur yarıçapı (packages/shared/src/world.ts ile birebir uyumlu)

    // 1. Gökyüzü Kubbesi ve Yükseklik Haritalı Arazi (client/src/world/sky.ts & terrain.ts)
    buildSky(this.scene);
    buildTerrain(this.scene);

    // 2. Kale Taşı ve Mermer Dokuları
    const wallTex = this.createCastleWallTexture();
    const marbleTex = this.createMarbleTexture();

    // 3. Şehir İçi 1:1 Taş Kaldırım Yollar (`tex_path.png` & `tex_ground_stone.png`) ve Sancaklar
    this.buildCobblestoneRoadsAndPlaza(R, marbleTex);

    // 4. Şehri 360° Çevreleyen Kayalık ve Karlı Dağ Silueti Halkası (ART_DIRECTION.md)
    this.buildMountainSilhouetteRing();

    // 5. Kale Surları, 4 Kemerli Kapı (`WORLD_GATES`) ve Soğan Kubbeli 8 Burç Kulesi
    this.buildCastleWallsAndOrnateTowers(R, wallTex, marbleTex);

    // 6. Kuzey Büyük Moradon Merdivenleri ve Kubbeli İç Kale Sarayı
    this.buildNorthPalaceAndStairs(R, wallTex, marbleTex);

    // 7. Şehir İçi 8 Bina (`WORLD_BUILDINGS` - Han, Demirci, Tapınak, Pazar, Kışla, Depo, Lonca, Ev)
    this.buildCityBuildingsRing(wallTex, marbleTex);

    // 8. Magic Anvil & Demirci Heppa Tapınağı (`WORLD_SPAWNS.ANVIL`: x=0, z=-16)
    this.buildMagicAnvilShrine(marbleTex);

    // 9. Doğu Warp Gate & Batı Kubbeli Sundries / Pazar Pavyonu
    this.buildWarpGateAndDomedBazaar(marbleTex, wallTex);

    // 10. CC0 3D Doğa & Prop Modelleri (`/models/props/*.glb`) — Ağaçlar, Kayalar, Kamp Alanları, Fıçılar
    void this.populateCc0PropsAndNature();

    // 11. Yerel AI 3D Fabrika Modelleri (`/models/ai/manifest.json`: `bld_*`, `prop_*`, `nat_*`) — Canlı Yükleme
    void this.syncAiFactoryModels();
    window.setInterval(() => {
      void this.syncAiFactoryModels();
    }, 25000);
  }

  private static loadContainer(
    scene: Scene,
    folder: string,
    file: string
  ): Promise<AssetContainer | null> {
    const key = `${folder}${file}`;
    const cached = PROP_CONTAINER_CACHE.get(key);
    if (cached) return cached;

    const p = (async (): Promise<AssetContainer | null> => {
      try {
        const res = await fetch(key, { method: "HEAD" });
        if (!res.ok) return null;
        const ct = res.headers.get("content-type") ?? "";
        if (ct.includes("text/html")) return null;
        return await SceneLoader.LoadAssetContainerAsync(folder, file, scene);
      } catch {
        return null;
      }
    })();

    PROP_CONTAINER_CACHE.set(key, p);
    return p;
  }

  private instantiateNormalizedProp(
    container: AssetContainer,
    name: string,
    pos: Vector3,
    rotY: number,
    targetHeight: number,
    castShadow = false
  ): TransformNode | null {
    const inst = container.instantiateModelsToScene((src) => `${name}_${src}`, false);
    if (inst.rootNodes.length === 0) return null;

    const wrap = new TransformNode(name, this.scene);
    const modelNode = new TransformNode(`${name}_inner`, this.scene);
    modelNode.parent = wrap;

    for (const rn of inst.rootNodes) {
      rn.parent = modelNode;
    }

    const meshes = modelNode.getChildMeshes(false);
    if (meshes.length === 0) {
      wrap.dispose();
      return null;
    }

    modelNode.computeWorldMatrix(true);
    let min = new Vector3(Infinity, Infinity, Infinity);
    let max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const m of meshes) {
      m.isPickable = false;
      m.receiveShadows = true;
      if (castShadow && m instanceof Mesh && m.getTotalVertices() > 0) {
        this.shadowGenerator.addShadowCaster(m);
      }
      m.computeWorldMatrix(true);
      const bi = m.getBoundingInfo().boundingBox;
      min = Vector3.Minimize(min, bi.minimumWorld);
      max = Vector3.Maximize(max, bi.maximumWorld);
    }

    const rawH = Math.max(0.05, max.y - min.y);
    const scale = targetHeight / rawH;
    modelNode.scaling.setAll(scale);
    const cx = (min.x + max.x) * 0.5;
    const cz = (min.z + max.z) * 0.5;
    modelNode.position.set(-cx * scale, -min.y * scale, -cz * scale);

    wrap.position.copyFrom(pos);
    wrap.rotation.y = rotY;
    return wrap;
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

  /** Kırlangıç kuyruklu altın işlemeli Moradon sancak dokusu */
  private createHeraldicBannerTexture(name: string, mainHex: string, emblemHex: string): DynamicTexture {
    const dt = new DynamicTexture(name, { width: 128, height: 256 }, this.scene, true);
    dt.hasAlpha = true;
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 128, 256);

    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(120, 0);
    ctx.lineTo(120, 248);
    ctx.lineTo(64, 198);
    ctx.lineTo(8, 248);
    ctx.closePath();
    ctx.fillStyle = mainHex;
    ctx.fill();

    ctx.lineWidth = 6;
    ctx.strokeStyle = "#e5b94e";
    ctx.stroke();

    // Orta arma madalyonu
    ctx.beginPath();
    ctx.arc(64, 96, 30, 0, Math.PI * 2);
    ctx.fillStyle = emblemHex;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#fff1b8";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(64, 54);
    ctx.lineTo(78, 96);
    ctx.lineTo(64, 138);
    ctx.lineTo(50, 96);
    ctx.closePath();
    ctx.fillStyle = "#ffe07d";
    ctx.fill();

    dt.update();
    return dt;
  }

  private buildCobblestoneRoadsAndPlaza(R: number, _marbleTex: DynamicTexture): void {
    const roadLen = R * 1.94;
    const nsWidth = 6.2;
    const ewHeight = 6.2;
    const tileMeters = 3.8; // Her 3.8 metrede 1 tam taş doku tekrarı (1:1 kare oran, gerilme yok)

    // Kuzey-Güney Yolu (uScale=genişlik, vScale=uzunluk)
    const nsTex = new Texture("/assets/tex_path.png", this.scene);
    nsTex.wrapU = Texture.WRAP_ADDRESSMODE;
    nsTex.wrapV = Texture.WRAP_ADDRESSMODE;
    nsTex.uScale = nsWidth / tileMeters;
    nsTex.vScale = roadLen / tileMeters;

    const nsMat = new PBRMaterial("nsCobbleRoadMat", this.scene);
    nsMat.albedoTexture = nsTex;
    nsMat.albedoColor = new Color3(0.95, 0.89, 0.78);
    nsMat.metallic = 0.04;
    nsMat.roughness = 0.85;

    const nsRoad = MeshBuilder.CreateGround(
      "nsCobbleRoad",
      { width: nsWidth, height: roadLen },
      this.scene
    );
    nsRoad.position.set(0, 0.018, 0);
    nsRoad.isPickable = false;
    nsRoad.receiveShadows = true;
    nsRoad.material = nsMat;

    // Doğu-Batı Yolu (uScale=uzunluk, vScale=genişlik)
    const ewTex = new Texture("/assets/tex_path.png", this.scene);
    ewTex.wrapU = Texture.WRAP_ADDRESSMODE;
    ewTex.wrapV = Texture.WRAP_ADDRESSMODE;
    ewTex.uScale = roadLen / tileMeters;
    ewTex.vScale = ewHeight / tileMeters;

    const ewMat = new PBRMaterial("ewCobbleRoadMat", this.scene);
    ewMat.albedoTexture = ewTex;
    ewMat.albedoColor = new Color3(0.95, 0.89, 0.78);
    ewMat.metallic = 0.04;
    ewMat.roughness = 0.85;

    const ewRoad = MeshBuilder.CreateGround(
      "ewCobbleRoad",
      { width: roadLen, height: ewHeight },
      this.scene
    );
    ewRoad.position.set(0, 0.016, 0);
    ewRoad.isPickable = false;
    ewRoad.receiveShadows = true;
    ewRoad.material = ewMat;

    // Merkez Meydan Taş Göbeği (`tex_ground_stone.png`, 1:1 oranlı)
    const centerPlaza = MeshBuilder.CreateDisc(
      "centerStonePlaza",
      { radius: 11.2, tessellation: 64 },
      this.scene
    );
    centerPlaza.rotation.x = Math.PI / 2;
    centerPlaza.position.y = 0.021;
    centerPlaza.isPickable = false;
    centerPlaza.receiveShadows = true;

    const centerTex = new Texture("/assets/tex_ground_stone.png", this.scene);
    centerTex.wrapU = Texture.WRAP_ADDRESSMODE;
    centerTex.wrapV = Texture.WRAP_ADDRESSMODE;
    centerTex.uScale = 5.5;
    centerTex.vScale = 5.5;
    const centerMat = new PBRMaterial("centerStoneMat", this.scene);
    centerMat.albedoTexture = centerTex;
    centerMat.albedoColor = new Color3(0.96, 0.9, 0.8);
    centerMat.metallic = 0.05;
    centerMat.roughness = 0.82;
    centerPlaza.material = centerMat;

    // Altın İşlemeli Meydan Çemberi
    const goldMat = new StandardMaterial("goldTrimMat", this.scene);
    goldMat.diffuseColor = new Color3(0.95, 0.76, 0.24);
    goldMat.emissiveColor = new Color3(0.28, 0.19, 0.04);

    const innerRing = MeshBuilder.CreateTorus(
      "innerRing",
      { diameter: 22.4, thickness: 0.26, tessellation: 64 },
      this.scene
    );
    innerRing.position.y = 0.028;
    innerRing.isPickable = false;
    innerRing.material = goldMat;

    // Meydan Çevresinde 4 Süslü Sancak Direği (prop_banner.glb geldiğinde otomatik değişir)
    const bannerPalettes = [
      ["#5e248c", "#d9a62e"],
      ["#166e78", "#f0c954"],
      ["#8f1d1d", "#f0c954"],
      ["#1d468f", "#f0c954"],
    ];
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const fx = Math.cos(ang) * 12.2;
      const fz = Math.sin(ang) * 12.2;

      const holder = new TransformNode(`plazaBanner_${i}`, this.scene);
      holder.position.set(fx, 0, fz);
      holder.rotation.y = -ang + Math.PI / 2;

      const pole = MeshBuilder.CreateCylinder(
        `flagPole_${i}`,
        { diameterTop: 0.12, diameterBottom: 0.22, height: 6.5, tessellation: 10 },
        this.scene
      );
      pole.parent = holder;
      pole.position.y = 3.25;
      pole.material = goldMat;
      pole.isPickable = false;

      const crossBar = MeshBuilder.CreateCylinder(
        `flagCross_${i}`,
        { diameter: 0.1, height: 1.6, tessellation: 8 },
        this.scene
      );
      crossBar.parent = holder;
      crossBar.rotation.z = Math.PI / 2;
      crossBar.position.set(0, 5.8, 0.22);
      crossBar.material = goldMat;
      crossBar.isPickable = false;

      const finial = MeshBuilder.CreateSphere(`flagFinial_${i}`, { diameter: 0.34 }, this.scene);
      finial.parent = holder;
      finial.position.y = 6.6;
      finial.material = goldMat;
      finial.isPickable = false;

      const bTex = this.createHeraldicBannerTexture(
        `bannerTex_${i}`,
        bannerPalettes[i][0],
        bannerPalettes[i][1]
      );
      const flagMat = new StandardMaterial(`plazaFlagMat_${i}`, this.scene);
      flagMat.diffuseTexture = bTex;
      flagMat.emissiveColor = new Color3(0.18, 0.14, 0.1);
      flagMat.useAlphaFromDiffuseTexture = true;
      flagMat.backFaceCulling = false;

      const pennant = MeshBuilder.CreatePlane(
        `plazaPennant_${i}`,
        { width: 1.4, height: 2.8, sideOrientation: Mesh.DOUBLESIDE },
        this.scene
      );
      pennant.parent = holder;
      pennant.position.set(0, 4.35, 0.24);
      pennant.material = flagMat;
      pennant.isPickable = false;

      this.bannerPlaceholders.push(holder);
    }
  }

  /** Şehri 360 derece çevreleyen uzak kayalık ve karlı dağ silueti (ART_DIRECTION.md) */
  private buildMountainSilhouetteRing(): void {
    const rockMat = new StandardMaterial("mountainRockMat", this.scene);
    rockMat.diffuseColor = new Color3(0.42, 0.39, 0.46);
    rockMat.specularColor = new Color3(0.04, 0.04, 0.05);

    const snowMat = new StandardMaterial("mountainSnowMat", this.scene);
    snowMat.diffuseColor = new Color3(0.94, 0.96, 1.0);
    snowMat.emissiveColor = new Color3(0.22, 0.24, 0.3);

    const peakCount = 28;
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2;
      const dist = 165 + (i % 3) * 18;
      const mx = Math.cos(ang) * dist;
      const mz = Math.sin(ang) * dist;
      const h = 42 + ((i * 13) % 28);
      const w = 44 + ((i * 7) % 18);

      const peak = MeshBuilder.CreateCylinder(
        `mountainPeak_${i}`,
        { diameterTop: 2.2, diameterBottom: w, height: h, tessellation: 7 },
        this.scene
      );
      peak.position.set(mx, h * 0.45, mz);
      peak.rotation.y = i * 0.7;
      peak.material = rockMat;
      peak.isPickable = false;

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
    goldMat: StandardMaterial,
    parentNode?: TransformNode
  ): void {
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
    if (parentNode) bulb.parent = parentNode;
    bulb.material = roofMat;
    bulb.isPickable = false;
    this.shadowGenerator.addShadowCaster(bulb);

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
    if (parentNode) spire.parent = parentNode;
    spire.material = roofMat;
    spire.isPickable = false;

    const finial = MeshBuilder.CreateSphere(
      `${name}_finial`,
      { diameter: domeRadius * 0.35, segments: 8 },
      this.scene
    );
    finial.position.set(parentPos.x, parentPos.y + domeRadius * 1.9, parentPos.z);
    if (parentNode) finial.parent = parentNode;
    finial.material = goldMat;
    finial.isPickable = false;
  }

  /** Ferforje sokak feneri direği (prop_lantern.glb hazır olduğunda otomatik değişir) */
  private createIronLanternPost(
    name: string,
    pos: Vector3,
    rotY: number,
    ironMat: PBRMaterial,
    flameMat: StandardMaterial
  ): TransformNode {
    const root = new TransformNode(name, this.scene);
    root.position.copyFrom(pos);
    root.rotation.y = rotY;

    const base = MeshBuilder.CreateCylinder(
      `${name}_base`,
      { diameterTop: 0.28, diameterBottom: 0.48, height: 0.8, tessellation: 8 },
      this.scene
    );
    base.parent = root;
    base.position.y = 0.4;
    base.material = ironMat;
    base.isPickable = false;

    const post = MeshBuilder.CreateCylinder(
      `${name}_post`,
      { diameterTop: 0.12, diameterBottom: 0.2, height: 3.4, tessellation: 8 },
      this.scene
    );
    post.parent = root;
    post.position.y = 2.1;
    post.material = ironMat;
    post.isPickable = false;

    const arm = MeshBuilder.CreateBox(
      `${name}_arm`,
      { width: 0.1, height: 0.12, depth: 0.85 },
      this.scene
    );
    arm.parent = root;
    arm.position.set(0, 3.65, 0.35);
    arm.material = ironMat;
    arm.isPickable = false;

    const cage = MeshBuilder.CreateCylinder(
      `${name}_lamp`,
      { diameterTop: 0.46, diameterBottom: 0.3, height: 0.55, tessellation: 6 },
      this.scene
    );
    cage.parent = root;
    cage.position.set(0, 3.3, 0.68);
    cage.material = flameMat;
    cage.isPickable = false;

    const cap = MeshBuilder.CreateCylinder(
      `${name}_cap`,
      { diameterTop: 0.04, diameterBottom: 0.56, height: 0.25, tessellation: 6 },
      this.scene
    );
    cap.parent = root;
    cap.position.set(0, 3.62, 0.68);
    cap.material = ironMat;
    cap.isPickable = false;

    return root;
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

    const ironMat = new PBRMaterial("lanternIronMat", this.scene);
    ironMat.albedoColor = new Color3(0.2, 0.22, 0.25);
    ironMat.metallic = 0.78;
    ironMat.roughness = 0.35;

    const goldMat = new StandardMaterial("towerGoldMat", this.scene);
    goldMat.diffuseColor = new Color3(0.96, 0.78, 0.25);
    goldMat.emissiveColor = new Color3(0.3, 0.22, 0.05);

    const purpleRoofMat = new StandardMaterial("purpleRoofMat", this.scene);
    purpleRoofMat.diffuseColor = new Color3(0.45, 0.2, 0.68);

    const tealRoofMat = new StandardMaterial("tealRoofMat", this.scene);
    tealRoofMat.diffuseColor = new Color3(0.12, 0.58, 0.62);

    const blueRoofMat = new StandardMaterial("blueRoofMat", this.scene);
    blueRoofMat.diffuseColor = new Color3(0.16, 0.38, 0.76);

    const roofMats = [purpleRoofMat, tealRoofMat, blueRoofMat];

    const flameMat = new StandardMaterial("flameMat", this.scene);
    flameMat.emissiveColor = new Color3(1.0, 0.64, 0.2);
    flameMat.diffuseColor = new Color3(1.0, 0.78, 0.35);

    const segCount = 24;
    const angDist = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const gateClear = Math.atan2(WORLD.GATE_HALF_WIDTH + 1.8, R);

    for (let i = 0; i < segCount; i++) {
      const midA = ((i + 0.5) / segCount) * Math.PI * 2;
      if (WORLD_GATES.some((g) => angDist(midA, g.angle) < gateClear)) continue;

      const mx = Math.cos(midA) * R;
      const mz = Math.sin(midA) * R;
      const segLen = (2 * Math.PI * R) / segCount + 0.3;

      const wall = MeshBuilder.CreateBox(
        `castleWall_${i}`,
        { width: segLen, height: WORLD.WALL_HEIGHT, depth: 2.2 },
        this.scene
      );
      wall.position.set(mx, WORLD.WALL_HEIGHT / 2, mz);
      wall.rotation.y = -midA + Math.PI / 2;
      wall.material = wallMat;
      wall.receiveShadows = true;
      wall.isPickable = false;
      this.shadowGenerator.addShadowCaster(wall);
    }

    // 4 Ana Kapı (`WORLD_GATES` - Doğu, Kuzey, Batı, Güney)
    for (let gi = 0; gi < WORLD_GATES.length; gi++) {
      const g = WORLD_GATES[gi];
      const gx = Math.cos(g.angle) * R;
      const gz = Math.sin(g.angle) * R;
      const gateRoot = new TransformNode(`gate_${g.id}`, this.scene);
      gateRoot.position.set(gx, 0, gz);
      gateRoot.rotation.y = -g.angle + Math.PI / 2;

      const span = WORLD.GATE_HALF_WIDTH * 2 + 2.4;
      const lintel = MeshBuilder.CreateBox(
        `gateLintel_${g.id}`,
        { width: span, height: 2.4, depth: 2.8 },
        this.scene
      );
      lintel.parent = gateRoot;
      lintel.position.y = WORLD.WALL_HEIGHT + 0.4;
      lintel.material = marbleMat;
      lintel.isPickable = false;
      this.shadowGenerator.addShadowCaster(lintel);

      for (const side of [-1, 1]) {
        const pier = MeshBuilder.CreateBox(
          `gatePier_${g.id}_${side}`,
          { width: 2.6, height: WORLD.WALL_HEIGHT + 1.6, depth: 3.0 },
          this.scene
        );
        pier.parent = gateRoot;
        pier.position.set(side * (WORLD.GATE_HALF_WIDTH + 1.2), (WORLD.WALL_HEIGHT + 1.6) / 2, 0);
        pier.material = wallMat;
        pier.isPickable = false;
        this.shadowGenerator.addShadowCaster(pier);

        this.addOrnateOnionDome(
          `gateDome_${g.id}_${side}`,
          new Vector3(side * (WORLD.GATE_HALF_WIDTH + 1.2), WORLD.WALL_HEIGHT + 2.4, 0),
          1.6,
          roofMats[(gi + (side > 0 ? 1 : 0)) % roofMats.length],
          goldMat,
          gateRoot
        );
      }
      this.buildingPlaceholders.set(`gate_${g.id}`, gateRoot);
    }

    // 8 Soğan Kubbeli Burç Kulesi + İç Avlu Ferforje Sokak Fenerleri
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      const tx = Math.cos(a) * R;
      const tz = Math.sin(a) * R;

      const towerRoot = new TransformNode(`watchTowerNode_${k}`, this.scene);
      towerRoot.position.set(tx, 0, tz);
      towerRoot.rotation.y = -a + Math.PI / 2;

      const tower = MeshBuilder.CreateCylinder(
        `watchTower_${k}`,
        { diameterTop: 3.8, diameterBottom: 4.4, height: 9.6, tessellation: 16 },
        this.scene
      );
      tower.parent = towerRoot;
      tower.position.y = 4.8;
      tower.material = wallMat;
      tower.receiveShadows = true;
      tower.isPickable = false;
      this.shadowGenerator.addShadowCaster(tower);

      const rMat = roofMats[k % roofMats.length];
      this.addOrnateOnionDome(`towerDome_${k}`, new Vector3(0, 10.4, 0), 2.25, rMat, goldMat, towerRoot);
      this.buildingPlaceholders.set(`tower_${k}`, towerRoot);

      // Sur içi ferforje fener direği
      const lx = Math.cos(a) * (R - 3.6);
      const lz = Math.sin(a) * (R - 3.6);
      const lanternNode = this.createIronLanternPost(
        `streetLantern_${k}`,
        new Vector3(lx, 0, lz),
        Math.atan2(-lx, -lz),
        ironMat,
        flameMat
      );
      this.lanternPlaceholders.push(lanternNode);

      if (k % 2 === 0) {
        const torchLight = new PointLight(
          `torchLight_${k}`,
          new Vector3(lx, 3.6, lz),
          this.scene
        );
        torchLight.diffuse = new Color3(1.0, 0.72, 0.35);
        torchLight.intensity = 12;
        torchLight.range = 24;
      }
    }
  }

  /** `WORLD_BUILDINGS` halkasındaki 8 Moradon binası (Han, Demirci, Tapınak, Pazar, Kışla, Depo, Lonca, Ev) */
  private buildCityBuildingsRing(wallTex: DynamicTexture, marbleTex: DynamicTexture): void {
    const plasterMat = new PBRMaterial("bldPlasterMat", this.scene);
    plasterMat.albedoTexture = marbleTex;
    plasterMat.metallic = 0.04;
    plasterMat.roughness = 0.75;

    const stoneMat = new PBRMaterial("bldStoneMat", this.scene);
    stoneMat.albedoTexture = wallTex;
    stoneMat.metallic = 0.06;
    stoneMat.roughness = 0.85;

    const goldMat = new StandardMaterial("bldGoldMat", this.scene);
    goldMat.diffuseColor = new Color3(0.96, 0.78, 0.25);
    goldMat.emissiveColor = new Color3(0.28, 0.19, 0.04);

    const winMat = new StandardMaterial("bldWinMat", this.scene);
    winMat.diffuseColor = new Color3(1.0, 0.82, 0.42);
    winMat.emissiveColor = new Color3(0.92, 0.65, 0.25);

    const doorMat = new StandardMaterial("bldDoorMat", this.scene);
    doorMat.diffuseColor = new Color3(0.28, 0.16, 0.09);

    const roofColors = [
      new Color3(0.45, 0.2, 0.68), // Mor
      new Color3(0.12, 0.58, 0.62), // Turkuaz
      new Color3(0.16, 0.38, 0.76), // Mavi
    ];

    WORLD_BUILDINGS.forEach((b: WorldBuilding, idx: number) => {
      const root = new TransformNode(`cityBld_${b.id}`, this.scene);
      root.position.set(b.x, 0, b.z);
      root.rotation.y = b.rotY;

      const plinth = MeshBuilder.CreateBox(
        `${b.id}_plinth`,
        { width: b.width + 0.6, height: 0.55, depth: b.depth + 0.6 },
        this.scene
      );
      plinth.parent = root;
      plinth.position.y = 0.275;
      plinth.material = stoneMat;
      plinth.isPickable = false;
      plinth.receiveShadows = true;

      const body = MeshBuilder.CreateBox(
        `${b.id}_body`,
        { width: b.width, height: b.height, depth: b.depth },
        this.scene
      );
      body.parent = root;
      body.position.y = b.height / 2 + 0.4;
      body.material = plasterMat;
      body.isPickable = false;
      body.receiveShadows = true;
      this.shadowGenerator.addShadowCaster(body);

      const roofMat = new StandardMaterial(`${b.id}_roofMat`, this.scene);
      roofMat.diffuseColor = roofColors[idx % roofColors.length];

      // Kademeli Doğu/Moradon Çatısı + Soğan Kubbe
      const eaves = MeshBuilder.CreateCylinder(
        `${b.id}_eaves`,
        {
          diameterTop: Math.max(b.width, b.depth) * 0.65,
          diameterBottom: Math.max(b.width, b.depth) * 1.28,
          height: 2.1,
          tessellation: 4,
        },
        this.scene
      );
      eaves.parent = root;
      eaves.rotation.y = Math.PI / 4;
      eaves.position.y = b.height + 1.35;
      eaves.material = roofMat;
      eaves.isPickable = false;
      this.shadowGenerator.addShadowCaster(eaves);

      this.addOrnateOnionDome(
        `${b.id}_dome`,
        new Vector3(0, b.height + 2.8, 0),
        Math.min(b.width, b.depth) * 0.28,
        roofMat,
        goldMat,
        root
      );

      // Ön Kapı ve Sıcak Işıklı Pencereler (+Z şehir merkezine bakar)
      const door = MeshBuilder.CreateBox(
        `${b.id}_door`,
        { width: 1.5, height: 2.4, depth: 0.22 },
        this.scene
      );
      door.parent = root;
      door.position.set(0, 1.6, b.depth / 2 + 0.05);
      door.material = doorMat;
      door.isPickable = false;

      for (const side of [-1, 1]) {
        const win = MeshBuilder.CreateBox(
          `${b.id}_win_${side}`,
          { width: 1.0, height: 1.2, depth: 0.18 },
          this.scene
        );
        win.parent = root;
        win.position.set(side * (b.width * 0.28), b.height * 0.68 + 0.4, b.depth / 2 + 0.05);
        win.material = winMat;
        win.isPickable = false;
      }

      this.buildingPlaceholders.set(b.id, root);
    });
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

    // 8 Basamaklı Geniş Moradon Merdiveni (Güney-İç Kale Saray Girişi)
    const steps = 8;
    for (let s = 0; s < steps; s++) {
      const step = MeshBuilder.CreateBox(
        `moradonStep_${s}`,
        { width: 15 - s * 0.3, height: 0.45, depth: 1.2 },
        this.scene
      );
      step.position.set(0, 0.225 + s * 0.42, -(R - 18) - s * 1.1);
      step.material = marbleMat;
      step.receiveShadows = true;
      step.isPickable = false;
    }

    const terrace = MeshBuilder.CreateBox(
      "keepTerrace",
      { width: 17, height: 4.2, depth: 5.8 },
      this.scene
    );
    terrace.position.set(0, 2.1, -(R - 6.5));
    terrace.material = marbleMat;
    terrace.receiveShadows = true;
    terrace.isPickable = false;
    this.shadowGenerator.addShadowCaster(terrace);

    this.addOrnateOnionDome(
      "palaceMainDome",
      new Vector3(0, 6.2, -(R - 6.5)),
      3.2,
      purpleDomeMat,
      goldMat
    );

    const karusTex = this.createHeraldicBannerTexture("karusRoyalTex", "#8f1d1d", "#f0c954");
    const karusBannerMat = new StandardMaterial("karusBannerMat", this.scene);
    karusBannerMat.diffuseTexture = karusTex;
    karusBannerMat.useAlphaFromDiffuseTexture = true;
    karusBannerMat.emissiveColor = new Color3(0.22, 0.08, 0.06);
    karusBannerMat.backFaceCulling = false;

    const elmoradTex = this.createHeraldicBannerTexture("elmoradRoyalTex", "#1d468f", "#f0c954");
    const elmoradBannerMat = new StandardMaterial("elmoradBannerMat", this.scene);
    elmoradBannerMat.diffuseTexture = elmoradTex;
    elmoradBannerMat.useAlphaFromDiffuseTexture = true;
    elmoradBannerMat.emissiveColor = new Color3(0.06, 0.12, 0.25);
    elmoradBannerMat.backFaceCulling = false;

    for (const side of [-1, 1]) {
      const keepTower = MeshBuilder.CreateCylinder(
        `keepTower_${side}`,
        { diameterTop: 4.2, diameterBottom: 4.8, height: 12.0, tessellation: 16 },
        this.scene
      );
      keepTower.position.set(side * 9.2, 6.0, -(R - 6.5));
      keepTower.material = wallMat;
      keepTower.isPickable = false;
      this.shadowGenerator.addShadowCaster(keepTower);

      this.addOrnateOnionDome(
        `keepSideDome_${side}`,
        new Vector3(side * 9.2, 12.8, -(R - 6.5)),
        2.4,
        tealDomeMat,
        goldMat
      );

      const banner = MeshBuilder.CreatePlane(
        `royalBanner_${side}`,
        { width: 1.8, height: 4.2, sideOrientation: Mesh.DOUBLESIDE },
        this.scene
      );
      banner.position.set(side * 9.2, 7.4, -(R - 3.9));
      banner.material = side < 0 ? karusBannerMat : elmoradBannerMat;
      banner.isPickable = false;
    }
  }

  private buildMagicAnvilShrine(marbleTex: DynamicTexture): void {
    const ax = WORLD_SPAWNS.ANVIL.x;
    const az = WORLD_SPAWNS.ANVIL.z;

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
      dais.position.set(ax, 0.16 + tier * 0.32, az);
      dais.material = marbleMat;
      dais.receiveShadows = true;
      dais.isPickable = false;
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
    anvilBase.position.set(ax, 1.65, az);
    anvilBase.material = ironMat;
    anvilBase.isPickable = false;
    this.shadowGenerator.addShadowCaster(anvilBase);

    const anvilHorn = MeshBuilder.CreateCylinder(
      "anvilHorn",
      { diameterTop: 0.2, diameterBottom: 1.1, height: 1.4, tessellation: 12 },
      this.scene
    );
    anvilHorn.rotation.z = Math.PI / 2;
    anvilHorn.position.set(ax + 1.4, 2.05, az);
    anvilHorn.material = ironMat;
    anvilHorn.isPickable = false;

    const anvilCrystal = MeshBuilder.CreatePolyhedron(
      "anvilCrystal",
      { type: 1, size: 0.78 },
      this.scene
    );
    anvilCrystal.position.set(ax, 3.4, az);
    anvilCrystal.isPickable = false;
    const crystalMat = new StandardMaterial("crystalMat", this.scene);
    crystalMat.emissiveColor = new Color3(0.25, 0.82, 1.0);
    crystalMat.diffuseColor = new Color3(0.6, 0.95, 1.0);
    anvilCrystal.material = crystalMat;

    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const ox = ax + Math.cos(ang) * 3.1;
      const oz = az + Math.sin(ang) * 3.1;
      const obelisk = MeshBuilder.CreateCylinder(
        `anvilObelisk_${c}`,
        { diameterTop: 0.28, diameterBottom: 0.52, height: 3.4, tessellation: 6 },
        this.scene
      );
      obelisk.position.set(ox, 2.0, oz);
      obelisk.material = goldMat;
      obelisk.isPickable = false;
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

    // 1. Doğu Warp Gate (x=18, z=-10)
    const warpPad = MeshBuilder.CreateCylinder(
      "warpPad",
      { diameter: 5.4, height: 0.4, tessellation: 24 },
      this.scene
    );
    warpPad.position.set(18, 0.2, -10);
    warpPad.material = marbleMat;
    warpPad.isPickable = false;

    const warpArch = MeshBuilder.CreateTorus(
      "warpArch",
      { diameter: 4.2, thickness: 0.38, tessellation: 36 },
      this.scene
    );
    warpArch.position.set(18, 2.4, -10);
    warpArch.rotation.x = Math.PI / 2;
    warpArch.rotation.z = Math.PI / 6;
    warpArch.material = goldMat;
    warpArch.isPickable = false;

    const portalDisc = MeshBuilder.CreateDisc(
      "warpPortalDisc",
      { radius: 1.85, tessellation: 32, sideOrientation: Mesh.DOUBLESIDE },
      this.scene
    );
    portalDisc.position.set(18, 2.4, -10);
    portalDisc.rotation.y = Math.PI / 6;
    portalDisc.isPickable = false;
    const portalMat = new StandardMaterial("portalMat", this.scene);
    portalMat.emissiveColor = new Color3(0.18, 0.68, 1.0);
    portalMat.alpha = 0.58;
    portalDisc.material = portalMat;

    // 2. Batı Kubbeli Moradon Hanı / Sundries Pavyonu (x=-18, z=-10)
    const stallFloor = MeshBuilder.CreateCylinder(
      "merchantFloor",
      { diameter: 6.6, height: 0.38, tessellation: 12 },
      this.scene
    );
    stallFloor.position.set(-18, 0.19, -10);
    stallFloor.material = marbleMat;
    stallFloor.isPickable = false;

    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      const col = MeshBuilder.CreateCylinder(
        `bazaarCol_${p}`,
        { diameter: 0.42, height: 3.6, tessellation: 10 },
        this.scene
      );
      col.position.set(-18 + Math.cos(a) * 2.6, 2.0, -10 + Math.sin(a) * 2.6);
      col.material = marbleMat;
      col.isPickable = false;
    }

    this.addOrnateOnionDome(
      "bazaarDome",
      new Vector3(-18, 4.4, -10),
      2.7,
      tealDomeMat,
      goldMat
    );
  }

  /**
   * CC0 3D Doğa & Prop Modelleri (`/models/props/*.glb`) yükleyici:
   * Dış av alanına (Moradon Çayırları & Kurt Tepeleri) gerçek 3D ağaçlar, kayalar, çalılar,
   * avcı kampları (çadır, kamp ateşi, sandık) ve şehir içine fıçı/kasa/sütun yerleştirir.
   */
  private async populateCc0PropsAndNature(): Promise<void> {
    const [
      treeOak,
      treePine,
      treePineTall,
      treeAutumn,
      rockLarge,
      rockTall,
      bushLarge,
      tent,
      campfire,
      barrels,
      crate,
      chest,
      column,
      obelisk,
    ] = await Promise.all([
      MoradonWorld.loadContainer(this.scene, "/models/props/", "tree_oak.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "tree_pine.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "tree_pine_tall.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "tree_autumn.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "rock_large.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "rock_tall.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "bush_large.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "tent.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "campfire.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "barrels.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "crate.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "chest.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "column.glb"),
      MoradonWorld.loadContainer(this.scene, "/models/props/", "obelisk.glb"),
    ]);

    const treeContainers = [treeOak, treePine, treePineTall, treeAutumn].filter(
      (c): c is AssetContainer => c !== null
    );
    const rockContainers = [rockLarge, rockTall].filter((c): c is AssetContainer => c !== null);

    const rng = worldRng(WORLD.SEED + 19);

    // 1. Dış Çayırlar ve Kurt Tepeleri Ağaç Korulukları (110 adet 3D GLB Ağaç)
    if (treeContainers.length > 0) {
      let placedTrees = 0;
      for (let tries = 0; tries < 1800 && placedTrees < 110; tries++) {
        const a = rng() * Math.PI * 2;
        const r = WORLD.CITY_RADIUS + 6 + rng() * (WORLD.PLAYABLE_RADIUS + 14 - WORLD.CITY_RADIUS - 6);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const h = getWorldHeight(x, z);
        if (worldRoadWeight(x, z, 5.2) > 0.06 || h > 22) continue;
        if (worldFbm(x * 0.045, z * 0.045, 3, 77) < 0.42) continue;

        const c = treeContainers[placedTrees % treeContainers.length];
        const targetH = 4.6 + rng() * 2.8;
        this.instantiateNormalizedProp(
          c,
          `cc0_tree_${placedTrees}`,
          new Vector3(x, h - 0.08, z),
          rng() * Math.PI * 2,
          targetH,
          placedTrees < 24
        );
        placedTrees++;
      }
    }

    // 2. Dış Arazi Kayalar ve Çalılar (55 Kaya + 35 Çalı)
    if (rockContainers.length > 0) {
      let placedRocks = 0;
      for (let tries = 0; tries < 900 && placedRocks < 55; tries++) {
        const a = rng() * Math.PI * 2;
        const r = WORLD.CITY_RADIUS + 4 + rng() * (WORLD.PLAYABLE_RADIUS + 16 - WORLD.CITY_RADIUS - 4);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (worldRoadWeight(x, z, 4.8) > 0.06) continue;
        const h = getWorldHeight(x, z);
        const c = rockContainers[placedRocks % rockContainers.length];
        this.instantiateNormalizedProp(
          c,
          `cc0_rock_${placedRocks}`,
          new Vector3(x, h - 0.1, z),
          rng() * Math.PI * 2,
          1.2 + rng() * 1.8
        );
        placedRocks++;
      }
    }

    if (bushLarge) {
      for (let i = 0; i < 35; i++) {
        const a = rng() * Math.PI * 2;
        const r = WORLD.CITY_RADIUS + 3 + rng() * 42;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (worldRoadWeight(x, z, 4.5) > 0.08) continue;
        const h = getWorldHeight(x, z);
        this.instantiateNormalizedProp(
          bushLarge,
          `cc0_bush_${i}`,
          new Vector3(x, h - 0.05, z),
          rng() * Math.PI * 2,
          0.9 + rng() * 0.6
        );
      }
    }

    // 3. Av Alanı Kampları (4 Kapı Çıkışı Yakınında Çadır + Kamp Ateşi + Sandık + Fıçı)
    const campSpots = [
      { x: 58, z: 12, rot: -Math.PI / 2 },
      { x: -12, z: 58, rot: Math.PI },
      { x: -58, z: -12, rot: Math.PI / 2 },
      { x: 12, z: -58, rot: 0 },
    ];
    campSpots.forEach((sp, idx) => {
      const h = getWorldHeight(sp.x, sp.z);
      if (tent) {
        this.instantiateNormalizedProp(
          tent,
          `camp_tent_${idx}`,
          new Vector3(sp.x, h, sp.z),
          sp.rot,
          2.5,
          true
        );
      }
      if (campfire) {
        const fx = sp.x + Math.sin(sp.rot) * 3.2;
        const fz = sp.z + Math.cos(sp.rot) * 3.2;
        this.instantiateNormalizedProp(
          campfire,
          `camp_fire_${idx}`,
          new Vector3(fx, getWorldHeight(fx, fz), fz),
          0,
          0.55
        );
      }
      if (chest) {
        const cx = sp.x + Math.cos(sp.rot) * 2.2;
        const cz = sp.z - Math.sin(sp.rot) * 2.2;
        this.instantiateNormalizedProp(
          chest,
          `camp_chest_${idx}`,
          new Vector3(cx, getWorldHeight(cx, cz), cz),
          sp.rot,
          0.85
        );
      }
    });

    // 4. Şehir İçi Pazar, Demirci ve Meydan Süslemeleri (Fıçı, Kasa, Hazine Sandığı, Sütun, Dikilitaş)
    if (barrels) {
      this.instantiateNormalizedProp(barrels, "city_barrels_1", new Vector3(-14.5, 0, -8.5), 0.4, 1.15);
      this.instantiateNormalizedProp(barrels, "city_barrels_2", new Vector3(11.5, 0, 26.5), 1.2, 1.15);
    }
    if (crate) {
      this.instantiateNormalizedProp(crate, "city_crate_1", new Vector3(-15.5, 0, -11.5), 0.2, 0.95);
      this.instantiateNormalizedProp(crate, "city_crate_2", new Vector3(-22.0, 0, -8.0), 0.8, 0.95);
    }
    if (chest) {
      this.instantiateNormalizedProp(chest, "city_chest_bazaar", new Vector3(-18, 0.38, -7.8), 0, 0.9);
    }
    if (column) {
      for (const [cx, cz] of [
        [-8, -22],
        [8, -22],
        [-8, 22],
        [8, 22],
      ]) {
        this.instantiateNormalizedProp(
          column,
          `city_col_${cx}_${cz}`,
          new Vector3(cx, 0, cz),
          0,
          4.2,
          true
        );
      }
    }
    if (obelisk) {
      this.instantiateNormalizedProp(obelisk, "city_obelisk_e", new Vector3(22, 0, -10), 0, 4.4, true);
    }
  }

  /**
   * Yerel ComfyUI + TRELLIS.2 3D Varlık Fabrikası (`/models/ai/manifest.json`) modellerini
   * (`bld_*`, `prop_*`, `nat_*`) kontrol eder ve üretildikçe sahnedeki prosedürel yer tutucularla değiştirir.
   */
  private async syncAiFactoryModels(): Promise<void> {
    let manifest: Record<string, AiManifestEntry> = {};
    try {
      const res = await fetch(`/models/ai/manifest.json?t=${Date.now()}`);
      if (res.ok) {
        const ct = res.headers.get("content-type") ?? "";
        if (!ct.includes("text/html")) {
          manifest = (await res.json()) as Record<string, AiManifestEntry>;
        }
      }
    } catch {
      // manifest.json henüz oluşmamışsa sessizce geç
    }

    const hasModel = (id: string): boolean => Boolean(manifest[id]);

    // 1. Şehir Binaları (`WORLD_BUILDINGS`) -> `bld_inn`, `bld_blacksmith`, `bld_temple`, `bld_house`, `bld_tower`
    const bldMapping: Array<{ bldId: string; aiId: string; height: number }> = [
      { bldId: "inn", aiId: "bld_inn", height: 7.5 },
      { bldId: "smith", aiId: "bld_blacksmith", height: 6.8 },
      { bldId: "temple", aiId: "bld_temple", height: 9.2 },
      { bldId: "market", aiId: "bld_house", height: 6.4 },
      { bldId: "barracks", aiId: "bld_tower", height: 9.5 },
      { bldId: "warehouse", aiId: "bld_house", height: 6.6 },
      { bldId: "guild", aiId: "bld_inn", height: 7.8 },
      { bldId: "house", aiId: "bld_house", height: 6.2 },
    ];

    for (const item of bldMapping) {
      const swapKey = `bld:${item.bldId}`;
      if (this.loadedAiSwapKeys.has(swapKey) || !hasModel(item.aiId)) continue;
      const placeholder = this.buildingPlaceholders.get(item.bldId);
      if (!placeholder) continue;

      const container = await MoradonWorld.loadContainer(this.scene, "/models/ai/", `${item.aiId}.glb`);
      if (!container) continue;

      this.loadedAiSwapKeys.add(swapKey);
      this.instantiateNormalizedProp(
        container,
        `ai_bld_${item.bldId}`,
        placeholder.position.clone(),
        placeholder.rotation.y,
        item.height,
        true
      );
      placeholder.setEnabled(false);
    }

    // 2. Burç Kuleleri (`bld_tower`)
    if (!this.loadedAiSwapKeys.has("towers") && hasModel("bld_tower")) {
      const container = await MoradonWorld.loadContainer(this.scene, "/models/ai/", "bld_tower.glb");
      if (container) {
        this.loadedAiSwapKeys.add("towers");
        for (let k = 0; k < 8; k++) {
          const ph = this.buildingPlaceholders.get(`tower_${k}`);
          if (!ph) continue;
          this.instantiateNormalizedProp(
            container,
            `ai_tower_${k}`,
            ph.position.clone(),
            ph.rotation.y,
            13.5,
            true
          );
          ph.setEnabled(false);
        }
      }
    }

    // 3. Meydan Sancakları (`prop_banner`)
    if (!this.loadedAiSwapKeys.has("banners") && hasModel("prop_banner")) {
      const container = await MoradonWorld.loadContainer(this.scene, "/models/ai/", "prop_banner.glb");
      if (container) {
        this.loadedAiSwapKeys.add("banners");
        this.bannerPlaceholders.forEach((ph, idx) => {
          this.instantiateNormalizedProp(
            container,
            `ai_banner_${idx}`,
            ph.position.clone(),
            ph.rotation.y,
            6.6,
            true
          );
          ph.setEnabled(false);
        });
      }
    }

    // 4. Sokak Fenerleri (`prop_lantern`)
    if (!this.loadedAiSwapKeys.has("lanterns") && hasModel("prop_lantern")) {
      const container = await MoradonWorld.loadContainer(this.scene, "/models/ai/", "prop_lantern.glb");
      if (container) {
        this.loadedAiSwapKeys.add("lanterns");
        this.lanternPlaceholders.forEach((ph, idx) => {
          this.instantiateNormalizedProp(
            container,
            `ai_lantern_${idx}`,
            ph.position.clone(),
            ph.rotation.y,
            4.2,
            false
          );
          ph.setEnabled(false);
        });
      }
    }

    // 5. Pazar Tezgahı, Çeşme ve Kuyu (`prop_stall`, `prop_fountain`, `prop_well`)
    if (!this.loadedAiSwapKeys.has("prop_fountain") && hasModel("prop_fountain")) {
      const container = await MoradonWorld.loadContainer(this.scene, "/models/ai/", "prop_fountain.glb");
      if (container) {
        this.loadedAiSwapKeys.add("prop_fountain");
        this.instantiateNormalizedProp(container, "ai_fountain", new Vector3(0, 0, 14), 0, 4.2, true);
      }
    }
    if (!this.loadedAiSwapKeys.has("prop_well") && hasModel("prop_well")) {
      const container = await MoradonWorld.loadContainer(this.scene, "/models/ai/", "prop_well.glb");
      if (container) {
        this.loadedAiSwapKeys.add("prop_well");
        this.instantiateNormalizedProp(container, "ai_well", new Vector3(14, 0, 12), 0.5, 3.2, true);
      }
    }
    if (!this.loadedAiSwapKeys.has("prop_stall") && hasModel("prop_stall")) {
      const container = await MoradonWorld.loadContainer(this.scene, "/models/ai/", "prop_stall.glb");
      if (container) {
        this.loadedAiSwapKeys.add("prop_stall");
        this.instantiateNormalizedProp(container, "ai_stall_1", new Vector3(-14, 0, -16), 0.4, 3.4, true);
        this.instantiateNormalizedProp(container, "ai_stall_2", new Vector3(-22, 0, -15), -0.3, 3.4, true);
      }
    }
  }
}
