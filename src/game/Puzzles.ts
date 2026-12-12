import type {
  AABB,
  CatId,
  CatRuntime,
  CheckpointDef,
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
  victoryTriggered: boolean;
}

export function createInitialPuzzleState(level: LevelData): PuzzleWorldState {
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
  const firstCheckpointId = level.checkpoints[0]?.id ?? '';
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
  };
}

function isCatOnPressurePlate(
  cat: CatRuntime,
  plateX: number,
  plateY: number,
  plateW: number,
): boolean {
  if (cat.climbingRopeId !== null || cat.state === 'bashAim') return false;
  const catBottom = cat.y - cat.h * 0.5;
  const horizDist = Math.abs(cat.x - plateX);
  const vertDist = Math.abs(catBottom - plateY);
  return horizDist <= plateW * 0.5 + cat.w * 0.32 && vertDist <= 0.62;
}

function isCatOnSeesaw(cat: CatRuntime, seesaw: SeesawRuntime): boolean {
  if (cat.climbingRopeId !== null || cat.state === 'bashAim') return false;
  const surfaceY = getSeesawSurfaceY(seesaw, cat.x, cat.w * 0.3);
  if (surfaceY === null) return false;
  const catBottom = cat.y - cat.h * 0.5;
  return Math.abs(catBottom - surfaceY) <= 0.42 && cat.vy <= 1.5;
}

export function stepPuzzles(
  level: LevelData,
  state: PuzzleWorldState,
  ember: CatRuntime,
  lumi: CatRuntime,
  dt: number,
): PuzzleEvents {
  const events: PuzzleEvents = {
    fragmentsCollected: [],
    checkpointsActivated: [],
    latchesActivated: [],
    platesToggled: [],
    hazardsHit: [],
    victoryTriggered: false,
  };

  if (dt <= 0) return events;

  if (!state.victory) {
    state.elapsedSeconds += dt;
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

  const cats: [CatRuntime, CatRuntime] = [ember, lumi];

  // --- Pressure Plates ---
  for (const plate of level.plates) {
    const latched =
      plate.latchId !== undefined && state.latchesActivated.has(plate.latchId);
    const pressedNow =
      latched ||
      isCatOnPressurePlate(ember, plate.x, plate.y, plate.w) ||
      isCatOnPressurePlate(lumi, plate.x, plate.y, plate.w);

    const wasPressed = state.platesPressed.get(plate.id) === true;
    if (pressedNow !== wasPressed) {
      state.platesPressed.set(plate.id, pressedNow);
      events.platesToggled.push(plate.id);
    }
  }

  // --- Seesaw Torque Physics ---
  // Sign convention matches Physics.ts & Three.js Z-rotation:
  // +angle lifts right end (+X); weight at +dx creates clockwise (-torque).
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

    // Gentle restoring spring + smooth viscous damping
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
    if (rope.heldByCat === 'ember') {
      holderPos = { x: ember.x, y: ember.y };
    } else if (rope.heldByCat === 'lumi') {
      holderPos = { x: lumi.x, y: lumi.y };
    }

    let climberT: number | null = null;
    let climberSwingInput = 0;
    if (rope.climbedByCat === 'ember') {
      climberT = ember.ropeClimbT;
      climberSwingInput = ember.ropeSwingVel;
    } else if (rope.climbedByCat === 'lumi') {
      climberT = lumi.ropeClimbT;
      climberSwingInput = lumi.ropeSwingVel;
    }

    stepRope(rope, dt, holderPos, climberT, climberSwingInput);
  }

  // --- Spirit Fragments (radius 1.05) ---
  const fragRadiusSq = 1.05 * 1.05;
  for (const frag of level.fragments) {
    if (state.collectedFragments.has(frag.id)) continue;

    let collected = false;
    for (const cat of cats) {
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

  // --- Spirit Well Checkpoints (radius 2.0) ---
  const cpRadiusSq = 2.0 * 2.0;
  for (const cp of level.checkpoints) {
    let touched = false;
    for (const cat of cats) {
      const dx = cat.x - cp.x;
      const dy = cat.y - cp.y;
      if (dx * dx + dy * dy <= cpRadiusSq) {
        touched = true;
        break;
      }
    }

    if (touched) {
      if (!state.activatedCheckpoints.has(cp.id)) {
        state.activatedCheckpoints.add(cp.id);
        events.checkpointsActivated.push(cp);
      }
      state.currentCheckpointId = cp.id;
    }
  }

  // --- Hazards (Thorns, Harmful Water, Pitfall) ---
  for (const cat of cats) {
    if (cat.invulnTimer > 0) continue;

    // Slightly forgiving hurtbox inside visual fur silhouette
    const hurtbox: AABB = {
      x: cat.x,
      y: cat.y,
      w: cat.w * 0.72,
      h: cat.h * 0.72,
    };

    let hit = cat.y < level.worldBounds.minY;

    if (!hit) {
      for (const hazard of level.hazards) {
        if (aabbOverlap(hurtbox, hazard)) {
          hit = true;
          break;
        }
      }
    }

    if (!hit) {
      for (const pool of level.waterPools) {
        if (!pool.harmful) continue;
        if (aabbOverlap(hurtbox, pool)) {
          hit = true;
          break;
        }
      }
    }

    if (hit) {
      events.hazardsHit.push(cat.id);
      state.deaths += 1;
    }
  }

  // --- Final Sanctuary (Both Kittens Together) ---
  const { sanctuary } = level;
  const emberDist = Math.hypot(ember.x - sanctuary.x, ember.y - sanctuary.padY);
  const lumiDist = Math.hypot(lumi.x - sanctuary.x, lumi.y - sanctuary.padY);

  if (emberDist <= sanctuary.radius && lumiDist <= sanctuary.radius) {
    state.sanctuaryProgress = Math.min(1, state.sanctuaryProgress + dt / 2.2);
    if (state.sanctuaryProgress >= 1 && !state.victory) {
      state.victory = true;
      events.victoryTriggered = true;
    }
  } else if (!state.victory) {
    state.sanctuaryProgress = Math.max(0, state.sanctuaryProgress - dt * 0.45);
  }

  return events;
}
