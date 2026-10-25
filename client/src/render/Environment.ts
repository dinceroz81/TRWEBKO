import {
  Color3,
  Constants,
  CubeMapToSphericalPolynomialTools,
  CubeTexture,
  type CubeMapInfo,
  HDRCubeTexture,
  type Mesh,
  MeshBuilder,
  RawCubeTexture,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from "@babylonjs/core";
import { HdriSky } from "./Hdri";
import type { TimeOfDayState } from "./Lighting";

const SIZE = 32;

export interface EnvironmentOptions {
  /** Gökyüzünü görünür bir skybox olarak da çiz (varsayılan: kapalı, dünya kendi dağ/gökyüzünü çiziyor). */
  skybox?: boolean;
  /** Ortam yansıma/difüz şiddeti çarpanı. */
  intensity?: number;
  /** Poly Haven HDRI gökyüzü + IBL (varsayılan: açık; dosya okunamazsa prosedürel yedek). */
  hdri?: boolean;
}

/**
 * Prosedürel IBL: gökyüzü gradyanı (zirve → ufuk → toprak) 32x32'lik küp haritaya yazılır,
 * küresel harmonikleri hesaplanır ve `scene.environmentTexture` olarak bağlanır.
 * Gün saatine göre yeniden üretilir (yaklaşık saniyede bir kez, yalnızca değişim büyükse).
 * Harici HDRI istenirse `useTexture(url)` ile değiştirilebilir.
 */
export class Environment {
  public readonly texture: RawCubeTexture;
  private skyMesh: Mesh | null = null;
  private readonly baseIntensity: number;
  private lastStamp = -1;
  private externalUrl: string | null = null;
  private hdri: HdriSky | null = null;
  private lastState: TimeOfDayState | null = null;
  private readonly faces: Uint8Array[] = Array.from({ length: 6 }, () => new Uint8Array(SIZE * SIZE * 4));
  private readonly sunDir = new Vector3();

  constructor(private readonly scene: Scene, opts: EnvironmentOptions = {}) {
    this.baseIntensity = opts.intensity ?? 1;
    this.fill(new Color3(0.45, 0.56, 0.74), 0, new Vector3(0.3, -0.9, 0.3));
    this.texture = new RawCubeTexture(
      scene,
      this.faces,
      SIZE,
      Constants.TEXTUREFORMAT_RGBA,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE
    );
    this.texture.gammaSpace = true;
    this.texture.coordinatesMode = Texture.CUBIC_MODE;
    this.refreshHarmonics();
    scene.environmentTexture = this.texture;
    scene.environmentIntensity = this.baseIntensity;

    if (opts.skybox) this.createSkybox();
    if (opts.hdri !== false) {
      this.hdri = new HdriSky(
        scene,
        (t) => {
          scene.environmentTexture = t;
        },
        () => {
          if (this.lastState) this.onTimeChange(this.lastState);
        }
      );
    }
  }

  /** Lighting.onTimeChange'e bağlanır. */
  onTimeChange(s: TimeOfDayState): void {
    this.lastState = s;
    if (this.hdri?.active) {
      this.hdri.onTimeChange(s);
      this.scene.environmentIntensity = this.baseIntensity * (1 - 0.6 * s.night);
      return;
    }
    if (this.externalUrl) return;
    const stamp = Math.round(s.hour * 6); // 10 dakikalık oyun adımı
    if (stamp === this.lastStamp) return;
    this.lastStamp = stamp;
    this.fill(s.skyColor, s.night, s.sunDirection);
    this.texture.update(this.faces, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, false);
    this.refreshHarmonics();
    // Gece ortam yansımaları zayıflar
    this.scene.environmentIntensity = this.baseIntensity * (1 - 0.65 * s.night);
  }

  /** Prosedürel haritayı kendi HDRI/skybox (.env, .dds, .hdr) dosyanla değiştir. */
  useTexture(url: string): void {
    this.externalUrl = url;
    const tex = /\.hdr$/i.test(url)
      ? new HDRCubeTexture(url, this.scene, 256)
      : new CubeTexture(url, this.scene);
    this.scene.environmentTexture = tex;
  }

  private createSkybox(): void {
    const box = MeshBuilder.CreateBox("koSkybox", { size: 900 }, this.scene);
    const mat = new StandardMaterial("koSkyboxMat", this.scene);
    mat.backFaceCulling = false;
    mat.disableLighting = true;
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.fogEnabled = false;
    mat.reflectionTexture = this.texture;
    mat.reflectionTexture.coordinatesMode = Texture.SKYBOX_MODE;
    box.material = mat;
    box.infiniteDistance = true;
    box.isPickable = false;
    this.skyMesh = box;
  }

  private refreshHarmonics(): void {
    const info: CubeMapInfo = {
      size: SIZE,
      right: this.faces[0],
      left: this.faces[1],
      up: this.faces[2],
      down: this.faces[3],
      front: this.faces[4],
      back: this.faces[5],
      format: Constants.TEXTUREFORMAT_RGBA,
      type: Constants.TEXTURETYPE_UNSIGNED_BYTE,
      gammaSpace: true,
    };
    this.texture.sphericalPolynomial = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial(info);
  }

  /** Yüz sırası: +X, -X, +Y, -Y, +Z, -Z. Piksel yönü için yön vektörü hesaplanır. */
  private fill(sky: Color3, night: number, lightDir: Vector3): void {
    // Ufuk: gökyüzü rengine sis/sıcak ton karışımı; zirve: daha koyu/doygun; toprak: kum tonu
    const horizon = new Color3(sky.r * 0.55 + 0.42, sky.g * 0.55 + 0.38, sky.b * 0.55 + 0.34);
    const zenith = new Color3(sky.r * 0.75, sky.g * 0.85, sky.b * 1.05);
    const ground = new Color3(0.42, 0.34, 0.24);
    const dim = 1 - night * 0.82;
    this.sunDir.copyFrom(lightDir).scaleInPlace(-1).normalize();
    const d = new Vector3();

    for (let f = 0; f < 6; f++) {
      const buf = this.faces[f];
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const u = ((x + 0.5) / SIZE) * 2 - 1;
          const v = ((y + 0.5) / SIZE) * 2 - 1;
          switch (f) {
            case 0: d.set(1, -v, -u); break;
            case 1: d.set(-1, -v, u); break;
            case 2: d.set(u, 1, v); break;
            case 3: d.set(u, -1, -v); break;
            case 4: d.set(u, -v, 1); break;
            default: d.set(-u, -v, -1); break;
          }
          d.normalize();
          let r: number, g: number, b: number;
          if (d.y >= 0) {
            const t = Math.pow(d.y, 0.6);
            r = horizon.r + (zenith.r - horizon.r) * t;
            g = horizon.g + (zenith.g - horizon.g) * t;
            b = horizon.b + (zenith.b - horizon.b) * t;
          } else {
            const t = Math.min(1, -d.y * 2.5);
            r = horizon.r + (ground.r - horizon.r) * t;
            g = horizon.g + (ground.g - horizon.g) * t;
            b = horizon.b + (ground.b - horizon.b) * t;
          }
          // güneş/ay halesi
          const s = Math.max(0, Vector3.Dot(d, this.sunDir));
          const glow = Math.pow(s, 24) * 0.9 + Math.pow(s, 4) * 0.12;
          const warm = 1 - night;
          r += glow * (0.9 * warm + 0.25 * night);
          g += glow * (0.75 * warm + 0.3 * night);
          b += glow * (0.5 * warm + 0.45 * night);
          const o = (y * SIZE + x) * 4;
          buf[o] = Math.min(255, Math.max(0, r * dim * 255));
          buf[o + 1] = Math.min(255, Math.max(0, g * dim * 255));
          buf[o + 2] = Math.min(255, Math.max(0, b * dim * 255));
          buf[o + 3] = 255;
        }
      }
    }
  }

  dispose(): void {
    this.hdri?.dispose();
    this.skyMesh?.dispose();
    this.texture.dispose();
  }
}
