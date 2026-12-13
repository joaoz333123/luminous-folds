import type {
  AABB,
  CatRuntime,
  EnemyWorldState,
  InputState,
  LevelData,
  PlatformDef,
  PuzzleWorldState,
  SeesawRuntime,
} from '../types';

export const PHYSICS = {
  gravity: 30,
  fallGravity: 44,
  maxRunSpeed: 8.4,
  groundAccel: 68,
  groundDecel: 64,
  airAccel: 42,
  airDecel: 18,
  jumpSpeed: 14.8,
  jumpCutMultiplier: 0.46,
  coyoteTime: 0.12,
  jumpBuffer: 0.13,
  wallSlideSpeed: 3.1,
  wallJumpX: 10.2,
  wallJumpY: 14.4,
  wallJumpLock: 0.14,
  boostJumpSpeed: 18.6,
  bashLaunchSpeed: 19.5,
  bombBashSpeed: 16.5,
  treeClimbSpeed: 5.8,
  treeJumpX: 8.5,
  treeJumpY: 13.8,
  crateGravity: 34,
  maxFallSpeed: 23,
  catWidth: 0.86,
  catHeight: 0.78,
} as const;

export function aabbOverlap(a: AABB, b: AABB): boolean {
  return (
    Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 &&
    Math.abs(a.y - b.y) < (a.h + b.h) * 0.5
  );
}

function isPlatformTriggered(
  platform: PlatformDef,
  level: LevelData,
  puzzleState: PuzzleWorldState,
): boolean {
  const triggerId = platform.linkedTriggerId;

  if (triggerId === 'boss-defeated') {
    return puzzleState.bossDefeated;
  }

  if (triggerId) {
    if (puzzleState.platesPressed.get(triggerId) === true) return true;
    if (puzzleState.latchesActivated.has(triggerId)) return true;
  }

  for (const plate of level.plates) {
    if (
      plate.targetId === platform.id ||
      (triggerId !== undefined && plate.id === triggerId)
    ) {
      if (puzzleState.platesPressed.get(plate.id) === true) return true;
      if (plate.latchId && puzzleState.latchesActivated.has(plate.latchId)) {
        return true;
      }
    }
  }

  for (const latch of level.latches) {
    if (
      latch.targetId === platform.id ||
      (triggerId !== undefined && latch.id === triggerId)
    ) {
      if (puzzleState.latchesActivated.has(latch.id)) return true;
    }
  }

  return false;
}

function isBridgePermanent(
  platform: PlatformDef,
  level: LevelData,
  puzzleState: PuzzleWorldState,
): boolean {
  if (platform.triggerBehavior !== 'bridge') return true;
  const triggerId = platform.linkedTriggerId;
  if (triggerId && puzzleState.latchesActivated.has(triggerId)) return true;
  for (const plate of level.plates) {
    if (
      (plate.targetId === platform.id ||
        (triggerId !== undefined && plate.id === triggerId)) &&
      plate.latchId &&
      puzzleState.latchesActivated.has(plate.latchId)
    ) {
      return true;
    }
  }
  for (const latch of level.latches) {
    if (
      (latch.targetId === platform.id ||
        (triggerId !== undefined && latch.id === triggerId)) &&
      puzzleState.latchesActivated.has(latch.id)
    ) {
      return true;
    }
  }
  return false;
}

const cachedTreeBranches = new WeakMap<LevelData, PlatformDef[]>();
const cachedDestructiblePlatforms = new WeakMap<LevelData, PlatformDef[]>();

function getCachedTreeBranches(level: LevelData): PlatformDef[] {
  let branches = cachedTreeBranches.get(level);
  if (branches) return branches;
  branches = [];
  for (const tree of level.trees) {
    for (let i = 0; i < tree.branches.length; i++) {
      const branch = tree.branches[i];
      const h = 0.34;
      branches.push({
        id: `${tree.id}-branch-${i}`,
        x: tree.x + branch.offsetX,
        y: branch.y - h * 0.5,
        w: branch.w,
        h,
        depth: 2.2,
        style: 'wood',
        oneWay: true,
        climbableWall: false,
        glowColor: tree.glowColor,
      });
    }
  }
  cachedTreeBranches.set(level, branches);
  return branches;
}

