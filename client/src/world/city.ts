import {
  Color3,
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from "@babylonjs/core";
import {
  WORLD,
  WORLD_BUILDINGS,
  WORLD_GATES,
  WorldBuilding,
  getWorldHeight,
  worldFbm,
  worldRng,
  worldRoadWeight,
} from "@trwebko/shared";

function mat(scene: Scene, name: string, color: Color3, emissive?: Color3, fill = false): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = color;
  m.specularColor = new Color3(0.04, 0.04, 0.04);
  if (emissive) m.emissiveColor = emissive;
  else if (fill) m.emissiveColor = color.scale(0.18); // meşale ışıklarından hariç tutulan taşlara ortam aydınlığı
  return m;
}

function tint(mesh: Mesh, c: Color3): Mesh {
  const count = mesh.getTotalVertices();
  const col = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    col[i * 4] = c.r;
    col[i * 4 + 1] = c.g;
    col[i * 4 + 2] = c.b;
    col[i * 4 + 3] = 1;
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, col);
  return mesh;
}

/** Çatılı (beşik) çatı: taban ±w/2, ±d/2 (+çıkıntı), sırt x ekseni boyunca. */
function createGableRoof(name: string, w: number, d: number, h: number, scene: Scene): Mesh {
  const hw = w / 2 + 0.5;
  const hd = d / 2 + 0.5;
  const P = (x: number, y: number, z: number) => [x, y, z];
  const quads: number[][][] = [
    [P(-hw, 0, -hd), P(-hw, h, 0), P(hw, h, 0), P(hw, 0, -hd)], // arka yamaç
    [P(hw, 0, hd), P(hw, h, 0), P(-hw, h, 0), P(-hw, 0, hd)], // ön yamaç
  ];
  const tris: number[][][] = [
    [P(-hw, 0, hd), P(-hw, h, 0), P(-hw, 0, -hd)], // sol alın
    [P(hw, 0, -hd), P(hw, h, 0), P(hw, 0, hd)], // sağ alın
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  const push = (pts: number[][]) => {
    const base = positions.length / 3;
    for (const p of pts) positions.push(...p);
    for (let i = 1; i < pts.length - 1; i++) indices.push(base, base + i, base + i + 1);
  };
  quads.forEach(push);
  tris.forEach(push);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = new Array((positions.length / 3) * 2).fill(0);
  vd.applyToMesh(mesh);
  return mesh;
}

function buildHouse(scene: Scene, b: WorldBuilding, wall: Mesh[], glow: Mesh[]): void {
  const root = new TransformNode(`bld_${b.id}`, scene);
  root.position.set(b.x, 0, b.z);
  root.rotation.y = b.rotY;
  const base = new Color3(b.tint[0], b.tint[1], b.tint[2]);
  const roofC = new Color3(0.42, 0.2, 0.15).scale(0.8 + 0.4 * worldFbm(b.x, b.z, 1, 3));

  const add = (list: Mesh[], m: Mesh, x: number, y: number, z: number, c: Color3) => {
    m.parent = root;
    m.position.set(x, y, z);
    tint(m, c);
    list.push(m);
  };

  add(wall, MeshBuilder.CreateBox(`${b.id}_body`, { width: b.width, height: b.height, depth: b.depth }, scene), 0, b.height / 2, 0, base);
  add(wall, MeshBuilder.CreateBox(`${b.id}_plinth`, { width: b.width + 0.4, height: 0.5, depth: b.depth + 0.4 }, scene), 0, 0.25, 0, base.scale(0.55));
  const roof = createGableRoof(`${b.id}_roof`, b.width, b.depth, Math.max(2.2, b.width * 0.22), scene);
  add(wall, roof, 0, b.height, 0, roofC);
  // Kapı + pencereler (ön yüz +z)
  add(wall, MeshBuilder.CreateBox(`${b.id}_door`, { width: 1.4, height: 2.3, depth: 0.2 }, scene), 0, 1.15, b.depth / 2 + 0.02, new Color3(0.24, 0.14, 0.08));
  const winCount = Math.max(1, Math.floor(b.width / 4));
  for (let i = 0; i < winCount; i++) {
    const wx = (i - (winCount - 1) / 2) * 3.4 + (winCount === 1 ? 2.6 : 0);
    if (Math.abs(wx) < 1.3) continue;
    add(glow, MeshBuilder.CreateBox(`${b.id}_win${i}`, { width: 0.9, height: 1.1, depth: 0.15 }, scene), wx, b.height * 0.62, b.depth / 2 + 0.03, new Color3(1, 0.78, 0.4));
  }
  // Tapınak ve Demirci'ye ayırt edici öğe
  if (b.kind === "SMITH") {
    add(wall, MeshBuilder.CreateCylinder(`${b.id}_chimney`, { diameter: 1.0, height: 3.5, tessellation: 8 }, scene), b.width * 0.3, b.height + 2.2, -b.depth * 0.2, new Color3(0.35, 0.33, 0.32));
  } else if (b.kind === "TEMPLE") {
    add(wall, MeshBuilder.CreateCylinder(`${b.id}_spire`, { diameterTop: 0.1, diameterBottom: 2.2, height: 5, tessellation: 8 }, scene), 0, b.height + 4.6, 0, new Color3(0.8, 0.72, 0.4));
  }
}

function matrixFrom(pos: Vector3, rotY: number, scale: Vector3): Matrix {
  return Matrix.Compose(scale, Quaternion.RotationAxis(Vector3.Up(), rotY), pos);
}

function setInstances(mesh: Mesh, matrices: Matrix[], colors?: number[]): void {
  const buf = new Float32Array(matrices.length * 16);
  matrices.forEach((m, i) => m.copyToArray(buf, i * 16));
  mesh.thinInstanceSetBuffer("matrix", buf, 16, true);
  if (colors) mesh.thinInstanceSetBuffer("color", new Float32Array(colors), 4, true);
  mesh.thinInstanceRefreshBoundingInfo(true);
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
}

/** Torch listesi: dünya konumu → kök ve alev. Alev emissive malzemesi titreşir. */
export interface CityHandle {
  /** Meşale ışıklarının ezici parlaması istenmeyen büyük taş yüzeyler. */
  litSensitive: Mesh[];
  update: (timeSec: number) => void;
}

export function buildCity(scene: Scene): CityHandle {
  const R = WORLD.CITY_RADIUS;
  const stoneC = new Color3(0.52, 0.48, 0.44);
  const darkStone = new Color3(0.38, 0.35, 0.33);

  // --- Sur halkası (thin instances: 1 çizim) ---
  const wallSeg = MeshBuilder.CreateBox("wallSeg", { width: 1, height: 1, depth: 1 }, scene);
  wallSeg.material = mat(scene, "wallMat", stoneC, undefined, true);
  const merlon = MeshBuilder.CreateBox("merlon", { width: 1, height: 1, depth: 1 }, scene);
  merlon.material = mat(scene, "merlonMat", darkStone, undefined, true);
  const segCount = 72;
  const segLen = (2 * Math.PI * R) / segCount + 0.05;
  const wallM: Matrix[] = [];
  const merlonM: Matrix[] = [];
  const gateClear = Math.atan2(WORLD.GATE_HALF_WIDTH + 2.6, R); // açısal yarı açıklık (kule payı)
  const angDist = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (let i = 0; i < segCount; i++) {
    const a = ((i + 0.5) / segCount) * Math.PI * 2;
    if (WORLD_GATES.some((g) => angDist(a, g.angle) < gateClear)) continue;
    const rotY = -a + Math.PI / 2;
    const pos = new Vector3(Math.cos(a) * R, WORLD.WALL_HEIGHT / 2, Math.sin(a) * R);
    wallM.push(matrixFrom(pos, rotY, new Vector3(segLen, WORLD.WALL_HEIGHT, 2.4)));
    for (const off of [-0.25, 0.25]) {
      const ao = a + (off * segLen) / R;
      merlonM.push(
        matrixFrom(
          new Vector3(Math.cos(ao) * R, WORLD.WALL_HEIGHT + 0.5, Math.sin(ao) * R),
          rotY,
          new Vector3(segLen * 0.32, 1, 2.6)
        )
      );
    }
  }
  // Kapı lentoları
  for (const g of WORLD_GATES) {
    const pos = new Vector3(Math.cos(g.angle) * R, WORLD.WALL_HEIGHT - 0.9, Math.sin(g.angle) * R);
    wallM.push(matrixFrom(pos, -g.angle + Math.PI / 2, new Vector3((WORLD.GATE_HALF_WIDTH + 1) * 2, 2.2, 2.8)));
  }
  setInstances(wallSeg, wallM);
  setInstances(merlon, merlonM);

  // --- Kuleler (silindir + koni çatı): kapı yanları + köşe kuleleri ---
  const tower = MeshBuilder.CreateCylinder("tower", { diameter: 1, height: 1, tessellation: 14 }, scene);
  tower.material = mat(scene, "towerMat", stoneC.scale(1.08), undefined, true);
  const towerRoof = MeshBuilder.CreateCylinder("towerRoof", { diameterTop: 0, diameterBottom: 1, height: 1, tessellation: 14 }, scene);
  towerRoof.material = mat(scene, "towerRoofMat", new Color3(0.4, 0.17, 0.14), undefined, true);
  const towerM: Matrix[] = [];
  const roofM: Matrix[] = [];
  const towerSpots: number[] = [];
  for (const g of WORLD_GATES) {
    const off = Math.atan2(WORLD.GATE_HALF_WIDTH + 2.4, R);
    towerSpots.push(g.angle - off, g.angle + off);
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    if (!WORLD_GATES.some((g) => angDist(a, g.angle) < 0.35)) towerSpots.push(a);
  }
  for (const a of towerSpots) {
    const p = new Vector3(Math.cos(a) * R, 0, Math.sin(a) * R);
    towerM.push(matrixFrom(p.add(new Vector3(0, 5.5, 0)), 0, new Vector3(4.2, 11, 4.2)));
    roofM.push(matrixFrom(p.add(new Vector3(0, 12.6, 0)), 0, new Vector3(5.2, 4.4, 5.2)));
  }
  setInstances(tower, towerM);
  setInstances(towerRoof, roofM);

  // --- Binalar (renkler köşe renginde; ikiye birleştirilir) ---
  const wallParts: Mesh[] = [];
  const glowParts: Mesh[] = [];
  for (const b of WORLD_BUILDINGS) buildHouse(scene, b, wallParts, glowParts);
  const houses = Mesh.MergeMeshes(wallParts, true, true, undefined, false, false);
  if (houses) {
    houses.name = "city_buildings";
    houses.material = mat(scene, "houseMat", new Color3(1, 1, 1), undefined, true);
    houses.material.backFaceCulling = false; // çatı alınları tek yüzlü
    houses.isPickable = false;
    houses.freezeWorldMatrix();
  }
  const windows = Mesh.MergeMeshes(glowParts, true, true, undefined, false, false);
  const winMat = mat(scene, "windowMat", new Color3(1, 0.8, 0.45), new Color3(0.9, 0.62, 0.25));
  if (windows) {
    windows.name = "city_windows";
    windows.material = winMat;
    windows.isPickable = false;
  }
  scene.transformNodes.filter((n) => n.name.startsWith("bld_")).forEach((n) => n.dispose());

  // --- Meşaleler: kapılarda ve sur boyunca (direk + alev, ikiye birleştirilir) ---
  const poles: Mesh[] = [];
  const flames: Mesh[] = [];
  const torchAt = (x: number, z: number, h: number) => {
    const pole = MeshBuilder.CreateCylinder("pole", { diameter: 0.22, height: h, tessellation: 6 }, scene);
    pole.position.set(x, h / 2, z);
    tint(pole, new Color3(0.2, 0.13, 0.08));
    poles.push(pole);
    const fl = MeshBuilder.CreateSphere("flame", { diameterX: 0.55, diameterY: 0.95, diameterZ: 0.55, segments: 6 }, scene);
    fl.position.set(x, h + 0.35, z);
    tint(fl, new Color3(1, 0.7, 0.25));
    flames.push(fl);
  };
  for (const g of WORLD_GATES) {
    const tx = -Math.sin(g.angle);
    const tz = Math.cos(g.angle);
    for (const side of [-1, 1]) {
      const d = WORLD.GATE_HALF_WIDTH - 0.8;
      torchAt(Math.cos(g.angle) * (R - 3.2) + tx * d * side, Math.sin(g.angle) * (R - 3.2) + tz * d * side, 3.4);
    }
  }
  for (let k = 0; k < 24; k++) {
    const a = ((k + 0.25) / 24) * Math.PI * 2;
    if (WORLD_GATES.some((g) => angDist(a, g.angle) < 0.3)) continue;
    torchAt(Math.cos(a) * (R - 2.2), Math.sin(a) * (R - 2.2), 2.4);
  }
  // Meydan merkezine yakın dört meşale
  for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) torchAt(x * 1.6, z * 1.6, 2.4);
  const poleMesh = Mesh.MergeMeshes(poles, true, true, undefined, false, false);
  if (poleMesh) {
    poleMesh.name = "torch_poles";
    poleMesh.material = mat(scene, "poleMat", new Color3(1, 1, 1));
    poleMesh.isPickable = false;
  }
  const flameMesh = Mesh.MergeMeshes(flames, true, true, undefined, false, false);
  const flameMat = mat(scene, "cityFlameMat", new Color3(1, 0.6, 0.2), new Color3(1, 0.5, 0.12));
  if (flameMesh) {
    flameMesh.name = "torch_flames";
    flameMesh.material = flameMat;
    flameMesh.isPickable = false;
  }

  // --- Ağaçlar ve kayalar (thin instances) ---
  const rng = worldRng(WORLD.SEED + 9);
  const trunk = MeshBuilder.CreateCylinder("treeTrunk", { diameterTop: 0.25, diameterBottom: 0.45, height: 2.2, tessellation: 6 }, scene);
  trunk.material = mat(scene, "trunkMat", new Color3(0.32, 0.2, 0.12));
  trunk.position.y = 1.1;
  trunk.bakeCurrentTransformIntoVertices();
  const cones: Mesh[] = [];
  [[3.4, 3.2, 1.6], [2.7, 2.8, 3.4], [1.8, 2.4, 5.0]].forEach(([dia, h, y], i) => {
    const c = MeshBuilder.CreateCylinder(`cone${i}`, { diameterTop: 0, diameterBottom: dia, height: h, tessellation: 7 }, scene);
    c.position.y = y;
    tint(c, new Color3(1, 1, 1));
    cones.push(c);
  });
  const crown = Mesh.MergeMeshes(cones, true, true, undefined, false, false)!;
  crown.name = "treeCrown";
  const crownMat = mat(scene, "crownMat", new Color3(1, 1, 1));
  crown.material = crownMat;

  const rockMesh = MeshBuilder.CreateIcoSphere("rock", { radius: 1, subdivisions: 1, flat: true }, scene);
  {
    const pos = rockMesh.getVerticesData(VertexBuffer.PositionKind)!;
    for (let i = 0; i < pos.length; i += 3) {
      const k = 0.75 + 0.5 * worldFbm(pos[i] * 1.7 + 5, pos[i + 2] * 1.7 + pos[i + 1], 2, 55);
      pos[i] *= k;
      pos[i + 1] *= k * 0.8;
      pos[i + 2] *= k;
    }
    rockMesh.setVerticesData(VertexBuffer.PositionKind, pos);
    const nrm: number[] = [];
    VertexData.ComputeNormals(pos, rockMesh.getIndices()!, nrm);
    rockMesh.setVerticesData(VertexBuffer.NormalKind, nrm);
  }
  rockMesh.material = mat(scene, "rockMat", new Color3(0.55, 0.53, 0.52));

  const trunkM: Matrix[] = [];
  const crownM: Matrix[] = [];
  const crownCol: number[] = [];
  const rockM: Matrix[] = [];
  const rockCol: number[] = [];
  const nearAnvil = (x: number, z: number) => Math.hypot(x, z + 16) < 3;
  for (let tries = 0; tries < 6000 && trunkM.length < 520; tries++) {
    const a = rng() * Math.PI * 2;
    const r = WORLD.CITY_RADIUS + 5 + rng() * (WORLD.PLAYABLE_RADIUS + 20 - WORLD.CITY_RADIUS - 5);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = getWorldHeight(x, z);
    if (worldRoadWeight(x, z, 4.5) > 0.05 || h > 22) continue;
    if (worldFbm(x * 0.045, z * 0.045, 3, 77) < 0.46) continue; // koruluk kümeleri
    const s = 0.8 + rng() * 1.1;
    const p = new Vector3(x, h - 0.1, z);
    const rot = rng() * Math.PI * 2;
    trunkM.push(matrixFrom(p, rot, new Vector3(s, s, s)));
    crownM.push(matrixFrom(p, rot, new Vector3(s, s * (0.9 + rng() * 0.3), s)));
    const g = 0.7 + rng() * 0.5;
    crownCol.push(0.2 * g, 0.42 * g, 0.2 * g, 1);
  }
  for (let tries = 0; tries < 3000 && rockM.length < 170; tries++) {
    const a = rng() * Math.PI * 2;
    const r = 8 + rng() * (WORLD.PLAYABLE_RADIUS + 18 - 8);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    // Şehir içinde yalnızca sur dışına kaya konur; içeride sadece meydan dışı serpiştirme yok
    if (r < WORLD.CITY_RADIUS + 4 || worldRoadWeight(x, z, 4.5) > 0.05 || nearAnvil(x, z)) continue;
    const h = getWorldHeight(x, z);
    const s = 0.5 + rng() * 1.6 + h * 0.03;
    rockM.push(matrixFrom(new Vector3(x, h + s * 0.2, z), rng() * 6.28, new Vector3(s * (0.8 + rng() * 0.6), s, s * (0.8 + rng() * 0.6))));
    const g = 0.75 + rng() * 0.4;
    rockCol.push(0.55 * g, 0.53 * g, 0.52 * g, 1);
  }
  setInstances(trunk, trunkM);
  setInstances(crown, crownM, crownCol);
  setInstances(rockMesh, rockM, rockCol);

  return {
    litSensitive: [wallSeg, merlon, tower, towerRoof, ...(houses ? [houses] : [])],
    update: (t: number) => {
      const f = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3 + 1);
      flameMat.emissiveColor.set(1 * f, 0.5 * f, 0.12 * f);
    },
  };
}
