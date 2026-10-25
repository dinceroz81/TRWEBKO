import {
  ArcRotateCamera,
  Color3,
  DirectionalLight,
  HemisphericLight,
  Light,
  Material,
  Observable,
  PointLight,
  Scene,
  Vector3,
} from "@babylonjs/core";

type RGB = [number, number, number];

interface SkyKey {
  hour: number;
  sunColor: RGB;
  sunIntensity: number;
  hemiColor: RGB;
  hemiGround: RGB;
  hemiIntensity: number;
  fogColor: RGB;
  fogDensity: number;
  skyColor: RGB;
  /** 0 = tam gündüz, 1 = tam gece (meşaleler ve ortam haritası buna bağlı) */
  night: number;
  exposure: number;
}

/**
 * Gün döngüsü anahtar kareleri. Öğle değerleri eski ArenaScene sabitleriyle aynı
 * (sıcak, doygun KO gün ışığı); sabah/akşam altın-kızıl, gece soğuk mavi.
 * Güneş/ay yön değişimi saat 6 ve 18'de olur; orada şiddet çok düşük olduğundan sıçrama görünmez.
 */
const KEYS: SkyKey[] = [
  { hour: 0, sunColor: [0.42, 0.5, 0.85], sunIntensity: 0.6, hemiColor: [0.32, 0.4, 0.68], hemiGround: [0.1, 0.1, 0.18], hemiIntensity: 0.66, fogColor: [0.07, 0.09, 0.18], fogDensity: 0.0034, skyColor: [0.03, 0.05, 0.13], night: 1, exposure: 1.15 },
  { hour: 5, sunColor: [0.45, 0.5, 0.85], sunIntensity: 0.5, hemiColor: [0.34, 0.4, 0.66], hemiGround: [0.12, 0.11, 0.18], hemiIntensity: 0.66, fogColor: [0.12, 0.12, 0.22], fogDensity: 0.0032, skyColor: [0.08, 0.09, 0.2], night: 1, exposure: 1.15 },
  { hour: 6, sunColor: [1.0, 0.55, 0.32], sunIntensity: 0.14, hemiColor: [0.8, 0.6, 0.55], hemiGround: [0.3, 0.24, 0.26], hemiIntensity: 0.55, fogColor: [0.74, 0.5, 0.46], fogDensity: 0.0028, skyColor: [0.6, 0.42, 0.52], night: 0.55, exposure: 1.1 },
  { hour: 7.5, sunColor: [1.0, 0.8, 0.58], sunIntensity: 1.1, hemiColor: [1.0, 0.86, 0.74], hemiGround: [0.42, 0.34, 0.28], hemiIntensity: 0.78, fogColor: [0.74, 0.62, 0.6], fogDensity: 0.0024, skyColor: [0.52, 0.56, 0.74], night: 0.15, exposure: 1.05 },
  { hour: 10, sunColor: [1.0, 0.94, 0.82], sunIntensity: 1.65, hemiColor: [1.0, 0.96, 0.88], hemiGround: [0.48, 0.4, 0.3], hemiIntensity: 0.92, fogColor: [0.76, 0.74, 0.72], fogDensity: 0.0017, skyColor: [0.45, 0.56, 0.74], night: 0, exposure: 1.0 },
  { hour: 14, sunColor: [1.0, 0.94, 0.82], sunIntensity: 1.7, hemiColor: [1.0, 0.96, 0.88], hemiGround: [0.48, 0.4, 0.3], hemiIntensity: 0.92, fogColor: [0.76, 0.74, 0.72], fogDensity: 0.0017, skyColor: [0.45, 0.56, 0.74], night: 0, exposure: 1.0 },
  { hour: 17, sunColor: [1.0, 0.82, 0.58], sunIntensity: 1.35, hemiColor: [1.0, 0.9, 0.78], hemiGround: [0.45, 0.37, 0.3], hemiIntensity: 0.86, fogColor: [0.82, 0.68, 0.56], fogDensity: 0.0019, skyColor: [0.58, 0.5, 0.64], night: 0.1, exposure: 1.05 },
  { hour: 18, sunColor: [1.0, 0.45, 0.25], sunIntensity: 0.3, hemiColor: [0.9, 0.66, 0.6], hemiGround: [0.34, 0.26, 0.26], hemiIntensity: 0.78, fogColor: [0.78, 0.55, 0.45], fogDensity: 0.0021, skyColor: [0.66, 0.38, 0.42], night: 0.5, exposure: 1.1 },
  { hour: 19.5, sunColor: [0.45, 0.5, 0.88], sunIntensity: 0.55, hemiColor: [0.4, 0.42, 0.7], hemiGround: [0.14, 0.12, 0.2], hemiIntensity: 0.66, fogColor: [0.16, 0.14, 0.27], fogDensity: 0.003, skyColor: [0.12, 0.1, 0.24], night: 1, exposure: 1.15 },
  { hour: 24, sunColor: [0.42, 0.5, 0.85], sunIntensity: 0.6, hemiColor: [0.32, 0.4, 0.68], hemiGround: [0.1, 0.1, 0.18], hemiIntensity: 0.66, fogColor: [0.07, 0.09, 0.18], fogDensity: 0.0034, skyColor: [0.03, 0.05, 0.13], night: 1, exposure: 1.15 },
];