function getCachedDestructibles(level: LevelData): PlatformDef[] {
  let list = cachedDestructiblePlatforms.get(level);
  if (list) return list;
  list = [];
  for (const d of level.destructibles) {
    list.push({
      id: d.id,
      x: d.x,
      y: d.y,
      w: d.w,
      h: d.h,
      depth: d.depth ?? 3.0,
      style: d.kind === 'crackedWall' ? 'wall' : 'gate',
      oneWay: false,
      climbableWall: false,
      glowColor: d.color,
    });
  }
  cachedDestructiblePlatforms.set(level, list);
  return list;
}

export function getActiveSolidPlatforms(
  level: LevelData,
  puzzleState: PuzzleWorldState,
): PlatformDef[] {
  const active: PlatformDef[] = [];

  for (const p of level.platforms) {
    if (p.triggerBehavior === 'bridge') {
      if (isPlatformTriggered(p, level, puzzleState)) {
        active.push(p);
      }
    } else if (p.triggerBehavior === 'gate') {
      if (!isPlatformTriggered(p, level, puzzleState)) {
        active.push(p);
      }
    } else if (p.initiallySolid !== false) {
      active.push(p);
    }
  }

  // Climbable tree branches act as forgiving one-way wooden ledges (top surface = branch.y)
  const branches = getCachedTreeBranches(level);
  for (let i = 0; i < branches.length; i++) {
    active.push(branches[i]);
  }

  // Intact destructible barriers (cracked walls & armored webs) remain solid until destroyed
  const destructibles = getCachedDestructibles(level);
  for (let i = 0; i < destructibles.length; i++) {
    const d = destructibles[i];
    if (!puzzleState.destroyedObstacles.has(d.id)) {
      active.push(d);
    }
  }

  return active;
}

/**
 * Updates `cat.lastSafePos` deterministically whenever the cat is solidly grounded
 * at least 0.45u away from platform edges and clear of hazards, thorns, and harmful water.
 */
export function updateLastSafePos(
  cat: CatRuntime,
  solids: PlatformDef[],
  level: LevelData,
  puzzleState?: PuzzleWorldState,
  enemyState?: EnemyWorldState,
): void {
  if (
    !cat.grounded ||
    cat.state === 'downed' ||
    cat.state === 'cutscene' ||
    cat.state === 'climbTree' ||
    cat.climbingRopeId !== null
  ) {
    return;
  }

  const catBottom = cat.y - cat.h * 0.5;
  const edgeMargin = 0.45;
  let onSafeSupport = false;

  for (const p of solids) {
    const pTop = p.y + p.h * 0.5;
    if (Math.abs(catBottom - pTop) > 0.16) continue;
    if (p.w < edgeMargin * 2 + 0.15) continue;

    const minSafeX = p.x - p.w * 0.5 + edgeMargin;
    const maxSafeX = p.x + p.w * 0.5 - edgeMargin;
    if (cat.x < minSafeX || cat.x > maxSafeX) continue;

    if (
      puzzleState &&
      p.triggerBehavior === 'bridge' &&
      !isBridgePermanent(p, level, puzzleState)
    ) {
      continue;
    }

    onSafeSupport = true;
    break;
  }

  if (!onSafeSupport) return;

  const safeProbe: AABB = {
    x: cat.x,
    y: cat.y,
    w: cat.w + 0.5,
    h: cat.h + 0.35,
  };

  for (const hz of level.hazards) {
    if (aabbOverlap(safeProbe, hz)) return;
  }
  for (const pool of level.waterPools) {
    if (pool.harmful && aabbOverlap(safeProbe, pool)) return;
  }
  for (const thorn of level.retractableThorns) {
    if (aabbOverlap(safeProbe, thorn)) return;
  }
  if (enemyState) {
    for (const thornRt of enemyState.thorns.values()) {
      if (aabbOverlap(safeProbe, thornRt.def)) return;
    }
  }

  cat.lastSafePos.x = cat.x;
  cat.lastSafePos.y = cat.y;
}

/**
 * Analytical top-surface Y of a tilted seesaw plank at world X, or null if outside span.
 * Positive `angle` tilts the right (+X) end upward and the left (-X) end downward.
 */
