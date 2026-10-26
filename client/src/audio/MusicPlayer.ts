/**
 * Arka plan müziği: bölgeye göre parça seçer, parçalar arası yumuşak geçiş (crossfade) yapar, döngüde çalar.
 * Tarayıcılar kullanıcı etkileşimi olmadan sesi engeller; bekleyen parça ilk tık/tuşta başlar.
 * Dosyalar: client/public/audio/music/<parça>.mp3
 */
export type MusicTrack = "login" | "moradon" | "fields" | "dark_forest" | "mountain";

const DIR = "/audio/music/";
const FADE_MS = 1800;

/** LAYOUT_ZONES kimliği → parça. Sınır Toprakları için özel parça gelene kadar Dağ Geçidi çalar. */
export const ZONE_TRACK: Record<string, MusicTrack> = {
  moradon: "moradon",
  karus_fields: "fields",
  elmorad_fields: "fields",
  mountain_pass: "mountain",
  dark_forest: "dark_forest",
  borderlands: "mountain",
};

export class MusicPlayer {
  private current: { track: MusicTrack; el: HTMLAudioElement } | null = null;
  private wanted: MusicTrack | null = null;
  private volume = 0.5; // 0..1 (genel × müzik)
  public muted = false;
  private unlocked = false;

  constructor() {
    const unlock = () => {
      this.unlocked = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      this.sync();
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
  }

  /** Çalınması istenen parça (null = sessiz). Aynı parça tekrar istenirse hiçbir şey yapılmaz. */
  public play(track: MusicTrack | null): void {
    if (track === this.wanted) return;
    this.wanted = track;
    this.sync();
  }

  public setVolume(master: number, music: number): void {
    this.volume = Math.min(1, Math.max(0, master / 100)) * Math.min(1, Math.max(0, music / 100));
    if (this.current) this.current.el.volume = this.effective();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.current) this.current.el.volume = this.effective();
    return this.muted;
  }

  private effective(): number {
    return this.muted ? 0 : this.volume;
  }

  private sync(): void {
    if (!this.unlocked) return;
    if (this.current?.track === this.wanted) return;
    const old = this.current;
    this.current = null;
    if (old) this.fadeOut(old.el);
    if (!this.wanted) return;
    const el = new Audio(`${DIR}${this.wanted}.mp3`);
    el.loop = true;
    el.volume = 0;
    this.current = { track: this.wanted, el };
    el.play().then(() => this.fadeIn(el)).catch(() => {
      // dosya yok / engellendi: sessiz kal, bir sonraki parça isteğinde yeniden dener
      if (this.current?.el === el) this.current = null;
    });
  }

  private fade(el: HTMLAudioElement, to: () => number, done?: () => void): void {
    const from = el.volume;
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / FADE_MS);
      el.volume = Math.min(1, Math.max(0, from + (to() - from) * t));
      if (t < 1) requestAnimationFrame(step);
      else done?.();
    };
    // rAF durursa (arka plan sekmesi) geçiş yine de biter
    window.setTimeout(() => { el.volume = Math.min(1, Math.max(0, to())); done?.(); }, FADE_MS + 200);
    requestAnimationFrame(step);
  }

  private fadeIn(el: HTMLAudioElement): void {
    this.fade(el, () => (this.current?.el === el ? this.effective() : 0));
  }

  private fadeOut(el: HTMLAudioElement): void {
    this.fade(el, () => 0, () => { el.pause(); el.src = ""; });
  }
}