export interface TimeOfDayState {
  hour: number;
  /** 0..1, ışık sistemi ve ortam haritası için */
  night: number;
  daylight: number;
  skyColor: Color3;
  fogColor: Color3;
  exposure: number;
  sunDirection: Vector3;
}

interface ManagedLight {
  light: PointLight;
  baseIntensity: number;
  phase: number;
}

const TORCH_NAME = /torch|lantern|fener|mesale|meşale/i;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerpRGB = (a: RGB, b: RGB, t: number, out: Color3): Color3 =>
  out.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export class Lighting {
  public readonly sun: DirectionalLight;
  public readonly hemi: HemisphericLight;
  /** Her kare (döngü açıkken) ya da `setTimeOfDay` çağrısında tetiklenir. */
  public readonly onTimeChange = new Observable<TimeOfDayState>();

  private _hour = 12;
  private cycleHoursPerSecond = 0;
  private maxPointLights = 8;
  private readonly torches: ManagedLight[] = [];
  private clock = 0;
  private sinceSort = 1;
  private readonly state: TimeOfDayState = {
    hour: 12,
    night: 0,
    daylight: 1,
    skyColor: new Color3(),
    fogColor: new Color3(),
    exposure: 1,
    sunDirection: new Vector3(),
  };

  constructor(private readonly scene: Scene, private readonly camera: ArcRotateCamera) {
    this.hemi = new HemisphericLight("hemiLight", new Vector3(0, 1, 0), scene);
    this.sun = new DirectionalLight("sunLight", new Vector3(-0.5, -1.1, -0.45), scene);
    this.sun.position = new Vector3(42, 72, 36);
    scene.fogMode = Scene.FOGMODE_EXP2;

    for (const l of scene.lights) this.tryAdopt(l);
    scene.onNewLightAddedObservable.add((l) => this.tryAdopt(l));
    scene.onNewMaterialAddedObservable.add((m) => this.limitMaterialLights(m));
    this.applyMaterialLightLimit();

    scene.onBeforeRenderObservable.add(() => this.frame(scene.getEngine().getDeltaTime() / 1000));
    this.setTimeOfDay(12);
  }

  get hour(): number {
    return this._hour;
  }

  get isCycling(): boolean {
    return this.cycleHoursPerSecond > 0;
  }

  get nightFactor(): number {
    return this.state.night;
  }

  /** 0..24 (24 = 0). Döngü çalışıyorsa oradan devam eder. */
  setTimeOfDay(hour: number): void {
    this._hour = ((hour % 24) + 24) % 24;
    this.evaluate();
  }

  /** Bir oyun gününü `secondsPerDay` gerçek saniyede oynat. 0/negatif durdurur. */
  startCycle(secondsPerDay: number): void {
    this.cycleHoursPerSecond = secondsPerDay > 0 ? 24 / secondsPerDay : 0;
  }

  stopCycle(): void {
    this.cycleHoursPerSecond = 0;
  }

  /** Meşale/fener PointLight'ını elle kaydet (ad eşleşmesi olmayanlar için). */
  addTorch(light: PointLight): void {
    if (this.torches.some((t) => t.light === light)) return;
    this.torches.push({ light, baseIntensity: light.intensity, phase: Math.random() * 6.28 });
    this.sinceSort = 1;
  }

  removeTorch(light: PointLight): void {
    const i = this.torches.findIndex((t) => t.light === light);
    if (i >= 0) this.torches.splice(i, 1);
  }

  /** Aynı anda aktif meşale ışığı üst sınırı (kalite ayarından gelir). */
  setMaxPointLights(n: number): void {
    this.maxPointLights = Math.max(0, Math.floor(n));
    this.applyMaterialLightLimit();
    this.sinceSort = 1;
  }

  private tryAdopt(l: Light): void {
    if (l instanceof PointLight && TORCH_NAME.test(l.name)) this.addTorch(l);
  }

  private limitMaterialLights(m: Material): void {
    const mm = m as Material & { maxSimultaneousLights?: number };
    if (typeof mm.maxSimultaneousLights === "number") {
      // güneş + hemisferik + meşaleler
      mm.maxSimultaneousLights = this.maxPointLights + 2;
    }
  }

  private applyMaterialLightLimit(): void {
    for (const m of this.scene.materials) this.limitMaterialLights(m);
  }

  private frame(dt: number): void {
    this.clock += dt;
    if (this.cycleHoursPerSecond > 0 && dt < 1) {
      this._hour = (this._hour + this.cycleHoursPerSecond * dt) % 24;
      this.evaluate();
    }
    this.updateTorches(dt);
  }

  private evaluate(): void {
    const h = this._hour;
    let i = 0;
    while (i < KEYS.length - 2 && h >= KEYS[i + 1].hour) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = smoothstep(0, 1, (h - a.hour) / (b.hour - a.hour));

    const s = this.state;
    s.hour = h;
    s.night = lerp(a.night, b.night, t);
    s.daylight = 1 - s.night;
    s.exposure = lerp(a.exposure, b.exposure, t);
    lerpRGB(a.skyColor, b.skyColor, t, s.skyColor);
    lerpRGB(a.fogColor, b.fogColor, t, s.fogColor);

    lerpRGB(a.sunColor, b.sunColor, t, this.sun.diffuse);
    this.sun.specular.copyFrom(this.sun.diffuse);
    this.sun.intensity = lerp(a.sunIntensity, b.sunIntensity, t);
    lerpRGB(a.hemiColor, b.hemiColor, t, this.hemi.diffuse);
    lerpRGB(a.hemiGround, b.hemiGround, t, this.hemi.groundColor);
    this.hemi.intensity = lerp(a.hemiIntensity, b.hemiIntensity, t);

    this.scene.fogColor.copyFrom(s.fogColor);
    this.scene.fogDensity = lerp(a.fogDensity, b.fogDensity, t);
    this.scene.clearColor.set(s.skyColor.r, s.skyColor.g, s.skyColor.b, 1);

    // 06-18 güneş, kalan saatlerde ay aynı yay üzerinde (ufuk çizgisinde şiddet ~0.14, sıçrama görünmez).
    const isDay = h >= 6 && h < 18;
    const arc = isDay ? (h - 6) / 12 : (((h + 6) % 24) / 12);
    const elev = Math.max(Math.sin(Math.PI * arc), 0.28) * (isDay ? 1 : 0.8);
    const px = Math.cos(Math.PI * arc) * 0.9;
    s.sunDirection.set(-px, -elev * 1.1, -0.45).normalize();
    this.sun.direction.copyFrom(s.sunDirection);
    this.sun.position.copyFrom(s.sunDirection).scaleInPlace(-80);

    this.onTimeChange.notifyObservers(s);
  }

  private updateTorches(dt: number): void {
    if (this.torches.length === 0) return;
    const night = this.state.night;
    const gate = smoothstep(0.12, 0.7, night);

    this.sinceSort += dt;
    if (this.sinceSort >= 0.25) {
      this.sinceSort = 0;
      const c = this.camera.target;
      const d = (l: PointLight): number => Vector3.DistanceSquared(l.position, c);
      this.torches.sort((x, y) => d(x.light) - d(y.light));
    }

    const limit = Math.min(this.maxPointLights, this.torches.length);
    for (let i = 0; i < this.torches.length; i++) {
      const tl = this.torches[i];
      const on = gate > 0.01 && i < limit;
      if (tl.light.isEnabled() !== on) tl.light.setEnabled(on);
      if (on) {
        const flicker = 1 + 0.07 * Math.sin(this.clock * 9 + tl.phase) + 0.04 * Math.sin(this.clock * 23 + tl.phase * 2);
        // en uzak aktif ışık yumuşakça sönsün (açılıp kapanırken patlama olmasın)
        const edge = limit > 1 ? 1 - 0.35 * smoothstep(limit - 2, limit - 1, i) : 1;
        tl.light.intensity = tl.baseIntensity * gate * flicker * edge;
      }
    }
  }
}
