import type {
  AABB,
  CatRuntime,
  EnemyWorldState,
  IdleSocialState,
  LevelData,
  PlatformDef,
} from '../types';
import { aabbOverlap } from './Physics';

interface PairSocialTracker {
  phaseIndex: number;
  phaseElapsed: number;
  anchorX: number;
  active: boolean;
}

const IDLE_ACTIVATION_SEC = 3.2;
const SOCIAL_CYCLE: readonly { state: Exclude<IdleSocialState, 'none'>; duration: number }[] = [
  { state: 'groom', duration: 4.5 },
  { state: 'playFight', duration: 5.0 },
  { state: 'chase', duration: 5.5 },
];

const pairTrackers = new WeakMap<CatRuntime, PairSocialTracker>();

function getTracker(beatriz: CatRuntime): PairSocialTracker {
  let tracker = pairTrackers.get(beatriz);
  if (!tracker) {
    tracker = {
      phaseIndex: 0,
      phaseElapsed: 0,
      anchorX: beatriz.x,
      active: false,
    };
    pairTrackers.set(beatriz, tracker);
  }
  return tracker;
}

export function resetIdleBehavior(beatriz: CatRuntime, serena: CatRuntime): void {
  beatriz.idleSocialState = 'none';
  beatriz.idleSocialRole = 'none';
  beatriz.idleTimer = 0;
  serena.idleSocialState = 'none';
  serena.idleSocialRole = 'none';
  serena.idleTimer = 0;
  const tracker = pairTrackers.get(beatriz);
  if (tracker) {
    tracker.active = false;
    tracker.phaseElapsed = 0;
  }
}

/**
 * Verifies solid ground exists directly beneath `targetX` and no hazard,
 * retractable thorn, or harmful water overlaps that spot (prevents zoomies falls).
 */
export function isSafeIdleGround(
  targetX: number,
  cat: CatRuntime,
  level: LevelData,
  solids: PlatformDef[],
  enemyState?: EnemyWorldState,
): boolean {
  if (
    targetX < level.worldBounds.minX + cat.w * 0.6 ||
    targetX > level.worldBounds.maxX - cat.w * 0.6
  ) {
    return false;
  }

  const footY = cat.y - cat.h * 0.5;
  const floorProbe: AABB = {
    x: targetX,
    y: footY - 0.14,
    w: 0.36,
    h: 0.36,
  };

  let hasFloor = false;
  for (const p of solids) {
    if (aabbOverlap(floorProbe, p)) {
      const pTop = p.y + p.h * 0.5;
      if (Math.abs(pTop - footY) <= 0.35) {
        // Require a small margin away from platform edges
        if (
          targetX >= p.x - p.w * 0.5 + 0.35 &&
          targetX <= p.x + p.w * 0.5 - 0.35
        ) {
          hasFloor = true;
          break;
        }
      }
    }
  }
  if (!hasFloor) return false;

  const bodyBox: AABB = {
    x: targetX,
    y: cat.y,
    w: cat.w + 0.3,
    h: cat.h + 0.2,
  };

  for (const hz of level.hazards) {
    if (aabbOverlap(bodyBox, hz)) return false;
  }
  for (const pool of level.waterPools) {
    if (pool.harmful && aabbOverlap(bodyBox, pool)) return false;
  }
  for (const thorn of level.retractableThorns) {
    if (aabbOverlap(bodyBox, thorn)) return false;
  }
  if (enemyState) {
    for (const thornRt of enemyState.thorns.values()) {
      if (aabbOverlap(bodyBox, thornRt.def)) return false;
    }
  }

  return true;
}

function isDangerNearby(
  beatriz: CatRuntime,
  serena: CatRuntime,
  enemyState?: EnemyWorldState,
): boolean {
  if (!enemyState) return false;

  for (const enemy of enemyState.enemies.values()) {
    if (enemy.state === 'defeated') continue;
    const dB = Math.hypot(enemy.x - beatriz.x, enemy.y - beatriz.y);
    const dS = Math.hypot(enemy.x - serena.x, enemy.y - serena.y);
    if (dB <= 7.5 || dS <= 7.5) return true;
  }

  for (const bomb of enemyState.bombs) {
    if (!bomb.active || bomb.lastTouchedBy === null) continue;
    const dB = Math.hypot(bomb.x - beatriz.x, bomb.y - beatriz.y);
    const dS = Math.hypot(bomb.x - serena.x, bomb.y - serena.y);
    if (dB <= 5.5 || dS <= 5.5) return true;
  }

  for (const thorn of enemyState.thorns.values()) {
    if (thorn.phase !== 'extended' && thorn.phase !== 'telegraph') continue;
    const dB = Math.hypot(thorn.def.x - beatriz.x, thorn.def.y - beatriz.y);
    const dS = Math.hypot(thorn.def.x - serena.x, thorn.def.y - serena.y);
    if (dB <= 2.5 || dS <= 2.5) return true;
  }

  return false;
}

/**
 * Autonomous social behavior between Beatriz and Serena when idle and close together.
 * Cycles through mutual grooming (`groom`), playful rolling/paws (`playFight`),
 * and safe floor-probed circular zoomies (`chase`), cancelling in 0ms on any input or danger.
 */
