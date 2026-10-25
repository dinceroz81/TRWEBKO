import {
  ArcRotateCamera,
  Color3,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  Color4,
  DirectionalLight,
} from "@babylonjs/core";
import { SKILLS } from "@trwebko/shared";
import { VfxManager } from "../scene/VfxManager";
import type { VfxQuality } from "./VfxBudget";

/** /_viewer/vfx.html demo sayfası: ağsız, her efekt için düğme. */
const canvas = document.getElementById("c") as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.08, 0.09, 0.13, 1);
const cam = new ArcRotateCamera("cam", -Math.PI / 2, 1.1, 16, new Vector3(0, 1.2, 3), scene);
cam.attachControl(canvas, true);
new HemisphericLight("h", new Vector3(0.2, 1, 0.3), scene).intensity = 0.7;
new DirectionalLight("d", new Vector3(-0.4, -1, -0.5), scene).intensity = 0.8;
const ground = MeshBuilder.CreateGround("g", { width: 40, height: 40 }, scene);
const gm = new StandardMaterial("gm", scene);
gm.diffuseColor = new Color3(0.35, 0.3, 0.22);
gm.specularColor = Color3.Black();
ground.material = gm;

function makeEntity(name: string, z: number, color: Color3): TransformNode {
  const root = new TransformNode(name, scene);
  root.position.set(0, 0, z);
  const body = MeshBuilder.CreateCapsule(`${name}_body`, { height: 1.8, radius: 0.4 }, scene);
  body.parent = root;
  body.position.y = 0.9;
  const m = new StandardMaterial(`${name}_m`, scene);
  m.diffuseColor = color;
  body.material = m;
  const makeWeapon = (side: number): Mesh => {
    const w = MeshBuilder.CreateBox(`${name}_w${side}`, { width: 0.08, height: 1.0, depth: 0.08 }, scene);
    w.parent = root;
    w.position.set(0.55 * side, 1.2, 0.2);
    const wm = new StandardMaterial(`${name}_wm${side}`, scene);
    wm.diffuseColor = new Color3(0.7, 0.7, 0.75);
    wm.emissiveColor = new Color3(0.05, 0.05, 0.05);
    w.material = wm;
    return w;
  };
  const wr = makeWeapon(1);
  const wl = makeWeapon(-1);
  vfx.updateWeaponAura(name, [wr, wl], "NONE", 0);
  return root;
}

const vfx = new VfxManager(scene);
const hero = makeEntity("hero", 0, new Color3(0.2, 0.35, 0.8));
hero.rotation.y = 0;
makeEntity("dummy", 8, new Color3(0.7, 0.2, 0.2));

const bar = document.getElementById("bar")!;
function btn(label: string, fn: () => void): void {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = fn;
  bar.appendChild(b);
}
function group(title: string): void {
  const s = document.createElement("span");
  s.textContent = title;
  s.className = "g";
  bar.appendChild(s);
}

group("Skill");
for (const sk of Object.values(SKILLS)) btn(`${sk.key} ${sk.name}`, () => vfx.playSkillEffect(sk.id, "hero", "dummy"));
group("Vuruş");
btn("İsabet", () => vfx.playHit("dummy", false));
btn("Kritik", () => vfx.playHit("dummy", true));
btn("Ölüm", () => vfx.playDeath("dummy"));
btn("Seviye atla", () => vfx.playLevelUp("hero"));
group("Aura");
btn("+7 Zehir", () => vfx.playAura("hero", "POISON", 7));
btn("+8 Ateş", () => vfx.playAura("hero", "FLAME", 8));
btn("+8 Buz", () => vfx.playAura("hero", "GLACIER", 8));
btn("+8 Yıldırım", () => vfx.playAura("hero", "LIGHTNING", 8));
btn("+9 Rebirth", () => vfx.playAura("hero", "REBIRTH", 9));
btn("Aura kapat", () => vfx.playAura("hero", "NONE", 0));
group("Çevre");
btn("Meşale", () => {
  const n = new TransformNode("torch" + Math.random(), scene);
  n.position.set(5, 1, 3);
  vfx.system.ambient.attachTorch(n, new Vector3(0, 0, 0));
});
btn("Çeşme", () => {
  const n = new TransformNode("fountain", scene);
  n.position.set(-5, 0, 3);
  vfx.system.ambient.attachFountain(n);
});
group("Stres / Kalite");
btn("40 efekt aynı anda", () => {
  const ids = [0, 1, 2, 3, 5, 6, 7];
  for (let i = 0; i < 40; i++) {
    window.setTimeout(() => {
      vfx.playSkillEffect(ids[i % ids.length], "hero", "dummy");
      vfx.playHit("dummy", i % 3 === 0);
    }, i * 25);
  }
});
for (const q of ["LOW", "MEDIUM", "HIGH"] as VfxQuality[]) btn(`Kalite ${q}`, () => vfx.setBudget(q));

const info = document.getElementById("info")!;
window.setInterval(() => {
  const b = vfx.system.budget;
  info.textContent = `${Math.round(engine.getFps())} fps | parçacık bütçesi ${b.used}/${b.max} (${b.quality})`;
}, 300);

// Test/otomasyon için
(window as unknown as { vfx: VfxManager; __ready: boolean }).vfx = vfx;
(window as unknown as { __ready: boolean }).__ready = true;
engine.runRenderLoop(() => scene.render());
window.addEventListener("resize", () => engine.resize());
