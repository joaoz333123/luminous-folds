import type { CatId } from '../types';

interface ZoneHarmony {
  padFreqs: [number, number, number];
  scale: number[];
  filterHz: number;
  harpTempo: number;
  padGainMult: number;
}

// Gareth-Coker-inspired nocturnal forest harmonies across all 8 continuous zones (Hz)
const ZONE_HARMONIES: ZoneHarmony[] = [
  // Zone 0: Clareira do Despertar — cold wistful awakening (D minor / Fmaj9)
  {
    padFreqs: [146.83, 220.0, 261.63], // D3, A3, C4
    scale: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99],
    filterHz: 500,
    harpTempo: 1.0,
    padGainMult: 1.0,
  },
  // Zone 1: Bosque das Teias Baixas — tense silken suspense (B minor / Phrygian tint)
  {
    padFreqs: [123.47, 185.0, 261.63], // B2, F#3, C4
    scale: [246.94, 261.63, 293.66, 369.99, 392.0, 493.88, 523.25, 587.33],
    filterHz: 460,
    harpTempo: 0.9,
    padGainMult: 0.95,
  },
  // Zone 2: Ravina das Cordas Luminosas — luminous sisters' waltz (E Dorian / Gmaj7)
  {
    padFreqs: [164.81, 246.94, 293.66], // E3, B3, D4
    scale: [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 739.99, 783.99, 880.0],
    filterHz: 620,
    harpTempo: 1.12,
    padGainMult: 1.0,
  },
  // Zone 3: Caverna dos Espelhos — melancholic crystalline mirrors (C# minor / E shimmer)
  {
    padFreqs: [138.59, 207.65, 246.94], // C#3, G#3, B3
    scale: [277.18, 329.63, 369.99, 415.3, 493.88, 554.37, 659.25, 830.61],
    filterHz: 700,
    harpTempo: 0.94,
    padGainMult: 0.98,
  },
  // Zone 4: Brejo dos Esporos e Geada — somber frost marsh (A minor low drone)
  {
    padFreqs: [110.0, 164.81, 196.0], // A2, E3, G3
    scale: [220.0, 246.94, 261.63, 329.63, 349.23, 440.0, 493.88, 523.25],
    filterHz: 410,
    harpTempo: 0.82,
    padGainMult: 1.05,
  },
  // Zone 5: Copas da Tempestade — soaring epic treetop winds (G Lydian)
  {
    padFreqs: [196.0, 293.66, 369.99], // G3, D4, F#4
    scale: [392.0, 440.0, 493.88, 554.37, 587.33, 659.25, 739.99, 783.99, 987.77],
    filterHz: 760,
    harpTempo: 1.24,
    padGainMult: 1.02,
  },
  // Zone 6: Limiar da Tecelã — urgent boss climax (D harmonic minor)
  {
    padFreqs: [146.83, 174.61, 220.0], // D3, F3, A3
    scale: [293.66, 329.63, 349.23, 440.0, 466.16, 554.37, 587.33, 698.46],
    filterHz: 650,
    harpTempo: 1.48,
    padGainMult: 1.08,
  },
  // Zone 7: Santuário da Árvore Ancestral — radiant Dmaj9 catharsis
  {
    padFreqs: [146.83, 220.0, 277.18], // D3, A3, C#4
    scale: [293.66, 329.63, 369.99, 440.0, 493.88, 554.37, 587.33, 659.25, 739.99, 880.0],
    filterHz: 820,
    harpTempo: 1.08,
    padGainMult: 1.06,
  },
];

const NARRATION_DUCK_GAIN = 0.42;

export class SoundEngine {
  public muted = false;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private padGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;

  private currentZone = 0;
  private harpTimer = 1.2;
  private motifStep = 0;
  private initialized = false;
  private narrationDucked = false;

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

    // Dedicated music bus so narration audio ducking smoothly lowers pad & harp without dulling SFX
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.narrationDucked ? NARRATION_DUCK_GAIN : 1.0;
    this.musicBus.connect(this.dryBus);

