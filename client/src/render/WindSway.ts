import {
  type AbstractMesh,
  type AbstractEngine,
  type Material,
  MaterialPluginBase,
  type Nullable,
  type Scene,
  type UniformBuffer,
  type SubMesh,
} from "@babylonjs/core";

export interface WindSwayOptions {
  /** Tepe noktasında yatay sapma (dünya birimi). Ağaç ~0.12, bayrak ~0.35. */
  strength?: number;
  /** Salınım hızı (rad/sn). */
  speed?: number;
  /** Uzamsal frekans: komşu ağaçların faz farkı. */
  frequency?: number;
  /** Yerel eksen boyunca (ağaçta Y, bayrakta X) etkinin büyüdüğü doğrultu. */
  axis?: [number, number, number];
  /** Etkinin tam olduğu yerel eksen uzunluğu (ağaç yüksekliği / bayrak uzunluğu). */
  extent?: number;
  /** Ağırlık eğrisi üssü: 1 doğrusal, 2 gövdeyi sabit tutar uçları salındırır. */
  power?: number;
}

/** Sahne genelinde ortak rüzgâr durumu (yön + güç + zaman). */
export class WindState {
  time = 0;
  /** Rüzgâr yönü (XZ düzlemi, radyan). */
  direction = 0.6;
  /** Genel rüzgâr çarpanı (0 = durgun). */
  gust = 1;
}

class WindSwayPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly state: WindState, private readonly o: Required<WindSwayOptions>) {
    super(material, "WindSway", 250, { WIND_SWAY: false });
    this._enable(true);
  }

  getClassName(): string {
    return "WindSwayPlugin";
  }

  prepareDefines(defines: { [k: string]: unknown }): void {
    defines["WIND_SWAY"] = true;
  }

  getUniforms() {
    return {
      ubo: [
        { name: "windParams", size: 4, type: "vec4" },
        { name: "windAxis", size: 4, type: "vec4" },
        { name: "windState", size: 4, type: "vec4" },
      ],
      vertex: "uniform vec4 windParams;\nuniform vec4 windAxis;\nuniform vec4 windState;\n",
    };
  }

  bindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    const o = this.o;
    const s = this.state;
    ubo.updateFloat4("windParams", o.strength * s.gust, o.speed, o.frequency, o.power);
    ubo.updateFloat4("windAxis", o.axis[0], o.axis[1], o.axis[2], o.extent);
    ubo.updateFloat4("windState", Math.cos(s.direction), Math.sin(s.direction), s.time, 0);
  }

  getCustomCode(shaderType: string): Nullable<{ [pointName: string]: string }> {
    if (shaderType !== "vertex") return null;
    return {
      // worldPos hesaplandıktan sonra: instance/thin-instance dünya matrisi faz farkını kendiliğinden verir.
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef WIND_SWAY
{
  float wExt = max(windAxis.w, 0.001);
  float wW = pow(clamp(dot(positionUpdated, windAxis.xyz) / wExt, 0.0, 1.0), windParams.w);
  float wPh = windState.z * windParams.y + dot(worldPos.xz, vec2(1.0, 0.7)) * windParams.z;
  float wA = sin(wPh) + 0.45 * sin(wPh * 2.3 + 1.7);
  float wB = 0.3 * sin(wPh * 1.7 + 0.6);
  vec2 wDir = windState.xy;
  vec2 wSide = vec2(-wDir.y, wDir.x);
  worldPos.xz += (wDir * (wA + 0.5) + wSide * wB) * windParams.x * wW;
  worldPos.y -= abs(wA) * windParams.x * wW * 0.12;
}
#endif
`,
    };
  }
}

/**
 * Ağaç/bayrak rüzgâr dalgalanması. Vertex shader'da çalışır; materyali paylaşan tüm
 * `createInstance` / thin-instance'lar tek çağrıyla kapsanır, her örneğin fazı dünya konumundan gelir.
 * Not: gölge derinlik geçişi sallanmaz (genlik küçük olduğundan fark görünmez).
 */
export class WindSway {
  public readonly state = new WindState();
  private readonly applied = new WeakSet<Material>();

  constructor(scene: Scene) {
    scene.onBeforeRenderObservable.add(() => {
      this.state.time += scene.getEngine().getDeltaTime() / 1000;
    });
  }

  setWind(gust: number, directionRad?: number): void {
    this.state.gust = gust;
    if (directionRad !== undefined) this.state.direction = directionRad;
  }

  /** Ağaç gövdesi/taç materyali için (Y ekseni boyunca artan sapma). */
  applyTree(material: Material, height = 6, opts: WindSwayOptions = {}): void {
    this.apply(material, { strength: 0.14, speed: 1.4, frequency: 0.35, axis: [0, 1, 0], extent: height, power: 2, ...opts });
  }

  /** Bayrak materyali için (bayrak direğinden uzaklaştıkça artan sapma, X yerel ekseni). */
  applyFlag(material: Material, length = 2, opts: WindSwayOptions = {}): void {
    this.apply(material, { strength: 0.35, speed: 3.2, frequency: 0.9, axis: [1, 0, 0], extent: length, power: 1.2, ...opts });
  }

  applyToMesh(mesh: AbstractMesh, kind: "tree" | "flag", size: number, opts: WindSwayOptions = {}): void {
    if (!mesh.material) return;
    if (kind === "tree") this.applyTree(mesh.material, size, opts);
    else this.applyFlag(mesh.material, size, opts);
  }

  apply(material: Material, opts: WindSwayOptions = {}): void {
    if (this.applied.has(material)) return;
    const full: Required<WindSwayOptions> = {
      strength: 0.14,
      speed: 1.4,
      frequency: 0.35,
      axis: [0, 1, 0],
      extent: 6,
      power: 2,
      ...opts,
    };
    new WindSwayPlugin(material, this.state, full);
    this.applied.add(material);
  }
}
