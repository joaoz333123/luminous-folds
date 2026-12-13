import type {
  CatId,
  CatRuntime,
  CutsceneCameraOverride,
  CutsceneCardDef,
  CutsceneDef,
  CutscenePose,
  HudCutsceneSnapshot,
  NarrationClipId,
  PuzzleWorldState,
  StoryState,
  StoryToastId,
} from '../types';
import { getCutsceneById, STORY_CUTSCENES, STORY_TOASTS } from './StoryData';

/**
 * Pure headless story & cutscene events emitted by StoryDirector on each tick.
 * Consumed by main.ts to drive NarrationPlayer, SoundEngine, and VFX pulses.
 */
export interface StoryEvents {
  startedCutsceneId: string | null;
  cardClipToPlay: NarrationClipId | null;
  stopNarration: boolean;
  musicCue: string | null;
  pulseCat: CatId | 'both' | null;
  finishedCutsceneId: string | null;
  toastClipToPlay: NarrationClipId | null;
}

const POST_CUTSCENE_INVULN_SEC = 1.2;
const PARTNER_REUNITE_DISTANCE = 10.0;
const TRIGGER_X_WINDOW = 16.0;
const AUDIO_TAIL_BUFFER_SEC = 0.55;

function createEmptyEvents(): StoryEvents {
  return {
    startedCutsceneId: null,
    cardClipToPlay: null,
    stopNarration: false,
    musicCue: null,
    pulseCat: null,
    finishedCutsceneId: null,
    toastClipToPlay: null,
  };
}

export function createStoryState(): StoryState {
  return {
    activeCutsceneId: null,
    activeCardIndex: 0,
    cardElapsed: 0,
    cutsceneElapsed: 0,
    seenCutscenes: new Set<string>(),
    seenToasts: new Set<string>(),
    activeToast: null,
    mirelaMode: 'none',
    mirelaAnchor: null,
    cameraOverride: null,
  };
}

export function getEffectiveCardDuration(
  card: CutsceneCardDef,
  clipDurations?: Partial<Record<NarrationClipId, number>>,
): number {
  const clipDuration = clipDurations?.[card.clipId] ?? 0;
  return Math.max(card.minDurationSec, clipDuration + AUDIO_TAIL_BUFFER_SEC);
}

function isIntimatePose(pose: CutscenePose | undefined): boolean {
  return pose === 'nuzzle' || pose === 'headBunt' || pose === 'lick';
}

function resolveCameraOverride(
  def: CutsceneDef,
  card: CutsceneCardDef,
  beatriz: CatRuntime,
  serena: CatRuntime,
): CutsceneCameraOverride | null {
  if (!card.camera) return null;

  const cam: CutsceneCameraOverride = { ...card.camera };

  // Keep zone cutscenes cleanly framed vertically regardless of terrain elevation shifts
  if (!def.onStart && !def.onSanctuaryComplete) {
    const midY = (beatriz.y + serena.y) * 0.5;
    const expectedLookY = midY + 1.0;
    if (Math.abs(cam.lookY - expectedLookY) > 2.4) {
      const verticalTilt = cam.y - cam.lookY;
      cam.lookY = expectedLookY;
      cam.y = expectedLookY + verticalTilt;
    }
  }

  return cam;
}

