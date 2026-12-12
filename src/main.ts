import * as THREE from 'three/webgpu';
import './ui/style.css';
import type { CatId, CatRuntime, GameHudSnapshot } from './types';
import { GameRenderer } from './engine/Renderer';
import { LightingSystem } from './engine/LightingSystem';
import { AtmosphereVFX } from './engine/AtmosphereVFX';
import { CameraController } from './engine/CameraController';
import { InputManager } from './game/InputManager';
import { CatMesh } from './game/CatMesh';
import { CoopManager } from './game/CoopManager';
import { createInitialPuzzleState } from './game/Puzzles';
import { FOREST_LEVEL, getZoneAtX } from './level/ForestLevelData';
import { LevelVisuals } from './level/LevelBuilder';
import { SoundEngine } from './audio/SoundEngine';
import { HudOverlay } from './ui/HudOverlay';

type ScreenState = 'title' | 'playing' | 'paused' | 'victory';

function describeCatStatus(cat: CatRuntime, isActive: boolean): string {
  if (cat.state === 'holdRope') return 'Segurando Corda';
  if (cat.state === 'climbRope') return 'Escalando Corda';
  if (cat.state === 'crouchBoost' || cat.isBoostPad) return 'Base de Salto';
  if (cat.state === 'bashAim') return 'Mirando Spirit Bash';
  if (cat.state === 'wallSlide') return 'Deslizando Parede';
  if (cat.state === 'victory') return 'Luz Restaurada';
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
    180,
  );
  camera.position.set(5, 3.2, 15.5);

  const gameRenderer = new GameRenderer(canvas);
  await gameRenderer.init(scene, camera);

  const level = FOREST_LEVEL;
  let puzzleState = createInitialPuzzleState(level);
  const coop = new CoopManager(level);

  const lighting = new LightingSystem(scene, level);
  const atmosphere = new AtmosphereVFX(scene, level);
  const levelVisuals = new LevelVisuals(scene, level);
  const cameraController = new CameraController(camera, level.worldBounds);

  const emberMesh = new CatMesh('ember');
  const lumiMesh = new CatMesh('lumi');
  scene.add(emberMesh.root);
  scene.add(lumiMesh.root);

  const input = new InputManager(window);
  const sound = new SoundEngine();

  let screen: ScreenState = 'title';
  let activeHint: { title: string; keys: string } | null = null;
  let interactionPrompt: string | null = null;
  let trailAccum = 0;

  const startGame = (): void => {
    sound.unlock();
    screen = 'playing';
    input.clearAll();
  };

  const restartGame = (): void => {
    sound.unlock();
    puzzleState = createInitialPuzzleState(level);
    coop.reset(level);
    cameraController.snapTo(coop.ember.x + 1, coop.ember.y + 1.5);
    screen = 'playing';
    input.clearAll();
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
      coop.respawnAtCheckpoint(level, puzzleState);
      screen = 'playing';
    },
    onToggleMute: () => {
      sound.unlock();
      sound.toggleMute();
    },
    onSwapCat: () => {
      if (screen === 'playing') {
        sound.unlock();
        input.setVirtualKey('Tab', true);
        setTimeout(() => input.setVirtualKey('Tab', false), 50);
      }
    },
  });

  // Unlock Web Audio on first gesture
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

  cameraController.snapTo(coop.ember.x + 1.2, coop.ember.y + 1.6);

  // Optional URL scene presets (e.g. ?scene=zone2&autostart=1) for direct zone testing & showcase
  const params = new URLSearchParams(window.location.search);
  const scenePreset = params.get('scene');
  if (scenePreset === 'zone2') {
    coop.ember.x = 43.0;
    coop.ember.y = 0.6;
    coop.lumi.x = 49.0;
    coop.lumi.y = 0.6;
    coop.activeCatId = 'ember';
    puzzleState.currentCheckpointId = 'cp-2';
    cameraController.snapTo(46.0, 4.2);
  } else if (scenePreset === 'zone3') {
    coop.ember.x = 88.2;
    coop.ember.y = 3.2;
    coop.lumi.x = 93.4;
    coop.lumi.y = 3.2;
    coop.activeCatId = 'ember';
    puzzleState.currentCheckpointId = 'cp-3';
    cameraController.snapTo(91.0, 3.8);
  } else if (scenePreset === 'zone4') {
    coop.ember.x = 110.8;
    coop.ember.y = 6.2;
    coop.lumi.x = 108.5;
    coop.lumi.y = 6.2;
    coop.activeCatId = 'ember';
    puzzleState.currentCheckpointId = 'cp-4';
    cameraController.snapTo(113.0, 8.0);
  } else if (scenePreset === 'zone5') {
    coop.ember.x = 152.2;
    coop.ember.y = 5.6;
    coop.lumi.x = 156.4;
    coop.lumi.y = 5.6;
    coop.activeCatId = 'ember';
    puzzleState.currentCheckpointId = 'cp-5';
    cameraController.snapTo(155.0, 7.2);
  }
  if (params.get('autostart') === '1') {
    screen = 'playing';
  }

  // Expose deterministic inspection & QA hook for automated browser testing
  const debugApi = {
    getState: () => ({
      screen,
      backend: gameRenderer.backend,
      activeCat: coop.activeCatId,
      ember: {
        x: Number(coop.ember.x.toFixed(2)),
        y: Number(coop.ember.y.toFixed(2)),
        state: coop.ember.state,
        holdingRopeId: coop.ember.holdingRopeId,
        climbingRopeId: coop.ember.climbingRopeId,
        grounded: coop.ember.grounded,
      },
      lumi: {
        x: Number(coop.lumi.x.toFixed(2)),
        y: Number(coop.lumi.y.toFixed(2)),
        state: coop.lumi.state,
        holdingRopeId: coop.lumi.holdingRopeId,
        climbingRopeId: coop.lumi.climbingRopeId,
        grounded: coop.lumi.grounded,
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
      sanctuaryProgress: Number(puzzleState.sanctuaryProgress.toFixed(2)),
      victory: puzzleState.victory,
      interactionPrompt,
    }),
    startGame,
    restartGame,
    setScreen: (s: ScreenState) => {
      screen = s;
    },
    swapCat: () => {
      const from = coop.getActiveCat();
      coop.activeCatId = coop.activeCatId === 'ember' ? 'lumi' : 'ember';
      const to = coop.getActiveCat();
      atmosphere.spawnSwapBeam(
        { x: from.x, y: from.y + 0.4 },
        { x: to.x, y: to.y + 0.4 },
        to.auraColor,
      );
    },
    teleportPair: (x: number, y: number) => {
      coop.teleportPair(x, y);
      cameraController.snapTo(x, y + 1.5);
    },
    teleportCat: (catId: CatId, x: number, y: number) => {
      const c = catId === 'ember' ? coop.ember : coop.lumi;
      c.x = x;
      c.y = y;
      c.vx = 0;
      c.vy = 0;
      c.holdingRopeId = null;
      c.climbingRopeId = null;
      c.state = 'idle';
      cameraController.snapTo(x, y + 1.5);
    },
    setKey: (code: string, down: boolean) => input.setVirtualKey(code, down),
  };
  (window as unknown as { __LUMINOUS_FOLDS__: typeof debugApi }).__LUMINOUS_FOLDS__ = debugApi;

  const FIXED_DT = 1 / 120;
  let accumulator = 0;
  let lastNow = performance.now();
  let totalTime = 0;
  let fpsFrames = 0;
  let fpsTimer = 0;
  let currentFps = 60;

  const frame = (now: number): void => {
    requestAnimationFrame(frame);

    const rawDt = Math.min(0.05, Math.max(0.0001, (now - lastNow) / 1000));
    lastNow = now;
    totalTime += rawDt;

    fpsFrames++;
    fpsTimer += rawDt;
    if (fpsTimer >= 0.4) {
      currentFps = Math.round(fpsFrames / fpsTimer);
      fpsFrames = 0;
      fpsTimer = 0;
    }

    const sampled = input.sample();

    if (sampled.pausePressed) {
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
      if (sampled.resetPressed) {
        coop.respawnAtCheckpoint(level, puzzleState);
        atmosphere.spawnBurst(coop.getActiveCat().x, coop.getActiveCat().y, 0x7ce8ff, 18, 4.5);
      }

      let currentTimeScale = 1;
      accumulator += rawDt;
      let consumedEdges = false;

      while (accumulator >= FIXED_DT) {
        const stepInput = consumedEdges
          ? {
              ...sampled,
              jumpPressed: false,
              jumpReleased: false,
              swapPressed: false,
              interactPressed: false,
              bashPressed: false,
              bashReleased: false,
              callPressed: false,
              resetPressed: false,
              pausePressed: false,
            }
          : sampled;
        consumedEdges = true;

        const events = coop.step(FIXED_DT * currentTimeScale, stepInput, level, puzzleState);
        currentTimeScale = events.timeScale;
        interactionPrompt = events.interactionPrompt;
        activeHint = events.activeHint;

        if (events.swappedTo) {
          const from = events.swappedTo === 'ember' ? coop.lumi : coop.ember;
          const to = events.swappedTo === 'ember' ? coop.ember : coop.lumi;
          sound.playSwap(events.swappedTo);
          atmosphere.spawnSwapBeam(
            { x: from.x, y: from.y + 0.35 },
            { x: to.x, y: to.y + 0.35 },
            to.auraColor,
          );
        }

        if (events.jumped) {
          sound.playJump(events.jumped.combo);
          const jc = events.jumped.catId === 'ember' ? coop.ember : coop.lumi;
          atmosphere.spawnBurst(jc.x, jc.y - 0.3, jc.auraColor, 9, 2.8);
        }

        if (events.landed && events.landed.impact > 6) {
          sound.playLand(events.landed.impact);
          const lc = events.landed.catId === 'ember' ? coop.ember : coop.lumi;
          atmosphere.spawnBurst(lc.x, lc.y - 0.35, 0x99f3e2, 7, 2.2);
          if (events.landed.impact > 14) {
            cameraController.triggerShake(0.14);
          }
        }

        if (events.ropeGrabbed) {
          sound.playRopeGrab(events.ropeGrabbed.mode);
          const rc = events.ropeGrabbed.catId === 'ember' ? coop.ember : coop.lumi;
          atmosphere.spawnBurst(rc.x, rc.y + 0.2, rc.auraColor, 12, 3.2);
        }

        if (events.catBoosted) {
          sound.playCatBoost();
          atmosphere.spawnBurst(events.catBoosted.x, events.catBoosted.y, 0xffd27d, 18, 4.8);
          cameraController.triggerShake(0.16);
        }

        if (events.bashStarted) {
          sound.playBashAim();
          atmosphere.spawnBurst(events.bashStarted.x, events.bashStarted.y, 0x8ef5ff, 12, 3.0);
        }

        if (events.bashLaunched) {
          sound.playBashLaunch();
          atmosphere.spawnBurst(events.bashLaunched.x, events.bashLaunched.y, 0x8ef5ff, 22, 6.2);
          cameraController.triggerShake(0.24);
        }

        for (const frag of events.puzzleEvents.fragmentsCollected) {
          sound.playFragment(puzzleState.collectedFragments.size);
          atmosphere.spawnBurst(frag.x, frag.y, 0x96f7ff, 18, 4.4);
        }

        for (const cp of events.puzzleEvents.checkpointsActivated) {
          sound.playCheckpoint();
          atmosphere.spawnBurst(cp.x, cp.y + 0.8, 0x74eaff, 28, 5.4);
        }

        for (const latch of events.puzzleEvents.latchesActivated) {
          sound.playLatch();
          atmosphere.spawnBurst(latch.x, latch.y + 0.4, latch.color, 24, 5.0);
          cameraController.triggerShake(0.18);
        }

        if (events.puzzleEvents.hazardsHit.length > 0) {
          sound.playHurt();
          cameraController.triggerShake(0.32);
          for (const hitId of events.puzzleEvents.hazardsHit) {
            const hc = hitId === 'ember' ? coop.ember : coop.lumi;
            atmosphere.spawnBurst(hc.x, hc.y, 0xff5a7a, 20, 5.2);
            coop.respawnAtCheckpoint(level, puzzleState, hitId);
          }
        }

        if (events.puzzleEvents.victoryTriggered) {
          sound.playVictory();
          atmosphere.spawnBurst(level.sanctuary.x, level.sanctuary.y + 2.2, 0xffd57a, 45, 7.0);
          atmosphere.spawnBurst(level.sanctuary.x, level.sanctuary.y + 2.2, 0xb8a3ff, 45, 7.0);
          cameraController.triggerShake(0.35);
          screen = 'victory';
          break;
        }

        accumulator -= FIXED_DT;
      }

      // Subtle motion trails while running or launching
      trailAccum += rawDt;
      if (trailAccum >= 0.045) {
        trailAccum = 0;
        for (const c of [coop.ember, coop.lumi]) {
          const speed = Math.hypot(c.vx, c.vy);
          if (speed > 4.5 || c.state === 'bashLaunch') {
            atmosphere.spawnTrail(c.x, c.y, c.auraColor);
          }
        }
      }
    }

    input.endFrame();

    const activeCat = coop.getActiveCat();
    const partnerCat = coop.getPartnerCat();
    const currentZone = getZoneAtX(level, activeCat.x);

    cameraController.update(rawDt, activeCat, partnerCat, screen === 'title', totalTime);

    emberMesh.update(coop.ember, coop.activeCatId === 'ember', rawDt, totalTime);
    lumiMesh.update(coop.lumi, coop.activeCatId === 'lumi', rawDt, totalTime);
    levelVisuals.update(rawDt, totalTime, puzzleState, coop.ember, coop.lumi, coop.activeCatId);
    lighting.update(
      rawDt,
      totalTime,
      camera.position.x,
      camera.position.y,
      { x: coop.ember.x, y: coop.ember.y },
      { x: coop.lumi.x, y: coop.lumi.y },
      currentZone,
      puzzleState.sanctuaryProgress,
    );
    atmosphere.update(rawDt, totalTime, camera.position.x, camera.position.y);
    sound.updateAmbience(currentZone.index, rawDt, screen === 'playing');

    gameRenderer.render(scene, camera);

    const snapshot: GameHudSnapshot = {
      screen,
      activeCat: coop.activeCatId,
      emberStatus: describeCatStatus(coop.ember, coop.activeCatId === 'ember'),
      lumiStatus: describeCatStatus(coop.lumi, coop.activeCatId === 'lumi'),
      zoneName: currentZone.name,
      zoneSubtitle: currentZone.subtitle,
      fragmentsCollected: puzzleState.collectedFragments.size,
      fragmentsTotal: level.fragments.length,
      elapsedSeconds: puzzleState.elapsedSeconds,
      deaths: puzzleState.deaths,
      rendererBackend: gameRenderer.backend,
      fps: currentFps,
      activeHint: screen === 'playing' ? activeHint : null,
      interactionPrompt: screen === 'playing' ? interactionPrompt : null,
      sanctuaryProgress: puzzleState.sanctuaryProgress,
      soundMuted: sound.muted,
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
