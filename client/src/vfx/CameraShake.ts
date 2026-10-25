import { Scene, Vector3 } from "@babylonjs/core";

/** Kısa kamera sarsıntısı: kamera hedefine ofset ekler; bitince kendi ofsetini geri alır. */
export class CameraShake {
  private intensity = 0;
  private duration = 0;
  private elapsed = 0;
  private applied = new Vector3();

  constructor(private readonly scene: Scene) {
    scene.onBeforeRenderObservable.add(() => this.tick(scene.getEngine().getDeltaTime() / 1000));
  }

  shake(intensity: number, durationSec: number): void {
    if (intensity < this.intensity * (1 - this.elapsed / Math.max(this.duration, 0.001))) return;
    this.intensity = intensity;
    this.duration = durationSec;
    this.elapsed = 0;
  }

  private tick(dt: number): void {
    const cam = this.scene.activeCamera as (import("@babylonjs/core").ArcRotateCamera | null);
    if (!cam || !("target" in cam)) return;
    // Önceki karenin ofsetini geri al (kamera hedefi başka kod tarafından da güncelleniyor)
    cam.target.subtractInPlace(this.applied);
    this.applied.setAll(0);
    if (this.intensity <= 0) return;
    this.elapsed += dt;
    if (this.elapsed >= this.duration) {
      this.intensity = 0;
      return;
    }
    const fall = 1 - this.elapsed / this.duration;
    const a = this.intensity * fall * fall;
    this.applied.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
    cam.target.addInPlace(this.applied);
  }
}