export function getSeesawSurfaceY(
  seesaw: SeesawRuntime,
  x: number,
  extraHalfMargin = 0.14,
): number | null {
  const { def, angle } = seesaw;
  const cosA = Math.max(0.25, Math.cos(angle));
  const halfSpanX = def.length * 0.5 * cosA + extraHalfMargin;
  const dx = x - def.pivotX;
  if (Math.abs(dx) > halfSpanX) return null;

  const clampedDx = Math.max(
    -def.length * 0.5 * cosA,
    Math.min(def.length * 0.5 * cosA, dx),
  );
  return def.pivotY + clampedDx * Math.tan(angle) + (def.thickness * 0.5) / cosA;
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

function isBoxBlocked(box: AABB, solids: PlatformDef[], ignoreId?: string): boolean {
  for (const p of solids) {
    if (p.oneWay || p.id === ignoreId) continue;
    if (aabbOverlap(box, p)) return true;
  }
  return false;
}

export function stepCatPhysics(
  cat: CatRuntime,
  input: InputState,
  isControlled: boolean,
  solids: PlatformDef[],
  seesaws: Map<string, SeesawRuntime>,
  bounds: LevelData['worldBounds'],
  dt: number,
  level?: LevelData,
  puzzleState?: PuzzleWorldState,
  enemyState?: EnemyWorldState,
): {
  landed: boolean;
  jumped: boolean;
  wallJumped: boolean;
  ledgeVaulted: boolean;
  landImpact: number;
} {
  let landed = false;
  let jumped = false;
  let wallJumped = false;
  let ledgeVaulted = false;
  let landImpact = 0;

  if (dt <= 0) {
    return { landed, jumped, wallJumped, ledgeVaulted, landImpact };
  }

  // Tree-climbing and cutscene states are driven externally by CoopManager / StoryDirector
  if (cat.state === 'climbTree' || cat.state === 'cutscene') {
    cat.animTime += dt;
    if (cat.state !== 'cutscene' && cat.invulnTimer > 0) {
      cat.invulnTimer = Math.max(0, cat.invulnTimer - dt);
    }
    const squashDecay = 1 - Math.exp(-14 * dt);
    cat.scaleX += (1 - cat.scaleX) * squashDecay;
    cat.scaleY += (1 - cat.scaleY) * squashDecay;
    return { landed, jumped, wallJumped, ledgeVaulted, landImpact };
  }

  const wasGrounded = cat.grounded;

  // Timers & spring recovery
  cat.animTime += dt;
  if (cat.wallJumpLockTimer > 0) {
    cat.wallJumpLockTimer = Math.max(0, cat.wallJumpLockTimer - dt);
  }
  if (cat.coyoteTimer > 0) {
    cat.coyoteTimer = Math.max(0, cat.coyoteTimer - dt);
  }
  if (cat.jumpBufferTimer > 0) {
    cat.jumpBufferTimer = Math.max(0, cat.jumpBufferTimer - dt);
  }
  if (cat.invulnTimer > 0) {
    cat.invulnTimer = Math.max(0, cat.invulnTimer - dt);
  }
  if (cat.grounded && cat.jumpComboResetTimer > 0) {
    cat.jumpComboResetTimer = Math.max(0, cat.jumpComboResetTimer - dt);
    if (cat.jumpComboResetTimer <= 0) {
      cat.jumpCombo = 0;
    }
  }

  const squashDecay = 1 - Math.exp(-14 * dt);
  cat.scaleX += (1 - cat.scaleX) * squashDecay;
  cat.scaleY += (1 - cat.scaleY) * squashDecay;

  const lockedPose =
    cat.state === 'crouchBoost' ||
    cat.state === 'victory' ||
    cat.state === 'downed' ||
    cat.state === 'lickRevive';
  const canDrive = isControlled && !lockedPose;

  // --- Horizontal movement ---
  const moveDir = canDrive ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;

  if (canDrive && input.jumpPressed) {
    cat.jumpBufferTimer = PHYSICS.jumpBuffer;
  }

  if (cat.grounded) {
    cat.coyoteTimer = PHYSICS.coyoteTime;
  }

  if (canDrive) {
    if (moveDir !== 0 && cat.wallJumpLockTimer <= 0) {
      cat.facing = moveDir as 1 | -1;
    }

    if (cat.wallJumpLockTimer <= 0) {
      if (cat.grounded) {
        if (moveDir !== 0) {
          const reversing = cat.vx !== 0 && Math.sign(cat.vx) !== moveDir;
          const accel = reversing ? PHYSICS.groundAccel * 1.35 : PHYSICS.groundAccel;
          cat.vx = approach(cat.vx, moveDir * PHYSICS.maxRunSpeed, accel * dt);
        } else {
          cat.vx = approach(cat.vx, 0, PHYSICS.groundDecel * dt);
        }
      } else {
        if (moveDir !== 0) {
          const preservingBoost =
            Math.abs(cat.vx) > PHYSICS.maxRunSpeed &&
            Math.sign(cat.vx) === moveDir;
          if (preservingBoost) {
            cat.vx = approach(cat.vx, moveDir * PHYSICS.maxRunSpeed, 9 * dt);
          } else {
            cat.vx = approach(
              cat.vx,
              moveDir * PHYSICS.maxRunSpeed,
              PHYSICS.airAccel * dt,
            );
          }
        } else {
          const drag = cat.state === 'bashLaunch' ? 7 : PHYSICS.airDecel;
          cat.vx = approach(cat.vx, 0, drag * dt);
        }
      }
    }
  } else {
    const decel = cat.grounded ? PHYSICS.groundDecel : PHYSICS.airDecel;
    cat.vx = approach(cat.vx, 0, decel * dt);
  }

  // --- Jump & Wall-Jump execution (with Coyote Time & Jump Buffer) ---
  if (canDrive && cat.jumpBufferTimer > 0) {
    if (cat.coyoteTimer > 0) {
      cat.vy = PHYSICS.jumpSpeed;
      cat.grounded = false;
      cat.coyoteTimer = 0;
      cat.jumpBufferTimer = 0;
      cat.jumpCombo = (cat.jumpCombo % 3) + 1;
      cat.jumpComboResetTimer = 0.28;
      cat.scaleX = 0.78;
      cat.scaleY = 1.26;
      cat.state = 'jump';
      jumped = true;
    } else if (cat.onWall !== 0) {
      cat.vx = -cat.onWall * PHYSICS.wallJumpX;
      cat.vy = PHYSICS.wallJumpY;
      cat.facing = (-cat.onWall) as 1 | -1;
      cat.wallJumpLockTimer = PHYSICS.wallJumpLock;
      cat.jumpBufferTimer = 0;
      cat.onWall = 0;
      cat.jumpCombo = 1;
      cat.jumpComboResetTimer = 0.28;
      cat.scaleX = 0.74;
      cat.scaleY = 1.3;
      cat.state = 'jump';
      jumped = true;
      wallJumped = true;
    }
  }

  // --- Variable jump height on early release ---
  if (
    canDrive &&
    input.jumpReleased &&
    cat.vy > 0 &&
    cat.state !== 'bashLaunch'
  ) {
    cat.vy *= PHYSICS.jumpCutMultiplier;
  }

  // --- Gravity (Ori apex hang-time + snappy fall gravity) ---
  const nearApex =
    !cat.grounded &&
    canDrive &&
    input.jumpHeld &&
    Math.abs(cat.vy) < 1.8 &&
    cat.state !== 'bashLaunch';

  const gravity = nearApex
    ? PHYSICS.gravity * 0.72
    : cat.vy > 0
      ? PHYSICS.gravity
      : PHYSICS.fallGravity;

  cat.vy -= gravity * dt;
  if (cat.vy < -PHYSICS.maxFallSpeed) {
    cat.vy = -PHYSICS.maxFallSpeed;
  }

  // Clamp wall slide velocity
  if (!cat.grounded && cat.onWall !== 0 && cat.vy < -PHYSICS.wallSlideSpeed) {
    cat.vy = -PHYSICS.wallSlideSpeed;
  }

  // --- Horizontal Integration, Automatic Ledge-Vault & Wall Detection ---
  const prevX = cat.x;
  const prevY = cat.y;
  cat.x += cat.vx * dt;
  cat.onWall = 0;

  for (const p of solids) {
    if (p.oneWay) continue;
    if (
      !aabbOverlap(
        { x: cat.x, y: cat.y, w: cat.w, h: cat.h },
        p,
      )
    ) {
      continue;
    }

    const pTop = p.y + p.h * 0.5;
    const catBottom = cat.y - cat.h * 0.5;
    const lip = pTop - catBottom;

    // Automatic forgiving Ori-style ledge vault over a <= 0.36u top corner lip
    if (lip > 0 && lip <= 0.36 && cat.vy >= -5.5 && !lockedPose) {
      const vaultY = pTop + cat.h * 0.5 + 0.004;
      const clearCheck: AABB = {
        x: cat.x,
        y: vaultY,
        w: cat.w * 0.9,
        h: cat.h * 0.94,
      };
      if (!isBoxBlocked(clearCheck, solids, p.id)) {
        cat.y = vaultY;
        cat.vy = Math.max(cat.vy, 1.8);
        cat.scaleX = 1.14;
        cat.scaleY = 0.88;
        ledgeVaulted = true;
        continue;
      }
    }

    // Standard horizontal separation
    const canSlideWall =
      p.climbableWall === true ||
      (p.climbableWall !== false && p.h >= 0.65);
    const pushingRight = cat.vx > 0 || (cat.vx === 0 && prevX < p.x);
    if (pushingRight) {
      cat.x = p.x - p.w * 0.5 - cat.w * 0.5;
      cat.vx = 0;
      if (!cat.grounded && canSlideWall) {
        cat.onWall = 1;
      }
    } else {
      cat.x = p.x + p.w * 0.5 + cat.w * 0.5;
      cat.vx = 0;
      if (!cat.grounded && canSlideWall) {
        cat.onWall = -1;
      }
    }
  }

  // Forgiving wall proximity probe when airborne so wall-slide & wall-jump feel crisp
  if (!cat.grounded && cat.onWall === 0 && !lockedPose) {
    const probe = 0.065;
    for (const p of solids) {
      if (p.oneWay) continue;
      if (p.climbableWall === false) continue;
      if (p.climbableWall !== true && p.h < 0.65) continue;

      const pTop = p.y + p.h * 0.5;
      const pBottom = p.y - p.h * 0.5;
      const vertOverlap =
        Math.min(cat.y + cat.h * 0.4, pTop) -
        Math.max(cat.y - cat.h * 0.4, pBottom);
      if (vertOverlap < 0.25) continue;

      const catRight = cat.x + cat.w * 0.5;
      const catLeft = cat.x - cat.w * 0.5;
      const pLeft = p.x - p.w * 0.5;
      const pRight = p.x + p.w * 0.5;

      if (
        Math.abs(catRight - pLeft) <= probe &&
        (moveDir >= 0 || p.climbableWall)
      ) {
        cat.onWall = 1;
        break;
      }
      if (
        Math.abs(catLeft - pRight) <= probe &&
        (moveDir <= 0 || p.climbableWall)
      ) {
        cat.onWall = -1;
        break;
      }
    }
  }

  // --- Vertical Integration, One-Way Platforms & Tilted Seesaws ---
  const preLandVy = cat.vy;
  const prevBottom = prevY - cat.h * 0.5;
  cat.y += cat.vy * dt;
  cat.grounded = false;

  for (const p of solids) {
    const supportW = cat.vy <= 0 ? cat.w * 0.24 : cat.w;
    const horizOverlap =
      Math.abs(cat.x - p.x) < (supportW + p.w) * 0.5 - 0.002;
    if (!horizOverlap) continue;

    const pTop = p.y + p.h * 0.5;
    const pBottom = p.y - p.h * 0.5;
    const catBottom = cat.y - cat.h * 0.5;
    const catTop = cat.y + cat.h * 0.5;

    if (p.oneWay) {
      if (
        cat.vy <= 0 &&
        prevBottom >= pTop - 0.16 &&
        catBottom <= pTop + 0.03
      ) {
        cat.y = pTop + cat.h * 0.5;
        cat.vy = 0;
        cat.grounded = true;
      }
      continue;
    }

    if (catBottom < pTop && catTop > pBottom) {
      const stepTolerance = Math.max(0.22, Math.abs(preLandVy) * dt + 0.08);
      if (cat.vy <= 0 && (prevBottom >= pTop - stepTolerance || prevY > p.y)) {
        cat.y = pTop + cat.h * 0.5;
        cat.vy = 0;
        cat.grounded = true;
      } else if (cat.vy > 0) {
        const pLeft = p.x - p.w * 0.5;
        const pRight = p.x + p.w * 0.5;
        const overlapLeft = cat.x + cat.w * 0.5 - pLeft;
        const overlapRight = pRight - (cat.x - cat.w * 0.5);
        let nudged = false;

        if (overlapLeft > 0 && overlapLeft <= 0.22) {
          const testX = pLeft - cat.w * 0.5 - 0.004;
          if (!isBoxBlocked({ x: testX, y: cat.y, w: cat.w, h: cat.h }, solids, p.id)) {
            cat.x = testX;
            nudged = true;
          }
        } else if (overlapRight > 0 && overlapRight <= 0.22) {
          const testX = pRight + cat.w * 0.5 + 0.004;
          if (!isBoxBlocked({ x: testX, y: cat.y, w: cat.w, h: cat.h }, solids, p.id)) {
            cat.x = testX;
            nudged = true;
          }
        }

        if (!nudged) {
          cat.y = pBottom - cat.h * 0.5;
          cat.vy = 0;
        }
      }
    }
  }

  // Tilted Seesaw Riding
  if (cat.vy <= 1.2) {
    for (const seesaw of seesaws.values()) {
      const surfaceY = getSeesawSurfaceY(seesaw, cat.x, cat.w * 0.28);
      if (surfaceY === null) continue;

      const catBottom = cat.y - cat.h * 0.5;
      const snapAbove = wasGrounded ? 0.28 : 0.08;
      if (prevBottom >= surfaceY - 0.38 && catBottom <= surfaceY + snapAbove) {
        cat.y = surfaceY + cat.h * 0.5;
        cat.vy = 0;
        cat.grounded = true;
        break;
      }
    }
  }

  // --- World Bounds Clamping ---
  const minCatX = bounds.minX + cat.w * 0.5;
  const maxCatX = bounds.maxX - cat.w * 0.5;
  if (cat.x < minCatX) {
    cat.x = minCatX;
    if (cat.vx < 0) cat.vx = 0;
  } else if (cat.x > maxCatX) {
    cat.x = maxCatX;
    if (cat.vx > 0) cat.vx = 0;
  }

  const maxCatY = bounds.maxY - cat.h * 0.5;
  if (cat.y > maxCatY) {
    cat.y = maxCatY;
    if (cat.vy > 0) cat.vy = 0;
  }
  if (cat.y < bounds.minY - 4) {
    cat.y = bounds.minY - 4;
    cat.vy = 0;
  }

  // --- Landing Squash & State Transitions ---
  if (cat.grounded && !wasGrounded) {
    landed = true;
    landImpact = Math.abs(preLandVy);
    const impactRatio = Math.min(1, landImpact / PHYSICS.maxFallSpeed);
    cat.scaleX = 1 + 0.28 * impactRatio;
    cat.scaleY = 1 - 0.26 * impactRatio;
    cat.jumpComboResetTimer = 0.28;
    if (cat.state === 'bashLaunch') {
      cat.state = 'idle';
    }
  }

  if (cat.grounded) {
    cat.onWall = 0;
    cat.wallJumpLockTimer = 0;
    if (!lockedPose) {
      cat.state = Math.abs(cat.vx) > 0.35 ? 'run' : 'idle';
    }
    if (level) {
      updateLastSafePos(cat, solids, level, puzzleState, enemyState);
    }
  } else if (!lockedPose && cat.state !== 'bashLaunch') {
    if (cat.onWall !== 0 && cat.vy <= -0.3) {
      cat.state = 'wallSlide';
      if (cat.vy < -PHYSICS.wallSlideSpeed) {
        cat.vy = -PHYSICS.wallSlideSpeed;
      }
    } else {
      cat.state = cat.vy > 0.2 ? 'jump' : 'fall';
    }
  }

  return { landed, jumped, wallJumped, ledgeVaulted, landImpact };
}
