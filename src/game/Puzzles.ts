import type {
  AABB,
  CatId,
  CatRuntime,
  CheckpointDef,
  CrateRuntime,
  EnemyWorldState,
  LatchDef,
  LevelData,
  PuzzleWorldState,
  RopeRuntime,
  SeesawRuntime,
} from '../types';
import { aabbOverlap, getSeesawSurfaceY } from './Physics';
import { createRopeRuntime, stepRope } from './RopePhysics';

export interface PuzzleEvents {
  fragmentsCollected: { id: string; x: number; y: number }[];
  checkpointsActivated: CheckpointDef[];
  latchesActivated: LatchDef[];
  platesToggled: string[];
  hazardsHit: CatId[];
  abyssFallCats: CatId[];
  victoryTriggered: boolean;
}

export function createPuzzleWorldState(level: LevelData): PuzzleWorldState {
  const ropes = new Map<string, RopeRuntime>();
  for (const ropeDef of level.ropes) {
    ropes.set(ropeDef.id, createRopeRuntime(ropeDef));
  }

  const platesPressed = new Map<string, boolean>();
  for (const plate of level.plates) {
    platesPressed.set(plate.id, false);
  }

  const seesaws = new Map<string, SeesawRuntime>();
  for (const seesawDef of level.seesaws) {
    seesaws.set(seesawDef.id, {
      def: seesawDef,
      angle: 0,
      angularVel: 0,
    });
  }

  const activatedCheckpoints = new Set<string>();
  const firstCheckpointId = level.checkpoints[0]?.id ?? 'cp-1';
  if (firstCheckpointId) {
    activatedCheckpoints.add(firstCheckpointId);
  }

  return {
    ropes,
    platesPressed,
    latchesActivated: new Set<string>(),
    seesaws,
    bashCooldowns: new Map<string, number>(),
    collectedFragments: new Set<string>(),
    activatedCheckpoints,
    currentCheckpointId: firstCheckpointId,
    sanctuaryProgress: 0,
    victory: false,
    elapsedSeconds: 0,
    deaths: 0,
    destroyedObstacles: new Set<string>(),
    bossDefeated: false,
    lastAcousticPulse: null,
  };
}

/** Backwards-compatible alias for `createPuzzleWorldState` */
export const createInitialPuzzleState = createPuzzleWorldState;

function isCatOnPressurePlate(
  cat: CatRuntime,
  plateX: number,
  plateY: number,
  plateW: number,
): boolean {
  if (
    cat.state === 'downed' ||
    cat.state === 'cutscene' ||
    cat.climbingRopeId !== null ||
    cat.climbingTreeId !== null ||
    cat.state === 'bashAim'
  ) {
    return false;
  }
  const catBottom = cat.y - cat.h * 0.5;
  const horizDist = Math.abs(cat.x - plateX);
  const vertDist = Math.abs(catBottom - plateY);
  return horizDist <= plateW * 0.5 + cat.w * 0.32 && vertDist <= 0.62;
}

function isCrateOnPressurePlate(
  crate: CrateRuntime,
  plateX: number,
  plateY: number,
  plateW: number,
): boolean {
  if (crate.state !== 'grounded') return false;
  const crateBottom = crate.y - crate.def.h * 0.5;
  const horizDist = Math.abs(crate.x - plateX);
  const vertDist = Math.abs(crateBottom - plateY);
  return horizDist <= plateW * 0.5 + crate.def.w * 0.45 && vertDist <= 0.78;
}

function isCatOnSeesaw(cat: CatRuntime, seesaw: SeesawRuntime): boolean {
  if (
    cat.state === 'downed' ||
    cat.state === 'cutscene' ||
    cat.climbingRopeId !== null ||
    cat.climbingTreeId !== null ||
    cat.state === 'bashAim'
  ) {
    return false;
  }
  const surfaceY = getSeesawSurfaceY(seesaw, cat.x, cat.w * 0.3);
  if (surfaceY === null) return false;
  const catBottom = cat.y - cat.h * 0.5;
  return Math.abs(catBottom - surfaceY) <= 0.42 && cat.vy <= 1.5;
}

