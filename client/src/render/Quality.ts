import { Observable, type AbstractEngine, type Scene } from "@babylonjs/core";

export type QualityLevel = "low" | "medium" | "high";
export type QualitySetting = QualityLevel | "auto";

/** Bir kalite seviyesinin render hattına yansıyan sayısal değerleri. */
export interface QualityProfile {
  level: QualityLevel;
  shadowMapSize: number;
  /** 0 = gölge kapalı (yalnızca blob gölge) */
  shadowCascades: number;
  maxShadowCasters: number;
  ssao: boolean;
  msaaSamples: number;
  fxaa: boolean;
  bloomKernel: number;
  /** Aynı anda açık tutulacak meşale/fener PointLight üst sınırı */
  maxPointLights: number;
  hardwareScaling: number;
  /** VFX oturumunun parçacık üst sınırını ölçeklemesi için (0..1) */
  particleScale: number;
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: {
    level: "low",
    shadowMapSize: 1024,
    shadowCascades: 0,
    maxShadowCasters: 0,
    ssao: false,
    msaaSamples: 1,
    fxaa: true,
    bloomKernel: 16,
    maxPointLights: 4,
    hardwareScaling: 1.25,
    particleScale: 0.4,
  },
  medium: {
    level: "medium",
    shadowMapSize: 1024,
    shadowCascades: 2,
    maxShadowCasters: 80,
    ssao: false,
    msaaSamples: 2,
    fxaa: false,
    bloomKernel: 32,
    maxPointLights: 6,
    hardwareScaling: 1,
    particleScale: 0.7,
  },
  high: {
    level: "high",
    shadowMapSize: 2048,
    shadowCascades: 3,
    maxShadowCasters: 160,
    ssao: true,
    msaaSamples: 4,
    fxaa: false,
    bloomKernel: 48,
    maxPointLights: 8,
    hardwareScaling: 1,
    particleScale: 1,
  },
};

export interface QualityChange {
  setting: QualitySetting;
  level: QualityLevel;
  profile: QualityProfile;
}

const LEVELS: QualityLevel[] = ["low", "medium", "high"];

/**
 * Kalite durumu + otomatik mod. Otomatik modda FPS ~2 sn pencerelerle ölçülür;
 * düşük FPS hızlıca seviye düşürür, yüksek FPS uzun süre sürerse seviye yükseltir.
 */
export class Quality {
  public readonly onQualityChange = new Observable<QualityChange>();
  private _setting: QualitySetting = "auto";
  private _level: QualityLevel = "medium";
  private frames = 0;
  private elapsed = 0;
  private lowStreak = 0;
  private highStreak = 0;
  /** Bir seviyeden düştükten sonra o seviyeye tekrar çıkmayı yavaşlatır. */
  private upgradeBlockedUntil = 0;
  private clock = 0;

  constructor(private readonly engine: AbstractEngine, scene: Scene) {
    scene.onBeforeRenderObservable.add(() => this.tick(this.engine.getDeltaTime() / 1000));
  }

  get setting(): QualitySetting {
    return this._setting;
  }

  get level(): QualityLevel {
    return this._level;
  }

  get profile(): QualityProfile {
    return QUALITY_PROFILES[this._level];
  }

  /** Dışarıdan tek giriş: "low" | "medium" | "high" | "auto". */
  setQuality(setting: QualitySetting): void {
    this._setting = setting;
    this.lowStreak = 0;
    this.highStreak = 0;
    if (setting === "auto") {
      // Otomatik mod orta seviyeden başlar, ölçüme göre kayar.
      this.apply(this._level, true);
    } else {
      this.apply(setting, true);
    }
  }

  private apply(level: QualityLevel, force = false): void {
    if (!force && level === this._level) return;
    this._level = level;
    this.onQualityChange.notifyObservers({
      setting: this._setting,
      level,
      profile: QUALITY_PROFILES[level],
    });
  }

  private tick(dt: number): void {
    this.clock += dt;
    if (this._setting !== "auto" || dt <= 0 || dt > 1) return; // sekme arka plandayken dt büyür
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 2) return;

    const fps = this.frames / this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    const idx = LEVELS.indexOf(this._level);

    if (fps < 42 && idx > 0) {
      this.lowStreak++;
      this.highStreak = 0;
      if (this.lowStreak >= 2) {
        this.lowStreak = 0;
        this.upgradeBlockedUntil = this.clock + 60;
        this.apply(LEVELS[idx - 1]);
      }
    } else if (fps >= 58 && idx < LEVELS.length - 1 && this.clock >= this.upgradeBlockedUntil) {
      this.highStreak++;
      this.lowStreak = 0;
      if (this.highStreak >= 4) {
        this.highStreak = 0;
        this.apply(LEVELS[idx + 1]);
      }
    } else {
      this.lowStreak = 0;
      this.highStreak = 0;
    }
  }
}
