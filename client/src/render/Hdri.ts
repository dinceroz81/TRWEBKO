import {
  Color3,
  Effect,
  HDRCubeTexture,
  type Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  Vector3,
} from "@babylonjs/core";
import type { TimeOfDayState } from "./Lighting";

/** Poly Haven CC0 HDRI'ları (docs/ASSET_LICENSES_PBR.md). */
const HDRI = {
  day: "/assets/hdri/golden_gate_hills.hdr",
  sunset: "/assets/hdri/belfast_sunset.hdr",
  dusk: "/assets/hdri/aarfontein_dusk.hdr",
} as const;
type Slot = keyof typeof HDRI;
const SLOTS: Slot[] = ["day", "sunset", "dusk"];
const SIZE = 512;

const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

Effect.ShadersStore["hdriSkyVertexShader"] = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(){
  vDir = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

Effect.ShadersStore["hdriSkyFragmentShader"] = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform samplerCube skyDay;
uniform samplerCube skySunset;
uniform samplerCube skyDusk;
uniform vec3 weights;
uniform vec3 fogColor;
uniform vec3 tint;
uniform float exposure;
void main(){
  vec3 d = normalize(vDir);
  vec3 c = textureCube(skyDay, d).rgb * weights.x
         + textureCube(skySunset, d).rgb * weights.y
         + textureCube(skyDusk, d).rgb * weights.z;
  c *= tint * exposure;
  // ufukta doğru sise karış: dağ/arazi silueti ile gökyüzü arasında dikiş kalmasın
  float fogMix = 1.0 - smoothstep(-0.02, 0.24, d.y);
  c = mix(c, fogColor, fogMix * 0.88);
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * HDRI gökyüzü + IBL: gündüz golden_gate_hills, sabah/akşam belfast_sunset, alacakaranlık/gece aarfontein_dusk.
 * Gündüz HDRI'ı önce yüklenir; diğerleri tembel (boşta) yüklenir ve yüklenene kadar ağırlıkları gündüze katılır.
 * Dosya okunamazsa `active` false kalır ve çağıran prosedürel yedeğe düşer.
 */
export class HdriSky {
  public active = false;
  private readonly tex: Partial<Record<Slot, HDRCubeTexture>> = {};
  private mesh: Mesh | null = null;
  private mat: ShaderMaterial | null = null;
  private envSlot: Slot | null = null;
  private readonly w = new Vector3(1, 0, 0);
  private readonly tint = new Color3(1, 1, 1);
  private last: TimeOfDayState | null = null;

  constructor(
    private readonly scene: Scene,
    private readonly setEnvironment: (t: HDRCubeTexture) => void,
    private readonly onActive: () => void
  ) {
    this.load("day", () => {
      this.createSky();
      this.active = true;
      this.onActive();
      // diğer HDRI'lar boşta
      const rest = () => {
        this.load("sunset");
        this.load("dusk");
      };
      if (typeof requestIdleCallback === "function") requestIdleCallback(rest, { timeout: 4000 });
      else setTimeout(rest, 1500);
    });
  }

  private load(slot: Slot, onLoad?: () => void): void {
    try {
      const t = new HDRCubeTexture(HDRI[slot], this.scene, SIZE, false, true, false, true, () => {
        this.tex[slot] = t;
        if (this.last) this.onTimeChange(this.last);
        onLoad?.();
      });
    } catch {
      /* yedek: prosedürel ortam sürer */
    }
  }

  private createSky(): void {
    const mat = new ShaderMaterial("hdriSkyMat", this.scene, "hdriSky", {
      attributes: ["position"],
      uniforms: ["worldViewProjection", "weights", "fogColor", "tint", "exposure"],
      samplers: ["skyDay", "skySunset", "skyDusk"],
    });
    mat.backFaceCulling = false;
    mat.fogEnabled = false;
    this.mat = mat;
    const box = MeshBuilder.CreateBox("hdriSky", { size: 1800 }, this.scene);
    box.material = mat;
    box.infiniteDistance = true;
    box.isPickable = false;
    box.renderingGroupId = 0;
    box.alwaysSelectAsActiveMesh = true;
    this.mesh = box;
    // dünya kubbesi (eski gökyüzü) artık gerekmiyor
    this.scene.getMeshByName("worldSkyDome")?.setEnabled(false);
    this.scene.onNewMeshAddedObservable.add((m) => {
      if (m.name === "worldSkyDome") m.setEnabled(false);
    });
  }

  onTimeChange(s: TimeOfDayState): void {
    this.last = s;
    const day = this.tex.day;
    if (!day || !this.mat) return;
    const h = s.hour;
    const dayUp = smooth(5.8, 7.8, h) * (1 - smooth(16.0, 17.4, h));
    // sabah (5-7.8) ve akşam (16-19.6) sıcak gökyüzü
    const warm = (1 - smooth(5.8, 7.8, h)) * smooth(4.2, 5.8, h) + smooth(16.0, 17.4, h) * (1 - smooth(18.6, 19.8, h));
    let wDay = dayUp;
    let wSun = Math.min(warm, 1 - wDay);
    let wDusk = Math.max(0, 1 - wDay - wSun);
    const sun = this.tex.sunset;
    const dusk = this.tex.dusk;
    if (!sun) { wDay += wSun; wSun = 0; }
    if (!dusk) { wDay += wDusk; wDusk = 0; }
    this.w.set(wDay, wSun, wDusk);
    this.mat.setVector3("weights", this.w);
    this.mat.setTexture("skyDay", day);
    this.mat.setTexture("skySunset", sun ?? day);
    this.mat.setTexture("skyDusk", dusk ?? day);
    this.mat.setColor3("fogColor", s.fogColor);
    // gece HDRI'ı koyulaştır ve maviye çek
    const n = s.night;
    this.tint.set(1 - 0.78 * n, 1 - 0.74 * n, 1 - 0.52 * n);
    this.mat.setColor3("tint", this.tint);
    this.mat.setFloat("exposure", 1.0);

    // IBL: baskın HDRI (sıçrama gün doğumu/batımı gibi düşük ışık anlarına denk gelir)
    let slot: Slot = "day";
    let best = wDay;
    if (wSun > best) { slot = "sunset"; best = wSun; }
    if (wDusk > best) slot = "dusk";
    if (slot !== this.envSlot) {
      const t = this.tex[slot];
      if (t) {
        this.envSlot = slot;
        this.setEnvironment(t);
      }
    }
  }

  dispose(): void {
    this.mesh?.dispose();
    this.mat?.dispose();
    for (const s of SLOTS) this.tex[s]?.dispose();
  }
}
