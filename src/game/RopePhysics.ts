import type { RopePulleyDef, RopeRuntime, Vec2 } from '../types';

const CLIMB_NODE_COUNT = 14;
const HOLD_NODE_COUNT = 8;
const CONSTRAINT_ITERATIONS = 8;
const ROPE_GRAVITY = 26;
const VERLET_DAMPING = 0.984;

const ropeClocks = new WeakMap<RopeRuntime, number>();

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createRopeRuntime(def: RopePulleyDef): RopeRuntime {
  const climbNodes: RopeRuntime['climbNodes'] = [];
  for (let i = 0; i < CLIMB_NODE_COUNT; i++) {
    const t = i / (CLIMB_NODE_COUNT - 1);
    const x = def.climbWheelX;
    const y = lerp(def.climbWheelY, def.slackBottomY, t);
    climbNodes.push({ x, y, oldX: x, oldY: y });
  }

  const holdNodes: RopeRuntime['holdNodes'] = [];
  const holdBottomY = def.holdPadY + 0.5;
  for (let i = 0; i < HOLD_NODE_COUNT; i++) {
    const t = i / (HOLD_NODE_COUNT - 1);
    const x = lerp(def.holdWheelX, def.holdPadX, t);
    const y = lerp(def.holdWheelY, holdBottomY, t);
    holdNodes.push({ x, y, oldX: x, oldY: y });
  }

  const runtime: RopeRuntime = {
    def,
    tension: 0,
    heldByCat: null,
    climbedByCat: null,
    permanentlyLatched: false,
    climbNodes,
    holdNodes,
  };
  ropeClocks.set(runtime, 0);
  return runtime;
}

export function stepRope(
  rope: RopeRuntime,
  dt: number,
  holderPos: Vec2 | null,
  climberT: number | null,
  climberSwingInput: number,
): void {
  const stepDt = clamp(dt, 0, 0.033);
  if (stepDt <= 0) return;

  const prevTime = ropeClocks.get(rope) ?? 0;
  const time = prevTime + stepDt;
  ropeClocks.set(rope, time);

  const isPulled = rope.heldByCat !== null || rope.permanentlyLatched;
  if (isPulled) {
    rope.tension = Math.min(1, rope.tension + 3.2 * stepDt);
  } else {
    rope.tension = Math.max(0, rope.tension - 1.8 * stepDt);
  }

  const { def, climbNodes, holdNodes } = rope;

  // --- Climbable Rope Verlet ---
  const targetBottomY = lerp(def.slackBottomY, def.tautBottomY, rope.tension);
  const climbTotalLen = Math.max(1.2, def.climbWheelY - targetBottomY);
  const climbSegLen = climbTotalLen / (climbNodes.length - 1);

  const climberIdx =
    climberT !== null
      ? clamp(
          Math.round(clamp(climberT, 0.06, 1) * (climbNodes.length - 1)),
          1,
          climbNodes.length - 1,
        )
      : -1;

  const dtSq = stepDt * stepDt;
  const maxStepDisp = 0.45;

  for (let i = 1; i < climbNodes.length; i++) {
    const node = climbNodes[i];
    const vx = clamp((node.x - node.oldX) * VERLET_DAMPING, -maxStepDisp, maxStepDisp);
    const vy = clamp((node.y - node.oldY) * VERLET_DAMPING, -maxStepDisp, maxStepDisp);

    node.oldX = node.x;
    node.oldY = node.y;

    const breezeX = Math.sin(time * 1.85 + i * 0.42 + def.climbWheelX * 0.3) * 1.15;
    let ax = breezeX;
    let ay = -ROPE_GRAVITY;

    if (climberIdx >= 0) {
      const distIdx = Math.abs(i - climberIdx);
      if (distIdx <= 2) {
        const influence = distIdx === 0 ? 1.0 : distIdx === 1 ? 0.65 : 0.3;
        ax += climberSwingInput * 30 * influence;
        ay -= 10 * influence;
      }
    }

    node.x += vx + ax * dtSq;
    node.y += vy + ay * dtSq;
  }

  for (let iter = 0; iter < CONSTRAINT_ITERATIONS; iter++) {
    climbNodes[0].x = def.climbWheelX;
    climbNodes[0].y = def.climbWheelY;

    for (let i = 0; i < climbNodes.length - 1; i++) {
      const a = climbNodes[i];
      const b = climbNodes[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - climbSegLen) / dist;

      if (i === 0) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.45;
        a.y += dy * diff * 0.45;
        b.x -= dx * diff * 0.55;
        b.y -= dy * diff * 0.55;
      }
    }

    // Keep climb rope softly below the pulley axle so wild swings never invert above wheel
    for (let i = 1; i < climbNodes.length; i++) {
      const maxY = def.climbWheelY - 0.05 * i;
      if (climbNodes[i].y > maxY) {
        climbNodes[i].y = maxY;
      }
    }
  }

  // --- Hold / Counterweight Rope Verlet ---
  const holdBottomRestY = lerp(def.holdPadY + 0.85, def.holdPadY + 0.45, rope.tension);
  const holdTotalLen = Math.max(
    1.2,
    Math.hypot(def.holdPadX - def.holdWheelX, def.holdWheelY - holdBottomRestY),
  );
  const holdSegLen = holdTotalLen / (holdNodes.length - 1);

  const lastHold = holdNodes.length - 1;
  const anchorBottom: Vec2 | null = holderPos
    ? { x: holderPos.x, y: holderPos.y + 0.12 }
    : rope.permanentlyLatched
      ? { x: def.holdPadX, y: def.holdPadY + 0.35 }
      : null;

  for (let i = 1; i < holdNodes.length; i++) {
    if (i === lastHold && anchorBottom !== null) continue;
    const node = holdNodes[i];
    const vx = clamp((node.x - node.oldX) * VERLET_DAMPING, -maxStepDisp, maxStepDisp);
    const vy = clamp((node.y - node.oldY) * VERLET_DAMPING, -maxStepDisp, maxStepDisp);
    node.oldX = node.x;
    node.oldY = node.y;

    const breezeX = Math.sin(time * 1.6 + i * 0.5 + def.holdWheelX * 0.25) * 0.85;
    node.x += vx + breezeX * dtSq;
    node.y += vy - ROPE_GRAVITY * dtSq;
  }

  for (let iter = 0; iter < CONSTRAINT_ITERATIONS; iter++) {
    holdNodes[0].x = def.holdWheelX;
    holdNodes[0].y = def.holdWheelY;

    if (anchorBottom !== null) {
      holdNodes[lastHold].x = anchorBottom.x;
      holdNodes[lastHold].y = anchorBottom.y;
      holdNodes[lastHold].oldX = anchorBottom.x;
      holdNodes[lastHold].oldY = anchorBottom.y;
    }

    for (let i = 0; i < lastHold; i++) {
      const a = holdNodes[i];
      const b = holdNodes[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - holdSegLen) / dist;

      const pinA = i === 0;
      const pinB = i + 1 === lastHold && anchorBottom !== null;

      if (pinA && pinB) {
        continue;
      } else if (pinA) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else if (pinB) {
        a.x += dx * diff;
        a.y += dy * diff;
      } else {
        a.x += dx * diff * 0.5;
        a.y += dy * diff * 0.5;
        b.x -= dx * diff * 0.5;
        b.y -= dy * diff * 0.5;
      }
    }
  }
}