export function stepIdleBehavior(
  dt: number,
  beatriz: CatRuntime,
  serena: CatRuntime,
  hasAnyInput: boolean,
  level: LevelData,
  solids: PlatformDef[],
  enemyState?: EnemyWorldState,
): void {
  if (dt <= 0) return;

  const eligible =
    !hasAnyInput &&
    beatriz.grounded &&
    serena.grounded &&
    beatriz.state === 'idle' &&
    serena.state === 'idle' &&
    beatriz.actionAnim === 'none' &&
    serena.actionAnim === 'none' &&
    beatriz.cutscenePose === 'none' &&
    serena.cutscenePose === 'none' &&
    !beatriz.following &&
    !serena.following &&
    !beatriz.isBoostPad &&
    !serena.isBoostPad &&
    Math.abs(beatriz.x - serena.x) <= 3.0 &&
    Math.abs(beatriz.y - serena.y) <= 0.6 &&
    !isDangerNearby(beatriz, serena, enemyState);

  if (!eligible) {
    resetIdleBehavior(beatriz, serena);
    return;
  }

  beatriz.idleTimer += dt;
  serena.idleTimer += dt;

  const tracker = getTracker(beatriz);

  if (beatriz.idleTimer < IDLE_ACTIVATION_SEC) {
    beatriz.idleSocialState = 'none';
    beatriz.idleSocialRole = 'none';
    serena.idleSocialState = 'none';
    serena.idleSocialRole = 'none';
    tracker.active = false;
    return;
  }

  if (!tracker.active) {
    tracker.active = true;
    tracker.phaseElapsed = 0;
    tracker.anchorX = (beatriz.x + serena.x) * 0.5;
  }

  const currentPhase = SOCIAL_CYCLE[tracker.phaseIndex % SOCIAL_CYCLE.length];
  tracker.phaseElapsed += dt;

  if (tracker.phaseElapsed >= currentPhase.duration) {
    tracker.phaseElapsed = 0;
    tracker.phaseIndex = (tracker.phaseIndex + 1) % SOCIAL_CYCLE.length;
    tracker.anchorX = (beatriz.x + serena.x) * 0.5;
  }

  const phase = SOCIAL_CYCLE[tracker.phaseIndex % SOCIAL_CYCLE.length];
  const halfWay = tracker.phaseElapsed >= phase.duration * 0.5;

  beatriz.idleSocialState = phase.state;
  serena.idleSocialState = phase.state;

  if (phase.state === 'groom') {
    // First half: Beatriz vigorously grooms Serena's forehead; second half: Serena soothes Beatriz's folded ear
    beatriz.idleSocialRole = halfWay ? 'receiver' : 'actor';
    serena.idleSocialRole = halfWay ? 'actor' : 'receiver';

    // Face each other and step gently closer if > 1.05u apart (strictly floor-probed)
    const dx = serena.x - beatriz.x;
    if (Math.abs(dx) > 0.05) {
      beatriz.facing = dx > 0 ? 1 : -1;
      serena.facing = dx > 0 ? -1 : 1;
    }
    if (Math.abs(dx) > 1.05) {
      const walker = halfWay ? serena : beatriz;
      const target = halfWay ? beatriz : serena;
      const dir = Math.sign(target.x - walker.x);
      const nextX = walker.x + dir * Math.min(1.6 * dt, Math.abs(dx) - 0.92);
      if (isSafeIdleGround(nextX, walker, level, solids, enemyState)) {
        walker.x = nextX;
      }
    }
  } else if (phase.state === 'playFight') {
    // Beatriz initiates playful pounce/pats; Serena rolls belly-up giving soft air-paws, reversing roles briefly
    beatriz.idleSocialRole = halfWay ? 'receiver' : 'actor';
    serena.idleSocialRole = halfWay ? 'actor' : 'receiver';

    const dx = serena.x - beatriz.x;
    if (Math.abs(dx) > 0.05) {
      beatriz.facing = dx > 0 ? 1 : -1;
      serena.facing = dx > 0 ? -1 : 1;
    }
  } else if (phase.state === 'chase') {
    // Safe floor-probed circular zoomies around midpoint (±1.25u)
    beatriz.idleSocialRole = halfWay ? 'receiver' : 'actor';
    serena.idleSocialRole = halfWay ? 'actor' : 'receiver';

    const omega = 2.6;
    const t = tracker.phaseElapsed * omega;
    const radius = 1.2;

    const targetBeatrizX = tracker.anchorX + Math.sin(t) * radius;
    const targetSerenaX = tracker.anchorX + Math.sin(t - 1.35) * radius;

    for (const [cat, desiredX] of [
      [beatriz, targetBeatrizX],
      [serena, targetSerenaX],
    ] as const) {
      const diff = desiredX - cat.x;
      if (Math.abs(diff) > 0.01) {
        const stepX = Math.sign(diff) * Math.min(Math.abs(diff), 3.4 * dt);
        const nextX = cat.x + stepX;
        if (isSafeIdleGround(nextX, cat, level, solids, enemyState)) {
          cat.x = nextX;
          cat.facing = stepX >= 0 ? 1 : -1;
        }
      }
    }
  }
}
