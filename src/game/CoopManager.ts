import type {
  AABB,
  BashTargetKind,
  CatId,
  CatRuntime,
  ClimbableTreeDef,
  EnemyWorldState,
  InputState,
  LatchDef,
  LevelData,
  PlatformDef,
  PuzzleWorldState,
  RopeRuntime,
} from '../types';
import {
  PHYSICS,
  aabbOverlap,
  getActiveSolidPlatforms,
  stepCatPhysics,
  updateLastSafePos,
} from './Physics';
import { type PuzzleEvents, stepPuzzles } from './Puzzles';
import { findRopeGrabT, getRopeClimbPoint } from './RopePhysics';
import {
  type EnemyEvents,
  createEmptyCatActions,
  createEmptyEnemyEvents,
  resetZoneEnemiesOnRespawn,
  stepEnemySystem,
} from './EnemySystem';
import { resetIdleBehavior, stepIdleBehavior } from './IdleBehavior';

export interface CoopEvents {
  swappedTo: CatId | null;
  jumped: { catId: CatId; combo: number; wall: boolean } | null;
  landed: { catId: CatId; impact: number } | null;
  ropeGrabbed: { catId: CatId; ropeId: string; mode: 'hold' | 'climb' } | null;
  ropeReleased: CatId | null;
  treeGrabbed: { catId: CatId; treeId: string } | null;
  catBoosted: { jumper: CatId; x: number; y: number } | null;
  bashStarted: {
    catId: CatId;
    kind: BashTargetKind;
    x: number;
    y: number;
  } | null;
  bashLaunched: {
    catId: CatId;
    kind: BashTargetKind;
    x: number;
    y: number;
    angle: number;
  } | null;
  meowed: { catId: CatId; x: number; y: number; radius: number } | null;
  growled: { catId: CatId; x: number; y: number; facing: 1 | -1 } | null;
  attacked: { catId: CatId; x: number; y: number; facing: 1 | -1 } | null;
  catDamaged: {
    catId: CatId;
    amount: number;
    hp: number;
    source: 'enemy' | 'bomb' | 'thorn' | 'hazard' | 'abyss';
    x: number;
    y: number;
  }[];
  catDowned: { catId: CatId; x: number; y: number }[];
  catRevived: { reviver: CatId; revived: CatId; x: number; y: number } | null;
  checkpointRespawn: boolean;
  puzzleEvents: PuzzleEvents;
  enemyEvents: EnemyEvents;
  interactionPrompt: string | null;
  activeHint: { title: string; keys: string } | null;
  timeScale: number;
}

const MAX_HP = 3;
const MAX_BLEEDOUT_SEC = 9.0;
const REVIVE_HOLD_SEC = 1.35;
const REVIVE_DECAY_RATE = 0.4;
const MEOW_COOLDOWN = 0.65;
const MEOW_RADIUS = 8.5;
const GROWL_COOLDOWN = 0.85;
const GROWL_RADIUS = 3.6;
const ATTACK_COOLDOWN = 0.42;

const EMPTY_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  jumpReleased: false,
  spacePressed: false,
  swapPressed: false,
  interactPressed: false,
  interactHeld: false,
  bashHeld: false,
  bashPressed: false,
  bashReleased: false,
  meowPressed: false,
  growlPressed: false,
  attackPressed: false,
  skipPressed: false,
  callPressed: false,
  resetPressed: false,
  pausePressed: false,
  pointerNdcX: 0,
  pointerNdcY: 0,
  pointerActive: false,
};

