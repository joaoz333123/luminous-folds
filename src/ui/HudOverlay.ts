import type { CatId, GameHudSnapshot } from '../types';

export interface HudCallbacks {
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onRespawn: () => void;
  onToggleMute: () => void;
  onSwapCat: () => void;
}

const FOLD_CAT_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M5.5 11.2c-.2-2.2.8-4.4 2.7-5.3 1-.5 2.1-.3 2.8.4.7-.2 1.4-.2 2.1 0 .7-.7 1.8-.9 2.8-.4 1.9.9 2.9 3.1 2.7 5.3 1.1 1.4 1.4 3.4.5 5.1-1.1 2-3.7 3.2-7.1 3.2s-6-1.2-7.1-3.2c-.9-1.7-.6-3.7.6-5.1Zm3.6 1.5a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3Zm5.8 0a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3Zm-2.9 2.2c-.5 0-.9.3-.9.7s.4.8.9.8.9-.4.9-.8-.4-.7-.9-.7Z"/>
</svg>`;

const ICON_SOUND_ON = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
  <path d="M15.5 8.5a5 5 0 0 1 0 7"></path>
  <path d="M18.8 5.2a9.5 9.5 0 0 1 0 13.6"></path>
</svg>`;

const ICON_SOUND_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
  <line x1="22" y1="9" x2="16" y2="15"></line>
  <line x1="16" y1="9" x2="22" y2="15"></line>
