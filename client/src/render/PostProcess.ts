import {
  ArcRotateCamera,
  Color4,
  ColorCurves,
  DefaultRenderingPipeline,
  ImageProcessingConfiguration,
  Scene,
  SSAO2RenderingPipeline,
} from "@babylonjs/core";
import type { TimeOfDayState } from "./Lighting";
import type { QualityProfile } from "./Quality";

/**
 * Tek `DefaultRenderingPipeline` sahibi (ArenaScene'deki eski kurulumun yerini alır):
 * HDR, ACES ton eşleme, sıcak/doygun KO renk derecelendirmesi, bloom, FXAA/MSAA, vinyet.
 * SSAO2 ayrı bir boru hattıdır; `setSSAO` ile açılıp kapanır.
 */
export class PostProcess {
  public readonly pipeline: DefaultRenderingPipeline;
  private ssao: SSAO2RenderingPipeline | null = null;
  private ssaoWanted = false;
  private ssaoAllowed = true;
  private readonly curves = new ColorCurves();

  constructor(private readonly scene: Scene, private readonly camera: ArcRotateCamera) {
    this.pipeline = new DefaultRenderingPipeline("koRenderPipeline", true, scene, [camera]);

    // Bloom: yalnızca gerçekten parlak (silah +7/+8/+9, ateş) bölgeler
    this.pipeline.bloomEnabled = true;
    this.pipeline.bloomThreshold = 0.9;
    this.pipeline.bloomWeight = 0.28;
    this.pipeline.bloomKernel = 32;
    this.pipeline.bloomScale = 0.5;

    // ACES + hafif kontrast
    const ip = this.pipeline.imageProcessing;
    this.pipeline.imageProcessingEnabled = true;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.0;
    ip.contrast = 1.12;

    // Sıcak, doygun KO paleti: sıcak vurgular, hafif soğuk/mor gölgeler, genel doygunluk artışı
    const c = this.curves;
    c.globalSaturation = 22;
    c.globalDensity = 0;
    c.highlightsHue = 38;
    c.highlightsDensity = 18;
    c.highlightsSaturation = 12;
    c.midtonesHue = 30;
    c.midtonesDensity = 8;
    c.midtonesSaturation = 6;
    c.shadowsHue = 265;
    c.shadowsDensity = 14;
    c.shadowsSaturation = 6;
    ip.colorCurvesEnabled = true;
    ip.colorCurves = c;

    // Hafif vinyet (abartısız)
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.3;
    ip.vignetteStretch = 0.5;
    ip.vignetteCameraFov = 0.8;
    ip.vignetteColor = new Color4(0.05, 0.03, 0.05, 0);
    ip.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
  }

  /** Lighting.onTimeChange'e bağlanır: pozlama ve gece renk tonu. */
  onTimeChange(s: TimeOfDayState): void {
    const ip = this.pipeline.imageProcessing;
    ip.exposure = s.exposure;
    // Geceleri gölge/orta tonları maviye, gündüz sıcağa kaydır
    this.curves.midtonesHue = 30 + 190 * s.night;
    this.curves.midtonesDensity = 8 + 10 * s.night;
    this.curves.globalSaturation = 22 - 10 * s.night;
  }

  applyProfile(p: QualityProfile): void {
    this.pipeline.fxaaEnabled = p.fxaa;
    this.pipeline.samples = p.msaaSamples;
    this.pipeline.bloomKernel = p.bloomKernel;
    this.ssaoAllowed = p.ssao;
    this.syncSSAO();
  }

  /** SSAO2'yi elle aç/kapat (kalite "high" değilse kapalı kalır). */
  setSSAO(enabled: boolean): void {
    this.ssaoWanted = enabled;
    this.syncSSAO();
  }

  get ssaoEnabled(): boolean {
    return this.ssao !== null;
  }

  private syncSSAO(): void {
    const want = this.ssaoWanted && this.ssaoAllowed;
    if (want && !this.ssao) {
      // Aynı karede DefaultRenderingPipeline ile birlikte kurulursa efekt henüz derlenmemiş olur ve
      // PostProcessRenderPipelineManager.update patlar; ilk karelerden sonra kur.
      if (!this.scene.isReady()) {
        this.scene.executeWhenReady(() => this.syncSSAO());
        return;
      }
      const s = new SSAO2RenderingPipeline("koSSAO", this.scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [this.camera]);
      s.radius = 2.2;
      s.totalStrength = 0.9;
      s.expensiveBlur = false;
      s.samples = 12;
      s.maxZ = 90;
      this.ssao = s;
    } else if (!want && this.ssao) {
      // Babylon dispose() boru hattını yöneticiden çıkarmaz; çıkarılmazsa sonraki karede patlar.
      this.ssao.dispose(true);
      this.scene.postProcessRenderPipelineManager.removePipeline("koSSAO");
      this.ssao = null;
    }
  }

  dispose(): void {
    this.ssaoWanted = false;
    this.syncSSAO();
    this.pipeline.dispose();
  }
}
