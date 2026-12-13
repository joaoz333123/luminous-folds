import type { NarrationClipId, NarrationManifest } from '../types';

const DEFAULT_MANIFEST_URL = '/assets/narration/manifest.json';
const BASE_VOLUME = 0.92;
const FADE_TICK_MS = 16;

type PlayingListener = (playing: boolean) => void;

/**
 * Plays pre-generated PT-BR Gemini TTS narration clips from /assets/narration/manifest.json.
 * Guarantees single-voice playback (no overlap), smooth fade-out on skip/stop,
 * silent fallback in headless/offline environments, and playing-state hooks for music ducking.
 */
export class NarrationPlayer {
  private readonly manifestUrl: string;
  private manifest: NarrationManifest | null = null;
  private clipDurations: Partial<Record<NarrationClipId, number>> = {};
  private audioCache = new Map<NarrationClipId, HTMLAudioElement>();
  private fadeTimers = new Map<HTMLAudioElement, ReturnType<typeof setInterval>>();

  private activeAudio: HTMLAudioElement | null = null;
  private activeClipId: NarrationClipId | null = null;
  private playing = false;
  private muted = false;
  private masterMuted = false;

  private listeners = new Set<PlayingListener>();

  constructor(manifestUrl = DEFAULT_MANIFEST_URL) {
    this.manifestUrl = manifestUrl;
  }

  public async loadManifest(): Promise<NarrationManifest | null> {
    if (typeof fetch !== 'function') {
      return null;
    }

    try {
      const response = await fetch(this.manifestUrl, { cache: 'no-cache' });
      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as NarrationManifest | null;
      if (!data || typeof data !== 'object' || !data.clips) {
        return null;
      }

      this.manifest = data;
      this.clipDurations = {};

      const entries = Object.entries(data.clips) as Array<
        [NarrationClipId, { url: string; durationSec: number; text: string } | undefined]
      >;

      for (const [clipId, meta] of entries) {
        if (!meta || typeof meta.url !== 'string') continue;
        if (typeof meta.durationSec === 'number' && Number.isFinite(meta.durationSec) && meta.durationSec > 0) {
          this.clipDurations[clipId] = meta.durationSec;
        }
        if (clipId.startsWith('prologue_')) {
          this.preloadClip(clipId, meta.url);
        }
      }

      return this.manifest;
    } catch {
      // Safe silent fallback when offline, missing assets, or running in headless unit tests
      return null;
    }
  }

  public getClipDurations(): Partial<Record<NarrationClipId, number>> {
    return { ...this.clipDurations };
  }

  public play(clipId: NarrationClipId): void {
    // Always stop previous voice immediately so narrations never overlap
    this.stop(0);

    if (this.muted || this.masterMuted) {
      return;
    }

    const meta = this.manifest?.clips?.[clipId];
    if (!meta?.url) {
      return;
    }

    const audio = this.getOrCreateAudio(clipId, meta.url);
    if (!audio) {
      return;
    }

    this.cancelFade(audio);

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = BASE_VOLUME;
      audio.muted = false;
    } catch {
      // Ignore media seek errors on unloaded elements
    }

    this.activeAudio = audio;
    this.activeClipId = clipId;
    this.notifyPlaying(true);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Browser autoplay policy blocked audio before user gesture — undo ducking cleanly
          if (this.activeAudio === audio) {
            this.activeAudio = null;
            this.activeClipId = null;
            this.notifyPlaying(false);
          }
        });
      }
    } catch {
      if (this.activeAudio === audio) {
        this.activeAudio = null;
        this.activeClipId = null;
        this.notifyPlaying(false);
      }
    }
  }

  public stop(fadeMs = 140): void {
    const outgoing = this.activeAudio;
    this.activeAudio = null;
    this.activeClipId = null;
    this.notifyPlaying(false);

    if (!outgoing) return;

    this.cancelFade(outgoing);

    if (fadeMs <= 0 || typeof setInterval !== 'function') {
      this.haltElement(outgoing);
      return;
    }

    const startVol = Math.max(0, Math.min(1, outgoing.volume));
    if (startVol <= 0.01 || outgoing.paused) {
      this.haltElement(outgoing);
      return;
    }

    const steps = Math.max(1, Math.round(fadeMs / FADE_TICK_MS));
    let step = 0;

    const timer = setInterval(() => {
      step += 1;
      const ratio = Math.max(0, 1 - step / steps);
      try {
        outgoing.volume = startVol * ratio;
      } catch {
        // Ignore volume assignment errors
      }

      if (step >= steps) {
        this.cancelFade(outgoing);
        this.haltElement(outgoing);
      }
    }, FADE_TICK_MS);

    this.fadeTimers.set(outgoing, timer);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.muted || this.masterMuted) {
      this.stop(80);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMasterMuted(muted: boolean): void {
    this.masterMuted = muted;
    if (this.muted || this.masterMuted) {
      this.stop(80);
    }
  }

  public onPlayingChange(cb: PlayingListener): void {
    this.listeners.add(cb);
  }

  public getActiveClipId(): NarrationClipId | null {
    return this.activeClipId;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  private preloadClip(clipId: NarrationClipId, url: string): void {
    this.getOrCreateAudio(clipId, url);
  }

  private getOrCreateAudio(
    clipId: NarrationClipId,
    url: string,
  ): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') {
      return null;
    }

    const cached = this.audioCache.get(clipId);
    if (cached) return cached;

    try {
      const audio = new Audio(url);
      audio.preload = clipId.startsWith('prologue_') ? 'auto' : 'metadata';
      audio.volume = BASE_VOLUME;

      audio.addEventListener('loadedmetadata', () => {
        if (
          !this.clipDurations[clipId] &&
          Number.isFinite(audio.duration) &&
          audio.duration > 0
        ) {
          this.clipDurations[clipId] = audio.duration;
        }
      });

      const handleEndedOrError = (): void => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
          this.activeClipId = null;
          this.notifyPlaying(false);
        }
      };

      audio.addEventListener('ended', handleEndedOrError);
      audio.addEventListener('error', handleEndedOrError);

      this.audioCache.set(clipId, audio);
      return audio;
    } catch {
      return null;
    }
  }

  private cancelFade(audio: HTMLAudioElement): void {
    const existing = this.fadeTimers.get(audio);
    if (existing !== undefined) {
      clearInterval(existing);
      this.fadeTimers.delete(audio);
    }
  }

  private haltElement(audio: HTMLAudioElement): void {
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = BASE_VOLUME;
    } catch {
      // Ignore pause/reset errors on detached audio elements
    }
  }

  private notifyPlaying(next: boolean): void {
    if (this.playing === next) return;
    this.playing = next;
    for (const cb of this.listeners) {
      try {
        cb(next);
      } catch {
        // Isolate listener failures
      }
    }
  }
}
