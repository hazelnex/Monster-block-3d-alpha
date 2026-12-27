/**
 * Procedural Web Audio ASMR Slime Sound Synthesizer.
 * Layers filtered noise textures, resonant wet bandpass sweeps, glossy bubble pops,
 * sticky suction peels, crisp scissor snips, and Frankenstein electric crackles.
 * Zero external audio files required.
 */
export class SoundEffects {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.buildPinkishNoise(this.ctx, 1.0);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** Build soft pinkish noise buffer for rich organic ASMR slime textures */
  private buildPinkishNoise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buf;
  }

  /** Crisp glossy ASMR slime bubble pop */
  private bubblePop(ctx: AudioContext, startTime: number, baseFreq: number, volume: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const f = baseFreq * (0.88 + Math.random() * 0.24);
    osc.frequency.setValueAtTime(f * 0.55, startTime);
    osc.frequency.exponentialRampToValueAtTime(f * 1.9, startTime + 0.042);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + 0.07);
  }

  /** Wet resonant squelch sweep for satisfying slime squish/stretch */
  private wetSquelch(
    ctx: AudioContext,
    startTime: number,
    dur: number,
    fStart: number,
    fEnd: number,
    q: number,
    volume: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(fStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, fEnd), startTime + dur);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.025, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime, Math.random() * 0.35, dur + 0.02);
  }

  /** ASMR sticky slime peel & suction pop on grab */
  public playPickup(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.wetSquelch(ctx, now, 0.13, 380, 1450, 5.5, 0.34);
    this.bubblePop(ctx, now + 0.025, 420, 0.13);
    this.bubblePop(ctx, now + 0.065, 680, 0.08);
  }

  /** ASMR soft finger poke / jelly wobble */
  public playSquishPoke(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.wetSquelch(ctx, now, 0.1, 620, 260, 6.2, 0.28);
    const pops = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < pops; i++) {
      this.bubblePop(ctx, now + 0.02 + i * 0.032, 520 + i * 190, 0.085);
    }
  }

  /** ASMR wet slime plop + bubble crackle + cozy chime on board snap */
  public playSnap(isBoard: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Thick pudding/slime body thud
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(isBoard ? 195 : 155, now);
    body.frequency.exponentialRampToValueAtTime(62, now + 0.13);
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.24, now + 0.012);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    body.connect(bGain);
    bGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.16);

    // Juicy wet squish layer
    this.wetSquelch(ctx, now + 0.005, 0.16, 1150, 280, 4.8, 0.36);

    // ASMR micro-bubble crackle bursts!
    const count = isBoard ? 4 : 2;
    for (let i = 0; i < count; i++) {
      this.bubblePop(ctx, now + 0.035 + i * 0.038 + Math.random() * 0.015, 440 + i * 165, 0.095 - i * 0.012);
    }

    if (isBoard) {
      // Soft glossy kalimba sparkle note
      const chime = ctx.createOscillator();
      const cGain = ctx.createGain();
      const notes = [523.25, 587.33, 659.25, 783.99, 880];
      const f = notes[Math.floor(Math.random() * notes.length)];
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(f, now + 0.045);
      chime.frequency.exponentialRampToValueAtTime(f * 1.06, now + 0.16);
      cGain.gain.setValueAtTime(0.001, now + 0.04);
      cGain.gain.linearRampToValueAtTime(0.085, now + 0.06);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      chime.connect(cGain);
      cGain.connect(ctx.destination);
      chime.start(now + 0.04);
      chime.stop(now + 0.3);
    }
  }

  /** Smooth glossy slime swivel */
  public playRotate(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.wetSquelch(ctx, now, 0.11, 340, 980, 4.2, 0.24);
    this.bubblePop(ctx, now + 0.03, 560, 0.09);
  }

  /** Cute shivering slime panic squeak on Cut Mode zoom */
  public playPanic(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(840, now + 0.12);
    osc.frequency.linearRampToValueAtTime(620, now + 0.28);

    lfo.frequency.setValueAtTime(22, now);
    lfoGain.gain.setValueAtTime(34, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.34);
    lfo.stop(now + 0.34);

    // Little trembling slime jiggle pops
    this.bubblePop(ctx, now + 0.06, 720, 0.06);
    this.bubblePop(ctx, now + 0.15, 640, 0.05);
  }

  /** Ultra-satisfying ASMR scissor snip + viscous slime tear + bubble splatter cascade! */
  public playCutSlice(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Crisp metallic scissor snip
    this.wetSquelch(ctx, now, 0.11, 3400, 1200, 3.6, 0.42);
    // 2. Thick viscous wet slime shear/tear
    this.wetSquelch(ctx, now + 0.02, 0.24, 920, 220, 5.2, 0.48);
    this.wetSquelch(ctx, now + 0.07, 0.18, 1650, 480, 6.0, 0.32);

    // 3. Juicy cascade of 7 ASMR glossy bubble pops & splat drops!
    for (let i = 0; i < 7; i++) {
      const t = now + 0.04 + i * 0.036 + Math.random() * 0.015;
      const base = 300 + (6 - i) * 75 + Math.random() * 110;
      this.bubblePop(ctx, t, base, 0.11 - i * 0.009);
    }
  }

  /** Crisp metallic scissor snip tick while animating */
  public playScissorSnipTick(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.wetSquelch(ctx, now, 0.06, 3800, 1600, 4.5, 0.24);
    this.bubblePop(ctx, now + 0.015, 760, 0.055);
  }

  /** Sleek metallic knife slice gliding through glossy jelly slime */
  public playKnifeSlice(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Metallic shimmer zing
    const zing = ctx.createOscillator();
    const zGain = ctx.createGain();
    zing.type = 'triangle';
    zing.frequency.setValueAtTime(1450, now);
    zing.frequency.exponentialRampToValueAtTime(620, now + 0.16);
    zGain.gain.setValueAtTime(0.001, now);
    zGain.gain.linearRampToValueAtTime(0.09, now + 0.02);
    zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    zing.connect(zGain);
    zGain.connect(ctx.destination);
    zing.start(now);
    zing.stop(now + 0.2);

    // Smooth wet slime parting
    this.wetSquelch(ctx, now + 0.01, 0.24, 1500, 260, 5.8, 0.44);
    for (let i = 0; i < 6; i++) {
      this.bubblePop(ctx, now + 0.04 + i * 0.032, 360 + i * 95, 0.095 - i * 0.01);
    }
  }

  /** Punchy heavy knife chop thwack + viscous slime burst */
  public playKnifeChop(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Wooden board thwack
    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(240, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(0.32, now + 0.006);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.14);

    this.wetSquelch(ctx, now, 0.18, 2200, 240, 4.2, 0.5);
    for (let i = 0; i < 8; i++) {
      this.bubblePop(ctx, now + 0.02 + i * 0.025, 290 + (7 - i) * 85, 0.115 - i * 0.01);
    }
  }

  /** Playful glossy pop when spawning a new random slime monster */
  public playSpawnBlock(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.bubblePop(ctx, now, 340, 0.14);
    this.bubblePop(ctx, now + 0.06, 560, 0.12);
    this.bubblePop(ctx, now + 0.12, 820, 0.1);
    this.wetSquelch(ctx, now + 0.02, 0.14, 420, 1280, 4.8, 0.24);
  }

  /** Bouncy wet thread-pull ASMR zip when sewing slime seams */
  public playStitchZip(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.075;
      this.wetSquelch(ctx, t, 0.055, 750 + i * 160, 1500 + i * 180, 5.4, 0.2);
      this.bubblePop(ctx, t + 0.02, 580 + i * 110, 0.07);
    }
  }

  /** ASMR Mega Slime Bubble Crackle + Frankenstein electric spark + happy creation chord! */
  public playFrankenstein(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Electric lab spark fizz
    const zap = ctx.createOscillator();
    const zGain = ctx.createGain();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(160, now);
    zap.frequency.linearRampToValueAtTime(440, now + 0.08);
    zap.frequency.linearRampToValueAtTime(240, now + 0.19);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    zGain.gain.setValueAtTime(0.08, now);
    zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    zap.connect(filter);
    filter.connect(zGain);
    zGain.connect(ctx.destination);
    zap.start(now);
    zap.stop(now + 0.25);

    // Rich wet slime fusion squish + bubbly crackle burst
    this.wetSquelch(ctx, now + 0.02, 0.26, 480, 1280, 4.8, 0.36);
    for (let i = 0; i < 6; i++) {
      this.bubblePop(ctx, now + 0.05 + i * 0.04, 420 + i * 140, 0.1);
    }

    // Happy celebratory chord
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((freq, i) => {
      const t = now + 0.1 + i * 0.048;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Cozy same-color jelly merge gloop */
  public playStitchComplete(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.wetSquelch(ctx, now, 0.16, 440, 980, 5.2, 0.3);
    this.bubblePop(ctx, now + 0.03, 520, 0.11);
    this.bubblePop(ctx, now + 0.08, 720, 0.1);
  }

  /** Soft slurp when tossing scrap slime into Tong Sisa */
  public playDiscard(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.wetSquelch(ctx, now, 0.2, 920, 220, 4.5, 0.32);
    this.bubblePop(ctx, now + 0.08, 320, 0.12);
    this.bubblePop(ctx, now + 0.14, 240, 0.08);
  }

  /** Bubbly ASMR victory celebration fizz + kalimba fanfare */
  public playVictory(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      this.bubblePop(ctx, now + i * 0.06, 460 + i * 110, 0.085);
    }
    const melody = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    melody.forEach((freq, i) => {
      const t = now + 0.08 + i * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === melody.length - 1 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === melody.length - 1 ? 0.72 : 0.28));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.76);
    });
  }

  public playUiClick(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.bubblePop(ctx, now, 620, 0.08);
  }
}
