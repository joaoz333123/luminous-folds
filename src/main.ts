import * as THREE from 'three/webgpu';
import './ui/style.css';
import type {
  CatId,
  CatRuntime,
  GameHudSnapshot,
  HudBossSnapshot,
  IdleSocialState,
} from './types';
import { GameRenderer } from './engine/Renderer';
import { LightingSystem } from './engine/LightingSystem';
import { AtmosphereVFX } from './engine/AtmosphereVFX';
import { CameraController } from './engine/CameraController';
import { InputManager } from './game/InputManager';
import { CatMesh } from './game/CatMesh';
import { CoopManager } from './game/CoopManager';
import { createPuzzleWorldState } from './game/Puzzles';
import { createEnemyWorldState } from './game/EnemySystem';
import { resetIdleBehavior } from './game/IdleBehavior';
import { FOREST_LEVEL, getZoneAtX } from './level/ForestLevelData';
import { LevelVisuals } from './level/LevelBuilder';
import { EnemyVisuals } from './level/EnemyVisuals';
import { SoundEngine } from './audio/SoundEngine';
import { NarrationPlayer } from './audio/NarrationPlayer';
import {
  type StoryEvents,
  createStoryState,
  getHudCutsceneSnapshot,
  markCutscenesBeforeX,
  resetForNewRun,
  skipActiveCutscene,
  startCutscene,
  stepStory,
  triggerToast,
} from './story/StoryDirector';
import { getCutsceneById, VICTORY_NARRATION } from './story/StoryData';
import { HudOverlay } from './ui/HudOverlay';

type ScreenState = 'title' | 'playing' | 'paused' | 'victory';

interface ZonePreset {
  beatrizX: number;
  beatrizY: number;
  serenaX: number;
  serenaY: number;
  camX: number;
  camY: number;
  checkpointId: string;
  latches?: string[];
  bossDefeated?: boolean;
  seenCutsceneIds?: string[];
}

const ZONE_PRESETS: Record<number, ZonePreset> = {
  1: {
    beatrizX: 17.4,
    beatrizY: 0.45,
    serenaX: 19.2,
    serenaY: 0.45,
    camX: 19.6,
    camY: 2.8,
    checkpointId: 'cp-1',
    seenCutsceneIds: ['prologue'],
  },
  2: {
    beatrizX: 64.0,
    beatrizY: 0.45,
    serenaX: 65.4,
    serenaY: 0.45,
    camX: 68.5,
    camY: 3.1,
    checkpointId: 'cp-2',
    seenCutsceneIds: ['prologue', 'scene1', 'scene2'],
  },
  3: {
    beatrizX: 108.4,
    beatrizY: 0.45,
    serenaX: 111.6,
    serenaY: 0.45,
    camX: 112.5,
    camY: 4.5,
    checkpointId: 'cp-3',
    seenCutsceneIds: ['prologue', 'scene1', 'scene2'],
  },
  4: {
    beatrizX: 191.6,
    beatrizY: 5.65,
    serenaX: 194.6,
    serenaY: 5.65,
    camX: 196.5,
    camY: 7.4,
    checkpointId: 'cp-4',
    latches: ['latch-z4'],
    seenCutsceneIds: ['prologue', 'scene1', 'scene2', 'scene3', 'scene4'],
  },
  5: {
    beatrizX: 220.6,
    beatrizY: 2.45,
    serenaX: 222.0,
    serenaY: 2.45,
    camX: 225.5,
    camY: 4.2,
    checkpointId: 'cp-5',
    seenCutsceneIds: ['prologue', 'scene1', 'scene2', 'scene3', 'scene4', 'scene5'],
  },
  6: {
    beatrizX: 269.6,
    beatrizY: 5.65,
    serenaX: 271.0,
    serenaY: 5.65,
    camX: 275.5,
    camY: 8.6,
    checkpointId: 'cp-6',
    seenCutsceneIds: ['prologue', 'scene1', 'scene2', 'scene3', 'scene4', 'scene5', 'scene6'],
  },
  7: {
    beatrizX: 329.0,
    beatrizY: 3.45,
    serenaX: 330.6,
    serenaY: 3.45,
    camX: 339.0,
    camY: 6.2,
    checkpointId: 'cp-7',
    seenCutsceneIds: [
      'prologue',
      'scene1',
      'scene2',
      'scene3',
      'scene4',
      'scene5',
      'scene6',
      'scene7',
    ],
  },
  8: {
    beatrizX: 389.4,
    beatrizY: 5.45,
    serenaX: 398.4,
    serenaY: 5.45,
    camX: 394.0,
    camY: 7.4,
    checkpointId: 'cp-8',
    bossDefeated: true,
    seenCutsceneIds: [
      'prologue',
      'scene1',
      'scene2',
      'scene3',
      'scene4',
      'scene5',
      'scene6',
      'scene7',
    ],
  },
};

const CUTSCENE_STAGING: Record<
  string,
  {
    beatrizX: number;
    beatrizY: number;
    serenaX: number;
    serenaY: number;
    latches?: string[];
    bossDefeated?: boolean;
  }
> = {
  prologue: { beatrizX: 3.5, beatrizY: 0.45, serenaX: 5.4, serenaY: 0.45 },
  scene1: {
    beatrizX: 44.1,
    beatrizY: 0.45,
    serenaX: 45.9,
    serenaY: 0.45,
    latches: ['latch-z1'],
  },
  scene2: { beatrizX: 56.6, beatrizY: 0.45, serenaX: 54.9, serenaY: 0.45 },
  scene3: {
    beatrizX: 131.4,
    beatrizY: 6.95,
    serenaX: 132.6,
    serenaY: 6.95,
    latches: ['latch-rope-1'],
  },
  scene4: { beatrizX: 171.2, beatrizY: 1.45, serenaX: 172.7, serenaY: 1.45 },
  scene5: { beatrizX: 215.7, beatrizY: 5.65, serenaX: 214.1, serenaY: 5.65 },
  scene6: { beatrizX: 268.2, beatrizY: 5.65, serenaX: 269.8, serenaY: 5.65 },
  scene7: { beatrizX: 321.6, beatrizY: 6.25, serenaX: 320.1, serenaY: 6.25 },
  scene8: {
    beatrizX: 391.5,
    beatrizY: 5.45,
    serenaX: 396.5,
    serenaY: 5.45,
    bossDefeated: true,
  },
};

