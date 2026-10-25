import {
  ArcRotateCamera,
  Color4,
  Engine,
  Scene,
  UniversalCamera,
  Vector3,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { LAYOUT, LAYOUT_GATES, LAYOUT_LAKE, LAYOUT_ZONES } from "@trwebko/shared";
import { groundHeight } from "./heightFallback";
import { buildWorld } from "./world";
import { initRender } from "../render";
import { WorldMapUi } from "../ui/WorldMapUi";

/** Ağsız harita demosu (`/_viewer/map.html`): serbest kamera + bölge ışınlama düğmeleri. WASD/QE uçuş, Shift hızlı, sağ fare bakış, M harita. */
const canvas = document.getElementById("c") as HTMLCanvasElement;
const info = document.getElementById("info") as HTMLDivElement;
const buttons = document.getElementById("tp") as HTMLDivElement;

const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.45, 0.56, 0.74, 1);

const cam = new UniversalCamera("viewCam", new Vector3(0, 30, -120), scene);
cam.setTarget(new Vector3(0, 8, 0));
cam.minZ = 0.5;
cam.speed = 1.6;
cam.angularSensibility = 2200;
cam.keysUp = [87];
cam.keysDown = [83];
cam.keysLeft = [65];
cam.keysRight = [68];
cam.keysUpward = [69];
cam.keysDownward = [81];
cam.attachControl(canvas, true);

// Oyundaki ile aynı ışık/IBL/HDRI/post-process hattı (render/index.ts). Lighting ArcRotateCamera.target bekler.
Object.defineProperty(cam, "target", { get: () => cam.getTarget() });
const render = initRender(scene, cam as unknown as ArcRotateCamera, { quality: "auto", startHour: 12 });
(window as unknown as Record<string, unknown>).__render = render;

const world = buildWorld(scene, render.shadowGenerator);
new WorldMapUi();

/** Işınlan: (x, z), kamera yüksekliği (zemin üstü), bakış açısı (yaw rad, 0 = +Z kuzey), eğim (pitch rad). */
function teleport(x: number, z: number, h = 22, yaw = 0, pitch = 0.2): void {
  cam.position.set(x, groundHeight(x, z) + h, z);
  cam.rotation.set(pitch, yaw, 0);
}
(window as unknown as Record<string, unknown>).__tp = teleport;
(window as unknown as Record<string, unknown>).__world = world;
(window as unknown as Record<string, unknown>).__scene = scene;

const spots: Array<[string, number, number, number, number, number]> = [
  ["Meydan", 0, -70, 16, 0, 0.18],
  ["Pazar", 70, -20, 14, 0.9, 0.2],
  ["Tapınak", 40, 40, 20, 0.7, 0.2],
  ["Arena", -105, -40, 25, 0, 0.45],
  ...LAYOUT_GATES.map((g): [string, number, number, number, number, number] => {
    const dir = { gate_n: [0, 1], gate_e: [1, 0], gate_s: [0, -1], gate_w: [-1, 0] }[g.id];
    const yaw = Math.atan2(dir[0], dir[1]);
    return [g.name.split(" (")[0], g.x - dir[0] * 55, g.z - dir[1] * 55, 14, yaw, 0.12];
  }),
  ...LAYOUT_ZONES.filter((z) => z.kind !== "CITY").map((z): [string, number, number, number, number, number] => {
    const cx = (z.rect.minX + z.rect.maxX) / 2;
    const cz = (z.rect.minZ + z.rect.maxZ) / 2;
    return [z.name, z.id === "borderlands" ? 420 : cx, z.id === "borderlands" ? 420 : cz, 28, 0.6, 0.3];
  }),
  ["Göl", LAYOUT_LAKE.x, LAYOUT_LAKE.z + 120, 30, Math.PI, 0.3],
  ["Dağlar", 430, 0, 60, Math.PI / 2, 0.15],
  ["Tüm şehir", 0, -330, 150, 0, 0.55],
];
for (const [name, hour] of [["Gündüz", 12], ["Akşam", 17.8], ["Alacakaranlık", 19.5], ["Gece", 23]] as const) {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = () => render.setTimeOfDay(hour);
  buttons.appendChild(b);
}
for (const [name, x, z, h, yaw, pitch] of spots) {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = () => teleport(x, z, h, yaw, pitch);
  buttons.appendChild(b);
}

window.addEventListener("keydown", (e) => e.key === "Shift" && (cam.speed = 6));
window.addEventListener("keyup", (e) => e.key === "Shift" && (cam.speed = 1.6));
let infoAcc = 0;
engine.runRenderLoop(() => {
  scene.render();
  infoAcc += engine.getDeltaTime();
  if (infoAcc > 500) {
    infoAcc = 0;
    const p = cam.position;
    info.textContent = `${engine.getFps().toFixed(0)} fps | aktif mesh ${scene.getActiveMeshes().length} | x ${p.x.toFixed(0)} y ${p.y.toFixed(0)} z ${p.z.toFixed(0)} | örnek ${world.stats.instances} (akış ${world.streamer.instanceCount}) / mesh ${world.stats.meshes} | dünya ±${LAYOUT.WORLD_HALF}`;
  }
});
window.addEventListener("resize", () => engine.resize());