function applyCardToState(
  def: CutsceneDef,
  cardIndex: number,
  state: StoryState,
  beatriz: CatRuntime,
  serena: CatRuntime,
): CutsceneCardDef {
  const card = def.cards[cardIndex];
  const beatrizPose: CutscenePose = card.beatrizPose ?? 'none';
  const serenaPose: CutscenePose = card.serenaPose ?? 'none';

  beatriz.cutscenePose = beatrizPose;
  serena.cutscenePose = serenaPose;

  // Orient facing naturally based on pose or scene focus
  if (isIntimatePose(beatrizPose) || isIntimatePose(serenaPose)) {
    const beatrizOnLeft = beatriz.x <= serena.x;
    beatriz.facing = beatrizOnLeft ? 1 : -1;
    serena.facing = beatrizOnLeft ? -1 : 1;
  } else if (card.camera) {
    beatriz.facing = card.camera.lookX >= beatriz.x - 0.5 ? 1 : -1;
    serena.facing = card.camera.lookX >= serena.x - 0.5 ? 1 : -1;
  } else {
    beatriz.facing = 1;
    serena.facing = 1;
  }

  const midX = (beatriz.x + serena.x) * 0.5;
  const midY = (beatriz.y + serena.y) * 0.5;

  const mirelaMode = card.mirelaMode ?? 'none';
  state.mirelaMode = mirelaMode;
  if (mirelaMode === 'reflection') {
    state.mirelaAnchor = { x: midX + 2.0, y: midY - 0.55 };
  } else if (mirelaMode === 'embrace') {
    state.mirelaAnchor = { x: def.triggerX ?? midX, y: midY + 1.6 };
  } else {
    state.mirelaAnchor = null;
  }

  state.cameraOverride = resolveCameraOverride(def, card, beatriz, serena);
  return card;
}

function lockCatForCutscene(cat: CatRuntime): void {
  cat.vx = 0;
  cat.vy = 0;
  cat.state = 'cutscene';
  cat.holdingRopeId = null;
  cat.climbingRopeId = null;
  cat.climbingTreeId = null;
  cat.isBoostPad = false;
  cat.bashTargetId = null;
  cat.bashTargetKind = null;
  cat.bashTimer = 0;
  cat.actionAnim = 'none';
  cat.actionAnimTimer = 0;
  cat.idleSocialState = 'none';
  cat.idleSocialRole = 'none';
  cat.invulnTimer = Math.max(cat.invulnTimer, 0.5);
}

function reuniteDistantPartner(
  def: CutsceneDef,
  beatriz: CatRuntime,
  serena: CatRuntime,
): void {
  const dist = Math.hypot(beatriz.x - serena.x, beatriz.y - serena.y);
  if (dist <= PARTNER_REUNITE_DISTANCE) return;

  const anchorX = def.triggerX ?? (beatriz.x + serena.x) * 0.5;
  const beatrizDist = Math.abs(beatriz.x - anchorX);
  const serenaDist = Math.abs(serena.x - anchorX);

  const beatrizOffset = def.beatrizMarkOffsetX ?? -0.85;
  const serenaOffset = def.serenaMarkOffsetX ?? 0.85;

  if (beatrizDist <= serenaDist) {
    // Bring Serena gently beside Beatriz on the safe lookout
    const deltaX = serenaOffset - beatrizOffset;
    const clampedDelta = Math.max(-2.2, Math.min(2.2, deltaX || 1.4));
    serena.x = beatriz.x + clampedDelta;
    serena.y = beatriz.y;
    serena.grounded = beatriz.grounded;
    serena.lastSafePos = { x: serena.x, y: serena.y };
  } else {
    // Bring Beatriz gently beside Serena on the safe lookout
    const deltaX = beatrizOffset - serenaOffset;
    const clampedDelta = Math.max(-2.2, Math.min(2.2, deltaX || -1.4));
    beatriz.x = serena.x + clampedDelta;
    beatriz.y = serena.y;
    beatriz.grounded = serena.grounded;
    beatriz.lastSafePos = { x: beatriz.x, y: beatriz.y };
  }
}

function endCutsceneInternal(
  state: StoryState,
  beatriz: CatRuntime,
  serena: CatRuntime,
  stopNarration: boolean,
): StoryEvents {
  const events = createEmptyEvents();
  if (!state.activeCutsceneId) return events;

  const finishedId = state.activeCutsceneId;
  state.activeCutsceneId = null;
  state.activeCardIndex = 0;
  state.cardElapsed = 0;
  state.cutsceneElapsed = 0;
  state.mirelaMode = 'none';
  state.mirelaAnchor = null;
  state.cameraOverride = null;

  for (const cat of [beatriz, serena]) {
    if (cat.state === 'cutscene') {
      cat.state = 'idle';
    }
    cat.cutscenePose = 'none';
    cat.vx = 0;
    cat.vy = 0;
    cat.invulnTimer = Math.max(cat.invulnTimer, POST_CUTSCENE_INVULN_SEC);
  }

  events.finishedCutsceneId = finishedId;
  events.stopNarration = stopNarration;
  return events;
}

