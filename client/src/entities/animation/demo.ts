import "@babylonjs/loaders/glTF";
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  SceneLoader,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { CharacterClass, GlowType, Nation, PlayerPublicState } from "@trwebko/shared";
import { AnimatedEntityController } from "../AnimatedEntityController";
import { GRIP } from "./WeaponSocket";

/** `/_viewer/anim.html` ağsız demo: gerçek AnimatedEntityController hattını düğmelerle sürer. */

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("c");
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.45, 0.56, 0.74, 1);

const cam = new ArcRotateCamera("cam", -Math.PI / 2, Math.PI / 3.2, 11, new Vector3(0, 1.2, 0), scene);
cam.attachControl(canvas, true);
cam.lowerRadiusLimit = 2;
cam.upperRadiusLimit = 120;
new HemisphericLight("h", new Vector3(0.2, 1, 0.3), scene).intensity = 0.8;
const sun = new DirectionalLight("sun", new Vector3(-0.5, -1, -0.6), scene);
sun.intensity = 1.5;
sun.position = new Vector3(20, 30, 20);
const shadow = new ShadowGenerator(1024, sun);
shadow.useBlurExponentialShadowMap = true;

const ground = MeshBuilder.CreateGround("g", { width: 200, height: 200 }, scene);
const gm = new StandardMaterial("gm", scene);
gm.diffuseColor = new Color3(0.55, 0.46, 0.32);
gm.specularColor = Color3.Black();
ground.material = gm;
ground.receiveShadows = true;

interface Actor {
  root: TransformNode;
  ctrl: AnimatedEntityController;
  state: PlayerPublicState;
  orbit: number;
  radius: number;
}

let hero: Actor | null = null;
const crowd: Actor[] = [];
let speed = 0;
let seq = 0;

function makeState(sel: string, nation: Nation): PlayerPublicState {
  const monster = sel.startsWith("m:");
  const glowSel = ($<HTMLSelectElement>("glow").value || "NONE|0").split("|");
  const id = `${monster ? sel.slice(2) : "pc"}_${seq++}`;
  return {
    id,
    name: monster ? sel.slice(2) : `Test${seq}`,
    nation: monster ? Nation.MONSTER : nation,
    charClass: monster ? CharacterClass.WARRIOR : (Number(sel) as CharacterClass),
    position: { x: 0, y: 0, z: 0 },
    rotationY: 0,
    hp: 100,
    maxHp: 100,
    mp: 100,
    maxMp: 100,
    monsterType: monster ? sel.slice(2) : undefined,
    weaponGlow: glowSel[0] as GlowType,
    weaponGrade: Number(glowSel[1]),
    level: 10,
  };
}

function spawn(state: PlayerPublicState, x: number, z: number, orbit = 0, radius = 0): Actor {
  const root = new TransformNode(`root_${state.id}`, scene);
  root.position.set(x, 0, z);
  const fallback = new TransformNode(`fb_${state.id}`, scene);
  fallback.parent = root;
  const ctrl = new AnimatedEntityController(scene, shadow, root, fallback, state);
  ctrl.setWeaponGlow(state.weaponGlow, state.weaponGrade);
  return { root, ctrl, state, orbit, radius };
}

function reloadHero(): void {
  if (hero) {
    hero.ctrl.dispose();
    hero.root.dispose();
  }
  const nation = Number($<HTMLSelectElement>("nation").value) as Nation;
  hero = spawn(makeState($<HTMLSelectElement>("cls").value, nation), 0, 0, 0, 4);
}

$("reload").onclick = reloadHero;
$<HTMLSelectElement>("cls").onchange = reloadHero;
$<HTMLSelectElement>("nation").onchange = reloadHero;
$<HTMLSelectElement>("glow").onchange = reloadHero;
document.querySelectorAll<HTMLButtonElement>("button[data-spd]").forEach((b) => {
  b.onclick = () => (speed = Number(b.dataset.spd));
});
$<HTMLInputElement>("ms").oninput = () => ($("msv").textContent = $<HTMLInputElement>("ms").value);
document.querySelectorAll<HTMLButtonElement>("button[data-skill]").forEach((b) => {
  b.onclick = () => hero?.ctrl.onAction(Number(b.dataset.skill), Number($<HTMLInputElement>("ms").value));
});
$("hit").onclick = () => hero?.ctrl.onHit(false);
$("die").onclick = () => hero?.ctrl.setDead(true);
$("resp").onclick = () => hero?.ctrl.setDead(false);
$("clear").onclick = () => {
  for (const a of crowd) {
    a.ctrl.dispose();
    a.root.dispose();
  }
  crowd.length = 0;
};
$("crowd").onclick = () => {
  const kinds = ["m:wolf", "m:skeleton", "m:goblin", "m:orc", "m:zombie", "101", "102", "103"];
  for (let i = 0; i < 60; i++) {
    const k = kinds[i % kinds.length];
    const st = makeState(k, i % 2 ? Nation.KARUS : Nation.EL_MORAD);
    const ang = (i / 60) * Math.PI * 2;
    const r = 12 + (i % 6) * 9;
    crowd.push(spawn(st, Math.cos(ang) * r, Math.sin(ang) * r, ang, r));
  }
};

// ?glb=wpn_sword.glb → yalnızca o AI modelini göster (silah ofset ayarı için)
const glbParam = new URLSearchParams(location.search).get("glb");
if (glbParam) {
  void SceneLoader.ImportMeshAsync("", "/models/ai/", glbParam, scene).then((r) => {
    r.meshes[0].position.set(0, 1.2, 0);
  });
} else {
  reloadHero();
}

let t = 0;
engine.runRenderLoop(() => {
  const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
  t += dt;
  if (hero) {
    // Hero daire üzerinde `speed` m/s ile gezer; hız cephede konum farkından ölçülür
    hero.orbit += (speed / hero.radius) * dt;
    const x = Math.cos(hero.orbit) * hero.radius;
    const z = Math.sin(hero.orbit) * hero.radius;
    if (speed > 0) hero.root.rotation.y = -hero.orbit;
    hero.root.position.set(speed > 0 ? x : hero.root.position.x, 0, speed > 0 ? z : hero.root.position.z);
    hero.ctrl.update(dt, hero.state.dead === true);
    cam.target.set(hero.root.position.x, 1.2, hero.root.position.z);
    $("state").textContent = `durum: ${hero.ctrl.animState}\nhız: ${speed.toFixed(1)} m/s\nvarlık: ${1 + crowd.length}\nfps: ${engine.getFps().toFixed(0)}`;
  }
  for (const a of crowd) {
    a.orbit += (2.2 / a.radius) * dt;
    a.root.position.set(Math.cos(a.orbit) * a.radius, 0, Math.sin(a.orbit) * a.radius);
    a.root.rotation.y = -a.orbit;
    a.ctrl.update(dt, false);
  }
  scene.render();
});
window.addEventListener("resize", () => engine.resize());
(window as unknown as { __anim: unknown }).__anim = { get hero() { return hero; }, GRIP, scene, cam, setSpeed: (s: number) => (speed = s) };
