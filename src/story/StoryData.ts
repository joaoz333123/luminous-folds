import type {
  CutsceneDef,
  NarrationClipId,
  StoryToastDef,
  StoryToastId,
} from '../types';

export interface VictoryNarrationDef {
  title: string;
  text: string;
  clipId: NarrationClipId;
}

/**
 * Complete narrative & automatic cutscene catalog for "Luminous Folds — O Calor que Permanece".
 * Purely headless data: zero DOM, Three.js, or Audio dependencies.
 * Protagonists: Beatriz (Red Tabby, amber) & Serena (Lilac, moonlight).
 */
export const STORY_CUTSCENES: CutsceneDef[] = [
  // =========================================================================
  // PRÓLOGO (Intro Cutscene · 4 cartelas · pulável após 0.45s)
  // =========================================================================
  {
    id: 'prologue',
    title: 'O Calor que Permanece',
    onStart: true,
    skipGuardSec: 0.45,
    musicCue: 'prologue',
    beatrizMarkOffsetX: -0.95,
    serenaMarkOffsetX: 0.95,
    cards: [
      {
        clipId: 'prologue_1',
        text: 'Quando a geada acordou as teias antigas, nossa mãe não pediu socorro.',
        minDurationSec: 4.5,
        beatrizPose: 'sleep',
        serenaPose: 'sleep',
        camera: {
          x: 14.0,
          y: 11.4,
          z: 21.5,
          lookX: 11.2,
          lookY: 8.6,
          lerpSpeed: 1.4,
        },
      },
      {
        clipId: 'prologue_2',
        text: 'Ela partiu o próprio calor em dois — brasa para o passo, luar para o olhar — e nos confiou à correnteza.',
        minDurationSec: 5.0,
        beatrizPose: 'alertStance',
        serenaPose: 'sleep',
        camera: {
          x: 8.2,
          y: 6.0,
          z: 16.4,
          lookX: 6.2,
          lookY: 3.3,
          lerpSpeed: 1.8,
        },
      },
      {
        clipId: 'prologue_3',
        text: 'Acordamos longe do ninho. Mas lá no alto, na Árvore Ancestral, uma última fagulha ainda respira.',
        minDurationSec: 4.8,
        beatrizPose: 'nuzzle',
        serenaPose: 'nuzzle',
        camera: {
          x: 4.5,
          y: 2.3,
          z: 11.8,
          lookX: 4.7,
          lookY: 1.4,
          lerpSpeed: 2.2,
        },
      },
      {
        clipId: 'prologue_4',
        text: 'A floresta é grande demais para uma gata só. Ainda bem que somos duas.',
        minDurationSec: 4.4,
        beatrizPose: 'lookAtHorizon',
        serenaPose: 'lookAtHorizon',
        camera: {
          x: 4.5,
          y: 2.0,
          z: 10.5,
          lookX: 6.8,
          lookY: 1.5,
          lerpSpeed: 2.4,
        },
        triggerPulseCat: 'both',
      },
    ],
  },

  // =========================================================================
  // CENA #1 — Z1: Clareira do Despertar (pós latch-z1)
  // =========================================================================
  {
    id: 'scene1',
    title: 'Duas Vozes no Nevoeiro',
    triggerX: 45,
    requireLatchId: 'latch-z1',
    skipGuardSec: 0.45,
    musicCue: 'scene1',
    beatrizMarkOffsetX: -0.85,
    serenaMarkOffsetX: 0.85,
    cards: [
      {
        clipId: 'scene1',
        text: 'A voz de Beatriz corta o medo como faísca. A de Serena faz a floresta lembrar quem somos.',
        minDurationSec: 4.6,
        beatrizPose: 'nuzzle',
        serenaPose: 'unisonMeow',
        camera: {
          x: 45.2,
          y: 2.6,
          z: 11.2,
          lookX: 46.8,
          lookY: 1.6,
          lerpSpeed: 2.6,
        },
        triggerPulseCat: 'serena',
      },
    ],
  },

  // =========================================================================
  // CENA #2 — Z2: Bosque das Teias Baixas (pan para Aranha + Árvore + Caixa)
  // =========================================================================
  {
    id: 'scene2',
    title: 'Olhos na Seda',
    triggerX: 56,
    skipGuardSec: 0.45,
    musicCue: 'scene2',
    beatrizMarkOffsetX: 0.75,
    serenaMarkOffsetX: -1.05,
    cards: [
      {
        clipId: 'scene2',
        text: 'Sozinhas, somos pequenas demais para aquelas garras. Mas um galho cai pesado quando alguém sabe chamar.',
        minDurationSec: 5.0,
        beatrizPose: 'snarl',
        serenaPose: 'cower',
        camera: {
          x: 62.5,
          y: 4.2,
          z: 15.8,
          lookX: 69.0,
          lookY: 3.1,
          lerpSpeed: 2.2,
        },
      },
    ],
  },

  // =========================================================================
  // CENA #3 — Z3: Ravina das Cordas Luminosas (close-up afetuoso pós rope-1)
  // =========================================================================
  {
    id: 'scene3',
    title: 'Entre um Pulo e Outro',
    triggerX: 132,
    requireLatchId: 'latch-rope-1',
    skipGuardSec: 0.45,
    musicCue: 'scene3',
    beatrizMarkOffsetX: -0.55,
    serenaMarkOffsetX: 0.55,
    cards: [
      {
        clipId: 'scene3',
        text: 'Por um instante, o frio lá em cima parece distante. Com o calor da irmã ao lado, nenhuma ravina assusta.',
        minDurationSec: 5.0,
        beatrizPose: 'headBunt',
        serenaPose: 'headBunt',
        camera: {
          x: 132.0,
          y: 2.4,
          z: 9.8,
          lookX: 132.0,
          lookY: 1.5,
          lerpSpeed: 2.8,
        },
      },
    ],
  },

  // =========================================================================
  // CENA #4 — Z4: Caverna dos Espelhos (reflexo de Mirela na água)
  // =========================================================================
  {
    id: 'scene4',
    title: 'O Reflexo que Sobrou',
    triggerX: 172,
    skipGuardSec: 0.45,
    musicCue: 'scene4',
    beatrizMarkOffsetX: -0.8,
    serenaMarkOffsetX: 0.7,
    cards: [
      {
        clipId: 'scene4',
        text: 'A água guarda o que o vento levou. Serena chama baixinho — e Beatriz responde com a única promessa que sabe fazer.',
        minDurationSec: 5.5,
        beatrizPose: 'lick',
        serenaPose: 'nuzzle',
        mirelaMode: 'reflection',
        camera: {
          x: 172.8,
          y: 1.8,
          z: 10.0,
          lookX: 173.4,
          lookY: 1.0,
          lerpSpeed: 2.3,
        },
        triggerPulseCat: 'serena',
      },
    ],
  },

  // =========================================================================
  // CENA #5 — Z5: Brejo dos Esporos e Geada (a flor apagada de Mirela)
  // =========================================================================
  {
    id: 'scene5',
    title: 'Se Uma Cair',
    triggerX: 215,
    skipGuardSec: 0.45,
    musicCue: 'scene5',
    beatrizMarkOffsetX: 0.7,
    serenaMarkOffsetX: -0.9,
    cards: [
      {
        clipId: 'scene5',
        text: 'A flor da mãe jaz apagada sob a geada. Se o escuro tentar nos derrubar, não corra — fique perto do meu passo.',
        minDurationSec: 5.5,
        beatrizPose: 'snarl',
        serenaPose: 'alertStance',
        camera: {
          x: 215.4,
          y: 2.4,
          z: 10.8,
          lookX: 216.2,
          lookY: 1.5,
          lerpSpeed: 2.4,
        },
      },
    ],
  },

  // =========================================================================
  // CENA #6 — Z6: Copas da Tempestade (plano aberto grandioso)
  // =========================================================================
  {
    id: 'scene6',
    title: 'Acima das Teias',
    triggerX: 269,
    skipGuardSec: 0.45,
    musicCue: 'scene6',
    beatrizMarkOffsetX: -0.75,
    serenaMarkOffsetX: 0.75,
    cards: [
      {
        clipId: 'scene6',
        text: 'Falta pouco. Lá em cima o ninho ainda nos espera — e agora o vento corre a nosso favor.',
        minDurationSec: 4.8,
        beatrizPose: 'unisonMeow',
        serenaPose: 'unisonMeow',
        camera: {
          x: 271.5,
          y: 8.6,
          z: 21.5,
          lookX: 275.0,
          lookY: 7.2,
          lerpSpeed: 1.8,
        },
        triggerPulseCat: 'both',
      },
    ],
  },

  // =========================================================================
  // CENA #7 — Z7: Limiar da Tecelã (pan pela arena da chefe)
  // =========================================================================
  {
    id: 'scene7',
    title: 'Ninguém Apaga o que Guardamos',
    triggerX: 321,
    skipGuardSec: 0.45,
    musicCue: 'scene7',
    beatrizMarkOffsetX: 0.65,
    serenaMarkOffsetX: -0.85,
    cards: [
      {
        clipId: 'scene7',
        text: 'A Tecelã-Raiz guarda o inverno com garras e seda. Nós guardamos uma à outra.',
        minDurationSec: 5.0,
        beatrizPose: 'snarl',
        serenaPose: 'alertStance',
        camera: {
          x: 336.0,
          y: 5.2,
          z: 18.0,
          lookX: 344.0,
          lookY: 3.4,
          lerpSpeed: 1.9,
        },
        triggerPulseCat: 'serena',
      },
    ],
  },

  // =========================================================================
  // CENA #8 — Z8: Santuário da Árvore Ancestral (Catarse · 2 cartelas)
  // =========================================================================
  {
    id: 'scene8',
    title: 'O Calor que Permanece',
    triggerX: 394,
    onSanctuaryComplete: true,
    skipGuardSec: 0.45,
    musicCue: 'scene8',
    beatrizMarkOffsetX: -1.1,
    serenaMarkOffsetX: 1.1,
    cards: [
      {
        clipId: 'scene8_1',
        text: 'Na copa enfim quieta, o calor da mãe regressa — não para ficar, mas para vê-las inteiras.',
        minDurationSec: 5.2,
        beatrizPose: 'unisonMeow',
        serenaPose: 'unisonMeow',
        mirelaMode: 'embrace',
        camera: {
          x: 394.0,
          y: 7.4,
          z: 13.8,
          lookX: 394.0,
          lookY: 6.2,
          lerpSpeed: 1.7,
        },
        triggerPulseCat: 'both',
      },
      {
        clipId: 'scene8_2',
        text: 'O luar ainda tem fendas. Mas onde duas irmãs dormem juntas, o inverno nunca mais entra.',
        minDurationSec: 5.4,
        beatrizPose: 'lick',
        serenaPose: 'nuzzle',
        mirelaMode: 'embrace',
        camera: {
          x: 394.0,
          y: 6.4,
          z: 10.6,
          lookX: 394.0,
          lookY: 5.6,
          lerpSpeed: 2.0,
        },
      },
    ],
  },
];

