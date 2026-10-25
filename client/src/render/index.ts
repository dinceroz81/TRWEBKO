import { ArcRotateCamera, Observable, Scene, type ShadowGenerator } from "@babylonjs/core";
import { Environment, type EnvironmentOptions } from "./Environment";
import { Lighting, type TimeOfDayState } from "./Lighting";
import { PostProcess } from "./PostProcess";
import { Quality, type QualityChange, type QualitySetting } from "./Quality";
import { Shadows, type ShadowOptions } from "./Shadows";
import { WindSway } from "./WindSway";

export * from "./Environment";
export * from "./Lighting";
export * from "./PostProcess";
export * from "./Quality";
export * from "./Shadows";
export * from "./WindSway";

export interface RenderOptions {
  /** Başlangıç saati (0..24), varsayılan 12. */
  startHour?: number;
  /** > 0 ise gün döngüsü bu sürede (gerçek sn) başlar. */
  cycleSecondsPerDay?: number;
  /** Varsayılan "auto". */
  quality?: QualitySetting;
  /** SSAO2'yi iste (yalnızca "high" kalitede gerçekten açılır). */
  ssao?: boolean;
  shadows?: ShadowOptions;
  environment?: EnvironmentOptions;
}

export interface RenderHandle {
  lighting: Lighting;
  shadows: Shadows;
  environment: Environment;
  post: PostProcess;
  wind: WindSway;
  quality: Quality;
  /** Eski kodun beklediği tip: MoradonWorld / CharacterRigBuilder'a doğrudan verilebilir. */
  shadowGenerator: ShadowGenerator;
  setTimeOfDay(hour: number): void;
  startCycle(secondsPerDay: number): void;
  setQuality(q: QualitySetting): void;
  setSSAO(enabled: boolean): void;
  readonly onQualityChange: Observable<QualityChange>;
  readonly onTimeChange: Observable<TimeOfDayState>;
  dispose(): void;
}

/**
 * Tek giriş noktası: ışık döngüsü + gölge + IBL + post-process + rüzgâr + kalite.
 * DefaultRenderingPipeline'ı bu çağrı kurar; başka yerde ikinci bir tane kurma.
 * Dünya/karakter nesneleri oluşturulmadan ÖNCE çağır (shadowGenerator'a ihtiyaçları var);
 * meşale PointLight'ları sonradan eklense de (ad: torch/lantern/fener) otomatik devralınır.
 */
export function initRender(scene: Scene, camera: ArcRotateCamera, opts: RenderOptions = {}): RenderHandle {
  const lighting = new Lighting(scene, camera);
  const shadows = new Shadows(scene, lighting.sun, camera, opts.shadows);
  const environment = new Environment(scene, opts.environment);
  const post = new PostProcess(scene, camera);
  const wind = new WindSway(scene);
  const quality = new Quality(scene.getEngine(), scene);

  lighting.onTimeChange.add((s) => {
    environment.onTimeChange(s);
    post.onTimeChange(s);
  });

  quality.onQualityChange.add(({ profile }) => {
    shadows.applyProfile(profile);
    post.applyProfile(profile);
    lighting.setMaxPointLights(profile.maxPointLights);
    scene.getEngine().setHardwareScalingLevel(profile.hardwareScaling);
  });

  post.setSSAO(opts.ssao ?? true);
  lighting.setTimeOfDay(opts.startHour ?? 12);
  if (opts.cycleSecondsPerDay && opts.cycleSecondsPerDay > 0) lighting.startCycle(opts.cycleSecondsPerDay);
  quality.setQuality(opts.quality ?? "auto");

  return {
    lighting,
    shadows,
    environment,
    post,
    wind,
    quality,
    shadowGenerator: shadows.generator,
    setTimeOfDay: (h) => lighting.setTimeOfDay(h),
    startCycle: (s) => lighting.startCycle(s),
    setQuality: (q) => quality.setQuality(q),
    setSSAO: (e) => post.setSSAO(e),
    onQualityChange: quality.onQualityChange,
    onTimeChange: lighting.onTimeChange,
    dispose: () => {
      post.dispose();
      shadows.dispose();
      environment.dispose();
    },
  };
}