export function startCutscene(
  id: string,
  state: StoryState,
  beatriz: CatRuntime,
  serena: CatRuntime,
  force = false,
): StoryEvents {
  const events = createEmptyEvents();
  const def = getCutsceneById(id);
  if (!def || def.cards.length === 0) return events;

  if (!force && state.seenCutscenes.has(id)) {
    return events;
  }

  // Never interrupt a downed state unless explicitly forced
  if (!force && (beatriz.state === 'downed' || serena.state === 'downed')) {
    return events;
  }

  state.seenCutscenes.add(id);
  state.activeCutsceneId = id;
  state.activeCardIndex = 0;
  state.cardElapsed = 0;
  state.cutsceneElapsed = 0;

  reuniteDistantPartner(def, beatriz, serena);
  lockCatForCutscene(beatriz);
  lockCatForCutscene(serena);

  const firstCard = applyCardToState(def, 0, state, beatriz, serena);

  events.startedCutsceneId = id;
  events.cardClipToPlay = firstCard.clipId;
  events.musicCue = def.musicCue;
  events.pulseCat = firstCard.triggerPulseCat ?? null;
  return events;
}

export function skipActiveCutscene(
  state: StoryState,
  beatriz: CatRuntime,
  serena: CatRuntime,
): StoryEvents {
  return endCutsceneInternal(state, beatriz, serena, true);
}

export function triggerToast(
  toastId: StoryToastId,
  state: StoryState,
  clipDurations?: Partial<Record<NarrationClipId, number>>,
): NarrationClipId | null {
  if (state.seenToasts.has(toastId)) return null;

  const def = STORY_TOASTS[toastId];
  if (!def) return null;

  state.seenToasts.add(toastId);
  const clipSec = clipDurations?.[def.clipId] ?? 0;
  const duration = Math.max(def.durationSec, clipSec + AUDIO_TAIL_BUFFER_SEC);

  state.activeToast = {
    text: def.text,
    timer: duration,
    clipId: def.clipId,
  };

  // Avoid cutting off an active cutscene voice-over with a reactive toast clip
  if (state.activeCutsceneId) {
    return null;
  }
  return def.clipId;
}

export function resetForNewRun(state: StoryState): void {
  state.activeCutsceneId = null;
  state.activeCardIndex = 0;
  state.cardElapsed = 0;
  state.cutsceneElapsed = 0;
  state.seenCutscenes.clear();
  state.seenToasts.clear();
  state.activeToast = null;
  state.mirelaMode = 'none';
  state.mirelaAnchor = null;
  state.cameraOverride = null;
}

/**
 * Convenience helper for direct-zone QA presets (?scene=zoneN):
 * marks prologue and earlier zone cutscenes as already seen so they don't replay out of order.
 */
export function markCutscenesBeforeX(x: number, state: StoryState): void {
  for (const def of STORY_CUTSCENES) {
    if (def.onStart) {
      state.seenCutscenes.add(def.id);
    } else if (
      def.triggerX !== undefined &&
      !def.onSanctuaryComplete &&
      def.triggerX < x - 2
    ) {
      state.seenCutscenes.add(def.id);
    }
  }
}

export function getHudCutsceneSnapshot(
  state: StoryState,
): HudCutsceneSnapshot | null {
  if (!state.activeCutsceneId) return null;
  const def = getCutsceneById(state.activeCutsceneId);
  if (!def || def.cards.length === 0) return null;

  const idx = Math.max(0, Math.min(def.cards.length - 1, state.activeCardIndex));
  const card = def.cards[idx];
  return {
    active: true,
    title: def.title,
    text: card.text,
    skippable: state.cutsceneElapsed >= def.skipGuardSec,
    cardIndex: idx,
    totalCards: def.cards.length,
  };
}