function describeCatStatus(cat: CatRuntime, isActive: boolean): string {
  if (cat.state === 'downed') return 'Caída!';
  if (cat.state === 'lickRevive') return 'Lambendo Irmã';
  if (cat.state === 'climbTree') return 'Escalando Árvore';
  if (cat.state === 'cutscene') return 'Cena';
  if (cat.state === 'holdRope') return 'Segurando Corda';
  if (cat.state === 'climbRope') return 'Escalando Corda';
  if (cat.state === 'crouchBoost' || cat.isBoostPad) return 'Base de Salto';
  if (cat.state === 'bashAim') return 'Mirando Spirit Bash';
  if (cat.state === 'wallSlide') return 'Deslizando Parede';
  if (cat.state === 'victory') return 'Luz Restaurada';
  if (cat.idleSocialState === 'groom') return 'Carinho';
  if (cat.idleSocialState === 'playFight') return 'Brincando';
  if (cat.idleSocialState === 'chase') return 'Correndo Juntas';
  if (isActive) return 'Ativa';
  if (cat.following) return 'Seguindo';
  return 'Aguardando';
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud-root') as HTMLElement | null;
  if (!canvas || !hudRoot) {
    throw new Error('Missing #game-canvas or #hud-root in DOM.');
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060d1c);
  scene.fog = new THREE.FogExp2(0x071324, 0.0145);

  const camera = new THREE.PerspectiveCamera(
    46,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    200,
  );
  camera.position.set(5, 3.2, 15.5);

  const gameRenderer = new GameRenderer(canvas);
  await gameRenderer.init(scene, camera);

  const level = FOREST_LEVEL;
  let puzzleState = createPuzzleWorldState(level);
  let enemyState = createEnemyWorldState(level);
  const storyState = createStoryState();
  const coop = new CoopManager(level);

  const lighting = new LightingSystem(scene, level);
  const atmosphere = new AtmosphereVFX(scene, level);
  const levelVisuals = new LevelVisuals(scene, level);
  const enemyVisuals = new EnemyVisuals(level);
  scene.add(enemyVisuals.group);

  const cameraController = new CameraController(camera, level.worldBounds);

  const beatrizMesh = new CatMesh('beatriz');
  const serenaMesh = new CatMesh('serena');
  scene.add(beatrizMesh.root);
  scene.add(serenaMesh.root);

  let screen: ScreenState = 'title';
  const input = new InputManager(canvas, () => screen === 'playing');
  const sound = new SoundEngine();
  const narration = new NarrationPlayer();

  // Connect Gemini TTS narration playback directly to ambient music ducking
  narration.onPlayingChange((playing) => {
    sound.setNarrationDucking(playing);
  });

  // Preload manifest quickly without ever blocking offline/headless boot
  await Promise.race([
    narration.loadManifest(),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, 450);
    }),
  ]);

  let activeHint: { title: string; keys: string } | null = null;
  let interactionPrompt: string | null = null;
  let trailAccum = 0;
  let lickVfxAccum = 0;
  let lickPurrAccum = 0;
  let heartbeatAccum = 0;
  let groomPurrAccum = 0;
  let pendingVictoryAfterScene8 = false;
  let totalTime = 0;

  const enterVictoryScreen = (): void => {
    pendingVictoryAfterScene8 = false;
    screen = 'victory';
    sound.playVictory();
    narration.play(VICTORY_NARRATION.clipId);
    atmosphere.spawnBurst(level.sanctuary.x, level.sanctuary.y + 2.2, 0xffd57a, 45, 7.0);
    atmosphere.spawnBurst(level.sanctuary.x, level.sanctuary.y + 2.2, 0xb8a3ff, 45, 7.0);
    atmosphere.spawnMirelaMotes(level.sanctuary.x, level.sanctuary.y + 2.4, 36);
    lighting.flashLight(level.sanctuary.x, level.sanctuary.y + 2.5, 0xffe49c, 4.5, 1.2);
    cameraController.triggerShake(0.32);
  };

  const handleStoryEvents = (se: StoryEvents): void => {
    if (se.stopNarration) {
      narration.stop(140);
    }
    if (se.musicCue) {
      sound.playCutsceneCue(se.musicCue);
    }
    if (se.cardClipToPlay) {
      narration.play(se.cardClipToPlay);
    }
    if (se.toastClipToPlay) {
      narration.play(se.toastClipToPlay);
    }
    if (se.pulseCat) {
      const emitCatPulse = (cat: CatRuntime, radius: number): void => {
        sound.playMeow(cat.id);
        atmosphere.spawnAcousticRing(cat.x, cat.y + 0.35, cat.auraColor, radius);
        lighting.flashLight(cat.x, cat.y + 0.45, cat.auraColor, 2.4, 0.55);
        levelVisuals.livingFoliage.triggerWave(cat.x, cat.y, cat.auraColor, radius * 1.45);
        puzzleState.lastAcousticPulse = {
          x: cat.x,
          y: cat.y,
          time: totalTime + (cat.id === 'serena' ? 0.001 : 0),
          kind: 'meow',
          catId: cat.id,
          radius,
        };
      };

      if (se.pulseCat === 'beatriz' || se.pulseCat === 'both') {
        emitCatPulse(coop.beatriz, se.pulseCat === 'both' ? 12.5 : 10.0);
      }
      if (se.pulseCat === 'serena' || se.pulseCat === 'both') {
        emitCatPulse(coop.serena, se.pulseCat === 'both' ? 12.5 : 11.0);
      }
    }
    if (se.finishedCutsceneId === 'scene8' && pendingVictoryAfterScene8) {
      enterVictoryScreen();
    }
  };

  const applyZonePreset = (zoneNumber: number): void => {
    const preset = ZONE_PRESETS[zoneNumber] ?? ZONE_PRESETS[1];
    storyState.activeCutsceneId = null;
    storyState.cameraOverride = null;
    storyState.mirelaMode = 'none';
    storyState.mirelaAnchor = null;
    narration.stop(80);
    pendingVictoryAfterScene8 = false;

    coop.beatriz.x = preset.beatrizX;
    coop.beatriz.y = preset.beatrizY;
    coop.serena.x = preset.serenaX;
    coop.serena.y = preset.serenaY;
    for (const cat of [coop.beatriz, coop.serena]) {
      cat.vx = 0;
      cat.vy = 0;
      cat.grounded = true;
      cat.state = 'idle';
      cat.hp = cat.maxHp;
      cat.bleedoutTimer = 0;
      cat.reviveProgress = 0;
      cat.holdingRopeId = null;
      cat.climbingRopeId = null;
      cat.climbingTreeId = null;
      cat.isBoostPad = false;
      cat.following = false;
      cat.cutscenePose = 'none';
      cat.actionAnim = 'none';
      cat.actionAnimTimer = 0;
      cat.lastSafePos = { x: cat.x, y: cat.y };
    }
    resetIdleBehavior(coop.beatriz, coop.serena);
    coop.activeCatId = 'beatriz';
    puzzleState.currentCheckpointId = preset.checkpointId;
    puzzleState.activatedCheckpoints.add(preset.checkpointId);

    if (preset.latches) {
      for (const latchId of preset.latches) {
        puzzleState.latchesActivated.add(latchId);
      }
    }
    if (preset.bossDefeated) {
      puzzleState.bossDefeated = true;
      enemyState.bossDefeated = true;
      const boss = enemyState.enemies.get('boss-tecela');
      if (boss) {
        boss.hp = 0;
        boss.state = 'defeated';
      }
    }

    markCutscenesBeforeX(preset.beatrizX, storyState);
    if (preset.seenCutsceneIds) {
      for (const cid of preset.seenCutsceneIds) {
        storyState.seenCutscenes.add(cid);
      }
    }

    cameraController.setCutsceneOverride(null);
    cameraController.snapTo(preset.camX, preset.camY);
  };

  const launchCutsceneStaged = (id: string, force = true): boolean => {
    const staging = CUTSCENE_STAGING[id];
    if (id === 'scene8') {
      coop.beatriz.x = level.sanctuary.beatrizPadX;
      coop.beatriz.y = level.sanctuary.padY + 0.5;
      coop.serena.x = level.sanctuary.serenaPadX;
      coop.serena.y = level.sanctuary.padY + 0.5;
    } else if (staging) {
      coop.beatriz.x = staging.beatrizX;
      coop.beatriz.y = staging.beatrizY;
      coop.serena.x = staging.serenaX;
      coop.serena.y = staging.serenaY;
    }

    if (staging || id === 'scene8') {
      for (const cat of [coop.beatriz, coop.serena]) {
        cat.vx = 0;
        cat.vy = 0;
        cat.grounded = true;
        cat.hp = cat.maxHp;
        cat.bleedoutTimer = 0;
        cat.reviveProgress = 0;
        cat.state = 'idle';
        cat.lastSafePos = { x: cat.x, y: cat.y };
      }
      if (staging?.latches) {
        for (const lid of staging.latches) {
          puzzleState.latchesActivated.add(lid);
        }
      }
      if (staging?.bossDefeated || id === 'scene8') {
        puzzleState.bossDefeated = true;
        enemyState.bossDefeated = true;
        const boss = enemyState.enemies.get('boss-tecela');
        if (boss) {
          boss.hp = 0;
          boss.state = 'defeated';
        }
      }
      markCutscenesBeforeX(coop.beatriz.x, storyState);
    }

    const cutsceneDef = getCutsceneById(id);
    const openingCam = cutsceneDef?.cards[0]?.camera;
    const snapX = openingCam ? openingCam.x : (coop.beatriz.x + coop.serena.x) * 0.5;
    const snapY = openingCam ? openingCam.y : (coop.beatriz.y + coop.serena.y) * 0.5 + 1.5;
    cameraController.setCutsceneOverride(null);
    cameraController.snapTo(snapX, snapY);

    const se = startCutscene(id, storyState, coop.beatriz, coop.serena, force);
    if (!se.startedCutsceneId) return false;
    cameraController.setCutsceneOverride(storyState.cameraOverride);
    handleStoryEvents(se);
    return true;
  };

  const startGame = (): void => {
    sound.unlock();
    screen = 'playing';
    input.clearAll();
    if (!storyState.seenCutscenes.has('prologue')) {
      const se = startCutscene('prologue', storyState, coop.beatriz, coop.serena, false);
      handleStoryEvents(se);
    }
  };

  const restartGame = (): void => {
    sound.unlock();
    narration.stop(120);
    pendingVictoryAfterScene8 = false;
    puzzleState = createPuzzleWorldState(level);
    enemyState = createEnemyWorldState(level);
    resetForNewRun(storyState);
    coop.reset(level, enemyState);
    cameraController.setCutsceneOverride(null);
    cameraController.snapTo(coop.beatriz.x + 1.0, coop.beatriz.y + 1.5);
    screen = 'playing';
    input.clearAll();

    const se = startCutscene('prologue', storyState, coop.beatriz, coop.serena, false);
    handleStoryEvents(se);
  };

  const skipCurrentCutscene = (): void => {
    if (!storyState.activeCutsceneId) return;
    const se = skipActiveCutscene(storyState, coop.beatriz, coop.serena);
    handleStoryEvents(se);
  };

  const hud = new HudOverlay(hudRoot, {
    onStart: startGame,
    onResume: () => {
      sound.unlock();
      if (screen === 'paused') screen = 'playing';
    },
    onRestart: restartGame,
    onRespawn: () => {
      sound.unlock();
      if (storyState.activeCutsceneId) {
        skipCurrentCutscene();
      }
      coop.respawnAtCheckpoint(level, puzzleState, undefined, enemyState);
      screen = 'playing';
    },
    onToggleMute: () => {
      sound.unlock();
      const muted = sound.toggleMute();
      narration.setMasterMuted(muted);
    },
    onToggleNarrationMute: () => {
      sound.unlock();
      narration.setMuted(!narration.isMuted());
    },
    onSwapCat: () => {
      if (screen === 'playing' && !storyState.activeCutsceneId) {
        sound.unlock();
        input.setVirtualKey('Tab', true);
        window.setTimeout(() => input.setVirtualKey('Tab', false), 50);
      }
    },
    onSkipCutscene: () => {
      sound.unlock();
      skipCurrentCutscene();
    },
  });

  // Unlock Web Audio on first user gesture
  const unlockOnce = (): void => {
    sound.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce);
  window.addEventListener('keydown', unlockOnce);

  // Resize handler
  const onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    gameRenderer.resize(w, h);
  };
  window.addEventListener('resize', onResize);
  onResize();

  cameraController.snapTo(coop.beatriz.x + 1.2, coop.beatriz.y + 1.6);

  // Deterministic URL presets for automated QA (/browser) & showcase
  const params = new URLSearchParams(window.location.search);
  const scenePreset = params.get('scene');
  const cutscenePreset = params.get('cutscene');
  const idlePreset = params.get('idle') === '1';
  const downedPreset = params.get('downed') === '1';
  const autoStart = params.get('autostart') === '1';

  if (scenePreset) {
    if (scenePreset === 'zone4-mirror') {
      applyZonePreset(4);
      coop.beatriz.x = 171.2;
      coop.beatriz.y = 1.45;
      coop.serena.x = 173.0;
      coop.serena.y = 1.45;
      coop.beatriz.lastSafePos = { x: 171.2, y: 1.45 };
      coop.serena.lastSafePos = { x: 173.0, y: 1.45 };
      cameraController.snapTo(173.0, 2.8);
    } else {
      const match = /^zone([1-8])$/i.exec(scenePreset);
      if (match) {
        applyZonePreset(Number(match[1]));
      }
    }
  }

  if (idlePreset) {
    storyState.seenCutscenes.add('prologue');
    coop.beatriz.x = 4.2;
    coop.beatriz.y = 0.45;
    coop.serena.x = 5.4;
    coop.serena.y = 0.45;
    coop.beatriz.grounded = true;
    coop.serena.grounded = true;
    coop.beatriz.state = 'idle';
    coop.serena.state = 'idle';
    coop.beatriz.idleTimer = 3.15;
    coop.serena.idleTimer = 3.15;
    coop.beatriz.lastSafePos = { x: 4.2, y: 0.45 };
    coop.serena.lastSafePos = { x: 5.4, y: 0.45 };
    cameraController.snapTo(4.8, 1.8);
  }

  if (downedPreset) {
    storyState.seenCutscenes.add('prologue');
    coop.beatriz.x = 10.8;
    coop.beatriz.y = 0.45;
    coop.serena.x = 12.2;
    coop.serena.y = 0.45;
    coop.beatriz.grounded = true;
    coop.serena.grounded = true;
    coop.beatriz.state = 'idle';
    coop.beatriz.lastSafePos = { x: 10.8, y: 0.45 };
    coop.serena.lastSafePos = { x: 12.2, y: 0.45 };
    coop.serena.hp = 0;
    coop.serena.state = 'downed';
    coop.serena.bleedoutTimer = 9.0;
    coop.serena.reviveProgress = 0;
    coop.activeCatId = 'beatriz';
    cameraController.setCutsceneOverride(null);
    cameraController.snapTo(11.5, 2.0);
  }

  if (cutscenePreset) {
    screen = 'playing';
    launchCutsceneStaged(cutscenePreset, true);
  } else if (autoStart) {
    if (!scenePreset && !idlePreset && !downedPreset) {
      storyState.seenCutscenes.add('prologue');
    }
    screen = 'playing';
  }

  // Deterministic QA & inspection hook
  const debugApi = {
    getState: () => ({
      screen,
      backend: gameRenderer.backend,
      fps: currentFps,
      activeCat: coop.activeCatId,
      beatriz: {
        x: Number(coop.beatriz.x.toFixed(2)),
        y: Number(coop.beatriz.y.toFixed(2)),
        vx: Number(coop.beatriz.vx.toFixed(2)),
        vy: Number(coop.beatriz.vy.toFixed(2)),
        hp: coop.beatriz.hp,
        maxHp: coop.beatriz.maxHp,
        bleedoutTimer: Number(coop.beatriz.bleedoutTimer.toFixed(2)),
        reviveProgress: Number(coop.beatriz.reviveProgress.toFixed(2)),
        state: coop.beatriz.state,
        actionAnim: coop.beatriz.actionAnim,
        idleSocialState: coop.beatriz.idleSocialState,
        idleSocialRole: coop.beatriz.idleSocialRole,
        cutscenePose: coop.beatriz.cutscenePose,
        holdingRopeId: coop.beatriz.holdingRopeId,
        climbingRopeId: coop.beatriz.climbingRopeId,
        climbingTreeId: coop.beatriz.climbingTreeId,
        grounded: coop.beatriz.grounded,
      },
      serena: {
        x: Number(coop.serena.x.toFixed(2)),
        y: Number(coop.serena.y.toFixed(2)),
        vx: Number(coop.serena.vx.toFixed(2)),
        vy: Number(coop.serena.vy.toFixed(2)),
        hp: coop.serena.hp,
        maxHp: coop.serena.maxHp,
        bleedoutTimer: Number(coop.serena.bleedoutTimer.toFixed(2)),
        reviveProgress: Number(coop.serena.reviveProgress.toFixed(2)),
        state: coop.serena.state,
        actionAnim: coop.serena.actionAnim,
        idleSocialState: coop.serena.idleSocialState,
        idleSocialRole: coop.serena.idleSocialRole,
        cutscenePose: coop.serena.cutscenePose,
        holdingRopeId: coop.serena.holdingRopeId,
        climbingRopeId: coop.serena.climbingRopeId,
        climbingTreeId: coop.serena.climbingTreeId,
        grounded: coop.serena.grounded,
      },
      zone: getZoneAtX(level, coop.getActiveCat().x).name,
      fragmentsCollected: puzzleState.collectedFragments.size,
      fragmentsTotal: level.fragments.length,
      ropes: Array.from(puzzleState.ropes.values()).map((r) => ({
        id: r.def.id,
        tension: Number(r.tension.toFixed(2)),
        heldByCat: r.heldByCat,
        climbedByCat: r.climbedByCat,
        latched: r.permanentlyLatched,
      })),
      latches: Array.from(puzzleState.latchesActivated),
      destroyedObstacles: Array.from(puzzleState.destroyedObstacles),
      bossDefeated: puzzleState.bossDefeated,
      sanctuaryProgress: Number(puzzleState.sanctuaryProgress.toFixed(2)),
      victory: puzzleState.victory,
      interactionPrompt,
      soundMuted: sound.muted,
      narrationMuted: narration.isMuted(),
    }),
    getEnemies: () => ({
      bossDefeated: enemyState.bossDefeated,
      enemies: Array.from(enemyState.enemies.values()).map((e) => ({
        id: e.def.id,
        kind: e.def.kind,
        x: Number(e.x.toFixed(2)),
        y: Number(e.y.toFixed(2)),
        hp: e.hp,
        maxHp: e.maxHp,
        state: e.state,
        bossPhase: e.bossPhase,
      })),
      crates: Array.from(enemyState.crates.values()).map((c) => ({
        id: c.def.id,
        x: Number(c.x.toFixed(2)),
        y: Number(c.y.toFixed(2)),
        state: c.state,
        restingOnPlateId: c.restingOnPlateId,
      })),
      bells: Array.from(enemyState.bells.values()).map((b) => ({
        id: b.def.id,
        activeTimer: Number(b.activeTimer.toFixed(2)),
      })),
      thorns: Array.from(enemyState.thorns.values()).map((t) => ({
        id: t.def.id,
        phase: t.phase,
        extension: Number(t.extension.toFixed(2)),
        pausedTimer: Number(t.pausedTimer.toFixed(2)),
      })),
      bombs: enemyState.bombs.map((b) => ({
        id: b.id,
        nestId: b.nestId,
        x: Number(b.x.toFixed(2)),
        y: Number(b.y.toFixed(2)),
        active: b.active,
        fuseTimer: Number(b.fuseTimer.toFixed(2)),
        bashed: b.bashed,
      })),
    }),
    getStoryState: () => ({
      activeCutsceneId: storyState.activeCutsceneId,
      activeCardIndex: storyState.activeCardIndex,
      cardElapsed: Number(storyState.cardElapsed.toFixed(2)),
      cutsceneElapsed: Number(storyState.cutsceneElapsed.toFixed(2)),
      seenCutscenes: Array.from(storyState.seenCutscenes),
      seenToasts: Array.from(storyState.seenToasts),
      activeToast: storyState.activeToast,
      mirelaMode: storyState.mirelaMode,
      mirelaAnchor: storyState.mirelaAnchor,
      narrationActiveClip: narration.getActiveClipId(),
      narrationPlaying: narration.isPlaying(),
      narrationMuted: narration.isMuted(),
    }),
    startGame,
    restartGame,
    setScreen: (s: ScreenState) => {
      screen = s;
    },
    showVictory: enterVictoryScreen,
    swapCat: () => {
      const from = coop.getActiveCat();
      const nextId: CatId = coop.activeCatId === 'beatriz' ? 'serena' : 'beatriz';
      const to = coop.getCat(nextId);
      if (to.state === 'downed') return false;
      coop.activeCatId = nextId;
      sound.playSwap(nextId);
      atmosphere.spawnSwapBeam(
        { x: from.x, y: from.y + 0.4 },
        { x: to.x, y: to.y + 0.4 },
        to.auraColor,
      );
      return true;
    },
    teleportPair: (x: number, y: number) => {
      cameraController.setCutsceneOverride(null);
      coop.teleportPair(x, y);
      cameraController.snapTo(x, y + 1.5);
    },
    teleportCat: (catId: CatId, x: number, y: number) => {
      const c = coop.getCat(catId);
      c.x = x;
      c.y = y;
      c.vx = 0;
      c.vy = 0;
      c.holdingRopeId = null;
      c.climbingRopeId = null;
      c.climbingTreeId = null;
      c.state = 'idle';
      c.lastSafePos = { x, y };
      cameraController.setCutsceneOverride(null);
      cameraController.snapTo(x, y + 1.5);
    },
    teleportZone: (zoneNumber: number) => {
      const clamped = Math.max(1, Math.min(8, Math.round(zoneNumber)));
      applyZonePreset(clamped);
      screen = 'playing';
      return getZoneAtX(level, coop.getActiveCat().x).name;
    },
    playCutscene: (id: string) => {
      screen = 'playing';
      return launchCutsceneStaged(id, true);
    },
    skipCutscene: () => {
      skipCurrentCutscene();
    },
    damageCat: (catId: CatId, amount = 1) => {
      const cat = coop.getCat(catId);
      cat.invulnTimer = 0;
      return coop.damageCat(catId, amount, level, puzzleState, enemyState);
    },
    triggerDowned: (catId: CatId) => {
      const cat = coop.getCat(catId);
      cat.invulnTimer = 0;
      cat.hp = 1;
      return coop.damageCat(catId, 1, level, puzzleState, enemyState);
    },
    setIdleDemo: (phase?: Exclude<IdleSocialState, 'none'>) => {
      if (storyState.activeCutsceneId) {
        skipCurrentCutscene();
      }
      screen = 'playing';
      coop.beatriz.x = 4.2;
      coop.beatriz.y = 0.45;
      coop.serena.x = 5.4;
      coop.serena.y = 0.45;
      for (const cat of [coop.beatriz, coop.serena]) {
        cat.vx = 0;
        cat.vy = 0;
        cat.grounded = true;
        cat.state = 'idle';
        cat.hp = cat.maxHp;
        cat.bleedoutTimer = 0;
        cat.actionAnim = 'none';
        cat.cutscenePose = 'none';
        cat.following = false;
        cat.isBoostPad = false;
        cat.idleTimer = 3.5;
        cat.lastSafePos = { x: cat.x, y: cat.y };
      }
      if (phase) {
        coop.beatriz.idleSocialState = phase;
        coop.serena.idleSocialState = phase;
        coop.beatriz.idleSocialRole = 'actor';
        coop.serena.idleSocialRole = 'receiver';
      }
      cameraController.setCutsceneOverride(null);
      cameraController.snapTo(4.8, 1.8);
    },
    setKey: (code: string, down: boolean) => input.setVirtualKey(code, down),
  };
  (window as unknown as { __LUMINOUS_FOLDS__: typeof debugApi }).__LUMINOUS_FOLDS__ = debugApi;

  const FIXED_DT = 1 / 120;
  let accumulator = 0;
  let lastNow = performance.now();
  let fpsFrames = 0;
  let fpsTimer = 0;
  let currentFps = 60;

  // Sync initial scene state & pre-compile all unique shaders/pipelines once at boot
  beatrizMesh.update(coop.beatriz, coop.activeCatId === 'beatriz', 1 / 60, totalTime);
  serenaMesh.update(coop.serena, coop.activeCatId === 'serena', 1 / 60, totalTime);
  levelVisuals.update(
    1 / 60,
    totalTime,
    puzzleState,
    coop.beatriz,
    coop.serena,
    coop.activeCatId,
    camera.position.x,
  );
  enemyVisuals.update(1 / 60, totalTime, enemyState, level, camera.position.x);
  lighting.update(
    1 / 60,
    totalTime,
    { x: coop.beatriz.x, y: coop.beatriz.y },
    { x: coop.serena.x, y: coop.serena.y },
    camera.position.x,
    camera.position.y,
    level,
    puzzleState,
  );
  atmosphere.update(1 / 60, totalTime, camera.position.x, camera.position.y);
  gameRenderer.warmup(scene, camera);

  const frame = (now: number): void => {
    requestAnimationFrame(frame);

    const wallDt = Math.max(0.0001, (now - lastNow) / 1000);
    const rawDt = Math.min(0.05, wallDt);
    lastNow = now;
    totalTime += rawDt;

    fpsFrames++;
    fpsTimer += wallDt;
    if (fpsTimer >= 0.4) {
      currentFps = Math.round(fpsFrames / fpsTimer);
      fpsFrames = 0;
      fpsTimer = 0;
    }

    const sampled = input.sample();

    // During cutscenes, Esc skips the cutscene instead of opening Pause
    if (sampled.pausePressed && !storyState.activeCutsceneId) {
      if (screen === 'playing') {
        screen = 'paused';
      } else if (screen === 'paused') {
        screen = 'playing';
      }
    }

    if (screen === 'title' && (sampled.jumpPressed || sampled.interactPressed)) {
      startGame();
    }

    if (screen === 'playing') {
      let currentTimeScale = 1;
      accumulator += rawDt;
      let consumedEdges = false;

      while (accumulator >= FIXED_DT) {
        const stepInput = consumedEdges
          ? {
              ...sampled,
              jumpPressed: false,
              jumpReleased: false,
              spacePressed: false,
              swapPressed: false,
              interactPressed: false,
              bashPressed: false,
              bashReleased: false,
              meowPressed: false,
              growlPressed: false,
              attackPressed: false,
              skipPressed: false,
              callPressed: false,
              resetPressed: false,
              pausePressed: false,
            }
          : sampled;
        consumedEdges = true;

        const cutsceneActive = storyState.activeCutsceneId !== null;
        const events = coop.step(
          FIXED_DT * currentTimeScale,
          stepInput,
          level,
          puzzleState,
          enemyState,
          cutsceneActive,
        );
        currentTimeScale = events.timeScale;
        interactionPrompt = cutsceneActive ? null : events.interactionPrompt;
        activeHint = cutsceneActive ? null : events.activeHint;

        if (events.swappedTo) {
          const from = events.swappedTo === 'beatriz' ? coop.serena : coop.beatriz;
          const to = coop.getCat(events.swappedTo);
          sound.playSwap(events.swappedTo);
          atmosphere.spawnSwapBeam(
            { x: from.x, y: from.y + 0.35 },
            { x: to.x, y: to.y + 0.35 },
            to.auraColor,
          );
        }

        if (events.jumped) {
          sound.playJump(events.jumped.combo);
          const jc = coop.getCat(events.jumped.catId);
          atmosphere.spawnBurst(jc.x, jc.y - 0.3, jc.auraColor, 9, 2.8);
        }

        if (events.landed && events.landed.impact > 6) {
          sound.playLand(events.landed.impact);
          const lc = coop.getCat(events.landed.catId);
          atmosphere.spawnBurst(lc.x, lc.y - 0.35, 0x99f3e2, 7, 2.2);
          if (events.landed.impact > 14) {
            cameraController.triggerShake(0.14);
          }
        }

        if (events.ropeGrabbed) {
          sound.playRopeGrab(events.ropeGrabbed.mode);
          const rc = coop.getCat(events.ropeGrabbed.catId);
          atmosphere.spawnBurst(rc.x, rc.y + 0.2, rc.auraColor, 12, 3.2);
        }

        if (events.treeGrabbed) {
          sound.playRopeGrab('climb');
          const tc = coop.getCat(events.treeGrabbed.catId);
          atmosphere.spawnBurst(tc.x, tc.y + 0.1, 0x38d9a9, 8, 2.4);
        }

        if (events.catBoosted) {
          sound.playCatBoost();
          atmosphere.spawnBurst(events.catBoosted.x, events.catBoosted.y, 0xffd27d, 18, 4.8);
          cameraController.triggerShake(0.16);
        }

        if (events.bashStarted) {
          sound.playBashAim();
          const bashColor = events.bashStarted.kind === 'bomb' ? 0xff8b3d : 0x8ef5ff;
          atmosphere.spawnBurst(events.bashStarted.x, events.bashStarted.y, bashColor, 12, 3.0);
        }

        if (events.bashLaunched) {
          sound.playBashLaunch();
          const launchColor = events.bashLaunched.kind === 'bomb' ? 0xff8b3d : 0x8ef5ff;
          atmosphere.spawnBurst(events.bashLaunched.x, events.bashLaunched.y, launchColor, 22, 6.2);
          lighting.flashLight(events.bashLaunched.x, events.bashLaunched.y, launchColor, 2.6, 0.32);
          cameraController.triggerShake(0.24);
        }

        if (events.meowed) {
          const mc = coop.getCat(events.meowed.catId);
          sound.playMeow(events.meowed.catId);
          atmosphere.spawnAcousticRing(
            events.meowed.x,
            events.meowed.y + 0.35,
            mc.auraColor,
            events.meowed.radius,
          );
          lighting.flashLight(events.meowed.x, events.meowed.y + 0.4, mc.auraColor, 2.0, 0.38);
        }

        if (events.growled) {
          sound.playGrowl(events.growled.catId);
          atmosphere.spawnAcousticRing(events.growled.x, events.growled.y + 0.3, 0xff9248, 3.8);
          lighting.flashLight(events.growled.x, events.growled.y + 0.3, 0xff8b3d, 1.8, 0.3);
        }

        if (events.attacked) {
          const ac = coop.getCat(events.attacked.catId);
          sound.playAttack(events.attacked.catId);
          atmosphere.spawnClawSparks(
            events.attacked.x,
            events.attacked.y + 0.15,
            ac.auraColor,
            events.attacked.facing,
          );
          lighting.flashLight(
            events.attacked.x + events.attacked.facing * 0.6,
            events.attacked.y + 0.2,
            ac.auraColor,
            1.5,
            0.18,
          );
        }

        for (const dmg of events.catDamaged) {
          sound.playHurt();
          cameraController.triggerShake(0.28);
          atmosphere.spawnBurst(dmg.x, dmg.y, 0xff5a7a, 18, 5.0);
          lighting.flashLight(dmg.x, dmg.y, 0xff4060, 2.6, 0.35);
        }

        for (const downed of events.catDowned) {
          sound.playDownedHeartbeat();
          cameraController.triggerShake(0.34);
          atmosphere.spawnBurst(downed.x, downed.y, 0xff4a6e, 24, 5.5);
          lighting.flashLight(downed.x, downed.y + 0.3, 0xff3b5c, 3.0, 0.55);
        }

        if (events.catRevived) {
          sound.playReviveChime();
          atmosphere.spawnHealMotes(events.catRevived.x, events.catRevived.y + 0.3, 0xffdfa8, 22);
          lighting.flashLight(
            events.catRevived.x,
            events.catRevived.y + 0.5,
            0xffdfa8,
            3.0,
            0.65,
          );
          const reviveClip = triggerToast(
            'firstRevive',
            storyState,
            narration.getClipDurations(),
          );
          if (reviveClip) {
            narration.play(reviveClip);
          }
        }

        if (events.checkpointRespawn) {
          const ac = coop.getActiveCat();
          atmosphere.spawnBurst(ac.x, ac.y, 0x7ce8ff, 22, 4.8);
          lighting.flashLight(ac.x, ac.y + 0.5, 0x7ce8ff, 2.6, 0.45);
        }

        for (const frag of events.puzzleEvents.fragmentsCollected) {
          sound.playFragment(puzzleState.collectedFragments.size);
          atmosphere.spawnBurst(frag.x, frag.y, 0x96f7ff, 18, 4.4);
        }

        for (const cp of events.puzzleEvents.checkpointsActivated) {
          sound.playCheckpoint();
          atmosphere.spawnBurst(cp.x, cp.y + 0.8, 0x74eaff, 28, 5.4);
          lighting.flashLight(cp.x, cp.y + 1.0, 0x74eaff, 3.2, 0.65);
        }

        for (const latch of events.puzzleEvents.latchesActivated) {
          sound.playLatch();
          atmosphere.spawnBurst(latch.x, latch.y + 0.4, latch.color, 24, 5.0);
          lighting.flashLight(latch.x, latch.y + 0.5, latch.color, 2.8, 0.55);
          cameraController.triggerShake(0.18);
        }

        // Enemy, Crate, Bomb, Bell & Boss VFX / SFX / FlashLights
        const ee = events.enemyEvents;
        for (const cd of ee.crateDropped) {
          sound.playCrateDrop();
          atmosphere.spawnBurst(cd.x, cd.y, 0xffc66d, 10, 3.0);
        }

        for (const cs of ee.crateSmashed) {
          sound.playCrateSmash();
          atmosphere.spawnBurst(
            cs.x,
            cs.y,
            cs.hitEnemy ? 0xffb85c : 0xd8a86e,
            cs.hitEnemy ? 26 : 14,
            cs.hitEnemy ? 6.2 : 3.8,
          );
          lighting.flashLight(cs.x, cs.y + 0.3, 0xffb85c, cs.hitEnemy ? 3.2 : 1.8, 0.38);
          cameraController.triggerShake(cs.hitEnemy ? 0.34 : 0.18);
        }

        for (const blk of ee.enemyBlocked) {
          sound.playShieldClang();
          atmosphere.spawnClawSparks(blk.x, blk.y + 0.25, 0x99d8ff, 1);
          lighting.flashLight(blk.x, blk.y + 0.3, 0x99d8ff, 2.0, 0.22);
        }

        for (const ed of ee.enemyDamaged) {
          sound.playEnemyHit();
          atmosphere.spawnBurst(ed.x, ed.y, 0xffa85c, 18, 5.2);
          lighting.flashLight(ed.x, ed.y + 0.3, 0xffb347, 2.8, 0.35);
          cameraController.triggerShake(0.24);
        }

        for (const def of ee.enemyDefeated) {
          sound.playEnemyHit();
          atmosphere.spawnBurst(def.x, def.y, 0xd8a8ff, 28, 6.2);
          lighting.flashLight(def.x, def.y + 0.4, 0xd8a8ff, 3.2, 0.5);
          cameraController.triggerShake(0.3);
        }

        for (const bh of ee.bombHit) {
          atmosphere.spawnBurst(bh.x, bh.y, 0xff8b3d, 10, 4.2);
          lighting.flashLight(bh.x, bh.y, 0xff8b3d, 1.8, 0.2);
        }

        for (const exp of ee.bombExploded) {
          sound.playExplosion();
          atmosphere.spawnExplosionBurst(exp.x, exp.y, 0xff7b38);
          lighting.flashLight(exp.x, exp.y + 0.2, 0xff7b38, 4.2, 0.55);
          cameraController.triggerShake(0.42);
        }

        for (const obs of ee.obstacleDestroyed) {
          sound.playCrateSmash();
          atmosphere.spawnBurst(
            obs.x,
            obs.y,
            obs.kind === 'crackedWall' ? 0xff9b52 : 0xc299ff,
            26,
            6.5,
          );
          lighting.flashLight(
            obs.x,
            obs.y,
            obs.kind === 'crackedWall' ? 0xff9b52 : 0xc299ff,
            3.4,
            0.48,
          );
          cameraController.triggerShake(0.3);
        }

        for (const bell of ee.bellRung) {
          sound.playBellRing();
          atmosphere.spawnAcousticRing(bell.x, bell.y, 0x79f2d8, 6.8);
          lighting.flashLight(bell.x, bell.y, 0x79f2d8, 2.8, 0.48);
        }

        if (ee.bossPhaseChanged) {
          sound.playEnemyHit();
          sound.playExplosion();
          atmosphere.spawnExplosionBurst(ee.bossPhaseChanged.x, ee.bossPhaseChanged.y, 0xffa85c);
          lighting.flashLight(
            ee.bossPhaseChanged.x,
            ee.bossPhaseChanged.y + 0.8,
            0xffb347,
            4.5,
            0.7,
          );
          cameraController.triggerShake(0.45);
        }

        if (ee.bossDefeated) {
          sound.playBossDefeat();
          const boss = enemyState.enemies.get('boss-tecela');
          const bx = boss ? boss.x : 346;
          const by = boss ? boss.y + 1.0 : 5.5;
          atmosphere.spawnBurst(bx, by, 0xffe48c, 48, 7.5);
          atmosphere.spawnMirelaMotes(bx, by, 32);
          lighting.flashLight(bx, by, 0xffe48c, 5.0, 1.1);
          cameraController.triggerShake(0.5);
        }

        if (events.puzzleEvents.victoryTriggered) {
          atmosphere.spawnBurst(level.sanctuary.x, level.sanctuary.y + 2.2, 0xffd57a, 36, 6.2);
          atmosphere.spawnBurst(level.sanctuary.x, level.sanctuary.y + 2.2, 0xb8a3ff, 36, 6.2);
          lighting.flashLight(level.sanctuary.x, level.sanctuary.y + 2.0, 0xffe49c, 4.0, 0.9);
          cameraController.triggerShake(0.28);

          if (storyState.seenCutscenes.has('scene8')) {
            enterVictoryScreen();
            accumulator -= FIXED_DT;
            break;
          } else {
            pendingVictoryAfterScene8 = true;
          }
        }

        // Step StoryDirector (cutscene playback, skip-guard, zone triggers, Scene #8 finale & toasts)
        const storyEvents = stepStory(
          FIXED_DT,
          coop.beatriz,
          coop.serena,
          puzzleState,
          storyState,
          stepInput.skipPressed,
          narration.getClipDurations(),
        );
        handleStoryEvents(storyEvents);

        accumulator -= FIXED_DT;
      }

      // Subtle motion trails while running or launching
      trailAccum += rawDt;
      if (trailAccum >= 0.045) {
        trailAccum = 0;
        for (const c of [coop.beatriz, coop.serena]) {
          const speed = Math.hypot(c.vx, c.vy);
          if (speed > 4.5 || c.state === 'bashLaunch') {
            atmosphere.spawnTrail(c.x, c.y, c.auraColor);
          }
        }
      }

      // Continuous licking heal motes & soothing 26Hz purr
      const lickingCat =
        coop.beatriz.state === 'lickRevive'
          ? coop.beatriz
          : coop.serena.state === 'lickRevive'
            ? coop.serena
            : null;
      if (lickingCat) {
        const downedSister = lickingCat.id === 'beatriz' ? coop.serena : coop.beatriz;
        lickVfxAccum += rawDt;
        if (lickVfxAccum >= 0.22) {
          lickVfxAccum = 0;
          atmosphere.spawnHealMotes(downedSister.x, downedSister.y + 0.25, 0xffdfa8, 3);
        }
        lickPurrAccum += rawDt;
        if (lickPurrAccum >= 0.9) {
          lickPurrAccum = 0;
          sound.playPurr(0.85);
        }
      } else {
        lickVfxAccum = 0;
        lickPurrAccum = 0.85;
      }

      // Urgent downed heartbeat pulse when a sister is bleeding out
      const downedCat =
        coop.beatriz.state === 'downed'
          ? coop.beatriz
          : coop.serena.state === 'downed'
            ? coop.serena
            : null;
      if (downedCat && !lickingCat && !storyState.activeCutsceneId) {
        heartbeatAccum += rawDt;
        const beatInterval = downedCat.bleedoutTimer <= 3.0 ? 0.72 : 1.25;
        if (heartbeatAccum >= beatInterval) {
          heartbeatAccum = 0;
          sound.playDownedHeartbeat();
        }
      } else {
        heartbeatAccum = 0;
      }

      // Soft affectionate purr & motes during autonomous idle grooming
      if (coop.beatriz.idleSocialState === 'groom' && !storyState.activeCutsceneId) {
        groomPurrAccum += rawDt;
        if (groomPurrAccum >= 1.6) {
          groomPurrAccum = 0;
          sound.playPurr(0.8);
          const midX = (coop.beatriz.x + coop.serena.x) * 0.5;
          const midY = (coop.beatriz.y + coop.serena.y) * 0.5 + 0.35;
          atmosphere.spawnHealMotes(midX, midY, 0xffdfa8, 3);
        }
      } else {
        groomPurrAccum = 1.2;
      }
    }

    input.endFrame();

    const activeCat = coop.getActiveCat();
    const currentZone = getZoneAtX(level, activeCat.x);

    cameraController.setCutsceneOverride(storyState.cameraOverride);
    cameraController.update(
      rawDt,
      totalTime,
      coop.beatriz,
      coop.serena,
      coop.activeCatId,
      screen === 'title',
    );

    beatrizMesh.update(coop.beatriz, coop.activeCatId === 'beatriz', rawDt, totalTime);
    serenaMesh.update(coop.serena, coop.activeCatId === 'serena', rawDt, totalTime);
    levelVisuals.update(
      rawDt,
      totalTime,
      puzzleState,
      coop.beatriz,
      coop.serena,
      coop.activeCatId,
      camera.position.x,
    );
    enemyVisuals.update(rawDt, totalTime, enemyState, level, camera.position.x);
    lighting.update(
      rawDt,
      totalTime,
      { x: coop.beatriz.x, y: coop.beatriz.y },
      { x: coop.serena.x, y: coop.serena.y },
      camera.position.x,
      camera.position.y,
      level,
      puzzleState,
    );
    atmosphere.updateMirela(storyState.mirelaMode, storyState.mirelaAnchor, rawDt, totalTime);
    atmosphere.update(rawDt, totalTime, camera.position.x, camera.position.y);
    sound.updateAmbience(currentZone.index, rawDt, screen === 'playing');

    gameRenderer.render(scene, camera);

    const boss = enemyState.enemies.get('boss-tecela');
    const bossHud: HudBossSnapshot | null =
      screen === 'playing' &&
      !storyState.activeCutsceneId &&
      boss !== undefined &&
      boss.state !== 'defeated' &&
      Math.max(coop.beatriz.x, coop.serena.x) >= 321.5 &&
      Math.min(coop.beatriz.x, coop.serena.x) <= 367.5
        ? {
            active: true,
            name: 'TECELÃ-RAIZ',
            hp: boss.hp,
            maxHp: boss.maxHp,
            phase: boss.bossPhase,
          }
        : null;

    const snapshot: GameHudSnapshot = {
      screen,
      activeCat: coop.activeCatId,
      beatrizStatus: describeCatStatus(coop.beatriz, coop.activeCatId === 'beatriz'),
      serenaStatus: describeCatStatus(coop.serena, coop.activeCatId === 'serena'),
      beatrizHp: coop.beatriz.hp,
      serenaHp: coop.serena.hp,
      maxHp: coop.beatriz.maxHp,
      beatrizBleedout: coop.beatriz.state === 'downed' ? coop.beatriz.bleedoutTimer : 0,
      serenaBleedout: coop.serena.state === 'downed' ? coop.serena.bleedoutTimer : 0,
      downedPartnerDir: coop.getDownedPartnerDir(),
      zoneName: currentZone.name,
      zoneSubtitle: currentZone.subtitle,
      fragmentsCollected: puzzleState.collectedFragments.size,
      fragmentsTotal: level.fragments.length,
      elapsedSeconds: puzzleState.elapsedSeconds,
      deaths: puzzleState.deaths,
      rendererBackend: gameRenderer.backend,
      fps: currentFps,
      activeHint: screen === 'playing' && !storyState.activeCutsceneId ? activeHint : null,
      interactionPrompt:
        screen === 'playing' && !storyState.activeCutsceneId ? interactionPrompt : null,
      sanctuaryProgress: puzzleState.sanctuaryProgress,
      soundMuted: sound.muted,
      narrationMuted: narration.isMuted(),
      cutscene: getHudCutsceneSnapshot(storyState),
      toastText:
        screen === 'playing' && !storyState.activeCutsceneId
          ? (storyState.activeToast?.text ?? null)
          : null,
      bossHud,
    };
    hud.update(snapshot);
  };

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error('[Luminous Folds] Failed to initialize:', err);
  const hudRoot = document.getElementById('hud-root');
  if (hudRoot) {
    hudRoot.innerHTML = `<div style="color:#ffd7d7;background:#1a0f1f;padding:24px;font-family:sans-serif;max-width:600px;margin:40px auto;border-radius:12px;border:1px solid #ff6b81">
      <h2>Erro ao iniciar Luminous Folds</h2>
      <pre style="white-space:pre-wrap;font-size:13px">${String(err)}</pre>
    </div>`;
  }
});