export function getRopeClimbPoint(rope: RopeRuntime, t: number): Vec2 {
  const nodes = rope.climbNodes;
  if (nodes.length === 0) {
    return { x: rope.def.climbWheelX, y: rope.def.climbWheelY };
  }
  const clampedT = clamp(t, 0.06, 1.0);
  const scaled = clampedT * (nodes.length - 1);
  const idx0 = Math.floor(scaled);
  const idx1 = Math.min(nodes.length - 1, idx0 + 1);
  const frac = scaled - idx0;

  return {
    x: lerp(nodes[idx0].x, nodes[idx1].x, frac),
    y: lerp(nodes[idx0].y, nodes[idx1].y, frac),
  };
}

export function findRopeGrabT(
  rope: RopeRuntime,
  pos: Vec2,
  maxDist = 1.25,
): number | null {
  if (rope.tension <= 0.45) return null;

  const nodes = rope.climbNodes;
  if (nodes.length < 2) return null;

  let bestDistSq = maxDist * maxDist;
  let bestT: number | null = null;
  const segCount = nodes.length - 1;

  for (let i = 0; i < segCount; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const abX = b.x - a.x;
    const abY = b.y - a.y;
    const abLenSq = abX * abX + abY * abY;
    const proj =
      abLenSq > 1e-6
        ? clamp(((pos.x - a.x) * abX + (pos.y - a.y) * abY) / abLenSq, 0, 1)
        : 0;

    const closestX = a.x + abX * proj;
    const closestY = a.y + abY * proj;
    const dx = pos.x - closestX;
    const dy = pos.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      bestT = (i + proj) / segCount;
    }
  }

  return bestT !== null ? clamp(bestT, 0.06, 0.98) : null;
}
