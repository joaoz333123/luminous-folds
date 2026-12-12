import type { CatId } from '../types';

interface ZoneHarmony {
  padFreqs: [number, number, number];
  scale: number[];
  filterHz: number;
}

// Gareth-Coker-inspired nocturnal forest harmonies per zone (Hz)
const ZONE_HARMONIES: ZoneHarmony[] = [
  // Zone 0: Clareira do Despertar — D minor / F major9 wistful awakening
  {
    padFreqs: [146.83, 220.0, 261.63], // D3, A3, C4
    scale: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99],
    filterHz: 520,
  },
  // Zone 1: Ravina das Cordas Luminosas — E minor pentatonic / Dorian wonder
  {
    padFreqs: [164.81, 246.94, 293.66], // E3, B3, D4
    scale: [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0],
    filterHz: 560,
  },
  // Zone 2: Caverna dos Espelhos — C# minor / E crystalline shimmer
  {
    padFreqs: [138.59, 207.65, 246.94], // C#3, G#3, B3
    scale: [277.18, 329.63, 369.99, 415.3, 493.88, 554.37, 659.25, 830.61],
    filterHz: 680,
  },
  // Zone 3: Copas da Luz — G Lydian soaring treetops
  {
    padFreqs: [196.0, 293.66, 369.99], // G3, D4, F#4
    scale: [392.0, 440.0, 493.88, 587.33, 659.25, 739.99, 783.99, 987.77],
    filterHz: 720,
  },
  // Zone 4: Santuário da Árvore Ancestral — D major9 radiant warmth
  {
    padFreqs: [146.83, 220.0, 277.18], // D3, A3, C#4
    scale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0],
    filterHz: 780,
  },
];

export class SoundEngine {
  public muted = false;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private padGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;