export function stepStory(
  dt: number,
  beatriz: CatRuntime,
  serena: CatRuntime,
  puzzleState: PuzzleWorldState,
  state: StoryState,
  inputSkipPressed: boolean,
  clipDurations?: Partial<Record<NarrationClipId, number>>,
): StoryEvents {
  // Always tick non-blocking toast timer
  if (state.activeToast) {
    state.activeToast.timer -= dt;
    if (state.activeToast.timer <= 0) {
      state.activeToast = null;
    }
  }

  // Active cutscene playback
  if (state.activeCutsceneId) {
    const def = getCutsceneById(state.activeCutsceneId);
    if (!def || def.cards.length === 0) {
      return endCutsceneInternal(state, beatriz, serena, false);
    }

    // Keep both sisters motionless & protected during the entire cutscene
    for (const cat of [beatriz, serena]) {
      cat.vx = 0;
      cat.vy = 0;
      cat.state = 'cutscene';
      cat.invulnTimer = Math.max(cat.invulnTimer, 0.35);
    }

    state.cutsceneElapsed += dt;
    state.cardElapsed += dt;

    // Respect skip guard window before honoring skip input
    if (inputSkipPressed && state.cutsceneElapsed >= def.skipGuardSec) {
      return skipActiveCutscene(state, beatriz, serena);
    }

    const currentCard = def.cards[state.activeCardIndex];
    const effectiveDuration = getEffectiveCardDuration(currentCard, clipDurations);

    if (state.cardElapsed >= effectiveDuration) {
      const nextIndex = state.activeCardIndex + 1;
      if (nextIndex < def.cards.length) {
        state.activeCardIndex = nextIndex;
        state.cardElapsed = 0;
        const nextCard = applyCardToState(def, nextIndex, state, beatriz, serena);

        const events = createEmptyEvents();
        events.cardClipToPlay = nextCard.clipId;
        events.pulseCat = nextCard.triggerPulseCat ?? null;
        return events;
      }

      // Natural completion of final card
      return endCutsceneInternal(state, beatriz, serena, false);
    }

    return createEmptyEvents();
  }

  // No cutscene active — handle reactive first-time toasts & defer triggers if downed
  let autoToastClip: NarrationClipId | null = null;

  if (beatriz.state === 'downed' || serena.state === 'downed') {
    if (!state.seenToasts.has('firstDowned')) {
      autoToastClip = triggerToast('firstDowned', state, clipDurations);
    }
    const events = createEmptyEvents();
    events.toastClipToPlay = autoToastClip;
    return events;
  }

  // Check Sanctuary completion finale (scene8) first
  for (const def of STORY_CUTSCENES) {
    if (!def.onSanctuaryComplete) continue;
    if (state.seenCutscenes.has(def.id)) continue;
    if (puzzleState.victory || puzzleState.sanctuaryProgress >= 1) {
      return startCutscene(def.id, state, beatriz, serena);
    }
  }

  // Check positional zone cutscenes (scene1..scene7)
  const leadX = Math.max(beatriz.x, serena.x);
  for (const def of STORY_CUTSCENES) {
    if (def.onStart || def.onSanctuaryComplete || def.triggerX === undefined) {
      continue;
    }
    if (state.seenCutscenes.has(def.id)) continue;

    if (def.requireLatchId && !puzzleState.latchesActivated.has(def.requireLatchId)) {
      continue;
    }

    if (leadX >= def.triggerX && leadX <= def.triggerX + TRIGGER_X_WINDOW) {
      return startCutscene(def.id, state, beatriz, serena);
    }
  }

  // Non-blocking first-fragment toast when no cutscene fired on this tick
  if (
    puzzleState.collectedFragments.size > 0 &&
    !state.seenToasts.has('firstFragment')
  ) {
    autoToastClip = triggerToast('firstFragment', state, clipDurations);
  }

  const events = createEmptyEvents();
  events.toastClipToPlay = autoToastClip;
  return events;
}