    const musicReverb = ctx.createGain();
    musicReverb.gain.value = 0.75;
    this.musicBus.connect(musicReverb);
    musicReverb.connect(this.reverbSend);

    // Warm continuous atmospheric forest pad (3 softly detuned voices)
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = ZONE_HARMONIES[0].filterHz;
    this.padFilter.Q.value = 0.9;

    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.0001;
    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.musicBus);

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

    // Reusable 1.2s white noise buffer for footsteps, purrs, hisses, slashes, and explosions
    const len = Math.floor(ctx.sampleRate * 1.2);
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

  /**
   * Smoothly ducks ambient music to ~42% while Gemini TTS narration plays,
   * and restores it softly when narration ends.
   */
  public setNarrationDucking(active: boolean): void {
    this.narrationDucked = active;
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const target = active ? NARRATION_DUCK_GAIN : 1.0;
    const timeConstant = active ? 0.16 : 0.38;
    this.musicBus.gain.setTargetAtTime(target, now, timeConstant);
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
    routeToMusicBus = false,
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
    env.gain.linearRampToValueAtTime(Math.max(0.0002, volume), t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);

    if (routeToMusicBus && this.musicBus) {
      env.connect(this.musicBus);
    } else {
      env.connect(this.dryBus);
      if (reverbAmt > 0) {
        const send = ctx.createGain();
        send.gain.value = reverbAmt;
        env.connect(send);
        send.connect(this.reverbSend);
      }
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

    // Smoothly morph harmonic pad when moving across the 8 zones
    if (clampedZone !== this.currentZone) {
      this.currentZone = clampedZone;
      for (let i = 0; i < this.padOscs.length; i++) {
        this.padOscs[i].frequency.setTargetAtTime(harmony.padFreqs[i], now, 1.4);
      }
      this.padFilter.frequency.setTargetAtTime(harmony.filterHz, now, 1.2);
    }

    const basePadVol = playing ? 0.095 : 0.055;
    this.padGain.gain.setTargetAtTime(basePadVol * harmony.padGainMult, now, 0.8);

    // Gentle zone-colored harp / celesta phrases drifting through the forest
    this.harpTimer -= dt * harmony.harpTempo;
    if (this.harpTimer <= 0) {
      this.harpTimer = playing ? 1.85 + Math.random() * 1.95 : 2.8 + Math.random() * 2.2;
      const scale = harmony.scale;
      const idx = (this.motifStep + Math.floor(Math.random() * 3)) % scale.length;
      this.motifStep = (idx + 1) % scale.length;

      const note = scale[idx];
      this.playBellNote(note, playing ? 0.055 : 0.036, 2.2, 0, 0.72, 'triangle', true);

      // Occasional delicate answering harmonic note
      if (Math.random() > 0.45) {
        const answer = scale[(idx + 2) % scale.length];
        this.playBellNote(answer, playing ? 0.038 : 0.025, 1.8, 0.38, 0.8, 'sine', true);
      }
    }
  }

  // =========================================================================
  // Cutscene Emotional Leitmotifs
  // =========================================================================

  public playCutsceneCue(cue: string): void {
    const ctx = this.readyCtx;
    if (!ctx) return;

    switch (cue) {
      case 'prologue': {
        // Solemn D minor memory opening into warm Fmaj9 spark
        const notes = [
          { f: 293.66, t: 0.0, d: 2.0, v: 0.055 },
          { f: 349.23, t: 0.42, d: 1.9, v: 0.05 },
          { f: 440.0, t: 0.86, d: 2.1, v: 0.052 },
          { f: 523.25, t: 1.45, d: 2.4, v: 0.048 },
          { f: 659.25, t: 2.05, d: 2.8, v: 0.044 },
        ];
        for (const n of notes) {
          this.playBellNote(n.f, n.v, n.d, n.t, 0.78, 'triangle', true);
        }
        break;
      }
      case 'scene1': {
        // Sparse awakening harp blooming into warm fifth chord
        this.playBellNote(293.66, 0.055, 1.8, 0.0, 0.7, 'triangle', true);
        this.playBellNote(440.0, 0.05, 1.9, 0.28, 0.75, 'sine', true);
        this.playBellNote(587.33, 0.055, 2.2, 0.56, 0.8, 'triangle', true);
        this.playBellNote(659.25, 0.045, 2.4, 0.85, 0.82, 'sine', true);
        break;
      }
      case 'scene2': {
        // Tense low pizzicato + subtle wood tap (spider suspense -> cleverness)
        const pizz = [246.94, 261.63, 246.94, 369.99];
        pizz.forEach((f, idx) => {
          this.playBellNote(f, 0.06, 0.32, idx * 0.24, 0.35, 'triangle', true);
        });
        this.playBellNote(493.88, 0.045, 1.2, 1.05, 0.65, 'sine', true);
        break;
      }
      case 'scene3': {
        // Intimate celesta waltz motif (the sisters' playful bond)
        const waltz = [
          { f: 493.88, t: 0.0 },
          { f: 587.33, t: 0.28 },
          { f: 659.25, t: 0.56 },
          { f: 783.99, t: 0.88 },
          { f: 659.25, t: 1.24 },
          { f: 739.99, t: 1.56 },
        ];
        for (const n of waltz) {
          this.playBellNote(n.f, 0.052, 1.45, n.t, 0.78, 'sine', true);
        }
        break;
      }
      case 'scene4': {
        // Melancholic silver-water lullaby (Mirela's reflection in C# minor)
        const reflection = [
          { f: 554.37, t: 0.0 },
          { f: 493.88, t: 0.46 },
          { f: 415.3, t: 0.94 },
          { f: 659.25, t: 1.52 },
          { f: 830.61, t: 2.02 },
        ];
        for (const n of reflection) {
          this.playBellNote(n.f, 0.046, 2.3, n.t, 0.88, 'sine', true);
        }
        break;
      }
      case 'scene5': {
        // Somber low frost drone rising into resolute fifth
        this.playBellNote(110.0, 0.07, 2.6, 0.0, 0.65, 'triangle', true);
        this.playBellNote(220.0, 0.055, 2.1, 0.35, 0.7, 'sine', true);
        this.playBellNote(261.63, 0.045, 1.9, 0.85, 0.72, 'triangle', true);
        this.playBellNote(329.63, 0.055, 2.4, 1.38, 0.78, 'sine', true);
        break;
      }
      case 'scene6': {
        // Soaring high-octave sisters' theme crescendo in G Lydian
        const soar = [392.0, 493.88, 587.33, 739.99, 783.99, 987.77];
        soar.forEach((f, idx) => {
          this.playBellNote(f, 0.045 + idx * 0.005, 1.9, idx * 0.17, 0.82, 'triangle', true);
        });
        break;
      }
      case 'scene7': {
        // Urgent rhythmic boss arena ostinato + deep toll
        this.playBellNote(146.83, 0.08, 1.9, 0.0, 0.65, 'triangle', true);
        const ostinato = [293.66, 349.23, 440.0, 466.16, 440.0, 554.37];
        ostinato.forEach((f, idx) => {
          this.playBellNote(f, 0.055, 0.55, 0.18 + idx * 0.18, 0.52, 'triangle', true);
        });
        break;
      }
      case 'scene8': {
        // Brief breath of silence -> radiant open Dmaj9 silver harp -> warm purr
        const catharsis = [
          { f: 293.66, t: 0.55, d: 3.0 },
          { f: 440.0, t: 0.85, d: 2.9 },
          { f: 554.37, t: 1.15, d: 2.8 },
          { f: 659.25, t: 1.48, d: 3.0 },
          { f: 739.99, t: 1.85, d: 3.1 },
          { f: 880.0, t: 2.25, d: 3.3 },
        ];
        for (const n of catharsis) {
          this.playBellNote(n.f, 0.058, n.d, n.t, 0.88, 'sine', true);
        }
        this.playPurr(2.0);
        break;
      }
      default: {
        this.playBellNote(440.0, 0.045, 1.4, 0, 0.7, 'sine', true);
        this.playBellNote(659.25, 0.04, 1.6, 0.25, 0.75, 'sine', true);
        break;
      }
    }
  }

  // =========================================================================
  // Formant-Synthesized Feline Vocalizations & Actions
  // =========================================================================

  /**
   * Formant-filtered feline meow:
   * - Beatriz ('beatriz'): warm, bold, fuller-bodied amber tabby call
   * - Serena ('serena'): higher, crystalline, musical trilled moonlight call
   */
  public playMeow(catId: CatId): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;
    const isBeatriz = catId === 'beatriz';
    const dur = isBeatriz ? 0.34 : 0.38;

    const glottal = ctx.createOscillator();
    glottal.type = isBeatriz ? 'sawtooth' : 'triangle';

    // Characteristic feline pitch contour: rise -> vowel peak -> gentle tail
    if (isBeatriz) {
      glottal.frequency.setValueAtTime(410, now);
      glottal.frequency.exponentialRampToValueAtTime(645, now + 0.085);
      glottal.frequency.exponentialRampToValueAtTime(565, now + 0.21);
      glottal.frequency.exponentialRampToValueAtTime(395, now + dur);
    } else {
      glottal.frequency.setValueAtTime(560, now);
      glottal.frequency.exponentialRampToValueAtTime(890, now + 0.08);
      glottal.frequency.exponentialRampToValueAtTime(950, now + 0.17);
      glottal.frequency.exponentialRampToValueAtTime(755, now + dur);

      // Delicate musical trill LFO for Serena
      const trill = ctx.createOscillator();
      const trillDepth = ctx.createGain();
      trill.type = 'sine';
      trill.frequency.setValueAtTime(19, now);
      trillDepth.gain.setValueAtTime(22, now);
      trill.connect(trillDepth);
      trillDepth.connect(glottal.frequency);
      trill.start(now);
      trill.stop(now + dur + 0.04);
    }

    // Two parallel vocal-tract bandpass formants (F1 & F2)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = isBeatriz ? 4.2 : 5.0;
    f1.frequency.setValueAtTime(isBeatriz ? 680 : 840, now);
    f1.frequency.exponentialRampToValueAtTime(isBeatriz ? 1080 : 1320, now + 0.1);
    f1.frequency.exponentialRampToValueAtTime(isBeatriz ? 700 : 920, now + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = isBeatriz ? 5.0 : 5.6;
    f2.frequency.setValueAtTime(isBeatriz ? 1520 : 1960, now);
    f2.frequency.exponentialRampToValueAtTime(isBeatriz ? 2280 : 2880, now + 0.12);
    f2.frequency.exponentialRampToValueAtTime(isBeatriz ? 1420 : 2060, now + dur);

    const f1Gain = ctx.createGain();
    f1Gain.gain.value = 0.85;
    const f2Gain = ctx.createGain();
    f2Gain.gain.value = isBeatriz ? 0.48 : 0.62;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(isBeatriz ? 0.16 : 0.145, now + 0.032);
    env.gain.setValueAtTime(isBeatriz ? 0.14 : 0.13, now + dur * 0.62);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    glottal.connect(f1);
    glottal.connect(f2);
    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);

    env.connect(this.dryBus);
    const revSend = ctx.createGain();
    revSend.gain.value = isBeatriz ? 0.42 : 0.64;
    env.connect(revSend);
    revSend.connect(this.reverbSend);

    glottal.start(now);
    glottal.stop(now + dur + 0.04);

    // Subtle emotional aura sparkle
    if (isBeatriz) {
      this.playBellNote(587.33, 0.028, 0.34, 0.02, 0.4, 'triangle');
    } else {
      this.playBellNote(1174.66, 0.034, 0.48, 0.025, 0.68, 'sine');
    }
  }

  /**
   * Feline warning growl/snarl with 30Hz throat-flutter LFO + filtered hiss burst.
   */
  public playGrowl(catId: CatId): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;
    const isBeatriz = catId === 'beatriz';
    const dur = 0.36;

    // Low raspy carrier modulated at 30Hz
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(isBeatriz ? 132 : 162, now);
    osc.frequency.exponentialRampToValueAtTime(isBeatriz ? 104 : 132, now + dur);

    const lfo = ctx.createOscillator();
    const lfoPitch = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(30, now);
    lfoPitch.gain.setValueAtTime(18, now);
    lfo.connect(lfoPitch);
    lfoPitch.connect(osc.frequency);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(isBeatriz ? 620 : 820, now);
    formant.Q.value = 2.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.145, now + 0.025);
    env.gain.setValueAtTime(0.125, now + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(formant);
    formant.connect(env);
    env.connect(this.dryBus);

    const send = ctx.createGain();
    send.gain.value = 0.25;
    env.connect(send);
    send.connect(this.reverbSend);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);

    // Sharp feline hiss layer
    if (this.noiseBuffer) {
      const hiss = ctx.createBufferSource();
      hiss.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isBeatriz ? 2700 : 3400, now);
      bp.frequency.exponentialRampToValueAtTime(isBeatriz ? 1850 : 2400, now + 0.28);
      bp.Q.value = 1.6;

      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.0001, now);
      hGain.gain.linearRampToValueAtTime(0.1, now + 0.02);
      hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      hiss.connect(bp);
      bp.connect(hGain);
      hGain.connect(this.dryBus);
      hiss.start(now);
      hiss.stop(now + 0.32);
    }
  }

  /**
   * Swift luminous claw slash (Beatriz warm amber swipe vs Serena lunar spin-arc).
   */
  public playAttack(catId: CatId): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;
    const isBeatriz = catId === 'beatriz';

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isBeatriz ? 2600 : 3400, now);
      bp.frequency.exponentialRampToValueAtTime(isBeatriz ? 680 : 1050, now + 0.14);
      bp.Q.value = 1.8;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.15, now + 0.012);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.dryBus);
      src.start(now);
      src.stop(now + 0.18);
    }

    // Crisp luminous claw transient
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = isBeatriz ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isBeatriz ? 780 : 1040, now);
    osc.frequency.exponentialRampToValueAtTime(isBeatriz ? 240 : 360, now + 0.13);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.095, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /**
   * Warm comforting feline purr modulated at 26Hz (revive lick & idle grooming).
   */
  public playPurr(durationSec = 1.1): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.35, Math.min(3.5, durationSec));

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'triangle';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(52, now);
    oscB.frequency.setValueAtTime(78, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(210, now);

    // 26Hz amplitude modulation giving authentic chest-rumble cadence
    const ampMod = ctx.createGain();
    ampMod.gain.setValueAtTime(0.55, now);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, now);
    lfoGain.gain.setValueAtTime(0.42, now);
    lfo.connect(lfoGain);
    lfoGain.connect(ampMod.gain);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + Math.min(0.18, dur * 0.25));
    env.gain.setValueAtTime(0.1, now + Math.max(0.2, dur - 0.28));
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(ampMod);
    ampMod.connect(env);
    env.connect(this.dryBus);

    oscA.start(now);
    oscB.start(now);
    lfo.start(now);
    oscA.stop(now + dur + 0.05);
    oscB.stop(now + dur + 0.05);
    lfo.stop(now + dur + 0.05);

    // Soft velvety breath rumble
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;

      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'lowpass';
      nFilter.frequency.setValueAtTime(240, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.04, now + 0.16);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(ampMod);

      noise.start(now);
      noise.stop(now + dur + 0.05);
    }
  }

  // =========================================================================
  // Puzzle, Environment, Combat & Boss SFX
  // =========================================================================

  public playBellRing(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    // Resonant forest acoustic bell with crystalline metallic partials
    const base = 659.25; // E5
    const partials: Array<[number, number, number]> = [
      [1.0, 0.11, 1.85],
      [2.0, 0.055, 1.4],
      [2.756, 0.038, 1.1],
      [4.07, 0.022, 0.78],
    ];
    for (const [ratio, vol, dur] of partials) {
      this.playBellNote(base * ratio, vol, dur, 0, 0.85, 'sine');
    }
  }

  public playCrateDrop(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    // Vine snap pluck
    this.playBellNote(340, 0.08, 0.12, 0, 0.25, 'triangle');

    // Brief falling whoosh
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now + 0.02);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.26);

    env.gain.setValueAtTime(0.0001, now + 0.02);
    env.gain.linearRampToValueAtTime(0.065, now + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(env);
    env.connect(this.dryBus);
    osc.start(now + 0.02);
    osc.stop(now + 0.3);
  }

  public playCrateSmash(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;

    // Heavy wooden thud
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.28);

    // Splintering crunch
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.frequency.exponentialRampToValueAtTime(320, now + 0.22);
      bp.Q.value = 1.1;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.18, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.dryBus);
      src.start(now);
      src.stop(now + 0.26);
    }
  }

  public playExplosion(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;

    // Deep sub-bass boom
    const sub = ctx.createOscillator();
    const subEnv = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(96, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.45);

    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.linearRampToValueAtTime(0.24, now + 0.012);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    sub.connect(subEnv);
    subEnv.connect(this.dryBus);
    subEnv.connect(this.reverbSend);
    sub.start(now);
    sub.stop(now + 0.52);

    // Sweeping filtered spore-blast roar
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2100, now);
      lp.frequency.exponentialRampToValueAtTime(190, now + 0.44);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      src.connect(lp);
      lp.connect(nGain);
      nGain.connect(this.dryBus);
      nGain.connect(this.reverbSend);
      src.start(now);
      src.stop(now + 0.48);
    }
  }

  public playEnemyHit(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(env);
    env.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.18);

    // Crisp luminous confirmation ping
    this.playBellNote(740, 0.055, 0.24, 0.015, 0.45, 'sine');
  }

  public playShieldClang(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    // Metallic obsidian carapace deflection
    const partials: Array<[number, number]> = [
      [915, 0.095],
      [1388, 0.07],
      [2110, 0.048],
    ];
    for (const [freq, vol] of partials) {
      this.playBellNote(freq, vol, 0.24, 0, 0.35, 'triangle');
    }
  }

  public playDownedHeartbeat(): void {
    const ctx = this.readyCtx;
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    const beats = [
      { offset: 0.0, f0: 68, f1: 44, vol: 0.15 },
      { offset: 0.22, f0: 62, f1: 39, vol: 0.11 },
    ];

    for (const beat of beats) {
      const t0 = now + beat.offset;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(beat.f0, t0);
      osc.frequency.exponentialRampToValueAtTime(beat.f1, t0 + 0.14);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(beat.vol, t0 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

      osc.connect(env);
      env.connect(this.dryBus);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    }
  }

  public playReviveChime(): void {
    const notes = [349.23, 440.0, 523.25, 698.46, 880.0];
    notes.forEach((f, idx) => {
      this.playBellNote(f, 0.085, 1.05, idx * 0.06, 0.82, idx % 2 === 0 ? 'sine' : 'triangle');
    });
    this.playPurr(0.75);
  }

  public playBossDefeat(): void {
    this.playExplosion();

    // Purifying Dmaj9 cascade celebrating the defeat of Tecelã-Raiz
    const cascade = [
      { f: 293.66, t: 0.18, d: 2.0 },
      { f: 369.99, t: 0.32, d: 2.0 },
      { f: 440.0, t: 0.46, d: 2.1 },
      { f: 554.37, t: 0.62, d: 2.2 },
      { f: 659.25, t: 0.78, d: 2.3 },
      { f: 880.0, t: 0.96, d: 2.6 },
      { f: 1174.66, t: 1.16, d: 3.0 },
    ];
    for (const n of cascade) {
      this.playBellNote(n.f, 0.09, n.d, n.t, 0.88, 'triangle');
      this.playBellNote(n.f * 0.5, 0.048, n.d, n.t, 0.65, 'sine');
    }
  }

  // =========================================================================
  // Core Movement, Co-op & Progression SFX
  // =========================================================================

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
    if (catId === 'beatriz') {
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