  private currentZone = 0;
  private harpTimer = 1.2;
  private motifStep = 0;
  private initialized = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;

    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        this.ctx = new AudioCtx();
        this.setupGraph(this.ctx);
      }

      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Gracefully ignore in restricted headless environments
      this.ctx = null;
    }
  }

  private setupGraph(ctx: AudioContext): void {
    if (this.initialized) return;
    this.initialized = true;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(ctx.destination);

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.88;
    this.dryBus.connect(this.masterGain);

    // Ethereal forest delay-reverb network (warm filtered feedback)
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.42;

    const delayA = ctx.createDelay(1.2);
    delayA.delayTime.value = 0.31;
    const delayB = ctx.createDelay(1.2);
    delayB.delayTime.value = 0.47;

    const fbFilter = ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 2200;

    const fbGain = ctx.createGain();
    fbGain.gain.value = 0.36;

    this.reverbSend.connect(delayA);
    delayA.connect(fbFilter);
    fbFilter.connect(delayB);
    delayB.connect(fbGain);
    fbGain.connect(delayA);

    delayA.connect(this.masterGain);
    delayB.connect(this.masterGain);

    // Warm continuous atmospheric forest pad (3 softly detuned voices)
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = ZONE_HARMONIES[0].filterHz;
    this.padFilter.Q.value = 0.9;

    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.0001;
    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.dryBus);
    this.padGain.connect(this.reverbSend);

    const freqs = ZONE_HARMONIES[0].padFreqs;
    const detunes = [-4, 3, -2];
    const types: OscillatorType[] = ['sine', 'triangle', 'sine'];

    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = freqs[i];
      osc.detune.value = detunes[i];
      const vGain = ctx.createGain();
      vGain.gain.value = i === 0 ? 0.42 : 0.24;
      osc.connect(vGain);
      vGain.connect(this.padFilter);
      osc.start();
      this.padOscs.push(osc);
    }

    // Short reusable soft white noise buffer for velvety footsteps & whooshes
    const len = Math.floor(ctx.sampleRate * 0.4);
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.04);
    }
    return this.muted;
  }

  private get readyCtx(): AudioContext | null {
    if (this.muted || !this.ctx || !this.dryBus || this.ctx.state !== 'running') {
      return null;
    }
    return this.ctx;
  }

  private playBellNote(
    freq: number,
    volume: number,
    duration: number,
    delayOffset = 0,
    reverbAmt = 0.5,
    type: OscillatorType = 'sine',
  ): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const t0 = ctx.currentTime + delayOffset;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const env = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, t0);
    overGain.gain.setValueAtTime(0.18, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);

    env.connect(this.dryBus);
    if (reverbAmt > 0) {
      const send = ctx.createGain();
      send.gain.value = reverbAmt;
      env.connect(send);
      send.connect(this.reverbSend);
    }

    osc.start(t0);
    overtone.start(t0);
    osc.stop(t0 + duration + 0.05);
    overtone.stop(t0 + duration + 0.05);
  }

  public updateAmbience(zoneIndex: number, dt: number, playing: boolean): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.padGain || !this.padFilter) return;

    const clampedZone = Math.max(0, Math.min(ZONE_HARMONIES.length - 1, zoneIndex));
    const harmony = ZONE_HARMONIES[clampedZone];
    const now = ctx.currentTime;

    // Smoothly morph harmonic pad when moving across zones
    if (clampedZone !== this.currentZone) {
      this.currentZone = clampedZone;
      for (let i = 0; i < this.padOscs.length; i++) {
        this.padOscs[i].frequency.setTargetAtTime(harmony.padFreqs[i], now, 1.4);
      }
      this.padFilter.frequency.setTargetAtTime(harmony.filterHz, now, 1.2);
    }

    const targetPadVol = playing ? 0.095 : 0.055;
    this.padGain.gain.setTargetAtTime(targetPadVol, now, 0.8);

    // Gentle pentatonic harp / celesta phrases drifting through the forest
    this.harpTimer -= dt;
    if (this.harpTimer <= 0) {
      this.harpTimer = playing ? 1.85 + Math.random() * 1.95 : 2.8 + Math.random() * 2.2;
      const scale = harmony.scale;
      const idx = (this.motifStep + Math.floor(Math.random() * 3)) % scale.length;
      this.motifStep = (idx + 1) % scale.length;

      const note = scale[idx];
      this.playBellNote(note, playing ? 0.055 : 0.036, 2.2, 0, 0.72, 'triangle');

      // Occasional delicate answering harmonic note
      if (Math.random() > 0.45) {
        const answer = scale[(idx + 2) % scale.length];
        this.playBellNote(answer, playing ? 0.038 : 0.025, 1.8, 0.38, 0.8, 'sine');
      }
    }
  }

  public playJump(combo: number): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;
    const base = 310 + Math.min(3, Math.max(0, combo)) * 58;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.85, now + 0.14);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.2);

    // Tiny airy sparkle
    this.playBellNote(base * 2.5, 0.035, 0.16, 0.02, 0.35, 'triangle');
  }

  public playLand(impact: number): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus) return;

    const strength = Math.min(1, Math.max(0.15, impact / 18));
    const now = ctx.currentTime;

    // Soft velvety mossy thump
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118 + strength * 24, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.1);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.12 * strength, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(env);
    env.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.14);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420 + strength * 280;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.06 * strength, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.dryBus);
      src.start(now);
      src.stop(now + 0.1);
    }
  }

  public playSwap(catId: CatId): void {
    if (catId === 'ember') {
      // Warm amber fifth chime
      this.playBellNote(440.0, 0.085, 0.42, 0, 0.55, 'triangle');
      this.playBellNote(659.25, 0.075, 0.5, 0.055, 0.65, 'sine');
    } else {
      // Luminous lilac shimmering bell
      this.playBellNote(493.88, 0.08, 0.42, 0, 0.6, 'sine');
      this.playBellNote(739.99, 0.075, 0.52, 0.055, 0.72, 'sine');
      this.playBellNote(987.77, 0.045, 0.55, 0.1, 0.75, 'triangle');
    }
  }

  public playRopeGrab(mode: 'hold' | 'climb'): void {
    if (mode === 'hold') {
      // Grounded pulley anchor pluck
      this.playBellNote(246.94, 0.09, 0.3, 0, 0.4, 'triangle');
      this.playBellNote(369.99, 0.07, 0.35, 0.045, 0.45, 'sine');
    } else {
      // Bright rising luminous vine catch
      this.playBellNote(392.0, 0.08, 0.28, 0, 0.45, 'sine');
      this.playBellNote(587.33, 0.075, 0.38, 0.05, 0.55, 'triangle');
    }
  }

  public playLatch(): void {
    // Ancient rune crystal permanent lock arpeggio
    const notes = [440.0, 554.37, 659.25, 880.0];
    notes.forEach((f, idx) => {
      this.playBellNote(f, 0.085, 0.85, idx * 0.065, 0.78, idx % 2 === 0 ? 'triangle' : 'sine');
    });
  }

  public playCatBoost(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    // Springy harmonic leap chirp
    const notes = [392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      this.playBellNote(f, 0.078, 0.42, idx * 0.04, 0.55, 'sine');
    });
  }

  public playBashAim(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    osc.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playBashLaunch(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;

    // Energetic luminous burst + whoosh
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.22);
    env.gain.setValueAtTime(0.14, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.27);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.2);
      bp.Q.value = 1.4;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.dryBus);
      src.start(now);
      src.stop(now + 0.24);
    }

    this.playBellNote(880.0, 0.075, 0.5, 0.015, 0.72, 'sine');
  }

  public playFragment(count: number): void {
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const base = pentatonic[Math.max(0, count - 1) % pentatonic.length];
    this.playBellNote(base, 0.09, 0.65, 0, 0.75, 'sine');
    this.playBellNote(base * 1.5, 0.05, 0.75, 0.06, 0.8, 'triangle');
  }

  public playCheckpoint(): void {
    const chord = [293.66, 440.0, 554.37, 659.25, 880.0];
    chord.forEach((f, idx) => {
      this.playBellNote(f, 0.08, 1.35, idx * 0.075, 0.85, 'sine');
    });
  }

  public playHurt(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.28);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playVictory(): void {
    // Radiant D major9 sanctuary restoration fanfare
    const melody = [
      { f: 293.66, t: 0.0, d: 2.2 },
      { f: 440.0, t: 0.12, d: 2.1 },
      { f: 554.37, t: 0.24, d: 2.0 },
      { f: 659.25, t: 0.38, d: 2.2 },
      { f: 739.99, t: 0.54, d: 2.3 },
      { f: 880.0, t: 0.72, d: 2.6 },
      { f: 1174.66, t: 0.92, d: 3.0 },
    ];
    for (const note of melody) {
      this.playBellNote(note.f, 0.095, note.d, note.t, 0.88, 'triangle');
      this.playBellNote(note.f * 0.5, 0.05, note.d, note.t, 0.65, 'sine');
    }
  }
}