export function stepPuzzles(
  dt: number,
  beatriz: CatRuntime,
  serena: CatRuntime,
  level: LevelData,
  state: PuzzleWorldState,
  enemyState?: EnemyWorldState,
): PuzzleEvents {
  const events: PuzzleEvents = {
    fragmentsCollected: [],
    checkpointsActivated: [],
    latchesActivated: [],
    platesToggled: [],
    hazardsHit: [],
    abyssFallCats: [],
    victoryTriggered: false,
  };

  if (dt <= 0) return events;

  if (!state.victory) {
    state.elapsedSeconds += dt;
  }

  // Sync boss defeat flag from enemyState
  if (enemyState?.bossDefeated) {
    state.bossDefeated = true;
  }

  // Decrement Spirit Bash target cooldowns
  for (const [id, remaining] of state.bashCooldowns.entries()) {
    const next = remaining - dt;
    if (next <= 0) {
      state.bashCooldowns.delete(id);
    } else {
      state.bashCooldowns.set(id, next);
    }
  }

  const cats: [CatRuntime, CatRuntime] = [beatriz, serena];

  // Clear stale crate-on-plate markers before re-evaluating plates
  if (enemyState) {
    for (const crate of enemyState.crates.values()) {
      crate.restingOnPlateId = null;
    }
  }

  // --- Pressure Plates (Live Cats OR Grounded Drop Crates) ---
  for (const plate of level.plates) {
    const latched =
      plate.latchId !== undefined && state.latchesActivated.has(plate.latchId);

    let cratePressing = false;
    if (enemyState) {
      for (const crate of enemyState.crates.values()) {
        if (isCrateOnPressurePlate(crate, plate.x, plate.y, plate.w)) {
          cratePressing = true;
          if (!latched) {
            crate.restingOnPlateId = plate.id;
          }
        }
      }
    }

    const pressedNow =
      latched ||
      cratePressing ||
      isCatOnPressurePlate(beatriz, plate.x, plate.y, plate.w) ||
      isCatOnPressurePlate(serena, plate.x, plate.y, plate.w);

    const wasPressed = state.platesPressed.get(plate.id) === true;
    if (pressedNow !== wasPressed) {
      state.platesPressed.set(plate.id, pressedNow);
      events.platesToggled.push(plate.id);
    }
  }

  // --- Seesaw Torque Physics ---
  for (const seesaw of state.seesaws.values()) {
    const { def } = seesaw;
    let torque = 0;
    let someoneOnSeesaw = false;

    for (const cat of cats) {
      if (isCatOnSeesaw(cat, seesaw)) {
        someoneOnSeesaw = true;
        const leverArm = cat.x - def.pivotX;
        const weight = cat.isBoostPad ? 1.85 : 1.55;
        torque -= leverArm * weight;
      }
    }

    const restoringK = someoneOnSeesaw ? 0.45 : 1.35;
    torque -= seesaw.angle * restoringK;
    torque -= seesaw.angularVel * 2.85;

    seesaw.angularVel += torque * dt;
    seesaw.angle += seesaw.angularVel * dt;

    if (seesaw.angle > def.maxAngle) {
      seesaw.angle = def.maxAngle;
      if (seesaw.angularVel > 0) seesaw.angularVel = 0;
    } else if (seesaw.angle < -def.maxAngle) {
      seesaw.angle = -def.maxAngle;
      if (seesaw.angularVel < 0) seesaw.angularVel = 0;
    }
  }

  // --- Verlet Pulley Ropes ---
  for (const rope of state.ropes.values()) {
    if (rope.def.latchId && state.latchesActivated.has(rope.def.latchId)) {
      rope.permanentlyLatched = true;
    }

    let holderPos: { x: number; y: number } | null = null;
    if (rope.heldByCat === 'beatriz') {
      holderPos = { x: beatriz.x, y: beatriz.y };
    } else if (rope.heldByCat === 'serena') {
      holderPos = { x: serena.x, y: serena.y };
    }

    let climberT: number | null = null;
    let climberSwingInput = 0;
    if (rope.climbedByCat === 'beatriz') {
      climberT = beatriz.ropeClimbT;
      climberSwingInput = beatriz.ropeSwingVel;
    } else if (rope.climbedByCat === 'serena') {
      climberT = serena.ropeClimbT;
      climberSwingInput = serena.ropeSwingVel;
    }

    if (
      rope.heldByCat === null &&
      rope.climbedByCat === null &&
      !rope.permanentlyLatched &&
      rope.tension === 0 &&
      Math.abs(rope.def.climbWheelX - beatriz.x) > 55 &&
      Math.abs(rope.def.climbWheelX - serena.x) > 55
    ) {
      continue;
    }

    stepRope(rope, dt, holderPos, climberT, climberSwingInput);
  }

  // --- Spirit Fragments (radius 1.05) ---
  const fragRadiusSq = 1.05 * 1.05;
  for (const frag of level.fragments) {
    if (state.collectedFragments.has(frag.id)) continue;

    let collected = false;
    for (const cat of cats) {
      if (cat.state === 'downed') continue;
      const dx = cat.x - frag.x;
      const dy = cat.y - frag.y;
      if (dx * dx + dy * dy <= fragRadiusSq) {
        collected = true;
        break;
      }
    }

    if (collected) {
      state.collectedFragments.add(frag.id);
      events.fragmentsCollected.push({ id: frag.id, x: frag.x, y: frag.y });
    }
  }

  // --- Spirit Well Checkpoints (radius 2.0, restores vitality) ---
  const cpRadiusSq = 2.0 * 2.0;
  for (const cp of level.checkpoints) {
    let touched = false;
    for (const cat of cats) {
      if (cat.state === 'downed') continue;
      const dx = cat.x - cp.x;
      const dy = cat.y - cp.y;
      if (dx * dx + dy * dy <= cpRadiusSq) {
        touched = true;
        break;
      }
    }

    if (touched) {
      const isNew = !state.activatedCheckpoints.has(cp.id);
      if (isNew) {
        state.activatedCheckpoints.add(cp.id);
        events.checkpointsActivated.push(cp);
      }
      state.currentCheckpointId = cp.id;

      // Spirit wells gently restore vitality to 3/3 HP (and revive downed sister on new checkpoint)
      for (const cat of cats) {
        if (cat.state === 'downed') {
          if (isNew) {
            cat.hp = cat.maxHp;
            cat.bleedoutTimer = 0;
            cat.reviveProgress = 0;
            cat.state = 'idle';
            cat.invulnTimer = Math.max(cat.invulnTimer, 1.5);
          }
        } else if (cat.hp < cat.maxHp) {
          cat.hp = cat.maxHp;
        }
      }
    }
  }

  // --- Static Hazards (Thorns, Harmful Water, Pitfall) ---
  // Note: Damage/downed transitions are applied by CoopManager via hazardsHit & abyssFallCats
  for (const cat of cats) {
    if (
      cat.invulnTimer > 0 ||
      cat.state === 'downed' ||
      cat.state === 'cutscene'
    ) {
      continue;
    }

    const hurtbox: AABB = {
      x: cat.x,
      y: cat.y,
      w: cat.w * 0.72,
      h: cat.h * 0.72,
    };

    const fellInAbyss = cat.y < level.worldBounds.minY;
    let hitHazard = false;

    if (!fellInAbyss) {
      for (const hazard of level.hazards) {
        if (aabbOverlap(hurtbox, hazard)) {
          hitHazard = true;
          break;
        }
      }
    }

    if (!fellInAbyss && !hitHazard) {
      for (const pool of level.waterPools) {
        if (!pool.harmful) continue;
        if (aabbOverlap(hurtbox, pool)) {
          hitHazard = true;
          break;
        }
      }
    }

    if (fellInAbyss) {
      events.abyssFallCats.push(cat.id);
      events.hazardsHit.push(cat.id);
    } else if (hitHazard) {
      events.hazardsHit.push(cat.id);
    }
  }

  // --- Final Sanctuary (Both Live Sisters Together; Boss Defeated if Present) ---
  const hasBoss = level.enemies.some((e) => e.kind === 'boss');
  const bossReady = !hasBoss || state.bossDefeated;
  const bothAlive =
    beatriz.state !== 'downed' &&
    serena.state !== 'downed' &&
    beatriz.state !== 'cutscene' &&
    serena.state !== 'cutscene';

  const { sanctuary } = level;
  const beatrizNearPad =
    Math.hypot(beatriz.x - sanctuary.beatrizPadX, beatriz.y - sanctuary.padY) <=
      sanctuary.radius ||
    Math.hypot(beatriz.x - sanctuary.x, beatriz.y - sanctuary.padY) <=
      sanctuary.radius;
  const serenaNearPad =
    Math.hypot(serena.x - sanctuary.serenaPadX, serena.y - sanctuary.padY) <=
      sanctuary.radius ||
    Math.hypot(serena.x - sanctuary.x, serena.y - sanctuary.padY) <=
      sanctuary.radius;

  if (bossReady && bothAlive && beatrizNearPad && serenaNearPad) {
    state.sanctuaryProgress = Math.min(1, state.sanctuaryProgress + dt / 2.0);
    if (state.sanctuaryProgress >= 1 && !state.victory) {
      state.victory = true;
      events.victoryTriggered = true;
    }
  } else if (!state.victory) {
    state.sanctuaryProgress = Math.max(0, state.sanctuaryProgress - dt * 0.45);
  }

  return events;
}