function createCatRuntime(id: CatId, x: number, y: number): CatRuntime {
  const isBeatriz = id === 'beatriz';
  return {
    id,
    name: isBeatriz ? 'Beatriz' : 'Serena',
    breedVariant: isBeatriz ? 'Red Tabby Scottish Fold' : 'Lilac Scottish Fold',
    x,
    y,
    vx: 0,
    vy: 0,
    w: PHYSICS.catWidth,
    h: PHYSICS.catHeight,
    facing: 1,
    state: 'idle',
    grounded: false,
    onWall: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    wallJumpLockTimer: 0,
    jumpCombo: 0,
    jumpComboResetTimer: 0,
    scaleX: 1,
    scaleY: 1,
    animTime: 0,
    holdingRopeId: null,
    climbingRopeId: null,
    ropeClimbT: 0.9,
    ropeSwingVel: 0,
    isBoostPad: false,
    bashTargetId: null,
    bashTargetKind: null,
    bashTargetX: 0,
    bashTargetY: 0,
    bashAngle: Math.PI * 0.35,
    bashTimer: 0,
    following: false,
    invulnTimer: 0,
    auraColor: isBeatriz ? 0xffb347 : 0x9ec5ff,
    hp: MAX_HP,
    maxHp: MAX_HP,
    bleedoutTimer: 0,
    reviveProgress: 0,
    lastSafePos: { x, y },
    climbingTreeId: null,
    meowCooldown: 0,
    growlCooldown: 0,
    attackCooldown: 0,
    actionAnim: 'none',
    actionAnimTimer: 0,
    idleSocialState: 'none',
    idleSocialRole: 'none',
    cutscenePose: 'none',
    idleTimer: 0,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hypot2(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export class CoopManager {
  public beatriz: CatRuntime;
  public serena: CatRuntime;
  public activeCatId: CatId = 'beatriz';

  private prevUp = false;
  private autoSwapTimer = 0;
  private readonly ropeRegrabCooldown: Record<CatId, number> = {
    beatriz: 0,
    serena: 0,
  };
  private readonly treeRegrabCooldown: Record<CatId, number> = {
    beatriz: 0,
    serena: 0,
  };
  private readonly meowComfortTimer: Record<CatId, number> = {
    beatriz: 0,
    serena: 0,
  };

  constructor(level: LevelData) {
    this.beatriz = createCatRuntime(
      'beatriz',
      level.spawnBeatriz.x,
      level.spawnBeatriz.y,
    );
    this.serena = createCatRuntime(
      'serena',
      level.spawnSerena.x,
      level.spawnSerena.y,
    );
  }

  public getActiveCat(): CatRuntime {
    return this.activeCatId === 'beatriz' ? this.beatriz : this.serena;
  }

  public getPartnerCat(): CatRuntime {
    return this.activeCatId === 'beatriz' ? this.serena : this.beatriz;
  }

  public getCat(id: CatId): CatRuntime {
    return id === 'beatriz' ? this.beatriz : this.serena;
  }

  public getDownedPartnerDir(): -1 | 0 | 1 {
    const active = this.getActiveCat();
    const partner = this.getPartnerCat();
    if (partner.state !== 'downed') return 0;
    const dx = partner.x - active.x;
    if (dx < -9.0) return -1;
    if (dx > 9.0) return 1;
    return 0;
  }

  public reset(level: LevelData, enemyState?: EnemyWorldState): void {
    this.beatriz = createCatRuntime(
      'beatriz',
      level.spawnBeatriz.x,
      level.spawnBeatriz.y,
    );
    this.serena = createCatRuntime(
      'serena',
      level.spawnSerena.x,
      level.spawnSerena.y,
    );
    this.activeCatId = 'beatriz';
    this.prevUp = false;
    this.autoSwapTimer = 0;
    this.ropeRegrabCooldown.beatriz = 0;
    this.ropeRegrabCooldown.serena = 0;
    this.treeRegrabCooldown.beatriz = 0;
    this.treeRegrabCooldown.serena = 0;
    this.meowComfortTimer.beatriz = 0;
    this.meowComfortTimer.serena = 0;
    resetIdleBehavior(this.beatriz, this.serena);
    if (enemyState) {
      for (const enemy of enemyState.enemies.values()) {
        enemy.state = 'patrol';
        enemy.hp = enemy.def.maxHp;
        enemy.bossPhase = 1;
        enemy.x = enemy.def.x;
        enemy.y = enemy.def.y;
      }
      enemyState.bossDefeated = false;
    }
  }

  public teleportPair(x: number, y: number): void {
    for (const [cat, offsetX] of [
      [this.beatriz, -0.55],
      [this.serena, 0.55],
    ] as const) {
      cat.x = x + offsetX;
      cat.y = y;
      cat.vx = 0;
      cat.vy = 0;
      cat.grounded = false;
      cat.onWall = 0;
      cat.holdingRopeId = null;
      cat.climbingRopeId = null;
      cat.climbingTreeId = null;
      cat.ropeSwingVel = 0;
      cat.isBoostPad = false;
      cat.bashTargetId = null;
      cat.bashTargetKind = null;
      cat.bashTimer = 0;
      cat.following = false;
      cat.hp = cat.maxHp;
      cat.bleedoutTimer = 0;
      cat.reviveProgress = 0;
      cat.lastSafePos = { x: cat.x, y: cat.y };
      cat.state = 'idle';
      cat.actionAnim = 'none';
      cat.actionAnimTimer = 0;
      cat.cutscenePose = 'none';
      cat.scaleX = 1;
      cat.scaleY = 1;
    }
    this.autoSwapTimer = 0;
    resetIdleBehavior(this.beatriz, this.serena);
  }

  private detachCat(cat: CatRuntime, state: PuzzleWorldState): void {
    if (cat.holdingRopeId) {
      const rope = state.ropes.get(cat.holdingRopeId);
      if (rope && rope.heldByCat === cat.id) {
        rope.heldByCat = null;
      }
      cat.holdingRopeId = null;
    }
    if (cat.climbingRopeId) {
      const rope = state.ropes.get(cat.climbingRopeId);
      if (rope && rope.climbedByCat === cat.id) {
        rope.climbedByCat = null;
      }
      cat.climbingRopeId = null;
    }
    cat.climbingTreeId = null;
    cat.ropeSwingVel = 0;
    cat.isBoostPad = false;
    cat.bashTargetId = null;
    cat.bashTargetKind = null;
    cat.bashTimer = 0;
    cat.following = false;
    cat.vx = 0;
    cat.vy = 0;
    cat.onWall = 0;
    cat.grounded = false;
    cat.scaleX = 1;
    cat.scaleY = 1;
    cat.actionAnim = 'none';
    cat.actionAnimTimer = 0;
    cat.state = 'idle';
  }

  private isSpotSafe(
    x: number,
    y: number,
    w: number,
    h: number,
    level: LevelData,
    solids: PlatformDef[],
  ): boolean {
    const box: AABB = { x, y, w, h };
    if (y < level.worldBounds.minY + 0.5) return false;
    for (const p of solids) {
      if (!p.oneWay && aabbOverlap(box, p)) return false;
    }
    for (const hz of level.hazards) {
      if (aabbOverlap(box, hz)) return false;
    }
    for (const thorn of level.retractableThorns) {
      if (aabbOverlap(box, thorn)) return false;
    }
    for (const pool of level.waterPools) {
      if (pool.harmful && aabbOverlap(box, pool)) return false;
    }
    return true;
  }

  private resolveSafeDownedPosition(
    cat: CatRuntime,
    partner: CatRuntime,
    level: LevelData,
    state: PuzzleWorldState,
    solids: PlatformDef[],
  ): { x: number; y: number } {
    // 1. Primary deterministic choice: cat.lastSafePos
    if (
      this.isSpotSafe(
        cat.lastSafePos.x,
        cat.lastSafePos.y,
        cat.w * 0.85,
        cat.h * 0.85,
        level,
        solids,
      )
    ) {
      return { x: cat.lastSafePos.x, y: cat.lastSafePos.y };
    }

    // 2. Fallback: next to live safe partner
    if (
      partner.state !== 'downed' &&
      partner.grounded &&
      this.isSpotSafe(
        partner.x,
        partner.y,
        partner.w * 0.85,
        partner.h * 0.85,
        level,
        solids,
      )
    ) {
      return { x: partner.x, y: partner.y + 0.1 };
    }

    // 3. Final fallback: current checkpoint
    const cp =
      level.checkpoints.find((c) => c.id === state.currentCheckpointId) ??
      level.checkpoints[0];
    if (cp) {
      return { x: cp.x, y: cp.y + 0.25 };
    }
    return { x: level.spawnBeatriz.x, y: level.spawnBeatriz.y };
  }

  public respawnAtCheckpoint(
    level: LevelData,
    state: PuzzleWorldState,
    catId?: CatId,
    enemyState?: EnemyWorldState,
  ): void {
    const cp =
      level.checkpoints.find((c) => c.id === state.currentCheckpointId) ??
      level.checkpoints[0];
    const cpX = cp ? cp.x : (level.spawnBeatriz.x + level.spawnSerena.x) * 0.5;
    const cpY = cp
      ? cp.y
      : Math.max(level.spawnBeatriz.y, level.spawnSerena.y);

    if (catId === undefined) {
      this.detachCat(this.beatriz, state);
      this.detachCat(this.serena, state);

      if (cp) {
        this.beatriz.x = cpX - 0.65;
        this.beatriz.y = cpY + 0.2;
        this.serena.x = cpX + 0.65;
        this.serena.y = cpY + 0.2;
      } else {
        this.beatriz.x = level.spawnBeatriz.x;
        this.beatriz.y = level.spawnBeatriz.y;
        this.serena.x = level.spawnSerena.x;
        this.serena.y = level.spawnSerena.y;
      }

      for (const cat of [this.beatriz, this.serena]) {
        cat.hp = cat.maxHp;
        cat.bleedoutTimer = 0;
        cat.reviveProgress = 0;
        cat.invulnTimer = 1.35;
        cat.lastSafePos = { x: cat.x, y: cat.y };
        cat.cutscenePose = 'none';
      }
      this.autoSwapTimer = 0;
      resetIdleBehavior(this.beatriz, this.serena);

      if (enemyState) {
        resetZoneEnemiesOnRespawn(level, state, enemyState);
      }
      return;
    }

    const victim = this.getCat(catId);
    const partner = catId === 'beatriz' ? this.serena : this.beatriz;
    this.detachCat(victim, state);

    const solids = getActiveSolidPlatforms(level, state);
    const safe = this.resolveSafeDownedPosition(
      victim,
      partner,
      level,
      state,
      solids,
    );
    victim.x = safe.x;
    victim.y = safe.y;
    victim.invulnTimer = 1.35;
  }

  /**
   * Public vitality damage entry point (used by combat, hazards, abyss, and QA hooks).
   * Handles HP decrement, downed bleedout transition, safe snap on abyss/hazard,
   * gentle auto-swap to the surviving sister, and full checkpoint wipe when both fall.
   */
  public damageCat(
    catId: CatId,
    amount: number,
    level: LevelData,
    puzzleState: PuzzleWorldState,
    enemyState?: EnemyWorldState,
    fromAbyss = false,
    knockbackX = 0,
    source: 'enemy' | 'bomb' | 'thorn' | 'hazard' | 'abyss' = fromAbyss
      ? 'abyss'
      : 'hazard',
    outEvents?: Pick<
      CoopEvents,
      'catDamaged' | 'catDowned' | 'checkpointRespawn'
    >,
  ): boolean {
    const cat = this.getCat(catId);
    const partner = catId === 'beatriz' ? this.serena : this.beatriz;

    if (
      puzzleState.victory ||
      cat.invulnTimer > 0 ||
      cat.state === 'downed' ||
      cat.state === 'cutscene'
    ) {
      return false;
    }

    resetIdleBehavior(this.beatriz, this.serena);

    cat.hp = Math.max(0, cat.hp - Math.max(1, amount));
    cat.invulnTimer = 1.35;

    outEvents?.catDamaged.push({
      catId,
      amount,
      hp: cat.hp,
      source,
      x: cat.x,
      y: cat.y,
    });

    const solids = getActiveSolidPlatforms(level, puzzleState);

    if (cat.hp > 0) {
      if (fromAbyss) {
        this.detachCat(cat, puzzleState);
        const safe = this.resolveSafeDownedPosition(
          cat,
          partner,
          level,
          puzzleState,
          solids,
        );
        cat.x = safe.x;
        cat.y = safe.y;
        cat.invulnTimer = 1.5;
      } else {
        if (
          cat.holdingRopeId !== null ||
          cat.climbingRopeId !== null ||
          cat.climbingTreeId !== null ||
          cat.state === 'bashAim' ||
          cat.state === 'lickRevive'
        ) {
          this.detachCat(cat, puzzleState);
        }
        if (knockbackX !== 0) {
          cat.vx = knockbackX;
          cat.vy = Math.max(cat.vy, 5.4);
          cat.grounded = false;
        } else if (source === 'thorn' || source === 'hazard') {
          cat.vy = Math.max(cat.vy, 6.2);
          cat.grounded = false;
        }
      }
      return true;
    }

    // HP reached 0 -> transition to `downed` state!
    this.detachCat(cat, puzzleState);

    const needsSafeRelocation =
      fromAbyss ||
      source === 'thorn' ||
      source === 'hazard' ||
      !this.isSpotSafe(cat.x, cat.y, cat.w * 0.8, cat.h * 0.8, level, solids);

    if (needsSafeRelocation) {
      const safe = this.resolveSafeDownedPosition(
        cat,
        partner,
        level,
        puzzleState,
        solids,
      );
      cat.x = safe.x;
      cat.y = safe.y;
    }

    cat.state = 'downed';
    cat.bleedoutTimer = MAX_BLEEDOUT_SEC;
    cat.reviveProgress = 0;
    cat.vx = 0;
    cat.vy = 0;
    cat.invulnTimer = 0.5;

    outEvents?.catDowned.push({ catId, x: cat.x, y: cat.y });

    // If both sisters are now downed -> clean checkpoint respawn
    if (partner.state === 'downed') {
      puzzleState.deaths += 1;
      this.respawnAtCheckpoint(level, puzzleState, undefined, enemyState);
      if (outEvents) {
        outEvents.checkpointRespawn = true;
      }
      return true;
    }

    // Schedule smooth 0.35s auto-swap to the surviving sister
    if (this.activeCatId === catId) {
      this.autoSwapTimer = 0.35;
    }

    return true;
  }

  private syncStaleRopeRefs(state: PuzzleWorldState): void {
    for (const rope of state.ropes.values()) {
      if (
        rope.heldByCat === 'beatriz' &&
        this.beatriz.holdingRopeId !== rope.def.id
      ) {
        rope.heldByCat = null;
      }
      if (
        rope.heldByCat === 'serena' &&
        this.serena.holdingRopeId !== rope.def.id
      ) {
        rope.heldByCat = null;
      }
      if (
        rope.climbedByCat === 'beatriz' &&
        this.beatriz.climbingRopeId !== rope.def.id
      ) {
        rope.climbedByCat = null;
      }
      if (
        rope.climbedByCat === 'serena' &&
        this.serena.climbingRopeId !== rope.def.id
      ) {
        rope.climbedByCat = null;
      }
    }
  }

  private attachToClimbRope(
    cat: CatRuntime,
    rope: RopeRuntime,
    grabT: number,
  ): void {
    cat.climbingRopeId = rope.def.id;
    cat.climbingTreeId = null;
    cat.ropeClimbT = clamp(grabT, 0.08, 0.96);
    cat.ropeSwingVel = 0;
    cat.isBoostPad = false;
    cat.following = false;
    cat.grounded = false;
    cat.onWall = 0;
    cat.vx = 0;
    cat.vy = 0;
    cat.state = 'climbRope';
    cat.scaleX = 0.88;
    cat.scaleY = 1.14;
    rope.climbedByCat = cat.id;

    const pt = getRopeClimbPoint(rope, cat.ropeClimbT);
    cat.x = pt.x;
    cat.y = pt.y;
  }

  private findNearbyClimbableTree(
    cat: CatRuntime,
    level: LevelData,
  ): ClimbableTreeDef | null {
    let best: ClimbableTreeDef | null = null;
    let bestDx = Infinity;

    for (const tree of level.trees) {
      const dx = Math.abs(cat.x - tree.x);
      const maxReachX = tree.trunkWidth * 0.5 + 0.68;
      if (
        dx <= maxReachX &&
        cat.y >= tree.baseY - 0.15 &&
        cat.y <= tree.topY + 0.35 &&
        dx < bestDx
      ) {
        bestDx = dx;
        best = tree;
      }
    }

    return best;
  }

  private attachToClimbTree(cat: CatRuntime, tree: ClimbableTreeDef): void {
    cat.climbingTreeId = tree.id;
    cat.climbingRopeId = null;
    cat.holdingRopeId = null;
    cat.isBoostPad = false;
    cat.following = false;
    cat.grounded = false;
    cat.onWall = 0;
    cat.vx = 0;
    cat.vy = 0;
    cat.x = tree.x;
    cat.y = clamp(cat.y, tree.baseY + cat.h * 0.5, tree.topY + 0.25);
    cat.state = 'climbTree';
    cat.scaleX = 0.88;
    cat.scaleY = 1.12;
  }

  private findNearestBashTarget(
    active: CatRuntime,
    partner: CatRuntime,
    level: LevelData,
    state: PuzzleWorldState,
    enemyState?: EnemyWorldState,
  ): {
    id: string;
    kind: Exclude<BashTargetKind, null>;
    x: number;
    y: number;
  } | null {
    let best: {
      id: string;
      kind: Exclude<BashTargetKind, null>;
      x: number;
      y: number;
      dist: number;
    } | null = null;

    // 1. Living Bombs (slightly prioritized when close for fluid volleyball aiming)
    if (enemyState) {
      for (const bomb of enemyState.bombs) {
        if (!bomb.active) continue;
        if ((state.bashCooldowns.get(bomb.id) ?? 0) > 0) continue;
        const dist = hypot2(active.x, active.y, bomb.x, bomb.y);
        if (dist <= 3.4 && (!best || dist < best.dist)) {
          best = {
            id: bomb.id,
            kind: 'bomb',
            x: bomb.x,
            y: bomb.y,
            dist,
          };
        }
      }
    }

    // 2. Spirit Bash Orbs
    for (const orb of level.bashOrbs) {
      if ((state.bashCooldowns.get(orb.id) ?? 0) > 0) continue;
      const dist = hypot2(active.x, active.y, orb.x, orb.y);
      if (dist <= 3.4 && (!best || dist < best.dist)) {
        best = { id: orb.id, kind: 'orb', x: orb.x, y: orb.y, dist };
      }
    }

    // 3. Partner Cat (only if alive!)
    const partnerCdKey = `partner:${partner.id}`;
    if (
      partner.state !== 'downed' &&
      (state.bashCooldowns.get(partnerCdKey) ?? 0) <= 0
    ) {
      const pDist = hypot2(active.x, active.y, partner.x, partner.y);
      if (pDist <= 2.6 && (!best || pDist < best.dist)) {
        best = {
          id: partnerCdKey,
          kind: 'partner',
          x: partner.x,
          y: partner.y,
          dist: pDist,
        };
      }
    }

    return best
      ? { id: best.id, kind: best.kind, x: best.x, y: best.y }
      : null;
  }

  private findNearbyHangingCrateId(
    cat: CatRuntime,
    enemyState?: EnemyWorldState,
  ): string | null {
    if (!enemyState) return null;
    let bestId: string | null = null;
    let bestDist = 2.15;
    for (const crate of enemyState.crates.values()) {
      if (crate.state !== 'hanging') continue;
      const d = hypot2(cat.x, cat.y, crate.x, crate.y);
      if (d <= bestDist) {
        bestDist = d;
        bestId = crate.def.id;
      }
    }
    return bestId;
  }

  private buildFollowerInput(
    follower: CatRuntime,
    leader: CatRuntime,
    level: LevelData,
    solids: PlatformDef[],
    state: PuzzleWorldState,
    enemyState?: EnemyWorldState,
  ): InputState {
    const targetX = leader.x - leader.facing * 1.45;
    const dx = targetX - follower.x;
    const dy = leader.y - follower.y;

    let left = false;
    let right = false;
    let jumpPressed = false;
    let jumpHeld = false;

    if (Math.abs(dx) > 0.72) {
      const dir = Math.sign(dx);
      const probeX = follower.x + dir * (follower.w * 0.65 + 0.55);
      const footY = follower.y - follower.h * 0.5;

      const hazardAheadBox: AABB = {
        x: probeX,
        y: follower.y - 0.15,
        w: 0.9,
        h: follower.h + 0.65,
      };
      let hazardAhead = false;
      for (const hz of level.hazards) {
        if (aabbOverlap(hazardAheadBox, hz)) {
          hazardAhead = true;
          break;
        }
      }
      if (!hazardAhead) {
        for (const pool of level.waterPools) {
          if (pool.harmful && aabbOverlap(hazardAheadBox, pool)) {
            hazardAhead = true;
            break;
          }
        }
      }
      if (!hazardAhead && enemyState) {
        for (const thorn of enemyState.thorns.values()) {
          if (
            (thorn.phase === 'extended' || thorn.phase === 'telegraph') &&
            aabbOverlap(hazardAheadBox, thorn.def)
          ) {
            hazardAhead = true;
            break;
          }
        }
      }
      if (!hazardAhead && enemyState) {
        for (const enemy of enemyState.enemies.values()) {
          if (enemy.state === 'defeated') continue;
          if (
            aabbOverlap(hazardAheadBox, {
              x: enemy.x,
              y: enemy.y,
              w: enemy.w,
              h: enemy.h,
            })
          ) {
            hazardAhead = true;
            break;
          }
        }
      }

      let groundAhead = false;
      const floorProbe: AABB = {
        x: probeX,
        y: footY - 1.1,
        w: 0.75,
        h: 2.6,
      };
      for (const p of solids) {
        if (aabbOverlap(floorProbe, p)) {
          groundAhead = true;
          break;
        }
      }
      if (!groundAhead) {
        for (const s of state.seesaws.values()) {
          if (
            Math.abs(probeX - s.def.pivotX) <= s.def.length * 0.52 &&
            Math.abs(footY - s.def.pivotY) <= 2.2
          ) {
            groundAhead = true;
            break;
          }
        }
      }

      const canHopGap =
        !hazardAhead &&
        Math.abs(dx) < 5.5 &&
        dy > -2.0 &&
        leader.grounded &&
        follower.grounded;

      if (!hazardAhead && (groundAhead || canHopGap)) {
        if (dir < 0) left = true;
        else right = true;

        if (!groundAhead && canHopGap) {
          jumpPressed = true;
          jumpHeld = true;
        }
      }

      if (
        follower.grounded &&
        !hazardAhead &&
        ((Math.abs(follower.vx) < 0.25 && Math.abs(dx) > 1.0) ||
          (dy > 0.85 && Math.abs(dx) < 4.2))
      ) {
        jumpPressed = true;
        jumpHeld = true;
      }
    }

    if (!follower.grounded && follower.vy > 0 && dy > 0.3) {
      jumpHeld = true;
    }

    return {
      ...EMPTY_INPUT,
      left,
      right,
      jumpPressed,
      jumpHeld,
    };
  }

  private computeInteractionPrompt(
    active: CatRuntime,
    partner: CatRuntime,
    level: LevelData,
    state: PuzzleWorldState,
    enemyState?: EnemyWorldState,
  ): string | null {
    if (state.victory || active.state === 'cutscene') return null;

    if (active.state === 'downed') {
      return `${active.name} caiu! Aguardando ${partner.name}...`;
    }

    if (active.state === 'lickRevive') {
      return `Lambendo ${partner.name}... mantenha [E] pressionado!`;
    }

    // Priority #1 prompt: downed sister nearby
    if (
      partner.state === 'downed' &&
      hypot2(active.x, active.y, partner.x, partner.y) <= 2.25
    ) {
      return `Segure [E] para lamber e reviver ${partner.name}!`;
    }

    if (active.state === 'bashAim') {
      if (active.bashTargetKind === 'bomb') {
        return '[WASD / Mouse] Mirar a BOMBA — Solte [Shift] para arremessar!';
      }
      return '[WASD / Mouse] Mirar — Solte [Shift] para impulsionar!';
    }
    if (active.state === 'holdRope') {
      return 'Segurando a roldana! [Tab] para alternar ou [E] para soltar';
    }
    if (active.state === 'climbRope') {
      return '[W/S] Subir/Descer · [A/D] Balançar · [Espaço] Saltar';
    }
    if (active.state === 'climbTree') {
      return '[W/S] Escalar árvore · [A/D] Galho · [Espaço] Saltar';
    }
    if (active.state === 'crouchBoost') {
      return 'Pronta para impulsionar! [Tab] para alternar ou [E] para levantar';
    }

    // 2. Nearby unactivated Latch
    for (const latch of level.latches) {
      if (state.latchesActivated.has(latch.id)) continue;
      if (hypot2(active.x, active.y, latch.x, latch.y) <= 1.9) {
        return '[E] Ativar Trava Espiritual';
      }
    }

    // 3. Nearby hanging Drop Crate
    if (this.findNearbyHangingCrateId(active, enemyState) !== null) {
      return '[Clique/J] ou [E] Derrubar caixa pesada';
    }

    // 4. Nearby rope hold handle
    for (const rope of state.ropes.values()) {
      if (rope.heldByCat !== null || rope.permanentlyLatched) continue;
      const distHold = hypot2(
        active.x,
        active.y,
        rope.def.holdPadX,
        rope.def.holdPadY,
      );
      if (distHold <= 1.8) {
        return '[E] Segurar corda da roldana — depois [Tab] para alternar';
      }
    }

    // 5. Nearby climbable taut rope (or slack rope hint)
    for (const rope of state.ropes.values()) {
      if (rope.climbedByCat !== null) continue;
      if (rope.tension > 0.45) {
        if (findRopeGrabT(rope, { x: active.x, y: active.y }, 1.45) !== null) {
          return '[E] ou [W] Subir na corda luminosa';
        }
      } else {
        const distClimbBase = hypot2(
          active.x,
          active.y,
          rope.def.climbWheelX,
          rope.def.tautBottomY,
        );
        if (distClimbBase <= 2.3) {
          return 'Corda alta demais — use a parceira na roldana para baixar!';
        }
      }
    }

    // 6. Nearby Living Bomb
    if (enemyState) {
      for (const bomb of enemyState.bombs) {
        if (!bomb.active) continue;
        if (hypot2(active.x, active.y, bomb.x, bomb.y) <= 3.0) {
          return '[Shift] Spirit Bash · [V] Rosnar · [Clique/J] Rebater Bomba';
        }
      }
    }

    // 7. Nearby Bash Orb
    for (const orb of level.bashOrbs) {
      if ((state.bashCooldowns.get(orb.id) ?? 0) > 0) continue;
      if (hypot2(active.x, active.y, orb.x, orb.y) <= 3.4) {
        return '[Shift] Spirit Bash no Orbe de Luz';
      }
    }

    // 8. Nearby Acoustic Bell
    for (const bell of level.acousticBells) {
      if (hypot2(active.x, active.y, bell.x, bell.y) <= bell.radius + 2.5) {
        return '[C/K] Miar para tocar o Sino Acústico';
      }
    }

    // 9. Nearby Climbable Tree
    if (this.findNearbyClimbableTree(active, level) !== null) {
      return '[W] Escalar tronco da árvore';
    }

    // 10. Partner crouched for Cat Boost
    if (
      partner.isBoostPad &&
      hypot2(active.x, active.y, partner.x, partner.y) <= 2.6
    ) {
      return `Salte sobre as costas de ${partner.name} para Cat Boost!`;
    }

    // 11. Airborne partner Spirit Bash
    if (
      !active.grounded &&
      partner.state !== 'downed' &&
      (state.bashCooldowns.get(`partner:${partner.id}`) ?? 0) <= 0 &&
      hypot2(active.x, active.y, partner.x, partner.y) <= 2.6
    ) {
      return `[Shift] Spirit Bash em ${partner.name}`;
    }

    return null;
  }

  private computeActiveHint(
    active: CatRuntime,
    level: LevelData,
  ): { title: string; keys: string } | null {
    let bestDist = Infinity;
    let bestHint: { title: string; keys: string } | null = null;

    for (const hint of level.hints) {
      const d = hypot2(active.x, active.y, hint.x, hint.y);
      if (d <= hint.radius && d < bestDist) {
        bestDist = d;
        bestHint = { title: hint.title, keys: hint.keys };
      }
    }

    return bestHint;
  }

  public step(
    dt: number,
    input: InputState,
    level: LevelData,
    puzzleState: PuzzleWorldState,
    enemyState?: EnemyWorldState,
    cutsceneActive = false,
  ): CoopEvents {
    this.syncStaleRopeRefs(puzzleState);

    const events: CoopEvents = {
      swappedTo: null,
      jumped: null,
      landed: null,
      ropeGrabbed: null,
      ropeReleased: null,
      treeGrabbed: null,
      catBoosted: null,
      bashStarted: null,
      bashLaunched: null,
      meowed: null,
      growled: null,
      attacked: null,
      catDamaged: [],
      catDowned: [],
      catRevived: null,
      checkpointRespawn: false,
      puzzleEvents: {
        fragmentsCollected: [],
        checkpointsActivated: [],
        latchesActivated: [],
        platesToggled: [],
        hazardsHit: [],
        abyssFallCats: [],
        victoryTriggered: false,
      },
      enemyEvents: createEmptyEnemyEvents(),
      interactionPrompt: null,
      activeHint: null,
      timeScale: 1,
    };

    // During cutscenes, freeze gameplay/combat cleanly without dropping animation clocks
    if (cutsceneActive) {
      resetIdleBehavior(this.beatriz, this.serena);
      this.beatriz.animTime += dt;
      this.serena.animTime += dt;
      if (enemyState) {
        const solids = getActiveSolidPlatforms(level, puzzleState);
        events.enemyEvents = stepEnemySystem(
          dt,
          this.beatriz,
          this.serena,
          level,
          puzzleState,
          enemyState,
          createEmptyCatActions(),
          solids,
          true,
        );
      }
      this.prevUp = input.up;
      return events;
    }

    // Cooldown ticks for both sisters
    for (const id of ['beatriz', 'serena'] as const) {
      this.ropeRegrabCooldown[id] = Math.max(
        0,
        this.ropeRegrabCooldown[id] - dt,
      );
      this.treeRegrabCooldown[id] = Math.max(
        0,
        this.treeRegrabCooldown[id] - dt,
      );
      this.meowComfortTimer[id] = Math.max(0, this.meowComfortTimer[id] - dt);

      const cat = this.getCat(id);
      cat.meowCooldown = Math.max(0, cat.meowCooldown - dt);
      cat.growlCooldown = Math.max(0, cat.growlCooldown - dt);
      cat.attackCooldown = Math.max(0, cat.attackCooldown - dt);
      if (cat.actionAnimTimer > 0) {
        cat.actionAnimTimer = Math.max(0, cat.actionAnimTimer - dt);
        if (cat.actionAnimTimer <= 0 && cat.state !== 'lickRevive') {
          cat.actionAnim = 'none';
        }
      }
    }

    const actionsThisStep = createEmptyCatActions();
    const latchesActivatedThisStep: LatchDef[] = [];

    // Manual checkpoint respawn [R]
    if (input.resetPressed && !puzzleState.victory) {
      this.respawnAtCheckpoint(level, puzzleState, undefined, enemyState);
      events.checkpointRespawn = true;
    }

    // Auto-swap countdown after active cat falls downed
    if (this.autoSwapTimer > 0) {
      this.autoSwapTimer -= dt;
      if (this.autoSwapTimer <= 0) {
        this.autoSwapTimer = 0;
        const curr = this.getActiveCat();
        const other = this.getPartnerCat();
        if (curr.state === 'downed' && other.state !== 'downed') {
          this.activeCatId = other.id;
          other.following = false;
          events.swappedTo = other.id;
        }
      }
    }

    // Tag-team Swap [Tab / Q] — never swaps control into a downed sister
    if (input.swapPressed && !puzzleState.victory) {
      const current = this.getActiveCat();
      const candidate = this.getPartnerCat();
      if (candidate.state !== 'downed') {
        if (current.state === 'bashAim') {
          current.state = current.grounded ? 'idle' : 'fall';
          current.bashTargetId = null;
          current.bashTargetKind = null;
          current.bashTimer = 0;
        }
        if (current.state === 'lickRevive') {
          current.state = 'idle';
          current.actionAnim = 'none';
        }
        this.activeCatId = candidate.id;
        this.autoSwapTimer = 0;
        candidate.following = false;
        events.swappedTo = this.activeCatId;
      }
    }

    const active = this.getActiveCat();
    const partner = this.getPartnerCat();
    const activeAlive = active.state !== 'downed';

    // Call Partner Follow-Me [F]
    if (input.callPressed && !puzzleState.victory && activeAlive) {
      if (
        partner.state !== 'downed' &&
        partner.holdingRopeId === null &&
        partner.climbingRopeId === null &&
        partner.climbingTreeId === null &&
        !partner.isBoostPad
      ) {
        partner.following = !partner.following;
      }
    }

    // --- Expressive Cat Actions: Meow [C/K], Growl [V/L], Attack [LMB/J/X] ---
    if (
      !puzzleState.victory &&
      activeAlive &&
      active.state !== 'bashAim' &&
      active.state !== 'lickRevive'
    ) {
      if (input.meowPressed && active.meowCooldown <= 0) {
        active.meowCooldown = MEOW_COOLDOWN;
        active.actionAnim = 'meow';
        active.actionAnimTimer = 0.34;
        active.scaleX = 0.92;
        active.scaleY = 1.12;
        puzzleState.lastAcousticPulse = {
          x: active.x,
          y: active.y,
          time: puzzleState.elapsedSeconds,
          kind: 'meow',
          catId: active.id,
          radius: MEOW_RADIUS,
        };
        actionsThisStep.meows.push({
          catId: active.id,
          x: active.x,
          y: active.y,
          radius: MEOW_RADIUS,
        });
        events.meowed = {
          catId: active.id,
          x: active.x,
          y: active.y,
          radius: MEOW_RADIUS,
        };
        // Comfort downed sister: slows bleedout by 15% for 1.5s
        if (partner.state === 'downed') {
          this.meowComfortTimer[partner.id] = 1.5;
        }
      }

      if (
        input.growlPressed &&
        active.growlCooldown <= 0 &&
        active.state !== 'climbRope' &&
        active.state !== 'climbTree' &&
        active.state !== 'holdRope'
      ) {
        active.growlCooldown = GROWL_COOLDOWN;
        active.actionAnim = 'growl';
        active.actionAnimTimer = 0.42;
        active.isBoostPad = false;
        active.scaleX = 0.88;
        active.scaleY = 1.18;
        puzzleState.lastAcousticPulse = {
          x: active.x,
          y: active.y,
          time: puzzleState.elapsedSeconds,
          kind: 'growl',
          catId: active.id,
          radius: GROWL_RADIUS,
        };
        actionsThisStep.growls.push({
          catId: active.id,
          x: active.x,
          y: active.y,
          facing: active.facing,
          radius: GROWL_RADIUS,
        });
        events.growled = {
          catId: active.id,
          x: active.x,
          y: active.y,
          facing: active.facing,
        };
      }

      if (
        input.attackPressed &&
        active.attackCooldown <= 0 &&
        active.state !== 'holdRope'
      ) {
        active.attackCooldown = ATTACK_COOLDOWN;
        active.actionAnim = 'attack';
        active.actionAnimTimer = 0.24;
        active.isBoostPad = false;
        if (
          active.grounded &&
          active.state !== 'climbRope' &&
          active.state !== 'climbTree'
        ) {
          active.vx = clamp(
            active.vx + active.facing * 5.2,
            -PHYSICS.maxRunSpeed * 1.15,
            PHYSICS.maxRunSpeed * 1.15,
          );
        }
        active.scaleX = 1.2;
        active.scaleY = 0.84;
        actionsThisStep.attacks.push({
          catId: active.id,
          x: active.x,
          y: active.y,
          facing: active.facing,
          rangeX: 1.65,
          rangeY: 1.25,
        });
        events.attacked = {
          catId: active.id,
          x: active.x,
          y: active.y,
          facing: active.facing,
        };
      }
    }

    // --- Spirit Bash (Orbs, Living Bombs, Live Partner) ---
    if (
      !puzzleState.victory &&
      activeAlive &&
      active.state !== 'holdRope' &&
      active.state !== 'climbRope' &&
      active.state !== 'climbTree' &&
      active.state !== 'bashAim' &&
      active.state !== 'lickRevive' &&
      input.bashPressed
    ) {
      const target = this.findNearestBashTarget(
        active,
        partner,
        level,
        puzzleState,
        enemyState,
      );
      if (target) {
        active.state = 'bashAim';
        active.bashTargetId = target.id;
        active.bashTargetKind = target.kind;
        active.bashTargetX = target.x;
        active.bashTargetY = target.y;
        active.bashTimer = 0;
        active.isBoostPad = false;
        active.vx = 0;
        active.vy = 0;

        const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const dy = (input.up ? 1 : 0) - (input.down ? 1 : 0);
        if (dx !== 0 || dy !== 0) {
          active.bashAngle = Math.atan2(dy, dx);
        } else {
          active.bashAngle =
            active.facing === 1 ? Math.PI * 0.25 : Math.PI * 0.75;
        }

        events.bashStarted = {
          catId: active.id,
          kind: target.kind,
          x: target.x,
          y: target.y,
        };
      }
    }

    if (active.state === 'bashAim') {
      events.timeScale = 0.08;
      const realDt = dt < 0.003 ? dt / 0.08 : dt;
      active.bashTimer += realDt;
      active.animTime += realDt;

      const aimX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const aimY = (input.up ? 1 : 0) - (input.down ? 1 : 0);
      if (aimX !== 0 || aimY !== 0) {
        active.bashAngle = Math.atan2(aimY, aimX);
      } else if (
        input.pointerActive &&
        (Math.abs(input.pointerNdcX) > 0.04 ||
          Math.abs(input.pointerNdcY) > 0.04)
      ) {
        active.bashAngle = Math.atan2(input.pointerNdcY, input.pointerNdcX);
      }

      if (Math.cos(active.bashAngle) > 0.1) active.facing = 1;
      else if (Math.cos(active.bashAngle) < -0.1) active.facing = -1;

      if (input.bashReleased || !input.bashHeld || active.bashTimer >= 1.5) {
        const launchAngle = active.bashAngle;
        const targetKind = active.bashTargetKind;

        if (targetKind === 'bomb' && enemyState && active.bashTargetId) {
          // Launch the BOMB along launchAngle (16.5u/s) + safe upward-biased recoil for cat!
          const bomb = enemyState.bombs.find(
            (b) => b.id === active.bashTargetId && b.active,
          );
          if (bomb) {
            bomb.vx = Math.cos(launchAngle) * PHYSICS.bombBashSpeed;
            bomb.vy = Math.sin(launchAngle) * PHYSICS.bombBashSpeed;
            bomb.fuseTimer = Math.max(bomb.fuseTimer, 2.6);
            bomb.lastTouchedBy = active.id;
            bomb.bashed = true;
          }
          active.vx = -Math.cos(launchAngle) * 7.5;
          active.vy = Math.max(7.2, -Math.sin(launchAngle) * 8.5);
        } else {
          // Standard Orb / Partner Spirit Bash
          active.vx = Math.cos(launchAngle) * PHYSICS.bashLaunchSpeed;
          active.vy = Math.sin(launchAngle) * PHYSICS.bashLaunchSpeed;
        }

        active.grounded = false;
        active.coyoteTimer = 0;
        active.jumpBufferTimer = 0;
        active.state = 'bashLaunch';
        active.scaleX = 0.7;
        active.scaleY = 1.38;

        if (active.bashTargetId) {
          puzzleState.bashCooldowns.set(active.bashTargetId, 0.55);
          if (active.bashTargetId.startsWith('partner:')) {
            partner.scaleX = 1.28;
            partner.scaleY = 0.74;
          }
        }

        events.bashLaunched = {
          catId: active.id,
          kind: targetKind,
          x: active.bashTargetX,
          y: active.bashTargetY,
          angle: launchAngle,
        };
        active.bashTargetId = null;
        active.bashTargetKind = null;
        active.bashTimer = 0;
        events.timeScale = 1;
      }
    }

    const worldDt = events.timeScale < 1 ? dt * events.timeScale : dt;

    // --- Priority #1 [E Hold]: Lick-Revive Downed Sister ---
    const nearDownedPartner =
      !puzzleState.victory &&
      activeAlive &&
      partner.state === 'downed' &&
      active.state !== 'bashAim' &&
      active.state !== 'holdRope' &&
      active.state !== 'climbRope' &&
      active.state !== 'climbTree' &&
      hypot2(active.x, active.y, partner.x, partner.y) <= 2.05;

    let currentlyLicking = false;
    if (nearDownedPartner && input.interactHeld) {
      currentlyLicking = true;
      active.state = 'lickRevive';
      active.actionAnim = 'lickRevive';
      active.actionAnimTimer = 0.22;
      active.isBoostPad = false;
      active.vx = 0;
      active.facing = partner.x >= active.x ? 1 : -1;

      partner.reviveProgress = Math.min(
        1,
        partner.reviveProgress + worldDt / REVIVE_HOLD_SEC,
      );

      if (partner.reviveProgress >= 1) {
        partner.hp = 2;
        partner.bleedoutTimer = 0;
        partner.reviveProgress = 0;
        partner.state = 'idle';
        partner.invulnTimer = 2.0;
        partner.scaleX = 1.16;
        partner.scaleY = 0.86;
        active.state = 'idle';
        active.actionAnim = 'none';
        active.actionAnimTimer = 0;
        currentlyLicking = false;
        events.catRevived = {
          reviver: active.id,
          revived: partner.id,
          x: partner.x,
          y: partner.y,
        };
      }
    } else {
      if (active.state === 'lickRevive') {
        active.state = active.grounded ? 'idle' : 'fall';
        active.actionAnim = 'none';
        active.actionAnimTimer = 0;
      }
      if (partner.state === 'downed' && partner.reviveProgress > 0) {
        partner.reviveProgress = Math.max(
          0,
          partner.reviveProgress - REVIVE_DECAY_RATE * worldDt,
        );
      }
    }

    // --- Contextual Interact [E Press] (Strict Priority 1..5) ---
    if (
      !puzzleState.victory &&
      activeAlive &&
      active.state !== 'bashAim' &&
      input.interactPressed
    ) {
      // Priority 1: near downed sister -> NEVER trigger boost or other interact!
      if (nearDownedPartner || currentlyLicking) {
        // Handled continuously by interactHeld above
      } else if (active.state === 'holdRope' && active.holdingRopeId) {
        const rope = puzzleState.ropes.get(active.holdingRopeId);
        if (rope && rope.heldByCat === active.id) {
          rope.heldByCat = null;
        }
        active.holdingRopeId = null;
        active.state = active.grounded ? 'idle' : 'fall';
        events.ropeReleased = active.id;
      } else if (active.state === 'climbRope' && active.climbingRopeId) {
        const rope = puzzleState.ropes.get(active.climbingRopeId);
        if (rope && rope.climbedByCat === active.id) {
          rope.climbedByCat = null;
        }
        active.climbingRopeId = null;
        active.ropeSwingVel = 0;
        active.state = 'fall';
        this.ropeRegrabCooldown[active.id] = 0.28;
        events.ropeReleased = active.id;
      } else if (active.state === 'climbTree') {
        // Drop hanging crate if reachable from tree trunk; otherwise release trunk
        const crateId = this.findNearbyHangingCrateId(active, enemyState);
        if (crateId) {
          actionsThisStep.crateDropRequests.push({ catId: active.id, crateId });
        } else {
          active.climbingTreeId = null;
          active.state = 'fall';
          this.treeRegrabCooldown[active.id] = 0.26;
        }
      } else {
        let handled = false;

        // Priority 2: Activate nearby Spirit Latch (<= 1.9u)
        for (const latch of level.latches) {
          if (puzzleState.latchesActivated.has(latch.id)) continue;
          if (hypot2(active.x, active.y, latch.x, latch.y) <= 1.9) {
            puzzleState.latchesActivated.add(latch.id);
            latchesActivatedThisStep.push(latch);
            for (const rope of puzzleState.ropes.values()) {
              if (
                rope.def.latchId === latch.id ||
                latch.targetId === rope.def.id
              ) {
                rope.permanentlyLatched = true;
              }
            }
            active.scaleX = 1.16;
            active.scaleY = 0.86;
            handled = true;
            break;
          }
        }

        // Priority 3: Drop nearby hanging Crate
        if (!handled) {
          const crateId = this.findNearbyHangingCrateId(active, enemyState);
          if (crateId) {
            actionsThisStep.crateDropRequests.push({
              catId: active.id,
              crateId,
            });
            active.scaleX = 1.15;
            active.scaleY = 0.86;
            handled = true;
          }
        }

        // Priority 4a: Grab nearby Rope hold handle (<= 1.8u)
        if (!handled) {
          for (const rope of puzzleState.ropes.values()) {
            if (rope.heldByCat !== null) continue;
            const distHold = hypot2(
              active.x,
              active.y,
              rope.def.holdPadX,
              rope.def.holdPadY,
            );
            if (distHold <= 1.8) {
              active.holdingRopeId = rope.def.id;
              active.climbingRopeId = null;
              active.climbingTreeId = null;
              active.isBoostPad = false;
              active.following = false;
              active.x = rope.def.holdPadX;
              active.y = rope.def.holdPadY;
              active.vx = 0;
              active.vy = 0;
              active.grounded = true;
              active.facing =
                rope.def.climbWheelX >= rope.def.holdPadX ? 1 : -1;
              active.state = 'holdRope';
              active.scaleX = 1.12;
              active.scaleY = 0.9;
              rope.heldByCat = active.id;
              events.ropeGrabbed = {
                catId: active.id,
                ropeId: rope.def.id,
                mode: 'hold',
              };
              handled = true;
              break;
            }
          }
        }

        // Priority 4b: Grab nearby climbable taut rope
        if (!handled) {
          for (const rope of puzzleState.ropes.values()) {
            if (rope.climbedByCat !== null || rope.tension <= 0.45) continue;
            const grabT = findRopeGrabT(
              rope,
              { x: active.x, y: active.y },
              1.35,
            );
            if (grabT !== null) {
              this.attachToClimbRope(active, rope, grabT);
              events.ropeGrabbed = {
                catId: active.id,
                ropeId: rope.def.id,
                mode: 'climb',
              };
              handled = true;
              break;
            }
          }
        }

        // Priority 4c: Grab adjacent Climbable Tree trunk
        if (!handled && this.treeRegrabCooldown[active.id] <= 0) {
          const tree = this.findNearbyClimbableTree(active, level);
          if (tree) {
            this.attachToClimbTree(active, tree);
            events.treeGrabbed = { catId: active.id, treeId: tree.id };
            handled = true;
          }
        }

        // Priority 5: Toggle Crouch Boost pad on ground (blocked when partner is downed within 3.5u)
        if (!handled && active.grounded) {
          const downedPartnerClose =
            partner.state === 'downed' &&
            hypot2(active.x, active.y, partner.x, partner.y) <= 3.5;
          if (active.isBoostPad) {
            active.isBoostPad = false;
            active.state = 'idle';
            active.scaleX = 0.9;
            active.scaleY = 1.12;
          } else if (!downedPartnerClose) {
            active.isBoostPad = true;
            active.state = 'crouchBoost';
            active.vx = 0;
            active.following = false;
            active.scaleX = 1.24;
            active.scaleY = 0.72;
          }
        }
      }
    }

    // --- Auto-grab taut climbing rope OR climbable tree when pressing Up/W ---
    let suppressedUpJump = false;
    if (
      !puzzleState.victory &&
      activeAlive &&
      active.state !== 'holdRope' &&
      active.state !== 'climbRope' &&
      active.state !== 'climbTree' &&
      active.state !== 'bashAim' &&
      active.state !== 'lickRevive' &&
      input.up &&
      !input.spacePressed
    ) {
      let grabbedRope = false;
      if (this.ropeRegrabCooldown[active.id] <= 0) {
        for (const rope of puzzleState.ropes.values()) {
          if (rope.climbedByCat !== null || rope.tension <= 0.45) continue;
          const grabT = findRopeGrabT(rope, { x: active.x, y: active.y }, 1.25);
          if (grabT !== null) {
            this.attachToClimbRope(active, rope, grabT);
            events.ropeGrabbed = {
              catId: active.id,
              ropeId: rope.def.id,
              mode: 'climb',
            };
            grabbedRope = true;
            suppressedUpJump = true;
            break;
          }
        }
      }

      if (!grabbedRope && this.treeRegrabCooldown[active.id] <= 0) {
        const tree = this.findNearbyClimbableTree(active, level);
        if (tree && active.y < tree.topY - 0.1) {
          this.attachToClimbTree(active, tree);
          events.treeGrabbed = { catId: active.id, treeId: tree.id };
          suppressedUpJump = true;
        }
      }
    }

    const solids = getActiveSolidPlatforms(level, puzzleState);

    // --- Step Active Cat ---
    if (active.state === 'bashAim') {
      // Frozen cleanly during Spirit Bash bullet-time aim
    } else if (active.state === 'holdRope' && active.holdingRopeId) {
      const rope = puzzleState.ropes.get(active.holdingRopeId);
      if (!rope) {
        active.holdingRopeId = null;
        active.state = 'idle';
      } else {
        active.animTime += worldDt;
        const decay = 1 - Math.exp(-14 * worldDt);
        active.scaleX += (1 - active.scaleX) * decay;
        active.scaleY += (1 - active.scaleY) * decay;
        active.x = rope.def.holdPadX;
        active.y = rope.def.holdPadY;
        active.vx = 0;
        active.vy = 0;
        active.grounded = true;
      }
    } else if (active.state === 'climbRope' && active.climbingRopeId) {
      const rope = puzzleState.ropes.get(active.climbingRopeId);
      if (!rope || rope.tension < 0.25) {
        if (rope && rope.climbedByCat === active.id) {
          rope.climbedByCat = null;
        }
        active.climbingRopeId = null;
        active.ropeSwingVel = 0;
        active.state = 'fall';
        events.ropeReleased = active.id;
      } else {
        active.animTime += worldDt;
        const decay = 1 - Math.exp(-14 * worldDt);
        active.scaleX += (1 - active.scaleX) * decay;
        active.scaleY += (1 - active.scaleY) * decay;

        const ropeLen = Math.max(
          1.5,
          rope.def.climbWheelY - rope.def.tautBottomY,
        );
        const climbDeltaT = (4.6 / ropeLen) * worldDt;
        if (input.up) {
          active.ropeClimbT = Math.max(0.06, active.ropeClimbT - climbDeltaT);
        } else if (input.down) {
          active.ropeClimbT = Math.min(0.98, active.ropeClimbT + climbDeltaT);
        }

        const swingDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        active.ropeSwingVel = swingDir;
        if (swingDir !== 0) {
          active.facing = swingDir as 1 | -1;
        }

        const prevX = active.x;
        const pt = getRopeClimbPoint(rope, active.ropeClimbT);
        const swingVx =
          worldDt > 1e-5 ? clamp((pt.x - prevX) / worldDt, -9.5, 9.5) : 0;
        active.x = pt.x;
        active.y = pt.y;
        active.vx = swingVx;
        active.vy = 0;
        active.grounded = false;

        const spaceLeap =
          input.spacePressed ||
          (input.jumpPressed && (!input.up || this.prevUp));
        const topLedgeHop =
          active.ropeClimbT <= 0.1 && input.up && (input.left || input.right);

        if (spaceLeap || topLedgeHop) {
          rope.climbedByCat = null;
          active.climbingRopeId = null;
          active.ropeSwingVel = 0;
          this.ropeRegrabCooldown[active.id] = 0.28;

          const dirX = swingDir !== 0 ? swingDir : active.facing;
          active.vx = swingVx * 0.75 + dirX * 7.6;

          if (active.ropeClimbT <= 0.14) {
            const ledgeLift = Math.max(
              0.8,
              rope.def.targetLedgeY - active.y + 1.15,
            );
            const neededVy = Math.sqrt(2 * PHYSICS.gravity * ledgeLift);
            active.vy = clamp(
              neededVy,
              PHYSICS.jumpSpeed * 0.82,
              PHYSICS.jumpSpeed * 1.05,
            );
          } else {
            active.vy = PHYSICS.jumpSpeed * 0.94;
          }

          active.state = 'jump';
          active.scaleX = 0.76;
          active.scaleY = 1.26;
          events.jumped = { catId: active.id, combo: 1, wall: false };
        }
      }
    } else if (active.state === 'climbTree' && active.climbingTreeId) {
      const tree = level.trees.find((t) => t.id === active.climbingTreeId);
      if (!tree) {
        active.climbingTreeId = null;
        active.state = 'fall';
      } else {
        active.animTime += worldDt;
        const decay = 1 - Math.exp(-14 * worldDt);
        active.scaleX += (1 - active.scaleX) * decay;
        active.scaleY += (1 - active.scaleY) * decay;

        const climbDir = (input.up ? 1 : 0) - (input.down ? 1 : 0);
        const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

        active.x = tree.x;
        active.y = clamp(
          active.y + climbDir * PHYSICS.treeClimbSpeed * worldDt,
          tree.baseY + active.h * 0.5,
          tree.topY + 0.25,
        );
        active.vx = 0;
        active.vy = 0;
        active.grounded = false;

        if (moveDir !== 0) {
          active.facing = moveDir as 1 | -1;
        }

        // Step off at bottom when holding Down
        if (input.down && active.y <= tree.baseY + active.h * 0.5 + 0.06) {
          active.climbingTreeId = null;
          active.state = 'idle';
          active.grounded = true;
          this.treeRegrabCooldown[active.id] = 0.22;
        } else if (input.spacePressed) {
          // Explicit Space jump-off
          active.climbingTreeId = null;
          this.treeRegrabCooldown[active.id] = 0.28;
          const jumpDir = moveDir !== 0 ? moveDir : active.facing;
          active.vx = jumpDir * PHYSICS.treeJumpX;
          active.vy = PHYSICS.treeJumpY;
          active.state = 'jump';
          active.scaleX = 0.76;
          active.scaleY = 1.26;
          events.jumped = { catId: active.id, combo: 1, wall: true };
        } else if (moveDir !== 0) {
          // Smoothly hop onto an adjacent branch on that side (or off the canopy top)
          const matchingBranch = tree.branches.find((b) => {
            const branchSide = Math.sign(b.offsetX);
            const sideMatches = branchSide === 0 || branchSide === moveDir;
            return sideMatches && Math.abs(b.y - active.y) <= 0.95;
          });
          if (matchingBranch || active.y >= tree.topY - 0.15) {
            active.climbingTreeId = null;
            this.treeRegrabCooldown[active.id] = 0.24;
            active.vx = moveDir * 5.2;
            const targetTop = matchingBranch
              ? matchingBranch.y + active.h * 0.5 + 0.25
              : tree.topY + active.h * 0.5 + 0.25;
            const liftNeeded = Math.max(0.35, targetTop - active.y);
            active.vy = clamp(
              Math.sqrt(2 * PHYSICS.gravity * liftNeeded) + 1.2,
              4.8,
              9.5,
            );
            active.state = 'jump';
            active.scaleX = 0.85;
            active.scaleY = 1.15;
          }
        }
      }
    } else {
      const prevActiveY = active.y;
      const physInput: InputState =
        puzzleState.victory || !activeAlive || active.state === 'lickRevive'
          ? EMPTY_INPUT
          : suppressedUpJump
            ? { ...input, jumpPressed: false, jumpHeld: false }
            : input;

      const phys = stepCatPhysics(
        active,
        physInput,
        !puzzleState.victory && activeAlive && active.state !== 'lickRevive',
        solids,
        puzzleState.seesaws,
        level.worldBounds,
        worldDt,
        level,
        puzzleState,
        enemyState,
      );

      if (phys.jumped) {
        events.jumped = {
          catId: active.id,
          combo: active.jumpCombo,
          wall: phys.wallJumped,
        };
      }
      if (phys.landed) {
        events.landed = { catId: active.id, impact: phys.landImpact };
      }

      // --- Cat Boost off Crouched Partner's Back ---
      if (!puzzleState.victory && activeAlive && partner.isBoostPad) {
        const horizDist = Math.abs(active.x - partner.x);
        const landedOnBack =
          active.vy <= 1.2 &&
          prevActiveY >= partner.y + 0.08 &&
          horizDist <= (active.w + partner.w) * 0.62 &&
          active.y >= partner.y - 0.08 &&
          active.y <= partner.y + partner.h * 0.5 + active.h * 0.5 + 0.22;

        const jumpedFromBack =
          phys.jumped &&
          horizDist <= 1.05 &&
          Math.abs(active.y - partner.y) <= 0.95;

        if (landedOnBack || jumpedFromBack) {
          active.vy = PHYSICS.boostJumpSpeed;
          active.grounded = false;
          active.coyoteTimer = 0;
          active.jumpBufferTimer = 0;
          active.state = 'jump';
          active.scaleX = 0.72;
          active.scaleY = 1.36;
          partner.scaleX = 1.36;
          partner.scaleY = 0.62;

          events.catBoosted = {
            jumper: active.id,
            x: partner.x,
            y: partner.y + partner.h * 0.35,
          };
          events.jumped = { catId: active.id, combo: 3, wall: false };
        }
      }
    }

    // --- Step Partner (Inactive) Cat ---
    if (partner.state === 'holdRope' && partner.holdingRopeId) {
      const rope = puzzleState.ropes.get(partner.holdingRopeId);
      if (!rope) {
        partner.holdingRopeId = null;
        partner.state = 'idle';
      } else {
        partner.animTime += worldDt;
        const decay = 1 - Math.exp(-14 * worldDt);
        partner.scaleX += (1 - partner.scaleX) * decay;
        partner.scaleY += (1 - partner.scaleY) * decay;
        partner.x = rope.def.holdPadX;
        partner.y = rope.def.holdPadY;
        partner.vx = 0;
        partner.vy = 0;
        partner.grounded = true;
      }
    } else if (partner.state === 'climbRope' && partner.climbingRopeId) {
      const rope = puzzleState.ropes.get(partner.climbingRopeId);
      if (!rope || rope.tension < 0.25) {
        if (rope && rope.climbedByCat === partner.id) {
          rope.climbedByCat = null;
        }
        partner.climbingRopeId = null;
        partner.ropeSwingVel = 0;
        partner.state = 'fall';
      } else {
        partner.animTime += worldDt;
        partner.ropeSwingVel = 0;
        const pt = getRopeClimbPoint(rope, partner.ropeClimbT);
        partner.x = pt.x;
        partner.y = pt.y;
        partner.vx = 0;
        partner.vy = 0;
      }
    } else if (partner.state === 'climbTree' && partner.climbingTreeId) {
      partner.animTime += worldDt;
      partner.vx = 0;
      partner.vy = 0;
    } else if (
      partner.following &&
      partner.state !== 'downed' &&
      !partner.isBoostPad &&
      !puzzleState.victory
    ) {
      const aiInput = this.buildFollowerInput(
        partner,
        active,
        level,
        solids,
        puzzleState,
        enemyState,
      );
      stepCatPhysics(
        partner,
        aiInput,
        true,
        solids,
        puzzleState.seesaws,
        level.worldBounds,
        worldDt,
        level,
        puzzleState,
        enemyState,
      );
      const maxFollowSpeed = PHYSICS.maxRunSpeed * 0.82;
      if (Math.abs(partner.vx) > maxFollowSpeed) {
        partner.vx = Math.sign(partner.vx) * maxFollowSpeed;
      }
    } else {
      stepCatPhysics(
        partner,
        EMPTY_INPUT,
        false,
        solids,
        puzzleState.seesaws,
        level.worldBounds,
        worldDt,
        level,
        puzzleState,
        enemyState,
      );
    }

    // Ensure lastSafePos is always refreshed for grounded live cats
    updateLastSafePos(this.beatriz, solids, level, puzzleState, enemyState);
    updateLastSafePos(this.serena, solids, level, puzzleState, enemyState);

    // --- Step Enemy System (Spiders, Bombs, Crates, Bells, Retractable Thorns, Beetle, Boss) ---
    if (enemyState) {
      events.enemyEvents = stepEnemySystem(
        worldDt,
        this.beatriz,
        this.serena,
        level,
        puzzleState,
        enemyState,
        actionsThisStep,
        solids,
        false,
      );
    }

    // --- Step Puzzles (Plates incl. Crates, Seesaws, Ropes, Fragments, Checkpoints, Hazards, Sanctuary) ---
    const puzzleEvents = stepPuzzles(
      worldDt,
      this.beatriz,
      this.serena,
      level,
      puzzleState,
      enemyState,
    );
    if (latchesActivatedThisStep.length > 0) {
      puzzleEvents.latchesActivated.push(...latchesActivatedThisStep);
    }
    events.puzzleEvents = puzzleEvents;

    // --- Apply Damage from EnemySystem & Static Hazards/Abyss ---
    for (const hit of events.enemyEvents.catDamaged) {
      this.damageCat(
        hit.catId,
        hit.amount,
        level,
        puzzleState,
        enemyState,
        false,
        hit.knockbackX,
        hit.source,
        events,
      );
    }

    for (const hitCatId of puzzleEvents.hazardsHit) {
      const fromAbyss = puzzleEvents.abyssFallCats.includes(hitCatId);
      this.damageCat(
        hitCatId,
        1,
        level,
        puzzleState,
        enemyState,
        fromAbyss,
        0,
        fromAbyss ? 'abyss' : 'hazard',
        events,
      );
    }

    // --- Tick Downed Bleedout Timer (paused while partner is actively licking!) ---
    if (!puzzleState.victory && !events.checkpointRespawn) {
      for (const cat of [this.beatriz, this.serena]) {
        if (cat.state !== 'downed') continue;
        const beingRevived = currentlyLicking && partner.id === cat.id;
        if (!beingRevived) {
          const comfortRate = this.meowComfortTimer[cat.id] > 0 ? 0.85 : 1.0;
          cat.bleedoutTimer = Math.max(
            0,
            cat.bleedoutTimer - worldDt * comfortRate,
          );
          if (cat.bleedoutTimer <= 0) {
            puzzleState.deaths += 1;
            this.respawnAtCheckpoint(level, puzzleState, undefined, enemyState);
            events.checkpointRespawn = true;
            break;
          }
        }
      }
    }

    // --- Autonomous Idle Social Behavior (groom, playFight, floor-probed chase) ---
    const hasAnyInput =
      puzzleState.victory ||
      input.left ||
      input.right ||
      input.up ||
      input.down ||
      input.jumpHeld ||
      input.jumpPressed ||
      input.spacePressed ||
      input.swapPressed ||
      input.interactPressed ||
      input.interactHeld ||
      input.bashHeld ||
      input.bashPressed ||
      input.meowPressed ||
      input.growlPressed ||
      input.attackPressed ||
      input.callPressed ||
      input.resetPressed;

    stepIdleBehavior(
      worldDt,
      this.beatriz,
      this.serena,
      hasAnyInput,
      level,
      solids,
      enemyState,
    );

    // Celebrate in Sanctuary on victory!
    if (puzzleState.victory) {
      this.beatriz.state = 'victory';
      this.serena.state = 'victory';
      this.beatriz.isBoostPad = false;
      this.serena.isBoostPad = false;
      this.beatriz.following = false;
      this.serena.following = false;
      resetIdleBehavior(this.beatriz, this.serena);
    }

    events.interactionPrompt = this.computeInteractionPrompt(
      active,
      partner,
      level,
      puzzleState,
      enemyState,
    );
    events.activeHint = this.computeActiveHint(active, level);

    this.prevUp = input.up;
    return events;
  }
}
