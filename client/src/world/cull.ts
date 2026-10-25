import { Mesh, Scene } from "@babylonjs/core";

interface CullEntry {
  mesh: Mesh;
  x: number;
  z: number;
  radius: number;
  minDist: number;
  maxDist: number;
}

/**
 * Mesafeye dayalı aç/kapa (aktif mesh bütçesi ~1500). Hücre başına birkaç mesh olduğu için
 * kamera hareketi sırasında 0,25 sn'de bir tüm girdiler taranır (birkaç yüz karşılaştırma).
 */
export class CullManager {
  private readonly entries: CullEntry[] = [];
  private acc = 0;

  constructor(private readonly scene: Scene) {
    scene.onBeforeRenderObservable.add(() => {
      this.acc += scene.getEngine().getDeltaTime();
      if (this.acc < 250) return;
      this.acc = 0;
      this.update();
    });
  }

  add(mesh: Mesh, x: number, z: number, radius: number, minDist: number, maxDist: number): void {
    this.entries.push({ mesh, x, z, radius, minDist, maxDist });
    mesh.setEnabled(false);
  }

  update(): void {
    const cam = this.scene.activeCamera;
    if (!cam) return;
    const p = cam.globalPosition;
    for (const e of this.entries) {
      // Kademeler (yakın/uzak) çakışıp z-fight yapmasın diye merkeze uzaklıkla ayrık seçilir.
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      const on = d < e.maxDist && d >= e.minDist;
      if (e.mesh.isEnabled(false) !== on) e.mesh.setEnabled(on);
    }
  }

  get activeCount(): number {
    let n = 0;
    for (const e of this.entries) if (e.mesh.isEnabled(false)) n++;
    return n;
  }
}
