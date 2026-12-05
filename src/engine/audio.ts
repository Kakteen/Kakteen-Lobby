export type FootstepSurface =
  | 'marble'
  | 'wood'
  | 'stone'
  | 'arcade'
  | 'gauntlet'
  | 'ice'
  | 'bounce';

const PENTATONIC_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const PAD_CHORDS: Array<[number, number, number]> = [
  [130.81, 196.0, 261.63], // C5 / Csus2 warmth
  [146.83, 220.0, 293.66], // Dm feel
  [174.61, 220.0, 261.63], // Fmaj
  [196.0, 246.94, 293.66], // G
];

export class PortalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private fountainGain: GainNode | null = null;
  private fountainFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = true;
  private musicStarted = false;
  private musicTimer: number | null = null;
  private chordIndex = 0;
  private lastTeleportTick = 0;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.initAudioGraph();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.updateGainTargets();
    if (!this.musicStarted && this.ctx) {
      this.startAmbientLoops();
    }
  }

  private initAudioGraph() {
    if (!this.ctx) return;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 1;
    this.masterGain.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 1;
    this.sfxGain.connect(this.masterGain);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 1;
    this.musicGain.connect(this.masterGain);

    this.fountainGain = this.ctx.createGain();
    this.fountainGain.gain.value = 0;
    this.fountainGain.connect(this.sfxGain);

    // Pre-generate 2.4s smooth pink-ish noise buffer for fountain water trickle & mechanical stone slides
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * 2.4);
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    }
    this.noiseBuffer = buffer;

    // Continuous Spatial Water Fountain Loop (attenuated by distance in real time)
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = this.noiseBuffer;
    waterSrc.loop = true;

    const waterBand = this.ctx.createBiquadFilter();
    waterBand.type = 'bandpass';
    waterBand.frequency.value = 1180;
    waterBand.Q.value = 0.65;

    const waterLowpass = this.ctx.createBiquadFilter();
    waterLowpass.type = 'lowpass';
    waterLowpass.frequency.value = 3200;
    this.fountainFilter = waterLowpass;

    waterSrc.connect(waterBand);
    waterBand.connect(waterLowpass);
    waterLowpass.connect(this.fountainGain);
    waterSrc.start();
  }

  private startAmbientLoops() {
    if (!this.ctx || !this.musicGain || this.musicStarted) return;
    this.musicStarted = true;

    const playMusicPhrase = () => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.muted || this.musicMuted) return;

      const now = this.ctx.currentTime;
      const chord = PAD_CHORDS[this.chordIndex % PAD_CHORDS.length];
      this.chordIndex += 1;

      // Soft Neo-Classical Atrium Pad Chord
      chord.forEach((freq) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now);
        filter.frequency.linearRampToValueAtTime(780, now + 1.8);
        filter.frequency.linearRampToValueAtTime(380, now + 3.7);

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.015, now + 0.9);
        env.gain.exponentialRampToValueAtTime(0.0008, now + 3.85);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 3.9);
      });

      // Gentle Harp / Celesta Arpeggio Note
      for (let i = 0; i < 2; i++) {
        const noteFreq = PENTATONIC_NOTES[(this.chordIndex * 3 + i * 2) % PENTATONIC_NOTES.length];
        const startAt = now + 0.45 + i * 1.35;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(noteFreq, startAt);
        env.gain.setValueAtTime(0.0001, startAt);
        env.gain.linearRampToValueAtTime(0.018, startAt + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0006, startAt + 1.65);

        osc.connect(env);
        env.connect(this.musicGain);
        osc.start(startAt);
        osc.stop(startAt + 1.7);
      }
    };

    playMusicPhrase();
    this.musicTimer = window.setInterval(playMusicPhrase, 3600);
  }

  private updateGainTargets() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.05);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 1, now, 0.08);
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.updateGainTargets();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicMuted(musicMuted: boolean) {
    this.musicMuted = musicMuted;
    this.updateGainTargets();
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public updateFountainProximity(distToFountain: number, onGroundFloor: boolean) {
    if (!this.ctx || !this.fountainGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.muted || !onGroundFloor || distToFountain > 14.5) {
      this.fountainGain.gain.setTargetAtTime(0, now, 0.14);
      return;
    }
    const norm = Math.max(0, 1 - Math.max(0, distToFountain - 2.2) / 12.3);
    const target = norm * norm * 0.068;
    this.fountainGain.gain.setTargetAtTime(target, now, 0.12);
    if (this.fountainFilter) {
      this.fountainFilter.frequency.setTargetAtTime(1400 + norm * 2400, now, 0.15);
    }
  }

  public playFootstep(surface: FootstepSurface = 'marble') {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    let startFreq = 115;
    let endFreq = 46;
    let vol = 0.048;
    let type: OscillatorType = 'sine';

    if (surface === 'wood') {
      type = 'triangle';
      startFreq = 152;
      endFreq = 58;
      vol = 0.054;
    } else if (surface === 'stone') {
      type = 'triangle';
      startFreq = 132;
      endFreq = 44;
      vol = 0.05;
    } else if (surface === 'ice') {
      type = 'sine';
      startFreq = 280;
      endFreq = 140;
      vol = 0.04;
    } else if (surface === 'gauntlet' || surface === 'arcade') {
      type = 'triangle';
      startFreq = 165;
      endFreq = 64;
      vol = 0.052;
    }

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq + (Math.random() - 0.5) * 14, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.065);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.072);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.078);
  }

  public playRoomChime() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freqs = [440, 554.37, 659.25];
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.042, now + idx * 0.055 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.34);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.36);
    });
  }

  public playTeleportPulse(progress: number) {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastTeleportTick < 130) return;
    this.lastTeleportTick = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = 210 + progress * 680;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.11);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900 + progress * 2400, now);

    gain.gain.setValueAtTime(0.042, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playJump() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.09);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playCheckpoint(stage: number) {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const freq = 360 + Math.min(stage, 12) * 32;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.09);

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playFall() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.24);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playVictoryFanfare() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.072, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.42);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.44);
    });
  }

  public playPowerUp() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freqs = [587.33, 880];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.058, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.19);
    });
  }

  /** Heavy tactile stone/brass rumble + mechanical chime when opening or closing a secret door. */
  public playSecretDoor(opening = true) {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Stone grinding friction noise layer
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(opening ? 320 : 280, now);
      lp.frequency.linearRampToValueAtTime(opening ? 580 : 120, now + 0.45);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.085, now + 0.06);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.58);
    }

    // 2. Deep stone rumble bass
    const low = this.ctx.createOscillator();
    const lowGain = this.ctx.createGain();
    low.type = 'triangle';
    low.frequency.setValueAtTime(opening ? 76 : 112, now);
    low.frequency.exponentialRampToValueAtTime(opening ? 105 : 48, now + 0.45);
    lowGain.gain.setValueAtTime(0.09, now);
    lowGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    low.connect(lowGain);
    lowGain.connect(this.sfxGain);
    low.start(now);
    low.stop(now + 0.52);

    // 3. Latch chime (ascending when opening, settling latch thud when closing)
    const chimeNotes = opening ? [392, 493.88, 587.33] : [329.63, 246.94];
    chimeNotes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.08 + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + 0.08 + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.1 + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36 + idx * 0.055);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + 0.08 + idx * 0.055);
      osc.stop(now + 0.38 + idx * 0.055);
    });
  }

  public playSitDown() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.14);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playStandUp() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(185, now + 0.12);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playWardrobeEquip() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 783.99].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.048, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.24);
    });
  }

  public playRelicPickup() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.05, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.25);
    });
  }

  public playAuraUnlock() {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1318.51].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.001, now + idx * 0.075);
      gain.gain.linearRampToValueAtTime(0.068, now + idx * 0.075 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.65);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.68);
    });
  }

  public dispose() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
