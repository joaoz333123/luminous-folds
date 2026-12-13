import type { CatId, GameHudSnapshot } from '../types';

export interface HudCallbacks {
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onRespawn: () => void;
  onToggleMute: () => void;
  onToggleNarrationMute: () => void;
  onSwapCat: () => void;
  onSkipCutscene?: () => void;
}

const FOLD_CAT_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M5.5 11.2c-.2-2.2.8-4.4 2.7-5.3 1-.5 2.1-.3 2.8.4.7-.2 1.4-.2 2.1 0 .7-.7 1.8-.9 2.8-.4 1.9.9 2.9 3.1 2.7 5.3 1.1 1.4 1.4 3.4.5 5.1-1.1 2-3.7 3.2-7.1 3.2s-6-1.2-7.1-3.2c-.9-1.7-.6-3.7.6-5.1Zm3.6 1.5a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3Zm5.8 0a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3Zm-2.9 2.2c-.5 0-.9.3-.9.7s.4.8.9.8.9-.4.9-.8-.4-.7-.9-.7Z"/>
</svg>`;

const PETAL_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true">
  <path d="M8 1.2C10.9 4.3 13 7.3 13 10.1a5 5 0 0 1-10 0C3 7.3 5.1 4.3 8 1.2Z"/>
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

const ICON_VOICE_ON = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="9" y="3" width="6" height="11" rx="3"></rect>
  <path d="M5 10.5a7 7 0 0 0 14 0"></path>
  <line x1="12" y1="17.5" x2="12" y2="21"></line>
  <line x1="8.5" y1="21" x2="15.5" y2="21"></line>
</svg>`;

const ICON_VOICE_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M9 5.5V4a3 3 0 0 1 6 0v6.5"></path>
  <path d="M15 14a3 3 0 0 1-5.4 1.8"></path>
  <path d="M5 10.5a7 7 0 0 0 11.7 5.1"></path>
  <line x1="12" y1="17.5" x2="12" y2="21"></line>
  <line x1="3" y1="3" x2="21" y2="21"></line>
</svg>`;

const ICON_PAUSE = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="6" y="5" width="4" height="14" rx="1"></rect>
  <rect x="14" y="5" width="4" height="14" rx="1"></rect>
</svg>`;

const ICON_CHEVRON_LEFT = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <polyline points="15 5 8 12 15 19"></polyline>
</svg>`;

const ICON_CHEVRON_RIGHT = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <polyline points="9 5 16 12 9 19"></polyline>
</svg>`;

const ICON_BOSS_CREST = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <polygon points="12 2 16 8 22 12 16 16 12 22 8 16 2 12 8 8"></polygon>
  <circle cx="12" cy="12" r="2.6"></circle>