</svg>`;

const ICON_PAUSE = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="6" y="5" width="4" height="14" rx="1"></rect>
  <rect x="14" y="5" width="4" height="14" rx="1"></rect>
</svg>`;

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export class HudOverlay {
  private readonly callbacks: HudCallbacks;

  // Screen containers
  private readonly titleScreen: HTMLElement;
  private readonly hudLayer: HTMLElement;
  private readonly pauseDialog: HTMLDialogElement;
  private readonly victoryScreen: HTMLElement;

  // Playing HUD dynamic refs
  private readonly emberCard: HTMLButtonElement;
  private readonly lumiCard: HTMLButtonElement;
  private readonly emberStatusEl: HTMLElement;
  private readonly lumiStatusEl: HTMLElement;
  private readonly fragmentChip: HTMLElement;
  private readonly fragmentCountEl: HTMLElement;
  private readonly zoneChipEl: HTMLElement;
  private readonly backendTextEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;

  // Zone banner
  private readonly zoneBanner: HTMLElement;
  private readonly zoneBannerTitle: HTMLElement;
  private readonly zoneBannerSub: HTMLElement;

  // Bottom stack
  private readonly sanctuaryMeter: HTMLElement;
  private readonly sanctuaryPctEl: HTMLElement;
  private readonly sanctuaryFillEl: HTMLElement;
  private readonly interactionPromptEl: HTMLElement;
  private readonly interactionTextEl: HTMLElement;
  private readonly hintBanner: HTMLElement;
  private readonly hintTitleEl: HTMLElement;
  private readonly hintKeysEl: HTMLElement;

  // Victory dynamic refs
  private readonly victoryTimeEl: HTMLElement;
  private readonly victoryFragsEl: HTMLElement;
  private readonly victoryDeathsEl: HTMLElement;

  // Diff cache to avoid needless DOM mutations per frame
  private lastScreen: GameHudSnapshot['screen'] | null = null;
  private lastActiveCat: CatId | null = null;
  private lastEmberStatus = '';
  private lastLumiStatus = '';
  private lastFragments = -1;
  private lastFragmentsTotal = -1;
  private lastZoneName = '';
  private lastBackendFps = '';
  private lastMuted: boolean | null = null;
  private lastPrompt: string | null = null;
  private lastHintKey = '';
  private lastSanctuaryPct = -1;
  private zoneBannerTimeout: number | null = null;
  private fragPulseTimeout: number | null = null;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    root.innerHTML = `
      <section class="title-screen" id="title-screen" aria-label="Tela inicial de Luminous Folds">
        <div class="title-folio">
          <div class="title-art-frame">
            <img src="/assets/kittens-key-art.jpg" alt="Ember e Lumi lado a lado na Floresta do Luar Partido" />
            <div class="title-art-caption" aria-hidden="true">
              <span class="tag-ember">Ember · Tabby Âmbar</span>
              <span class="tag-lumi">Lumi · Lilás Lunar</span>
            </div>
          </div>

          <div class="title-copy">
            <p class="title-eyebrow">Fábula Cooperativa 2.5D</p>
            <h1 class="title-heading">LUMINOUS FOLDS</h1>
            <p class="title-subtitle">Floresta do Luar Partido</p>

            <div class="storybook-rule" aria-hidden="true">
              <svg viewBox="0 0 12 12"><polygon points="6,0 12,6 6,12 0,6"/></svg>
              <span></span>
            </div>

            <ul class="title-controls" aria-label="Controles principais">
              <li><span class="keycap">A / D</span><span>Mover</span></li>
              <li><span class="keycap">Espaço</span><span>Pular / Parede</span></li>
              <li><span class="keycap">Tab</span><span>Trocar Gata</span></li>
              <li><span class="keycap">E</span><span>Corda / Agachar / Runa</span></li>
              <li><span class="keycap">Shift</span><span>Spirit Bash</span></li>
              <li><span class="keycap">F / R</span><span>Chamar / Checkpoint</span></li>
            </ul>

            <button type="button" id="btn-start" class="btn-storybook-primary">
              <span>Iniciar Jornada</span>
            </button>
          </div>
        </div>
      </section>

      <div class="hud-layer hud-hidden" id="playing-hud">
        <header class="hud-top-bar">
          <div class="cat-switcher" aria-label="Seleção de gatinha ativa">
            <button type="button" class="cat-card" data-cat="ember" id="card-ember" aria-pressed="true">
              <span class="cat-emblem">${FOLD_CAT_SVG}</span>
              <span class="cat-meta">
                <span class="cat-name-row">
                  <span class="cat-name">Ember</span>
                  <span class="cat-dot" aria-hidden="true"></span>
                </span>
                <span class="cat-status" id="status-ember">Ativa</span>
              </span>
            </button>

            <button type="button" class="swap-cue-btn" id="btn-swap-cue" aria-label="Alternar entre Ember e Lumi (Tab)">
              Tab
            </button>

            <button type="button" class="cat-card" data-cat="lumi" id="card-lumi" aria-pressed="false">
              <span class="cat-emblem">${FOLD_CAT_SVG}</span>
              <span class="cat-meta">
                <span class="cat-name-row">
                  <span class="cat-name">Lumi</span>
                  <span class="cat-dot" aria-hidden="true"></span>
                </span>
                <span class="cat-status" id="status-lumi">Aguardando</span>
              </span>
            </button>
          </div>

          <div class="hud-telemetry">
            <div class="hud-telemetry-row">
              <div class="stat-chip" id="fragment-chip" aria-label="Fragmentos Espirituais coletados">
                <span class="fragment-glyph" aria-hidden="true">✦</span>
                <span class="fragment-count" id="fragment-count">0 / 24</span>
              </div>

              <div class="stat-chip zone-chip" id="zone-chip">Clareira do Despertar</div>

              <button type="button" class="icon-btn" id="btn-mute" aria-label="Alternar áudio" aria-pressed="false">
                ${ICON_SOUND_ON}
              </button>

              <button type="button" class="icon-btn" id="btn-pause" aria-label="Pausar jogo (Esc)">
                ${ICON_PAUSE}
              </button>
            </div>

            <div class="backend-badge" aria-label="Motor gráfico e taxa de quadros">
              <span class="backend-dot" aria-hidden="true"></span>
              <span id="backend-fps-text">WebGPU · 60 FPS</span>
            </div>
          </div>
        </header>

        <div class="zone-banner" id="zone-banner" aria-live="polite">
          <h2 class="zone-banner-title" id="zone-banner-title"></h2>
          <p class="zone-banner-sub" id="zone-banner-sub"></p>
        </div>

        <footer class="hud-bottom-stack">
          <div class="sanctuary-meter" id="sanctuary-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Progresso de ativação do Santuário">
            <div class="sanctuary-label">
              <span>Restaurando a Árvore Ancestral</span>
              <span id="sanctuary-pct">0%</span>
            </div>
            <div class="sanctuary-track">
              <div class="sanctuary-fill" id="sanctuary-fill"></div>
            </div>
          </div>

          <div class="interaction-prompt" id="interaction-prompt" aria-live="polite">
            <span class="interaction-dot" aria-hidden="true"></span>
            <span id="interaction-text"></span>
          </div>

          <aside class="diegetic-hint" id="diegetic-hint" aria-label="Dica da floresta">
            <h2 class="diegetic-hint-title" id="hint-title"></h2>
            <p class="diegetic-hint-keys" id="hint-keys"></p>
          </aside>
        </footer>
      </div>

      <dialog class="pause-dialog" id="pause-dialog" aria-labelledby="pause-title">
        <div class="pause-inner">
          <div class="pause-header">
            <p class="pause-kicker">Floresta em Repouso</p>
            <h1 class="pause-title" id="pause-title">PAUSA</h1>
          </div>
          <div class="pause-actions">
            <button type="button" class="btn-storybook-primary" id="btn-resume" autofocus>Continuar</button>
            <button type="button" class="btn-storybook-secondary" id="btn-respawn">Voltar ao Checkpoint</button>
            <button type="button" class="btn-storybook-secondary" id="btn-restart-pause">Reiniciar Jornada</button>
          </div>
          <p class="pause-shortcut-note">Pressione Esc ou P para retornar à floresta</p>
        </div>
      </dialog>

      <section class="victory-screen hud-hidden" id="victory-screen" aria-label="Tela de vitória">
        <div class="victory-folio">
          <div class="victory-banner">
            <img src="/assets/kittens-key-art.jpg" alt="Ember e Lumi celebrando sob o luar restaurado" />
          </div>
          <p class="victory-kicker">Santuário Desperto</p>
          <h1 class="victory-title">LUZ RESTAURADA</h1>
          <p class="victory-story">
            Lado a lado sob a Árvore Ancestral, Ember e Lumi devolveram o brilho perdido à Floresta do Luar Partido.
          </p>
          <div class="victory-stats">
            <div class="victory-stat-cell">
              <span class="victory-stat-label">Tempo</span>
              <span class="victory-stat-value" id="victory-time">00:00</span>
            </div>
            <div class="victory-stat-cell">
              <span class="victory-stat-label">Fragmentos</span>
              <span class="victory-stat-value" id="victory-frags">0 / 24</span>
            </div>
            <div class="victory-stat-cell">
              <span class="victory-stat-label">Retornos</span>
              <span class="victory-stat-value" id="victory-deaths">0</span>
            </div>
          </div>
          <div class="victory-actions">
            <button type="button" class="btn-storybook-primary" id="btn-play-again">
              <span>Jogar Novamente</span>
            </button>
          </div>
        </div>
      </section>
    `;

    // Cache element references once
    this.titleScreen = root.querySelector('#title-screen') as HTMLElement;
    this.hudLayer = root.querySelector('#playing-hud') as HTMLElement;
    this.pauseDialog = root.querySelector('#pause-dialog') as HTMLDialogElement;
    this.victoryScreen = root.querySelector('#victory-screen') as HTMLElement;

    this.emberCard = root.querySelector('#card-ember') as HTMLButtonElement;
    this.lumiCard = root.querySelector('#card-lumi') as HTMLButtonElement;
    this.emberStatusEl = root.querySelector('#status-ember') as HTMLElement;
    this.lumiStatusEl = root.querySelector('#status-lumi') as HTMLElement;
    this.fragmentChip = root.querySelector('#fragment-chip') as HTMLElement;
    this.fragmentCountEl = root.querySelector('#fragment-count') as HTMLElement;
    this.zoneChipEl = root.querySelector('#zone-chip') as HTMLElement;
    this.backendTextEl = root.querySelector('#backend-fps-text') as HTMLElement;
    this.muteBtn = root.querySelector('#btn-mute') as HTMLButtonElement;

    this.zoneBanner = root.querySelector('#zone-banner') as HTMLElement;
    this.zoneBannerTitle = root.querySelector('#zone-banner-title') as HTMLElement;
    this.zoneBannerSub = root.querySelector('#zone-banner-sub') as HTMLElement;

    this.sanctuaryMeter = root.querySelector('#sanctuary-meter') as HTMLElement;
    this.sanctuaryPctEl = root.querySelector('#sanctuary-pct') as HTMLElement;
    this.sanctuaryFillEl = root.querySelector('#sanctuary-fill') as HTMLElement;
    this.interactionPromptEl = root.querySelector('#interaction-prompt') as HTMLElement;
    this.interactionTextEl = root.querySelector('#interaction-text') as HTMLElement;
    this.hintBanner = root.querySelector('#diegetic-hint') as HTMLElement;
    this.hintTitleEl = root.querySelector('#hint-title') as HTMLElement;
    this.hintKeysEl = root.querySelector('#hint-keys') as HTMLElement;

    this.victoryTimeEl = root.querySelector('#victory-time') as HTMLElement;
    this.victoryFragsEl = root.querySelector('#victory-frags') as HTMLElement;
    this.victoryDeathsEl = root.querySelector('#victory-deaths') as HTMLElement;

    this.bindEvents(root);
  }

  private bindEvents(root: HTMLElement): void {
    const startBtn = root.querySelector('#btn-start') as HTMLButtonElement;
    const swapCueBtn = root.querySelector('#btn-swap-cue') as HTMLButtonElement;
    const pauseBtn = root.querySelector('#btn-pause') as HTMLButtonElement;
    const resumeBtn = root.querySelector('#btn-resume') as HTMLButtonElement;
    const respawnBtn = root.querySelector('#btn-respawn') as HTMLButtonElement;
    const restartPauseBtn = root.querySelector('#btn-restart-pause') as HTMLButtonElement;
    const playAgainBtn = root.querySelector('#btn-play-again') as HTMLButtonElement;

    startBtn.addEventListener('click', () => {
      startBtn.blur();
      this.callbacks.onStart();
    });

    this.emberCard.addEventListener('click', () => {
      this.emberCard.blur();
      if (this.lastActiveCat !== 'ember') {
        this.callbacks.onSwapCat();
      }
    });

    this.lumiCard.addEventListener('click', () => {
      this.lumiCard.blur();
      if (this.lastActiveCat !== 'lumi') {
        this.callbacks.onSwapCat();
      }
    });

    swapCueBtn.addEventListener('click', () => {
      swapCueBtn.blur();
      this.callbacks.onSwapCat();
    });

    this.muteBtn.addEventListener('click', () => {
      this.muteBtn.blur();
      this.callbacks.onToggleMute();
    });

    pauseBtn.addEventListener('click', () => {
      pauseBtn.blur();
      // Trigger the game's standard pause shortcut so InputManager & main loop stay authoritative
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape', bubbles: true }));
    });

    resumeBtn.addEventListener('click', () => {
      this.callbacks.onResume();
    });

    respawnBtn.addEventListener('click', () => {
      this.callbacks.onRespawn();
    });

    restartPauseBtn.addEventListener('click', () => {
      this.callbacks.onRestart();
    });

    playAgainBtn.addEventListener('click', () => {
      this.callbacks.onRestart();
    });

    // Intercept native <dialog> Esc cancel so game screen state stays synchronized
    this.pauseDialog.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      this.callbacks.onResume();
    });
  }

  private triggerZoneBanner(name: string, subtitle: string): void {
    this.zoneBannerTitle.textContent = name;
    this.zoneBannerSub.textContent = subtitle;
    this.zoneBanner.classList.add('is-visible');

    if (this.zoneBannerTimeout !== null) {
      window.clearTimeout(this.zoneBannerTimeout);
    }
    this.zoneBannerTimeout = window.setTimeout(() => {
      this.zoneBanner.classList.remove('is-visible');
      this.zoneBannerTimeout = null;
    }, 3100);
  }

  public update(snapshot: GameHudSnapshot): void {
    // 1. Screen transitions
    if (snapshot.screen !== this.lastScreen) {
      const prevScreen = this.lastScreen;
      this.lastScreen = snapshot.screen;

      this.titleScreen.classList.toggle('hud-hidden', snapshot.screen !== 'title');
      this.hudLayer.classList.toggle(
        'hud-hidden',
        snapshot.screen !== 'playing' && snapshot.screen !== 'paused',
      );
      this.victoryScreen.classList.toggle('hud-hidden', snapshot.screen !== 'victory');

      if (snapshot.screen === 'paused') {
        if (!this.pauseDialog.open) {
          try {
            this.pauseDialog.showModal();
          } catch {
            this.pauseDialog.setAttribute('open', '');
          }
        }
      } else if (this.pauseDialog.open) {
        this.pauseDialog.close();
      }

      // Trigger welcoming zone title when starting gameplay
      if (snapshot.screen === 'playing' && (prevScreen === 'title' || prevScreen === null)) {
        this.lastZoneName = snapshot.zoneName;
        this.zoneChipEl.textContent = snapshot.zoneName;
        this.triggerZoneBanner(snapshot.zoneName, snapshot.zoneSubtitle);
      }

      if (snapshot.screen === 'victory') {
        this.victoryTimeEl.textContent = formatDuration(snapshot.elapsedSeconds);
        this.victoryFragsEl.textContent = `${snapshot.fragmentsCollected} / ${snapshot.fragmentsTotal}`;
        this.victoryDeathsEl.textContent = String(snapshot.deaths);
      }
    }

    // 2. Active kitten switcher highlight
    if (snapshot.activeCat !== this.lastActiveCat) {
      this.lastActiveCat = snapshot.activeCat;
      const emberActive = snapshot.activeCat === 'ember';
      this.emberCard.classList.toggle('is-active', emberActive);
      this.lumiCard.classList.toggle('is-active', !emberActive);
      this.emberCard.setAttribute('aria-pressed', String(emberActive));
      this.lumiCard.setAttribute('aria-pressed', String(!emberActive));
    }

    // 3. Kitten status texts
    if (snapshot.emberStatus !== this.lastEmberStatus) {
      this.lastEmberStatus = snapshot.emberStatus;
      this.emberStatusEl.textContent = snapshot.emberStatus;
    }
    if (snapshot.lumiStatus !== this.lastLumiStatus) {
      this.lastLumiStatus = snapshot.lumiStatus;
      this.lumiStatusEl.textContent = snapshot.lumiStatus;
    }

    // 4. Spirit Fragments counter + subtle glow pulse on pickup
    if (
      snapshot.fragmentsCollected !== this.lastFragments ||
      snapshot.fragmentsTotal !== this.lastFragmentsTotal
    ) {
      const gained = this.lastFragments >= 0 && snapshot.fragmentsCollected > this.lastFragments;
      this.lastFragments = snapshot.fragmentsCollected;
      this.lastFragmentsTotal = snapshot.fragmentsTotal;
      this.fragmentCountEl.textContent = `${snapshot.fragmentsCollected} / ${snapshot.fragmentsTotal}`;

      if (gained) {
        this.fragmentChip.classList.add('is-pulse');
        if (this.fragPulseTimeout !== null) {
          window.clearTimeout(this.fragPulseTimeout);
        }
        this.fragPulseTimeout = window.setTimeout(() => {
          this.fragmentChip.classList.remove('is-pulse');
          this.fragPulseTimeout = null;
        }, 650);
      }
    }

    // 5. Zone name & transition banner
    if (snapshot.zoneName !== this.lastZoneName) {
      this.lastZoneName = snapshot.zoneName;
      this.zoneChipEl.textContent = snapshot.zoneName;
      if (snapshot.screen === 'playing') {
        this.triggerZoneBanner(snapshot.zoneName, snapshot.zoneSubtitle);
      }
    }

    // 6. Backend + FPS subtle badge
    const backendLabel = `${snapshot.rendererBackend} · ${snapshot.fps} FPS`;
    if (backendLabel !== this.lastBackendFps) {
      this.lastBackendFps = backendLabel;
      this.backendTextEl.textContent = backendLabel;
    }

    // 7. Mute state button
    if (snapshot.soundMuted !== this.lastMuted) {
      this.lastMuted = snapshot.soundMuted;
      this.muteBtn.innerHTML = snapshot.soundMuted ? ICON_SOUND_OFF : ICON_SOUND_ON;
      this.muteBtn.setAttribute('aria-pressed', String(snapshot.soundMuted));
      this.muteBtn.setAttribute(
        'aria-label',
        snapshot.soundMuted ? 'Ativar áudio' : 'Silenciar áudio',
      );
    }

    // 8. Sanctuary activation progress bar
    const pct = Math.round(Math.max(0, Math.min(1, snapshot.sanctuaryProgress)) * 100);
    if (pct !== this.lastSanctuaryPct) {
      this.lastSanctuaryPct = pct;
      const showMeter = snapshot.screen === 'playing' && pct > 1 && pct < 100;
      this.sanctuaryMeter.classList.toggle('is-visible', showMeter);
      this.sanctuaryMeter.setAttribute('aria-valuenow', String(pct));
      this.sanctuaryPctEl.textContent = `${pct}%`;
      this.sanctuaryFillEl.style.width = `${pct}%`;
    }

    // 9. Contextual interaction prompt
    if (snapshot.interactionPrompt !== this.lastPrompt) {
      this.lastPrompt = snapshot.interactionPrompt;
      if (snapshot.interactionPrompt) {
        this.interactionTextEl.textContent = snapshot.interactionPrompt;
        this.interactionPromptEl.classList.add('is-visible');
      } else {
        this.interactionPromptEl.classList.remove('is-visible');
      }
    }

    // 10. Diegetic hint banner
    const hintKey = snapshot.activeHint
      ? `${snapshot.activeHint.title}::${snapshot.activeHint.keys}`
      : '';
    if (hintKey !== this.lastHintKey) {
      this.lastHintKey = hintKey;
      if (snapshot.activeHint) {
        this.hintTitleEl.textContent = snapshot.activeHint.title;
        this.hintKeysEl.textContent = snapshot.activeHint.keys;
        this.hintBanner.classList.add('is-visible');
      } else {
        this.hintBanner.classList.remove('is-visible');
      }
    }
  }
}
