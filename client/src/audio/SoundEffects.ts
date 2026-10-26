/**
 * TRWEBKO - Prosedürel Klasik KO Ses Efektleri (Web Audio API)
 * Harici ses dosyası gerektirmez; vuruş, kritik darbe, Minor/Pot şifa, Z-Target
 * ve Magic Anvil (+8/+9 başarı ve yanma) seslerini gerçek zamanlı sentezler.
 * 'M' tuşu ile sesi açıp kapatabilirsiniz.
 */

export class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;
  private master: GainNode | null = null;
  /** 0..1 ayar çarpanları (Ayarlar menüsü [O]) */
  private masterVol = 0.8;
  private sfxVol = 0.9;
  /** Ortam/şehir sesi çarpanı; ortam sesleri eklenince okunur (şu an prosedürel ortam sesi yok). */
  public ambientVolume = 0.7;

  /** Tüm efektlerin geçtiği ortak ses düğümü: genel × efekt ses seviyesi. */
  private output(ctx: AudioContext): AudioNode {
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
    }
    this.master.gain.value = this.masterVol * this.sfxVol;
    return this.master;
  }

  /** Ayar yüzdeleri 0..100. */
  public setVolumes(master: number, sfx: number, ambient: number): void {
    const c = (v: number) => Math.min(1, Math.max(0, v / 100));
    this.masterVol = c(master);
    this.sfxVol = c(sfx);
    this.ambientVolume = c(ambient) * this.masterVol;
    if (this.master) this.master.gain.value = this.masterVol * this.sfxVol;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /** Z-Target hedef seçme 'tık/bip' sesi */
  public playTargetLock(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.06);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** Silah savurma (R / Skill başlangıcı) metalik rüzgar sesi */
  public playSwing(skillId: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = skillId === 0 ? "sine" : "sawtooth";
    const startFreq = skillId === 2 ? 320 : skillId === 1 ? 460 : 260;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Hasar isabet (Hit / Critical Hit) darbe sesi */
  public playHit(crit: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = crit ? "square" : "triangle";
    osc.frequency.setValueAtTime(crit ? 190 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (crit ? 0.22 : 0.12));
    gain.gain.setValueAtTime(crit ? 0.18 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (crit ? 0.23 : 0.13));
    osc.connect(gain).connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + (crit ? 0.23 : 0.13));
  }

  /** Minor Healing / HP & MP Potion kristal şifa sesi */
  public playHeal(kind: "HP" | "MP"): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = kind === "HP" ? 520 : 640;
    [base, base * 1.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + idx * 0.05 + 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.15);
      osc.connect(gain).connect(this.output(ctx));
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.15);
    });
  }

  /** Magic Anvil (+8/+9) Başarı Fanfarı veya Yanma Sesi */
  public playAnvilResult(success: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (success) {
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.12, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.25);
        osc.connect(gain).connect(this.output(ctx));
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.25);
      });
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(65, now + 0.35);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain).connect(this.output(ctx));
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  /** Yeni Bölge Keşfi / Şehir Kapısından Çıkış Epik Arp ve Fanfar Tınısı */
  public playZoneDiscovery(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Derin bas rezonansı (D2)
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = "sine";
    bassOsc.frequency.setValueAtTime(146.83, now);
    bassGain.gain.setValueAtTime(0.08, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    bassOsc.connect(bassGain).connect(this.output(ctx));
    bassOsc.start(now);
    bassOsc.stop(now + 1.2);

    // Epik parıltılı yükselen akor: D4 -> F#4 -> A4 -> D5 -> A5
    const notes = [293.66, 369.99, 440.0, 587.33, 880.0];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const startT = now + idx * 0.1;
      osc.frequency.setValueAtTime(freq, startT);
      gain.gain.setValueAtTime(0.09, startT);
      gain.gain.exponentialRampToValueAtTime(0.001, startT + 0.85);
      osc.connect(gain).connect(this.output(ctx));
      osc.start(startT);
      osc.stop(startT + 0.86);
    });
  }

  /** Dünya Haritası [M] Parşömen Açılma Hışırtı Sesi */
  public playMapOpen(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(650, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.16);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Dünya Haritası [M] Parşömen Kapatılma / Sarılma Sesi */
  public playMapClose(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Seviye Atlama (LEVEL_UP) Görkemli Fanfar */
  public playLevelUp(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const fanfare = [
      { f: 261.63, d: 0.1 },  // C4
      { f: 329.63, d: 0.1 },  // E4
      { f: 392.0, d: 0.1 },   // G4
      { f: 523.25, d: 0.12 }, // C5
      { f: 659.25, d: 0.12 }, // E5
      { f: 783.99, d: 0.14 }, // G5
      { f: 1046.5, d: 0.45 }, // C6 (uzun)
    ];
    let offset = 0;
    fanfare.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const startT = now + offset;
      osc.frequency.setValueAtTime(n.f, startT);
      gain.gain.setValueAtTime(0.12, startT);
      gain.gain.exponentialRampToValueAtTime(0.001, startT + n.d + 0.08);
      osc.connect(gain).connect(this.output(ctx));
      osc.start(startT);
      osc.stop(startT + n.d + 0.09);
      offset += n.d;
    });
  }

  /** Menü / UI Düğme Tıklama Sesi */
  public playButtonClick(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.04);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.05);
  }
}