</svg>`;

const ROMAN_PHASES: Record<1 | 2 | 3, string> = {
  1: 'FASE I',
  2: 'FASE II',
  3: 'FASE III',
};

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildPetalsHtml(count: number): string {
  const safeCount = Math.max(1, Math.min(8, Math.round(count)));
  let html = '';
  for (let i = 0; i < safeCount; i++) {
    html += `<span class="hp-petal is-filled">${PETAL_SVG}</span>`;
  }
  return html;
}

function buildBossSegmentsHtml(count: number): string {
  const safeCount = Math.max(1, Math.min(6, Math.round(count)));
  let html = '';
  for (let i = 0; i < safeCount; i++) {
    html += `<div class="boss-seg"><div class="boss-seg-fill" style="width:100%"></div></div>`;
  }
  return html;
}

export class HudOverlay {
  private readonly callbacks: HudCallbacks;

  // Screen containers
  private readonly titleScreen: HTMLElement;
  private readonly hudLayer: HTMLElement;
  private readonly cinemaOverlay: HTMLElement;
  private readonly pauseDialog: HTMLDialogElement;
  private readonly victoryScreen: HTMLElement;

  // Playing HUD dynamic refs — Beatriz & Serena cards
  private readonly beatrizCard: HTMLButtonElement;
  private readonly serenaCard: HTMLButtonElement;
  private readonly beatrizStatusEl: HTMLElement;
  private readonly serenaStatusEl: HTMLElement;
  private readonly beatrizHpRow: HTMLElement;
  private readonly serenaHpRow: HTMLElement;
  private readonly beatrizBleedoutEl: HTMLElement;
  private readonly serenaBleedoutEl: HTMLElement;
  private readonly beatrizBleedoutFill: HTMLElement;
  private readonly serenaBleedoutFill: HTMLElement;
  private readonly beatrizBleedoutTime: HTMLElement;
  private readonly serenaBleedoutTime: HTMLElement;

  // Telemetry & controls
  private readonly fragmentChip: HTMLElement;
  private readonly fragmentCountEl: HTMLElement;
  private readonly zoneChipEl: HTMLElement;
  private readonly backendTextEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly narrationBtn: HTMLButtonElement;

  // Pause dialog audio toggles
  private readonly pauseMuteBtn: HTMLButtonElement;
  private readonly pauseMuteIcon: HTMLElement;
  private readonly pauseMuteState: HTMLElement;
  private readonly pauseNarrationBtn: HTMLButtonElement;
  private readonly pauseNarrationIcon: HTMLElement;
  private readonly pauseNarrationState: HTMLElement;

  // Boss HUD & Downed alerts
  private readonly bossHudEl: HTMLElement;
  private readonly bossNameEl: HTMLElement;
  private readonly bossPhaseEl: HTMLElement;
  private readonly bossSegmentsEl: HTMLElement;
  private readonly downedAlertEl: HTMLElement;
  private readonly downedAlertCatEl: HTMLElement;
  private readonly downedEdgeLeft: HTMLElement;
  private readonly downedEdgeRight: HTMLElement;
  private readonly downedEdgeLeftName: HTMLElement;
  private readonly downedEdgeRightName: HTMLElement;

  // Zone banner
  private readonly zoneBanner: HTMLElement;
  private readonly zoneBannerTitle: HTMLElement;
  private readonly zoneBannerSub: HTMLElement;

  // Bottom stack
  private readonly storyToastEl: HTMLElement;
  private readonly storyToastTextEl: HTMLElement;
  private readonly sanctuaryMeter: HTMLElement;
  private readonly sanctuaryPctEl: HTMLElement;
  private readonly sanctuaryFillEl: HTMLElement;
  private readonly interactionPromptEl: HTMLElement;
  private readonly interactionTextEl: HTMLElement;
  private readonly hintBanner: HTMLElement;
  private readonly hintTitleEl: HTMLElement;
  private readonly hintKeysEl: HTMLElement;

  // Cinema / Cutscene refs
  private readonly cinemaPipsEl: HTMLElement;
  private readonly cinemaTitleEl: HTMLElement;
  private readonly cinemaTextEl: HTMLElement;
  private readonly cinemaSkipBtn: HTMLButtonElement;

  // Victory dynamic refs
  private readonly victoryTimeEl: HTMLElement;
  private readonly victoryFragsEl: HTMLElement;
  private readonly victoryDeathsEl: HTMLElement;

  // Diff cache to avoid needless DOM mutations per frame
  private lastScreen: GameHudSnapshot['screen'] | null = null;
  private lastActiveCat: CatId | null = null;
  private lastBeatrizStatus = '';
  private lastSerenaStatus = '';
  private lastBeatrizHp = -1;
  private lastSerenaHp = -1;
  private lastMaxHp = 3;
  private lastBeatrizDowned = false;
  private lastSerenaDowned = false;
  private lastBeatrizBleedKey = '';
  private lastSerenaBleedKey = '';
  private beatrizBleedMax = 0;
  private serenaBleedMax = 0;
  private lastDownedAlertKey = '';
  private lastDownedEdgeKey = '';

  private lastFragments = -1;
  private lastFragmentsTotal = -1;
  private lastZoneName = '';
  private lastBackendFps = '';
  private lastMuted: boolean | null = null;
  private lastNarrationMuted: boolean | null = null;
  private lastPrompt: string | null = null;
  private lastHintKey = '';
  private lastToastText: string | null = null;
  private lastSanctuaryKey = '';

  private lastBossActive = false;
  private lastBossMaxSegments = 3;
  private lastBossKey = '';

  private lastCutsceneActive = false;
  private lastCutsceneKey = '';
  private lastCutsceneTotalCards = -1;
  private pendingZoneBanner: { name: string; subtitle: string } | null = null;

  private zoneBannerTimeout: number | null = null;
  private fragPulseTimeout: number | null = null;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    root.innerHTML = `
      <section class="title-screen" id="title-screen" aria-label="Tela inicial de Luminous Folds">
        <div class="title-folio">
          <div class="title-art-col">
            <div class="title-art-frame">
              <img src="/assets/kittens-key-art.jpg" alt="Beatriz e Serena lado a lado na Floresta do Luar Partido" />
              <div class="title-art-caption" aria-hidden="true">
                <span class="tag-beatriz">Beatriz · Red Tabby</span>
                <span class="tag-serena">Serena · Lilac</span>
              </div>
            </div>
            <p class="title-lore-note">
              Duas irmãs Scottish Fold unidas pela voz, pelo passo e pelo último calor da Floresta do Luar Partido.
            </p>
          </div>

          <div class="title-copy">
            <p class="title-eyebrow">Fábula Cooperativa 2.5D · Floresta do Luar Partido</p>
            <h1 class="title-heading">LUMINOUS FOLDS</h1>
            <p class="title-subtitle">O Calor que Permanece</p>

            <div class="storybook-rule" aria-hidden="true">
              <svg viewBox="0 0 12 12"><polygon points="6,0 12,6 6,12 0,6"/></svg>
              <span></span>
            </div>

            <ul class="title-controls" aria-label="Controles principais">
              <li><span class="keycap">A / D</span><span>Mover</span></li>
              <li><span class="keycap">Espaço</span><span>Pular</span></li>
              <li><span class="keycap">W / S</span><span>Escalar Árvore/Corda</span></li>
              <li><span class="keycap">Tab / Q</span><span>Trocar Gata</span></li>
              <li><span class="keycap">E</span><span>Interagir / Lamber</span></li>
              <li><span class="keycap">C / K</span><span>Miar</span></li>
              <li><span class="keycap">V / L</span><span>Rangir</span></li>
              <li><span class="keycap">Clique / J / X</span><span>Atacar</span></li>
              <li><span class="keycap">Shift / Dir.</span><span>Spirit Bash</span></li>
              <li><span class="keycap">F</span><span>Seguir</span></li>
              <li><span class="keycap">R</span><span>Checkpoint</span></li>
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
            <button type="button" class="cat-card" data-cat="beatriz" id="card-beatriz" aria-pressed="true">
              <span class="cat-emblem">${FOLD_CAT_SVG}</span>
              <span class="cat-meta">
                <span class="cat-name-row">
                  <span class="cat-name">Beatriz</span>
                  <span class="cat-dot" aria-hidden="true"></span>
                  <span class="cat-hp-row" id="hp-beatriz" aria-label="Vida de Beatriz: 3 de 3">
                    ${buildPetalsHtml(3)}
                  </span>
                </span>
                <span class="cat-status" id="status-beatriz">Ativa</span>
                <span class="cat-bleedout" id="bleedout-beatriz" aria-live="polite">
                  <span class="cat-bleedout-row">
                    <span class="cat-bleedout-tag">CAÍDA</span>
                    <span class="cat-bleedout-time" id="bleedout-time-beatriz"></span>
                  </span>
                  <span class="cat-bleedout-track">
                    <span class="cat-bleedout-fill" id="bleedout-fill-beatriz"></span>
                  </span>
                </span>
              </span>
            </button>

            <button type="button" class="swap-cue-btn" id="btn-swap-cue" aria-label="Alternar entre Beatriz e Serena (Tab ou Q)">
              Tab
            </button>

            <button type="button" class="cat-card" data-cat="serena" id="card-serena" aria-pressed="false">
              <span class="cat-emblem">${FOLD_CAT_SVG}</span>
              <span class="cat-meta">
                <span class="cat-name-row">
                  <span class="cat-name">Serena</span>
                  <span class="cat-dot" aria-hidden="true"></span>
                  <span class="cat-hp-row" id="hp-serena" aria-label="Vida de Serena: 3 de 3">
                    ${buildPetalsHtml(3)}
                  </span>
                </span>
                <span class="cat-status" id="status-serena">Aguardando</span>
                <span class="cat-bleedout" id="bleedout-serena" aria-live="polite">
                  <span class="cat-bleedout-row">
                    <span class="cat-bleedout-tag">CAÍDA</span>
                    <span class="cat-bleedout-time" id="bleedout-time-serena"></span>
                  </span>
                  <span class="cat-bleedout-track">
                    <span class="cat-bleedout-fill" id="bleedout-fill-serena"></span>
                  </span>
                </span>
              </span>
            </button>
          </div>

          <div class="hud-telemetry">
            <div class="hud-telemetry-row">
              <div class="stat-chip" id="fragment-chip" aria-label="Centelhas Espirituais coletadas">
                <span class="fragment-glyph" aria-hidden="true">✦</span>
                <span class="fragment-count" id="fragment-count">0 / 36</span>
              </div>

              <div class="stat-chip zone-chip" id="zone-chip">Clareira do Despertar</div>

              <button type="button" class="icon-btn" id="btn-narration" aria-label="Alternar narração PT-BR (Voz Gemini)" aria-pressed="false" title="Narração PT-BR (Voz Gemini)">
                ${ICON_VOICE_ON}
              </button>

              <button type="button" class="icon-btn" id="btn-mute" aria-label="Alternar som geral" aria-pressed="false" title="Som geral">
                ${ICON_SOUND_ON}
              </button>

              <button type="button" class="icon-btn" id="btn-pause" aria-label="Pausar jogo (Esc)" title="Pausar (Esc)">
                ${ICON_PAUSE}
              </button>
            </div>

            <div class="backend-badge" aria-label="Motor gráfico e taxa de quadros">
              <span class="backend-dot" aria-hidden="true"></span>
              <span id="backend-fps-text">WebGPU · 60 FPS</span>
            </div>
          </div>
        </header>

        <div class="hud-upper-center">
          <div class="boss-hud" id="boss-hud" aria-live="polite" aria-label="Vitalidade do chefe">
            <div class="boss-hud-header">
              <span class="boss-crest" aria-hidden="true">${ICON_BOSS_CREST}</span>
              <span class="boss-name" id="boss-name">TECELÃ-RAIZ</span>
              <span class="boss-phase-badge" id="boss-phase">FASE I</span>
            </div>
            <div class="boss-segments" id="boss-segments">
              ${buildBossSegmentsHtml(3)}
            </div>
          </div>

          <div class="downed-alert" id="downed-alert" role="alert" aria-live="assertive">
            <span class="downed-alert-cat" id="downed-alert-cat">BEATRIZ</span>
            <span class="downed-alert-msg">CAÍDA — Corra e segure [E] para lamber!</span>
          </div>

          <div class="zone-banner" id="zone-banner" aria-live="polite">
            <h2 class="zone-banner-title" id="zone-banner-title"></h2>
            <p class="zone-banner-sub" id="zone-banner-sub"></p>
          </div>
        </div>

        <div class="downed-edge-arrow is-left" id="downed-edge-left" aria-hidden="true">
          <span class="downed-edge-chevron">${ICON_CHEVRON_LEFT}</span>
          <span class="downed-edge-meta">
            <span class="downed-edge-name" id="downed-edge-left-name">Beatriz</span>
            <span class="downed-edge-sub">Lamber [E]</span>
          </span>
        </div>

        <div class="downed-edge-arrow is-right" id="downed-edge-right" aria-hidden="true">
          <span class="downed-edge-meta">
            <span class="downed-edge-name" id="downed-edge-right-name">Serena</span>
            <span class="downed-edge-sub">Lamber [E]</span>
          </span>
          <span class="downed-edge-chevron">${ICON_CHEVRON_RIGHT}</span>
        </div>

        <footer class="hud-bottom-stack">
          <div class="story-toast" id="story-toast" aria-live="polite">
            <span class="story-toast-glyph" aria-hidden="true">✦</span>
            <span class="story-toast-text" id="story-toast-text"></span>
          </div>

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

          <div class="hud-action-ribbon" aria-hidden="true">
            <span><kbd>C</kbd> Miar</span>
            <span class="ribbon-sep">·</span>
            <span><kbd>V</kbd> Rangir</span>
            <span class="ribbon-sep">·</span>
            <span><kbd>J/Clique</kbd> Atacar</span>
            <span class="ribbon-sep">·</span>
            <span><kbd>E</kbd> Interagir/Lamber</span>
            <span class="ribbon-sep">·</span>
            <span><kbd>Shift</kbd> Bash</span>
            <span class="ribbon-sep">·</span>
            <span><kbd>Tab</kbd> Trocar</span>
          </div>
        </footer>
      </div>

      <section class="cinema-overlay" id="cinema-overlay" aria-label="Cena narrativa" aria-live="polite">
        <div class="cinema-bar cinema-bar-top">
          <div class="cinema-pips" id="cinema-pips" aria-hidden="true"></div>
        </div>
        <div class="cinema-bar cinema-bar-bottom">
          <div class="cinema-hairline" aria-hidden="true"></div>
          <div class="cinema-caption-wrap">
            <p class="cinema-title" id="cinema-title"></p>
            <p class="cinema-text" id="cinema-text"></p>
          </div>
          <button type="button" class="cinema-skip-badge" id="cinema-skip-btn" aria-label="Pular cena (Espaço ou Esc)">
            [Espaço / Esc · Pular]
          </button>
        </div>
      </section>

      <dialog class="pause-dialog" id="pause-dialog" aria-labelledby="pause-title">
        <div class="pause-inner">
          <div class="pause-header">
            <p class="pause-kicker">Floresta em Repouso</p>
            <h1 class="pause-title" id="pause-title">PAUSA</h1>
            <div class="storybook-rule pause-rule" aria-hidden="true">
              <svg viewBox="0 0 12 12"><polygon points="6,0 12,6 6,12 0,6"/></svg>
              <span></span>
            </div>
          </div>

          <div class="pause-audio-grid" aria-label="Controles de áudio">
            <button type="button" class="pause-toggle-btn" id="btn-pause-mute" aria-pressed="false">
              <span class="pause-toggle-icon" id="pause-mute-icon">${ICON_SOUND_ON}</span>
              <span class="pause-toggle-meta">
                <span class="pause-toggle-label">Som Geral</span>
                <span class="pause-toggle-state" id="pause-mute-state">Ativo</span>
              </span>
            </button>

            <button type="button" class="pause-toggle-btn" id="btn-pause-narration" aria-pressed="false">
              <span class="pause-toggle-icon" id="pause-narration-icon">${ICON_VOICE_ON}</span>
              <span class="pause-toggle-meta">
                <span class="pause-toggle-label">Narração PT-BR (Voz Gemini)</span>
                <span class="pause-toggle-state" id="pause-narration-state">Ativa</span>
              </span>
            </button>
          </div>

          <div class="pause-controls-box" aria-label="Mapa de teclas">
            <p class="pause-section-title">Controles de Beatriz &amp; Serena</p>
            <ul class="pause-controls-grid">
              <li><span class="keycap">A / D</span><span>Mover</span></li>
              <li><span class="keycap">Espaço</span><span>Pular / Parede</span></li>
              <li><span class="keycap">W / S</span><span>Escalar Árvore/Corda</span></li>
              <li><span class="keycap">Tab / Q</span><span>Trocar Gata</span></li>
              <li><span class="keycap">E</span><span>Interagir / Lamber</span></li>
              <li><span class="keycap">C / K</span><span>Miar (atrair/sinos)</span></li>
              <li><span class="keycap">V / L</span><span>Rangir (intimidar)</span></li>
              <li><span class="keycap">Clique / J / X</span><span>Atacar / Cortar</span></li>
              <li><span class="keycap">Shift / Dir.</span><span>Spirit Bash</span></li>
              <li><span class="keycap">F</span><span>Seguir</span></li>
              <li><span class="keycap">R</span><span>Checkpoint</span></li>
              <li><span class="keycap">Esc / P</span><span>Pausar</span></li>
            </ul>
          </div>

          <div class="pause-actions">
            <button type="button" class="btn-storybook-primary" id="btn-resume" autofocus>Continuar</button>
            <div class="pause-actions-row">
              <button type="button" class="btn-storybook-secondary" id="btn-respawn">Voltar ao Checkpoint</button>
              <button type="button" class="btn-storybook-secondary" id="btn-restart-pause">Reiniciar Jornada</button>
            </div>
          </div>

          <p class="pause-shortcut-note">Pressione Esc ou P para retornar à floresta</p>
        </div>
      </dialog>

      <section class="victory-screen hud-hidden" id="victory-screen" aria-label="Tela de vitória">
        <div class="victory-folio">
          <div class="victory-banner">
            <img src="/assets/kittens-key-art.jpg" alt="Beatriz e Serena celebrando no oco iluminado da Árvore Ancestral" />
          </div>
          <p class="victory-kicker">Santuário Desperto</p>
          <h1 class="victory-title">O CALOR QUE PERMANECE</h1>
          <p class="victory-story">
            No oco iluminado da Árvore Ancestral, Beatriz e Serena descobriram que a promessa de Mirela nunca se apagou — viveu o tempo todo no calor entre uma irmã e outra.
          </p>
          <div class="victory-stats">
            <div class="victory-stat-cell">
              <span class="victory-stat-label">Centelhas</span>
              <span class="victory-stat-value" id="victory-frags">0 / 36</span>
            </div>
            <div class="victory-stat-cell">
              <span class="victory-stat-label">Tempo</span>
              <span class="victory-stat-value" id="victory-time">00:00</span>
            </div>
            <div class="victory-stat-cell">
              <span class="victory-stat-label">Quedas</span>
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
    this.cinemaOverlay = root.querySelector('#cinema-overlay') as HTMLElement;
    this.pauseDialog = root.querySelector('#pause-dialog') as HTMLDialogElement;
    this.victoryScreen = root.querySelector('#victory-screen') as HTMLElement;

    this.beatrizCard = root.querySelector('#card-beatriz') as HTMLButtonElement;
    this.serenaCard = root.querySelector('#card-serena') as HTMLButtonElement;
    this.beatrizStatusEl = root.querySelector('#status-beatriz') as HTMLElement;
    this.serenaStatusEl = root.querySelector('#status-serena') as HTMLElement;
    this.beatrizHpRow = root.querySelector('#hp-beatriz') as HTMLElement;
    this.serenaHpRow = root.querySelector('#hp-serena') as HTMLElement;
    this.beatrizBleedoutEl = root.querySelector('#bleedout-beatriz') as HTMLElement;
    this.serenaBleedoutEl = root.querySelector('#bleedout-serena') as HTMLElement;
    this.beatrizBleedoutFill = root.querySelector('#bleedout-fill-beatriz') as HTMLElement;
    this.serenaBleedoutFill = root.querySelector('#bleedout-fill-serena') as HTMLElement;
    this.beatrizBleedoutTime = root.querySelector('#bleedout-time-beatriz') as HTMLElement;
    this.serenaBleedoutTime = root.querySelector('#bleedout-time-serena') as HTMLElement;

    this.fragmentChip = root.querySelector('#fragment-chip') as HTMLElement;
    this.fragmentCountEl = root.querySelector('#fragment-count') as HTMLElement;
    this.zoneChipEl = root.querySelector('#zone-chip') as HTMLElement;
    this.backendTextEl = root.querySelector('#backend-fps-text') as HTMLElement;
    this.muteBtn = root.querySelector('#btn-mute') as HTMLButtonElement;
    this.narrationBtn = root.querySelector('#btn-narration') as HTMLButtonElement;

    this.pauseMuteBtn = root.querySelector('#btn-pause-mute') as HTMLButtonElement;
    this.pauseMuteIcon = root.querySelector('#pause-mute-icon') as HTMLElement;
    this.pauseMuteState = root.querySelector('#pause-mute-state') as HTMLElement;
    this.pauseNarrationBtn = root.querySelector('#btn-pause-narration') as HTMLButtonElement;
    this.pauseNarrationIcon = root.querySelector('#pause-narration-icon') as HTMLElement;
    this.pauseNarrationState = root.querySelector('#pause-narration-state') as HTMLElement;

    this.bossHudEl = root.querySelector('#boss-hud') as HTMLElement;
    this.bossNameEl = root.querySelector('#boss-name') as HTMLElement;
    this.bossPhaseEl = root.querySelector('#boss-phase') as HTMLElement;
    this.bossSegmentsEl = root.querySelector('#boss-segments') as HTMLElement;
    this.downedAlertEl = root.querySelector('#downed-alert') as HTMLElement;
    this.downedAlertCatEl = root.querySelector('#downed-alert-cat') as HTMLElement;
    this.downedEdgeLeft = root.querySelector('#downed-edge-left') as HTMLElement;
    this.downedEdgeRight = root.querySelector('#downed-edge-right') as HTMLElement;
    this.downedEdgeLeftName = root.querySelector('#downed-edge-left-name') as HTMLElement;
    this.downedEdgeRightName = root.querySelector('#downed-edge-right-name') as HTMLElement;

    this.zoneBanner = root.querySelector('#zone-banner') as HTMLElement;
    this.zoneBannerTitle = root.querySelector('#zone-banner-title') as HTMLElement;
    this.zoneBannerSub = root.querySelector('#zone-banner-sub') as HTMLElement;

    this.storyToastEl = root.querySelector('#story-toast') as HTMLElement;
    this.storyToastTextEl = root.querySelector('#story-toast-text') as HTMLElement;
    this.sanctuaryMeter = root.querySelector('#sanctuary-meter') as HTMLElement;
    this.sanctuaryPctEl = root.querySelector('#sanctuary-pct') as HTMLElement;
    this.sanctuaryFillEl = root.querySelector('#sanctuary-fill') as HTMLElement;
    this.interactionPromptEl = root.querySelector('#interaction-prompt') as HTMLElement;
    this.interactionTextEl = root.querySelector('#interaction-text') as HTMLElement;
    this.hintBanner = root.querySelector('#diegetic-hint') as HTMLElement;
    this.hintTitleEl = root.querySelector('#hint-title') as HTMLElement;
    this.hintKeysEl = root.querySelector('#hint-keys') as HTMLElement;

    this.cinemaPipsEl = root.querySelector('#cinema-pips') as HTMLElement;
    this.cinemaTitleEl = root.querySelector('#cinema-title') as HTMLElement;
    this.cinemaTextEl = root.querySelector('#cinema-text') as HTMLElement;
    this.cinemaSkipBtn = root.querySelector('#cinema-skip-btn') as HTMLButtonElement;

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

    this.beatrizCard.addEventListener('click', () => {
      this.beatrizCard.blur();
      if (this.lastActiveCat !== 'beatriz') {
        this.callbacks.onSwapCat();
      }
    });

    this.serenaCard.addEventListener('click', () => {
      this.serenaCard.blur();
      if (this.lastActiveCat !== 'serena') {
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

    this.narrationBtn.addEventListener('click', () => {
      this.narrationBtn.blur();
      this.callbacks.onToggleNarrationMute();
    });

    this.pauseMuteBtn.addEventListener('click', () => {
      this.callbacks.onToggleMute();
    });

    this.pauseNarrationBtn.addEventListener('click', () => {
      this.callbacks.onToggleNarrationMute();
    });

    pauseBtn.addEventListener('click', () => {
      pauseBtn.blur();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape', bubbles: true }));
    });

    this.cinemaSkipBtn.addEventListener('click', () => {
      this.cinemaSkipBtn.blur();
      if (this.callbacks.onSkipCutscene) {
        this.callbacks.onSkipCutscene();
      } else {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
      }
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

  private updatePetals(container: HTMLElement, catLabel: string, hp: number, maxHp: number): void {
    const safeMax = Math.max(1, Math.round(maxHp));
    const clampedHp = Math.max(0, Math.min(safeMax, Math.round(hp)));
    if (container.children.length !== safeMax) {
      container.innerHTML = buildPetalsHtml(safeMax);
    }
    for (let i = 0; i < safeMax; i++) {
      const petal = container.children[i] as HTMLElement | undefined;
      if (!petal) continue;
      const filled = i < clampedHp;
      petal.classList.toggle('is-filled', filled);
      petal.classList.toggle('is-empty', !filled);
    }
    container.setAttribute('aria-label', `Vida de ${catLabel}: ${clampedHp} de ${safeMax}`);
  }

  private updateCatBleedout(
    catId: CatId,
    bleedout: number,
    card: HTMLButtonElement,
    container: HTMLElement,
    fillEl: HTMLElement,
    timeEl: HTMLElement,
  ): void {
    const isDowned = bleedout > 0;
    const prevDowned = catId === 'beatriz' ? this.lastBeatrizDowned : this.lastSerenaDowned;

    if (isDowned !== prevDowned) {
      if (catId === 'beatriz') {
        this.lastBeatrizDowned = isDowned;
        if (!isDowned) this.beatrizBleedMax = 0;
      } else {
        this.lastSerenaDowned = isDowned;
        if (!isDowned) this.serenaBleedMax = 0;
      }
      card.classList.toggle('is-downed', isDowned);
      container.classList.toggle('is-visible', isDowned);
    }

    if (!isDowned) {
      if (catId === 'beatriz') {
        this.lastBeatrizBleedKey = '';
      } else {
        this.lastSerenaBleedKey = '';
      }
      return;
    }

    // Resiliently normalize bleedout whether caller supplies raw seconds (e.g. 9.0 -> 0) or ratio (1.0 -> 0)
    let observedMax = catId === 'beatriz' ? this.beatrizBleedMax : this.serenaBleedMax;
    if (observedMax === 0) {
      observedMax = bleedout > 1.01 ? Math.max(9.0, bleedout) : 1.0;
    } else if (bleedout > observedMax) {
      observedMax = bleedout;
    }
    if (catId === 'beatriz') {
      this.beatrizBleedMax = observedMax;
    } else {
      this.serenaBleedMax = observedMax;
    }

    const ratio = Math.max(0, Math.min(1, bleedout / Math.max(0.001, observedMax)));
    const pct = Math.round(ratio * 100);
    const timeLabel = observedMax > 1.01 ? `${bleedout.toFixed(1)}s` : `${pct}%`;
    const critical = ratio <= 0.34;
    const key = `${pct}|${timeLabel}|${critical ? 1 : 0}`;
    const prevKey = catId === 'beatriz' ? this.lastBeatrizBleedKey : this.lastSerenaBleedKey;

    if (key !== prevKey) {
      if (catId === 'beatriz') {
        this.lastBeatrizBleedKey = key;
      } else {
        this.lastSerenaBleedKey = key;
      }
      fillEl.style.width = `${pct}%`;
      timeEl.textContent = timeLabel;
      card.classList.toggle('is-critical', critical);
    }
  }

  public update(snapshot: GameHudSnapshot): void {
    const cutsceneActive =
      (snapshot.screen === 'playing' || snapshot.screen === 'paused') &&
      Boolean(snapshot.cutscene?.active);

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

      // Queue or trigger welcoming zone title when starting gameplay
      if (snapshot.screen === 'playing' && (prevScreen === 'title' || prevScreen === null)) {
        this.lastZoneName = snapshot.zoneName;
        this.zoneChipEl.textContent = snapshot.zoneName;
        if (cutsceneActive) {
          this.pendingZoneBanner = { name: snapshot.zoneName, subtitle: snapshot.zoneSubtitle };
        } else {
          this.triggerZoneBanner(snapshot.zoneName, snapshot.zoneSubtitle);
        }
      }
    }

    if (snapshot.screen === 'victory') {
      const timeStr = formatDuration(snapshot.elapsedSeconds);
      const fragsStr = `${snapshot.fragmentsCollected} / ${snapshot.fragmentsTotal}`;
      const deathsStr = String(snapshot.deaths);
      if (this.victoryTimeEl.textContent !== timeStr) this.victoryTimeEl.textContent = timeStr;
      if (this.victoryFragsEl.textContent !== fragsStr) this.victoryFragsEl.textContent = fragsStr;
      if (this.victoryDeathsEl.textContent !== deathsStr) this.victoryDeathsEl.textContent = deathsStr;
    }

    // 2. Cinema / Cutscene letterbox overlay & HUD fade
    if (cutsceneActive !== this.lastCutsceneActive) {
      const wasActive = this.lastCutsceneActive;
      this.lastCutsceneActive = cutsceneActive;
      this.cinemaOverlay.classList.toggle('is-active', cutsceneActive);
      this.hudLayer.classList.toggle('is-cutscene', cutsceneActive);

      if (cutsceneActive) {
        this.zoneBanner.classList.remove('is-visible');
      } else if (wasActive && snapshot.screen === 'playing' && this.pendingZoneBanner) {
        const queued = this.pendingZoneBanner;
        this.pendingZoneBanner = null;
        this.triggerZoneBanner(queued.name, queued.subtitle);
      }
    }

    if (cutsceneActive && snapshot.cutscene) {
      const cs = snapshot.cutscene;
      const csKey = `${cs.title}|${cs.text}|${cs.skippable ? 1 : 0}|${cs.cardIndex}|${cs.totalCards}`;
      if (csKey !== this.lastCutsceneKey) {
        this.lastCutsceneKey = csKey;
        this.cinemaTitleEl.textContent = cs.title;
        this.cinemaTextEl.textContent = cs.text;
        this.cinemaSkipBtn.classList.toggle('is-visible', cs.skippable);
        this.cinemaSkipBtn.disabled = !cs.skippable;

        if (cs.totalCards > 1) {
          if (this.lastCutsceneTotalCards !== cs.totalCards) {
            this.lastCutsceneTotalCards = cs.totalCards;
            let pips = '';
            for (let i = 0; i < cs.totalCards; i++) {
              pips += '<span class="cinema-pip"></span>';
            }
            this.cinemaPipsEl.innerHTML = pips;
          }
          this.cinemaPipsEl.classList.add('is-visible');
          for (let i = 0; i < cs.totalCards; i++) {
            const pip = this.cinemaPipsEl.children[i] as HTMLElement | undefined;
            if (!pip) continue;
            pip.classList.toggle('is-current', i === cs.cardIndex);
            pip.classList.toggle('is-past', i < cs.cardIndex);
          }
        } else {
          this.cinemaPipsEl.classList.remove('is-visible');
        }
      }
    } else if (this.lastCutsceneKey !== '') {
      this.lastCutsceneKey = '';
    }

    // 3. Active kitten switcher highlight
    if (snapshot.activeCat !== this.lastActiveCat) {
      this.lastActiveCat = snapshot.activeCat;
      const beatrizActive = snapshot.activeCat === 'beatriz';
      this.beatrizCard.classList.toggle('is-active', beatrizActive);
      this.serenaCard.classList.toggle('is-active', !beatrizActive);
      this.beatrizCard.setAttribute('aria-pressed', String(beatrizActive));
      this.serenaCard.setAttribute('aria-pressed', String(!beatrizActive));
    }

    // 4. Kitten status texts
    if (snapshot.beatrizStatus !== this.lastBeatrizStatus) {
      this.lastBeatrizStatus = snapshot.beatrizStatus;
      this.beatrizStatusEl.textContent = snapshot.beatrizStatus;
    }
    if (snapshot.serenaStatus !== this.lastSerenaStatus) {
      this.lastSerenaStatus = snapshot.serenaStatus;
      this.serenaStatusEl.textContent = snapshot.serenaStatus;
    }

    // 5. Spiritual HP petals (Beatriz & Serena)
    const maxHp = Math.max(1, snapshot.maxHp || 3);
    if (snapshot.beatrizHp !== this.lastBeatrizHp || maxHp !== this.lastMaxHp) {
      this.lastBeatrizHp = snapshot.beatrizHp;
      this.updatePetals(this.beatrizHpRow, 'Beatriz', snapshot.beatrizHp, maxHp);
    }
    if (snapshot.serenaHp !== this.lastSerenaHp || maxHp !== this.lastMaxHp) {
      this.lastSerenaHp = snapshot.serenaHp;
      this.updatePetals(this.serenaHpRow, 'Serena', snapshot.serenaHp, maxHp);
    }
    this.lastMaxHp = maxHp;

    // 6. Downed state: card bleedout bar, urgent banner, and edge directional arrow
    this.updateCatBleedout(
      'beatriz',
      snapshot.beatrizBleedout,
      this.beatrizCard,
      this.beatrizBleedoutEl,
      this.beatrizBleedoutFill,
      this.beatrizBleedoutTime,
    );
    this.updateCatBleedout(
      'serena',
      snapshot.serenaBleedout,
      this.serenaCard,
      this.serenaBleedoutEl,
      this.serenaBleedoutFill,
      this.serenaBleedoutTime,
    );

    const beatrizDowned = snapshot.beatrizBleedout > 0;
    const serenaDowned = snapshot.serenaBleedout > 0;
    const anyDowned = (beatrizDowned || serenaDowned) && snapshot.screen === 'playing' && !cutsceneActive;

    const downedAlertKey = anyDowned
      ? `${beatrizDowned ? 'B' : ''}${serenaDowned ? 'S' : ''}`
      : '';
    if (downedAlertKey !== this.lastDownedAlertKey) {
      this.lastDownedAlertKey = downedAlertKey;
      this.downedAlertEl.classList.toggle('is-visible', anyDowned);
      this.downedAlertEl.classList.toggle('is-beatriz', beatrizDowned && !serenaDowned);
      this.downedAlertEl.classList.toggle('is-serena', serenaDowned && !beatrizDowned);
      if (anyDowned) {
        this.downedAlertCatEl.textContent =
          beatrizDowned && serenaDowned
            ? 'BEATRIZ & SERENA'
            : beatrizDowned
              ? 'BEATRIZ'
              : 'SERENA';
      }
    }

    const edgeDir = snapshot.screen === 'playing' && !cutsceneActive ? snapshot.downedPartnerDir : 0;
    const downedWho: CatId = beatrizDowned ? 'beatriz' : 'serena';
    const edgeKey = `${edgeDir}|${downedWho}|${anyDowned ? 1 : 0}`;
    if (edgeKey !== this.lastDownedEdgeKey) {
      this.lastDownedEdgeKey = edgeKey;
      const showLeft = edgeDir === -1;
      const showRight = edgeDir === 1;
      const label = downedWho === 'beatriz' ? 'Beatriz' : 'Serena';

      this.downedEdgeLeft.classList.toggle('is-visible', showLeft);
      this.downedEdgeLeft.classList.toggle('is-beatriz', downedWho === 'beatriz');
      this.downedEdgeLeft.classList.toggle('is-serena', downedWho === 'serena');
      this.downedEdgeLeftName.textContent = label;

      this.downedEdgeRight.classList.toggle('is-visible', showRight);
      this.downedEdgeRight.classList.toggle('is-beatriz', downedWho === 'beatriz');
      this.downedEdgeRight.classList.toggle('is-serena', downedWho === 'serena');
      this.downedEdgeRightName.textContent = label;
    }

    // 7. Boss HUD ("TECELÃ-RAIZ" + 3 phase/HP segments)
    const bossActive =
      Boolean(snapshot.bossHud?.active) && snapshot.screen === 'playing' && !cutsceneActive;
    if (bossActive !== this.lastBossActive) {
      this.lastBossActive = bossActive;
      this.bossHudEl.classList.toggle('is-visible', bossActive);
    }
    if (bossActive && snapshot.bossHud) {
      const b = snapshot.bossHud;
      const segCount = Math.max(1, Math.min(6, Math.round(b.maxHp || 3)));
      const displayName = b.name?.trim() ? b.name : 'TECELÃ-RAIZ';
      const bossKey = `${displayName}|${b.hp.toFixed(2)}|${segCount}|${b.phase}`;
      if (bossKey !== this.lastBossKey) {
        this.lastBossKey = bossKey;
        this.bossNameEl.textContent = displayName;
        this.bossPhaseEl.textContent = ROMAN_PHASES[b.phase] ?? `FASE ${b.phase}`;
        this.bossHudEl.dataset.phase = String(b.phase);

        if (segCount !== this.lastBossMaxSegments || this.bossSegmentsEl.children.length !== segCount) {
          this.lastBossMaxSegments = segCount;
          this.bossSegmentsEl.innerHTML = buildBossSegmentsHtml(segCount);
        }

        const clampedHp = Math.max(0, Math.min(segCount, b.hp));
        for (let i = 0; i < segCount; i++) {
          const seg = this.bossSegmentsEl.children[i] as HTMLElement | undefined;
          if (!seg) continue;
          const fill = seg.firstElementChild as HTMLElement | null;
          const segRatio = Math.max(0, Math.min(1, clampedHp - i));
          seg.classList.toggle('is-depleted', segRatio <= 0.001);
          seg.classList.toggle('is-active-seg', segRatio > 0.001 && i === Math.ceil(clampedHp) - 1);
          if (fill) {
            fill.style.width = `${Math.round(segRatio * 100)}%`;
          }
        }
      }
    } else if (this.lastBossKey !== '') {
      this.lastBossKey = '';
    }

    // 8. Spirit Fragments counter + subtle glow pulse on pickup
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

    // 9. Zone name & transition banner
    if (snapshot.zoneName !== this.lastZoneName) {
      this.lastZoneName = snapshot.zoneName;
      this.zoneChipEl.textContent = snapshot.zoneName;
      if (snapshot.screen === 'playing') {
        if (cutsceneActive) {
          this.pendingZoneBanner = { name: snapshot.zoneName, subtitle: snapshot.zoneSubtitle };
        } else {
          this.triggerZoneBanner(snapshot.zoneName, snapshot.zoneSubtitle);
        }
      }
    }

    // 10. Backend + FPS subtle badge
    const backendLabel = `${snapshot.rendererBackend} · ${snapshot.fps} FPS`;
    if (backendLabel !== this.lastBackendFps) {
      this.lastBackendFps = backendLabel;
      this.backendTextEl.textContent = backendLabel;
    }

    // 11. Master sound mute state (HUD + Pause dialog)
    if (snapshot.soundMuted !== this.lastMuted) {
      this.lastMuted = snapshot.soundMuted;
      const icon = snapshot.soundMuted ? ICON_SOUND_OFF : ICON_SOUND_ON;
      this.muteBtn.innerHTML = icon;
      this.muteBtn.classList.toggle('is-muted', snapshot.soundMuted);
      this.muteBtn.setAttribute('aria-pressed', String(snapshot.soundMuted));
      this.muteBtn.setAttribute(
        'aria-label',
        snapshot.soundMuted ? 'Ativar som geral' : 'Silenciar som geral',
      );

      this.pauseMuteIcon.innerHTML = icon;
      this.pauseMuteState.textContent = snapshot.soundMuted ? 'Silenciado' : 'Ativo';
      this.pauseMuteBtn.classList.toggle('is-muted', snapshot.soundMuted);
      this.pauseMuteBtn.setAttribute('aria-pressed', String(snapshot.soundMuted));
    }

    // 12. PT-BR Gemini Narration mute state (HUD + Pause dialog)
    if (snapshot.narrationMuted !== this.lastNarrationMuted) {
      this.lastNarrationMuted = snapshot.narrationMuted;
      const icon = snapshot.narrationMuted ? ICON_VOICE_OFF : ICON_VOICE_ON;
      this.narrationBtn.innerHTML = icon;
      this.narrationBtn.classList.toggle('is-muted', snapshot.narrationMuted);
      this.narrationBtn.setAttribute('aria-pressed', String(snapshot.narrationMuted));
      this.narrationBtn.setAttribute(
        'aria-label',
        snapshot.narrationMuted
          ? 'Ativar narração PT-BR (Voz Gemini)'
          : 'Silenciar narração PT-BR (Voz Gemini)',
      );

      this.pauseNarrationIcon.innerHTML = icon;
      this.pauseNarrationState.textContent = snapshot.narrationMuted ? 'Silenciada' : 'Ativa';
      this.pauseNarrationBtn.classList.toggle('is-muted', snapshot.narrationMuted);
      this.pauseNarrationBtn.setAttribute('aria-pressed', String(snapshot.narrationMuted));
    }

    // 13. Reactive 1-line poetic toast (non-blocking)
    const toastVal = snapshot.screen === 'playing' && !cutsceneActive ? snapshot.toastText : null;
    if (toastVal !== this.lastToastText) {
      this.lastToastText = toastVal;
      if (toastVal) {
        this.storyToastTextEl.textContent = toastVal;
        this.storyToastEl.classList.add('is-visible');
      } else {
        this.storyToastEl.classList.remove('is-visible');
      }
    }

    // 14. Sanctuary activation progress bar
    const pct = Math.round(Math.max(0, Math.min(1, snapshot.sanctuaryProgress)) * 100);
    const showMeter = snapshot.screen === 'playing' && !cutsceneActive && pct > 1 && pct < 100;
    const sanctuaryKey = `${showMeter ? 1 : 0}|${pct}`;
    if (sanctuaryKey !== this.lastSanctuaryKey) {
      this.lastSanctuaryKey = sanctuaryKey;
      this.sanctuaryMeter.classList.toggle('is-visible', showMeter);
      this.sanctuaryMeter.setAttribute('aria-valuenow', String(pct));
      this.sanctuaryPctEl.textContent = `${pct}%`;
      this.sanctuaryFillEl.style.width = `${pct}%`;
    }

    // 15. Contextual interaction prompt
    const promptVal =
      snapshot.screen === 'playing' && !cutsceneActive ? snapshot.interactionPrompt : null;
    if (promptVal !== this.lastPrompt) {
      this.lastPrompt = promptVal;
      if (promptVal) {
        this.interactionTextEl.textContent = promptVal;
        this.interactionPromptEl.classList.add('is-visible');
      } else {
        this.interactionPromptEl.classList.remove('is-visible');
      }
    }

    // 16. Diegetic hint banner
    const activeHint = snapshot.screen === 'playing' && !cutsceneActive ? snapshot.activeHint : null;
    const hintKey = activeHint ? `${activeHint.title}::${activeHint.keys}` : '';
    if (hintKey !== this.lastHintKey) {
      this.lastHintKey = hintKey;
      if (activeHint) {
        this.hintTitleEl.textContent = activeHint.title;
        this.hintKeysEl.textContent = activeHint.keys;
        this.hintBanner.classList.add('is-visible');
      } else {
        this.hintBanner.classList.remove('is-visible');
      }
    }
  }
}
