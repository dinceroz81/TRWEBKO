export type VfxQuality = "LOW" | "MEDIUM" | "HIGH";

const LEVELS: Record<VfxQuality, { maxParticles: number; scale: number }> = {
  LOW: { maxParticles: 500, scale: 0.4 },
  MEDIUM: { maxParticles: 1500, scale: 0.7 },
  HIGH: { maxParticles: 3500, scale: 1 },
};

/**
 * Toplam aktif parçacık üst sınırı. Her sistem kapasitesini (en kötü durum) rezerve eder;
 * bütçe dolunca yeni patlamalar atlanır, sürekli emitörler `scale` ile seyrelir.
 */
export class VfxBudget {
  private level: VfxQuality = "HIGH";
  private reserved = 0;
  private readonly listeners = new Set<() => void>();

  get quality(): VfxQuality {
    return this.level;
  }
  /** Emit sayıları / hızları için çarpan (0-1). */
  get scale(): number {
    return LEVELS[this.level].scale;
  }
  get max(): number {
    return LEVELS[this.level].maxParticles;
  }
  get used(): number {
    return this.reserved;
  }

  setBudget(level: VfxQuality): void {
    this.level = level;
    for (const l of this.listeners) l();
  }
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  tryReserve(n: number): boolean {
    if (this.reserved + n > this.max) return false;
    this.reserved += n;
    return true;
  }
  release(n: number): void {
    this.reserved = Math.max(0, this.reserved - n);
  }
}
