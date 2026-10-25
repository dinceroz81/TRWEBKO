// Ağsız render demosu: /_viewer/render.html (yalnızca `npm run dev:client` ile çalışır).
import {
  ArcRotateCamera,
  Color3,
  Engine,
  Matrix,
  MeshBuilder,
  PBRMaterial,
  PointLight,
  Scene,
  StandardMaterial,
  Vector3,
} from "@babylonjs/core";
import { initRender } from "./index";
import type { QualitySetting } from "./Quality";

const canvas = document.getElementById("c") as HTMLCanvasElement;
const engine = new Engine(canvas, true, { stencil: true });
const scene = new Scene(engine);
const camera = new ArcRotateCamera("cam", -Math.PI / 2, Math.PI / 3.2, 34, new Vector3(0, 1.5, 0), scene);
camera.attachControl(canvas, true);
camera.maxZ = 400;
camera.lowerRadiusLimit = 6;
camera.upperRadiusLimit = 80;

const params = new URLSearchParams(location.search);
const r = initRender(scene, camera, {
  quality: (params.get("q") as QualitySetting) || "auto",
  startHour: Number(params.get("h") ?? 12),
  ssao: params.get("ssao") !== "0",
});

const mat = (name: string, c: Color3, rough = 0.85, metal = 0): PBRMaterial => {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = c;
  m.roughness = rough;
  m.metallic = metal;
  return m;
};

const ground = MeshBuilder.CreateGround("ground", { width: 120, height: 120 }, scene);
ground.material = mat("groundMat", new Color3(0.62, 0.5, 0.33));
ground.receiveShadows = true;

// PBR yansıma testi: parlak metal / cilalı küreler
const chrome = MeshBuilder.CreateSphere("chrome", { diameter: 3, segments: 32 }, scene);
chrome.position.set(-4, 1.5, 4);
chrome.material = mat("chromeMat", new Color3(0.95, 0.95, 0.95), 0.08, 1);
const gold = MeshBuilder.CreateSphere("gold", { diameter: 3, segments: 32 }, scene);
gold.position.set(4, 1.5, 4);
gold.material = mat("goldMat", new Color3(1.0, 0.76, 0.33), 0.25, 1);
const tower = MeshBuilder.CreateCylinder("tower", { diameter: 5, height: 11, tessellation: 24 }, scene);
tower.position.set(0, 5.5, -6);
tower.material = mat("towerMat", new Color3(0.55, 0.3, 0.7));
tower.receiveShadows = true;
for (const m of [chrome, gold, tower]) r.shadows.addCaster(m);

// Rüzgârlı ağaçlar (thin instance, tek materyal) ve bayrak
const treeSrc = MeshBuilder.CreateCylinder("tree", { diameterTop: 0, diameterBottom: 3, height: 7, tessellation: 8 }, scene);
treeSrc.bakeTransformIntoVertices(Matrix.Translation(0, 3.5, 0));
const treeMat = mat("treeMat", new Color3(0.2, 0.5, 0.18));
treeSrc.material = treeMat;
r.wind.applyTree(treeMat, 7);
const buf = new Float32Array(60 * 16);
for (let i = 0; i < 60; i++) {
  const a = (i / 60) * Math.PI * 2;
  const rad = 24 + (i % 5) * 4;
  const s = 0.8 + (i % 3) * 0.25;
  Matrix.Scaling(s, s, s).multiply(Matrix.Translation(Math.cos(a) * rad, 0, Math.sin(a) * rad)).copyToArray(buf, i * 16);
}
treeSrc.thinInstanceSetBuffer("matrix", buf, 16, true);
r.shadows.addCaster(treeSrc, false);

const pole = MeshBuilder.CreateCylinder("pole", { diameter: 0.2, height: 9 }, scene);
pole.position.set(9, 4.5, -2);
const flag = MeshBuilder.CreatePlane("flag", { width: 4, height: 2.4, sideOrientation: 2, updatable: false }, scene);
flag.bakeTransformIntoVertices(Matrix.Translation(2, 0, 0));
flag.position.set(9.1, 7.8, -2);
const flagMat = new StandardMaterial("flagMat", scene);
flagMat.diffuseColor = new Color3(0.8, 0.1, 0.15);
flagMat.backFaceCulling = false;
flag.material = flagMat;
r.wind.applyFlag(flagMat, 4);
r.shadows.addCaster(flag);
r.shadows.addCaster(pole);

// Meşaleler: 12 adet, en yakın 4-8 tanesi aktif kalır
const flameMat = new StandardMaterial("flameMat", scene);
flameMat.emissiveColor = new Color3(1, 0.6, 0.2);
flameMat.disableLighting = true;
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  const p = new Vector3(Math.cos(a) * 14, 3, Math.sin(a) * 14);
  const post = MeshBuilder.CreateCylinder(`post_${i}`, { diameter: 0.25, height: 3 }, scene);
  post.position.set(p.x, 1.5, p.z);
  const flame = MeshBuilder.CreateSphere(`flame_${i}`, { diameter: 0.5 }, scene);
  flame.position.copyFrom(p).addInPlaceFromFloats(0, 0.3, 0);
  flame.material = flameMat;
  const l = new PointLight(`torchLight_${i}`, p, scene);
  l.diffuse = new Color3(1, 0.72, 0.35);
  l.intensity = 12;
  l.range = 24;
}

// Denetimler
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const info = $("info");
const slider = $<HTMLInputElement>("hour");
slider.value = String(r.lighting.hour);
slider.addEventListener("input", () => {
  r.lighting.stopCycle();
  r.setTimeOfDay(Number(slider.value));
});
$("cycle").addEventListener("click", () => r.startCycle(60));
document.querySelectorAll<HTMLButtonElement>("button[data-q]").forEach((b) =>
  b.addEventListener("click", () => r.setQuality(b.dataset.q as QualitySetting))
);
const ssao = $<HTMLInputElement>("ssao");
ssao.addEventListener("change", () => r.setSSAO(ssao.checked));

engine.runRenderLoop(() => {
  scene.render();
  slider.value = String(r.lighting.hour);
  info.textContent =
    `kalite: ${r.quality.setting}/${r.quality.level} | saat ${r.lighting.hour.toFixed(1)} | ` +
    `${engine.getFps().toFixed(0)} fps | mesh ${scene.getActiveMeshes().length} | draw ${"-"} | ` +
    `ssao ${r.post.ssaoEnabled ? "açık" : "kapalı"}`;
});
window.addEventListener("resize", () => engine.resize());
(window as unknown as { __demo: unknown }).__demo = { r, scene, engine };