export const STORY_TOASTS: Record<StoryToastId, StoryToastDef> = {
  firstFragment: {
    id: 'firstFragment',
    text: 'Uma centelha do ronronar de Mirela — o caminho até a copa é por aqui.',
    clipId: 'toast_fragment',
    durationSec: 4.6,
  },
  firstDowned: {
    id: 'firstDowned',
    text: 'Não deixe o calor escapar — corra e lamba sua irmã!',
    clipId: 'toast_downed',
    durationSec: 4.2,
  },
  firstRevive: {
    id: 'firstRevive',
    text: 'O gesto antigo da mãe ainda mora na ponta da língua.',
    clipId: 'toast_revive',
    durationSec: 4.2,
  },
};

export const VICTORY_NARRATION: VictoryNarrationDef = {
  title: 'O CALOR QUE PERMANECE',
  text: 'No oco iluminado da Árvore Ancestral, Beatriz e Serena descobriram que a promessa de Mirela nunca se apagou — viveu o tempo todo no calor entre uma irmã e outra.',
  clipId: 'victory',
};

const CUTSCENE_BY_ID = new Map<string, CutsceneDef>(
  STORY_CUTSCENES.map((def) => [def.id, def]),
);

export function getCutsceneById(id: string): CutsceneDef | undefined {
  return CUTSCENE_BY_ID.get(id);
}
