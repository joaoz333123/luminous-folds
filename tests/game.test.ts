import { describe, expect, it } from 'vitest';
import type { InputState } from '../src/types';
import { FOREST_LEVEL, getZoneAtX } from '../src/level/ForestLevelData';
import {
  PHYSICS,
  getActiveSolidPlatforms,
  stepCatPhysics,
} from '../src/game/Physics';
import { createPuzzleWorldState } from '../src/game/Puzzles';
import { CoopManager } from '../src/game/CoopManager';
import { findRopeGrabT, getRopeClimbPoint } from '../src/game/RopePhysics';
import { createEnemyWorldState } from '../src/game/EnemySystem';
import {
  createStoryState,
  getEffectiveCardDuration,
  startCutscene,
  stepStory,
} from '../src/story/StoryDirector';
import { STORY_CUTSCENES, getCutsceneById } from '../src/story/StoryData';

function emptyInput(overrides: Partial<InputState> = {}): InputState {
  return {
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
    ...overrides,
  };
}

const DT = 1 / 120;

describe('1. Forest Level Integrity & Reachability (8 Zones · X: 0..412)', () => {
  it('defines 8 contiguous zones, 8 checkpoints, 36 fragments, and valid cross-references', () => {
    expect(FOREST_LEVEL.worldBounds.minX).toBe(0);
    expect(FOREST_LEVEL.worldBounds.maxX).toBe(412);
    expect(FOREST_LEVEL.zones).toHaveLength(8);
    expect(FOREST_LEVEL.checkpoints).toHaveLength(8);
    expect(FOREST_LEVEL.fragments).toHaveLength(36);
    expect(FOREST_LEVEL.ropes.length).toBeGreaterThanOrEqual(3);
    expect(FOREST_LEVEL.trees.length).toBeGreaterThanOrEqual(8);
    expect(FOREST_LEVEL.dropCrates.length).toBeGreaterThanOrEqual(6);
    expect(FOREST_LEVEL.acousticBells.length).toBeGreaterThanOrEqual(5);
    expect(FOREST_LEVEL.retractableThorns.length).toBeGreaterThanOrEqual(8);
    expect(FOREST_LEVEL.destructibles.length).toBeGreaterThanOrEqual(3);
    expect(FOREST_LEVEL.bombNests.length).toBeGreaterThanOrEqual(3);

    // Contiguous zone coverage from 0 to 412
    expect(FOREST_LEVEL.zones[0].startX).toBe(0);
    for (let i = 1; i < FOREST_LEVEL.zones.length; i++) {
      expect(FOREST_LEVEL.zones[i].startX).toBe(FOREST_LEVEL.zones[i - 1].endX);
    }
    expect(FOREST_LEVEL.zones[7].endX).toBe(412);

    // Zone lookups across all 8 zones
    const sampleXs = [5, 65, 125, 175, 230, 285, 340, 392];
    sampleXs.forEach((x, idx) => {
      expect(getZoneAtX(FOREST_LEVEL, x).index).toBe(idx);
    });

    // Referential integrity: crates -> trees, bells -> thorns, ropes -> latches, boss -> gate-boss
    const treeIds = new Set(FOREST_LEVEL.trees.map((t) => t.id));
    for (const crate of FOREST_LEVEL.dropCrates) {
      expect(treeIds.has(crate.treeId)).toBe(true);
    }

    const thornIds = new Set(FOREST_LEVEL.retractableThorns.map((t) => t.id));
    for (const bell of FOREST_LEVEL.acousticBells) {
      expect(bell.linkedHazardIds.length).toBeGreaterThan(0);
      for (const hzId of bell.linkedHazardIds) {
        expect(thornIds.has(hzId)).toBe(true);
      }
    }

    const latchIds = new Set(FOREST_LEVEL.latches.map((l) => l.id));
    for (const rope of FOREST_LEVEL.ropes) {
      if (rope.latchId) {
        expect(latchIds.has(rope.latchId)).toBe(true);
      }
    }

    const boss = FOREST_LEVEL.enemies.find((e) => e.kind === 'boss');
    expect(boss).toBeDefined();
    expect(boss!.id).toBe('boss-tecela');
    expect(boss!.maxHp).toBe(3);

    const gateBoss = FOREST_LEVEL.platforms.find((p) => p.id === 'gate-boss');
    expect(gateBoss).toBeDefined();
    expect(gateBoss!.linkedTriggerId).toBe('boss-defeated');

    expect(FOREST_LEVEL.sanctuary.beatrizPadX).toBeLessThan(
      FOREST_LEVEL.sanctuary.serenaPadX,
    );
  });

  it('places rope-1 out of reach when slack and reachable when taut', () => {
    const rope1 = FOREST_LEVEL.ropes.find((r) => r.id === 'rope-1');
    expect(rope1).toBeDefined();
    expect(rope1!.slackBottomY).toBeGreaterThan(rope1!.tautBottomY + 2.5);
    expect(rope1!.tautBottomY).toBeLessThanOrEqual(2.5);
    expect(rope1!.climbWheelY).toBeGreaterThan(rope1!.targetLedgeY + 2.0);
  });
});

describe('2. Ori-Style Physics, Wall-Jump, Tree Climbing & No Overhang', () => {
  it('supports variable jump height, coyote time, and wall-jump', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);
    const solids = getActiveSolidPlatforms(FOREST_LEVEL, puzzleState);

    for (let i = 0; i < 60; i++) {
      stepCatPhysics(
        coop.beatriz,
        emptyInput(),
        true,
        solids,
        puzzleState.seesaws,
        FOREST_LEVEL.worldBounds,
        DT,
        FOREST_LEVEL,
        puzzleState,
        enemyState,
      );
    }
    expect(coop.beatriz.grounded).toBe(true);
    const groundY = coop.beatriz.y;

    // Full held jump height > 3.0u
    let maxFullY = groundY;
    for (let i = 0; i < 90; i++) {
      stepCatPhysics(
        coop.beatriz,
        emptyInput({ jumpPressed: i === 0, jumpHeld: true }),
        true,
        solids,
        puzzleState.seesaws,
        FOREST_LEVEL.worldBounds,
        DT,
      );
      maxFullY = Math.max(maxFullY, coop.beatriz.y);
    }
    expect(maxFullY - groundY).toBeGreaterThan(3.0);

    // Early-release short hop reaches noticeably lower peak
    coop.reset(FOREST_LEVEL, enemyState);
    for (let i = 0; i < 60; i++) {
      stepCatPhysics(
        coop.beatriz,
        emptyInput(),
        true,
        solids,
        puzzleState.seesaws,
        FOREST_LEVEL.worldBounds,
        DT,
      );
    }
    let maxShortY = coop.beatriz.y;
    for (let i = 0; i < 90; i++) {
      stepCatPhysics(
        coop.beatriz,
        emptyInput({
          jumpPressed: i === 0,
          jumpHeld: i < 6,
          jumpReleased: i === 6,
        }),
        true,
        solids,
        puzzleState.seesaws,
        FOREST_LEVEL.worldBounds,
        DT,
      );
      maxShortY = Math.max(maxShortY, coop.beatriz.y);
    }
    expect(maxFullY - maxShortY).toBeGreaterThan(0.8);

    // Coyote time jump after walking off edge
    coop.beatriz.grounded = false;
    coop.beatriz.coyoteTimer = PHYSICS.coyoteTime * 0.7;
    const coyoteRes = stepCatPhysics(
      coop.beatriz,
      emptyInput({ jumpPressed: true, jumpHeld: true }),
      true,
      solids,
      puzzleState.seesaws,
      FOREST_LEVEL.worldBounds,
      DT,
    );
    expect(coyoteRes.jumped).toBe(true);
    expect(coop.beatriz.vy).toBeGreaterThan(10);

    // Wall-jump off Zone 4 climbable wall pillar
    const wallLeft = FOREST_LEVEL.platforms.find(
      (p) => p.id === 'z4-wall-left',
    )!;
    coop.beatriz.x = wallLeft.x + wallLeft.w * 0.5 + coop.beatriz.w * 0.5 + 0.02;
    coop.beatriz.y = wallLeft.y;
    coop.beatriz.vx = 0;
    coop.beatriz.vy = -2.0;
    coop.beatriz.grounded = false;
    coop.beatriz.coyoteTimer = 0;
    coop.beatriz.onWall = -1;
    const wallRes = stepCatPhysics(
      coop.beatriz,
      emptyInput({ jumpPressed: true, jumpHeld: true }),
      true,
      solids,
      puzzleState.seesaws,
      FOREST_LEVEL.worldBounds,
      DT,
    );
    expect(wallRes.wallJumped).toBe(true);
    expect(coop.beatriz.vx).toBeGreaterThan(6);
    expect(coop.beatriz.vy).toBeGreaterThan(10);
  });

  it('allows climbing a tree trunk (climbTree) and leaping off with Space', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);
    const tree = FOREST_LEVEL.trees.find((t) => t.id === 'tree-z1')!;

    coop.beatriz.x = tree.x - 0.3;
    coop.beatriz.y = tree.baseY + 0.6;
    coop.beatriz.grounded = true;

    coop.step(DT, emptyInput({ up: true }), FOREST_LEVEL, puzzleState, enemyState);
    expect(coop.beatriz.state).toBe('climbTree');
    expect(coop.beatriz.climbingTreeId).toBe(tree.id);

    for (let i = 0; i < 60; i++) {
      coop.step(DT, emptyInput({ up: true }), FOREST_LEVEL, puzzleState, enemyState);
    }
    expect(coop.beatriz.y).toBeGreaterThan(tree.baseY + 2.5);

    coop.step(
      DT,
      emptyInput({ spacePressed: true, right: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(coop.beatriz.state).toBe('jump');
    expect(coop.beatriz.climbingTreeId).toBeNull();
    expect(coop.beatriz.vx).toBeGreaterThan(5);
  });

  it('prevents illegal mid-air paw overhang on platform corners', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);
    const solids = getActiveSolidPlatforms(FOREST_LEVEL, puzzleState);
    const stepBlock = solids.find((p) => p.id === 'z1-step-1')!;
    const leftEdge = stepBlock.x - stepBlock.w * 0.5;
    const topY = stepBlock.y + stepBlock.h * 0.5;

    coop.beatriz.x = leftEdge - 0.35;
    coop.beatriz.y = topY + coop.beatriz.h * 0.5;
    coop.beatriz.vy = 0;

    for (let i = 0; i < 15; i++) {
      stepCatPhysics(
        coop.beatriz,
        emptyInput(),
        true,
        solids,
        puzzleState.seesaws,
        FOREST_LEVEL.worldBounds,
        DT,
      );
    }
    expect(coop.beatriz.grounded).toBe(false);
  });
});

describe('3. Co-op Cat Actions & Enemies (Zones 1..7)', () => {
  it('Z1: dropping crate-z1 onto plate-z1 activates bridge-z1 and keeps crate seated past 3.2s', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    expect(
      getActiveSolidPlatforms(FOREST_LEVEL, puzzleState).some(
        (p) => p.id === 'bridge-z1',
      ),
    ).toBe(false);

    const crate = enemyState.crates.get('crate-z1')!;
    coop.beatriz.x = crate.x - 0.8;
    coop.beatriz.y = crate.y;
    coop.beatriz.facing = 1;
    coop.activeCatId = 'beatriz';

    // Keep Serena safely away from plate-z1
    coop.serena.x = 6.0;
    coop.serena.y = 0.5;
    coop.serena.grounded = true;

    const dropEv = coop.step(
      DT,
      emptyInput({ attackPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(dropEv.enemyEvents.crateDropped.some((c) => c.crateId === 'crate-z1')).toBe(
      true,
    );
    expect(crate.state).toBe('falling');

    // Simulate 4.5s (> 3.2s respawnSec): crate must land on plate-z1 and stay seated!
    for (let i = 0; i < 120 * 4.5; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }

    expect(crate.state).toBe('grounded');
    expect(crate.restingOnPlateId).toBe('plate-z1');
    expect(puzzleState.platesPressed.get('plate-z1')).toBe(true);
    expect(
      getActiveSolidPlatforms(FOREST_LEVEL, puzzleState).some(
        (p) => p.id === 'bridge-z1',
      ),
    ).toBe(true);
  });

  it('Z2 Signature Set-piece: climb tree-z2-1, Meow lures spider-z2-1, drop crate-z2-1 crushes it', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    const tree = FOREST_LEVEL.trees.find((t) => t.id === 'tree-z2-1')!;
    const crate = enemyState.crates.get('crate-z2-1')!;
    const spider = enemyState.enemies.get('spider-z2-1')!;

    // Place Beatriz on tree-z2-1 upper branch next to crate-z2-1
    coop.beatriz.x = crate.x - 0.7;
    coop.beatriz.y = crate.y;
    coop.beatriz.facing = 1;
    coop.beatriz.grounded = true;

    // Place Serena on ground near landing shadow and Meow to lure spider-z2-1
    coop.serena.x = crate.def.landingZoneX - 1.2;
    coop.serena.y = 0.5;
    coop.serena.grounded = true;
    coop.activeCatId = 'serena';

    expect(tree.id).toBe('tree-z2-1');
    const meowEv = coop.step(
      DT,
      emptyInput({ meowPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(meowEv.meowed?.catId).toBe('serena');
    expect(spider.state).toBe('lured');
    expect(spider.lureTargetX).toBeCloseTo(crate.def.landingZoneX, 1);

    // Move Serena safely back while spider walks into the landing zone
    coop.serena.x = crate.def.landingZoneX - 6.0;
    for (let i = 0; i < 120 * 1.2; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }
    expect(Math.abs(spider.x - crate.def.landingZoneX)).toBeLessThan(0.5);

    // Swap to Beatriz in the tree and drop crate-z2-1 onto the lured spider!
    coop.activeCatId = 'beatriz';
    coop.step(
      DT,
      emptyInput({ attackPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(crate.state).toBe('falling');

    let crushed = false;
    for (let i = 0; i < 120; i++) {
      const ev = coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
      if (
        ev.enemyEvents.enemyDefeated.some((e) => e.enemyId === 'spider-z2-1')
      ) {
        crushed = true;
        break;
      }
    }
    expect(crushed).toBe(true);
    expect(spider.state).toBe('defeated');
  });

  it('Z3: co-op rope-1 hold/swap/climb/latch AND bell-z3-1 Meow pauses linked retractable thorns', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    const rope1 = FOREST_LEVEL.ropes.find((r) => r.id === 'rope-1')!;
    const ropeRt = puzzleState.ropes.get('rope-1')!;

    coop.beatriz.x = rope1.holdPadX;
    coop.beatriz.y = rope1.holdPadY;
    coop.beatriz.grounded = true;
    coop.serena.x = rope1.climbWheelX;
    coop.serena.y = 0.5;
    coop.serena.grounded = true;
    coop.activeCatId = 'beatriz';

    expect(
      findRopeGrabT(ropeRt, { x: coop.serena.x, y: coop.serena.y + 0.5 }),
    ).toBeNull();

    // Beatriz holds rope-1
    coop.step(
      DT,
      emptyInput({ interactPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(coop.beatriz.state).toBe('holdRope');

    for (let i = 0; i < 80; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }
    expect(ropeRt.tension).toBeGreaterThan(0.9);
    const tip = getRopeClimbPoint(ropeRt, 1.0);

    // Swap to Serena — Beatriz remains holding!
    coop.step(
      DT,
      emptyInput({ swapPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(coop.activeCatId).toBe('serena');
    expect(coop.beatriz.state).toBe('holdRope');

    // Serena grabs and climbs to ledge, then activates latch-rope-1
    coop.serena.x = tip.x;
    coop.serena.y = tip.y;
    coop.step(
      DT,
      emptyInput({ interactPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(coop.serena.state).toBe('climbRope');

    for (let i = 0; i < 240; i++) {
      coop.step(DT, emptyInput({ up: true }), FOREST_LEVEL, puzzleState, enemyState);
    }
    expect(coop.serena.y).toBeGreaterThan(rope1.targetLedgeY - 0.5);

    const latch = FOREST_LEVEL.latches.find((l) => l.id === 'latch-rope-1')!;
    coop.serena.state = 'idle';
    coop.serena.climbingRopeId = null;
    coop.serena.x = latch.x;
    coop.serena.y = latch.y;
    coop.step(
      DT,
      emptyInput({ interactPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(puzzleState.latchesActivated.has('latch-rope-1')).toBe(true);
    expect(ropeRt.permanentlyLatched).toBe(true);

    // Acoustic Bell in Zone 3 pauses linked thorns on Meow
    const bell = FOREST_LEVEL.acousticBells.find((b) => b.id === 'bell-z3-1')!;
    coop.serena.x = bell.x;
    coop.serena.y = bell.y - 1.2;
    const bellEv = coop.step(
      DT,
      emptyInput({ meowPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(bellEv.enemyEvents.bellRung.some((b) => b.bellId === 'bell-z3-1')).toBe(
      true,
    );
    for (const hzId of bell.linkedHazardIds) {
      expect(enemyState.thorns.get(hzId)!.phase).toBe('paused');
    }
  });

  it('Z4: Growl volley + Spirit Bash (bashTargetKind === "bomb") destroys cracked wall-z4-1', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    const wall = FOREST_LEVEL.destructibles.find((d) => d.id === 'wall-z4-1')!;
    const bomb = enemyState.bombs.find((b) => b.nestId === 'nest-z4-1')!;
    expect(bomb).toBeDefined();
    expect(
      getActiveSolidPlatforms(FOREST_LEVEL, puzzleState).some(
        (p) => p.id === 'wall-z4-1',
      ),
    ).toBe(true);

    // Beatriz Growls to send bomb toward wall
    coop.beatriz.x = bomb.x - 1.5;
    coop.beatriz.y = bomb.y;
    coop.beatriz.facing = 1;
    coop.activeCatId = 'beatriz';
    const growlEv = coop.step(
      DT,
      emptyInput({ growlPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(growlEv.enemyEvents.bombHit.some((h) => h.kind === 'growl')).toBe(
      true,
    );

    // Serena Spirit-Bashes the living bomb straight horizontally into wall-z4-1
    coop.serena.x = bomb.x + 0.5;
    coop.serena.y = bomb.y;
    coop.activeCatId = 'serena';

    const aimEv = coop.step(
      DT,
      emptyInput({ bashPressed: true, bashHeld: true, right: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(coop.serena.state).toBe('bashAim');
    expect(coop.serena.bashTargetKind).toBe('bomb');
    expect(aimEv.timeScale).toBeLessThan(0.2);

    const launchEv = coop.step(
      DT,
      emptyInput({ bashReleased: true, right: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(launchEv.bashLaunched?.kind).toBe('bomb');
    expect(bomb.bashed).toBe(true);
    expect(bomb.vx).toBeGreaterThan(12);

    // Simulate until bomb impacts & destroys wall-z4-1
    for (let i = 0; i < 180; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
      if (puzzleState.destroyedObstacles.has(wall.id)) break;
    }

    expect(puzzleState.destroyedObstacles.has('wall-z4-1')).toBe(true);
    expect(
      getActiveSolidPlatforms(FOREST_LEVEL, puzzleState).some(
        (p) => p.id === 'wall-z4-1',
      ),
    ).toBe(false);
  });

  it('Z5: Shield Beetle blocks frontal attack, Growl exposes it, and flanking attacks defeat it', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    const beetle = enemyState.enemies.get('beetle-z5-1')!;
    beetle.facing = -1; // facing left

    // Frontal attack from left is blocked (0 damage)
    coop.beatriz.x = beetle.x - 1.3;
    coop.beatriz.y = beetle.y;
    coop.beatriz.facing = 1;
    coop.beatriz.grounded = true;
    coop.activeCatId = 'beatriz';

    const blockedEv = coop.step(
      DT,
      emptyInput({ attackPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(
      blockedEv.enemyEvents.enemyBlocked.some(
        (b) => b.enemyId === 'beetle-z5-1',
      ),
    ).toBe(true);
    expect(beetle.hp).toBe(2);

    // Beatriz Growls from front -> opens exposed state!
    coop.beatriz.x = beetle.x - 2.0;
    coop.step(
      DT,
      emptyInput({ growlPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(beetle.state).toBe('exposed');
    expect(beetle.exposedTimer).toBeGreaterThan(2.5);

    // Serena flanks from behind (right side) and lands 2 attacks to defeat it
    coop.serena.x = beetle.x + 1.3;
    coop.serena.y = beetle.y;
    coop.serena.facing = -1;
    coop.serena.grounded = true;
    coop.activeCatId = 'serena';

    coop.step(
      DT,
      emptyInput({ attackPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(beetle.hp).toBe(1);

    // Wait out brief invuln + attack cooldown, then finish
    for (let i = 0; i < 65; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }
    coop.serena.x = beetle.x + 1.3;
    coop.serena.facing = -1;
    coop.step(
      DT,
      emptyInput({ attackPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(beetle.hp).toBe(0);
    expect(beetle.state).toBe('defeated');
  });

  it('Z7 Boss "Tecelã-Raiz" 3-Phase Co-op Fight opens gate-boss on defeat', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    const boss = enemyState.enemies.get('boss-tecela')!;
    const crateWest = enemyState.crates.get('crate-boss-west')!;
    const bellBoss = FOREST_LEVEL.acousticBells.find((b) => b.id === 'bell-boss')!;

    // gate-boss starts solid
    expect(
      getActiveSolidPlatforms(FOREST_LEVEL, puzzleState).some(
        (p) => p.id === 'gate-boss',
      ),
    ).toBe(true);

    // --- PHASE 1 (hp=3): Lure under West Crate + drop crate-boss-west ---
    boss.x = crateWest.def.landingZoneX;
    coop.beatriz.x = crateWest.x - 0.7;
    coop.beatriz.y = crateWest.y;
    coop.beatriz.facing = 1;
    coop.serena.x = 328.0;
    coop.serena.y = 3.5;
    coop.activeCatId = 'beatriz';

    coop.step(
      DT,
      emptyInput({ attackPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    for (let i = 0; i < 120; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
      if (boss.bossPhase === 2) break;
    }
    expect(boss.hp).toBe(2);
    expect(boss.bossPhase).toBe(2);

    // Wait out boss invuln
    for (let i = 0; i < 160; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }

    // --- PHASE 2 (hp=2): Bell pauses arena thorns + Spirit Bash Living Bomb into boss ---
    coop.serena.x = bellBoss.x;
    coop.serena.y = bellBoss.y - 1.5;
    coop.activeCatId = 'serena';
    coop.step(
      DT,
      emptyInput({ meowPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(enemyState.thorns.get('thorn-boss-1')!.phase).toBe('paused');
    expect(enemyState.thorns.get('thorn-boss-2')!.phase).toBe('paused');

    const bossBomb = enemyState.bombs.find((b) => b.nestId === 'nest-boss')!;
    expect(bossBomb).toBeDefined();
    boss.x = bossBomb.x + 3.2;
    coop.beatriz.x = bossBomb.x - 0.8;
    coop.beatriz.y = bossBomb.y;
    coop.activeCatId = 'beatriz';

    coop.step(
      DT,
      emptyInput({ bashPressed: true, bashHeld: true, right: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    coop.step(
      DT,
      emptyInput({ bashReleased: true, right: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    for (let i = 0; i < 120; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
      if (boss.bossPhase === 3) break;
    }
    expect(boss.hp).toBe(1);
    expect(boss.bossPhase).toBe(3);

    // Wait out boss invuln
    for (let i = 0; i < 160; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }

    // --- PHASE 3 (hp=1): Growl opens exposed -> final Attack defeats boss & opens gate-boss ---
    coop.beatriz.x = boss.x - 2.6;
    coop.beatriz.y = boss.y;
    coop.beatriz.facing = 1;
    coop.beatriz.grounded = true;
    coop.activeCatId = 'beatriz';
    coop.step(
      DT,
      emptyInput({ growlPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(boss.state).toBe('exposed');

    coop.serena.x = boss.x + 1.8;
    coop.serena.y = boss.y;
    coop.serena.facing = -1;
    coop.serena.grounded = true;
    coop.activeCatId = 'serena';
    const defeatEv = coop.step(
      DT,
      emptyInput({ attackPressed: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );

    expect(defeatEv.enemyEvents.bossDefeated).toBe(true);
    expect(boss.state).toBe('defeated');
    expect(enemyState.bossDefeated).toBe(true);
    expect(puzzleState.bossDefeated).toBe(true);
    expect(
      getActiveSolidPlatforms(FOREST_LEVEL, puzzleState).some(
        (p) => p.id === 'gate-boss',
      ),
    ).toBe(false);
  });
});

describe('4. Vitality (3 HP), Downed Bleedout, Safe Snap & Lick-Revive', () => {
  it('handles 3->0 HP downed transition, lastSafePos snap, auto-swap, lick-revive (2 HP, no boost), and bleedout respawn', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    coop.beatriz.x = 12.0;
    coop.beatriz.y = 0.45;
    coop.beatriz.grounded = true;
    coop.beatriz.lastSafePos = { x: 12.0, y: 0.45 };

    coop.serena.x = 10.2;
    coop.serena.y = 0.45;
    coop.serena.grounded = true;
    coop.serena.lastSafePos = { x: 10.2, y: 0.45 };
    coop.activeCatId = 'beatriz';

    expect(coop.beatriz.hp).toBe(3);

    // 2 non-lethal hits leave Beatriz at 1 HP
    coop.damageCat('beatriz', 2, FOREST_LEVEL, puzzleState, enemyState);
    expect(coop.beatriz.hp).toBe(1);
    expect(coop.beatriz.state).not.toBe('downed');

    // Lethal abyss fall triggers downed + deterministic snap to lastSafePos!
    coop.beatriz.invulnTimer = 0;
    coop.beatriz.x = 29.5;
    coop.beatriz.y = -6.0;
    const fallEv = coop.step(
      DT,
      emptyInput(),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(fallEv.puzzleEvents.abyssFallCats).toContain('beatriz');
    expect(coop.beatriz.hp).toBe(0);
    expect(coop.beatriz.state).toBe('downed');
    expect(coop.beatriz.x).toBe(12.0);
    expect(coop.beatriz.bleedoutTimer).toBeGreaterThan(8.5);

    // Auto-swap activates Serena after 0.35s
    for (let i = 0; i < 48; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }
    expect(coop.activeCatId).toBe('serena');

    // Move Serena beside Beatriz and press + hold E (must NOT activate Cat Boost!)
    coop.serena.x = 11.2;
    coop.serena.y = 0.45;
    coop.serena.grounded = true;
    const bleedBeforeLick = coop.beatriz.bleedoutTimer;

    coop.step(
      DT,
      emptyInput({ interactPressed: true, interactHeld: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(coop.serena.isBoostPad).toBe(false);
    expect(coop.serena.state).toBe('lickRevive');
    // Bleedout paused while actively licking
    expect(coop.beatriz.bleedoutTimer).toBeCloseTo(bleedBeforeLick, 4);

    // Hold E for 1.4s -> revives Beatriz with 2 HP!
    let revived = false;
    for (let i = 0; i < 170; i++) {
      const ev = coop.step(
        DT,
        emptyInput({ interactHeld: true }),
        FOREST_LEVEL,
        puzzleState,
        enemyState,
      );
      if (ev.catRevived) {
        revived = true;
        break;
      }
    }
    expect(revived).toBe(true);
    expect(coop.beatriz.state).toBe('idle');
    expect(coop.beatriz.hp).toBe(2);

    // If downed bleedout reaches 0, both respawn at checkpoint with 3/3 HP
    coop.beatriz.invulnTimer = 0;
    coop.damageCat('beatriz', 2, FOREST_LEVEL, puzzleState, enemyState);
    expect(coop.beatriz.state).toBe('downed');
    coop.beatriz.bleedoutTimer = 0.05;

    let respawned = false;
    for (let i = 0; i < 20; i++) {
      const ev = coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
      if (ev.checkpointRespawn) {
        respawned = true;
        break;
      }
    }
    expect(respawned).toBe(true);
    expect(coop.beatriz.hp).toBe(3);
    expect(coop.serena.hp).toBe(3);
    expect(coop.beatriz.state).not.toBe('downed');
    expect(puzzleState.deaths).toBeGreaterThanOrEqual(1);
  });
});

describe('5. Autonomous Idle Social Behavior (IdleBehavior)', () => {
  it('cycles groom -> playFight -> chase, never falls off ledges, and cancels in 0ms on input', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    // Place pair near the right cliff edge of z1-ground-start (edge is at X = 26.5)
    coop.beatriz.x = 24.4;
    coop.beatriz.y = 0.39;
    coop.beatriz.grounded = true;
    coop.serena.x = 25.5;
    coop.serena.y = 0.39;
    coop.serena.grounded = true;

    const observedStates = new Set<string>();
    for (let i = 0; i < 120 * 15; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
      if (coop.beatriz.idleSocialState !== 'none') {
        observedStates.add(coop.beatriz.idleSocialState);
      }
      // Floor-probe guarantee: neither sister ever walks past the X=26.5 cliff edge!
      expect(coop.beatriz.x).toBeLessThan(26.35);
      expect(coop.serena.x).toBeLessThan(26.35);
    }

    expect(observedStates.has('groom')).toBe(true);
    expect(observedStates.has('playFight')).toBe(true);
    expect(observedStates.has('chase')).toBe(true);

    // Instant 0ms cancellation on first input tick
    coop.step(
      DT,
      emptyInput({ right: true }),
      FOREST_LEVEL,
      puzzleState,
      enemyState,
    );
    expect(coop.beatriz.idleSocialState).toBe('none');
    expect(coop.serena.idleSocialState).toBe('none');
  });
});

describe('6. StoryDirector PT-BR (Prologue, Skip Guard, Invuln, Latches & Clip Durations)', () => {
  it('enforces skipGuardSec, grants post-cutscene invuln, honors requireLatchId & clipDurations, and keeps seenCutscenes across respawn', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);
    const story = createStoryState();

    // 1. Start prologue
    const startEv = startCutscene('prologue', story, coop.beatriz, coop.serena);
    expect(startEv.startedCutsceneId).toBe('prologue');
    expect(story.activeCutsceneId).toBe('prologue');
    expect(coop.beatriz.state).toBe('cutscene');

    // Effective card duration respects audio clip duration + 0.55s tail
    const card0 = getCutsceneById('prologue')!.cards[0];
    expect(
      getEffectiveCardDuration(card0, { prologue_1: 7.55 }),
    ).toBeCloseTo(8.1, 2);

    // 2. Skip attempt at 0.2s is ignored (skipGuardSec = 0.45s)
    stepStory(0.2, coop.beatriz, coop.serena, puzzleState, story, true);
    expect(story.activeCutsceneId).toBe('prologue');

    // 3. Skip attempt past 0.45s succeeds and grants >= 1.2s invulnTimer
    const skipEv = stepStory(
      0.3,
      coop.beatriz,
      coop.serena,
      puzzleState,
      story,
      true,
    );
    expect(skipEv.finishedCutsceneId).toBe('prologue');
    expect(skipEv.stopNarration).toBe(true);
    expect(story.activeCutsceneId).toBeNull();
    expect(coop.beatriz.state).toBe('idle');
    expect(coop.beatriz.invulnTimer).toBeGreaterThanOrEqual(1.2);
    expect(coop.serena.invulnTimer).toBeGreaterThanOrEqual(1.2);

    // 4. requireLatchId on scene1 (X=45, requires latch-z1)
    coop.beatriz.x = 45.5;
    coop.serena.x = 44.8;
    stepStory(DT, coop.beatriz, coop.serena, puzzleState, story, false);
    expect(story.activeCutsceneId).toBeNull();

    puzzleState.latchesActivated.add('latch-z1');
    const s1Ev = stepStory(DT, coop.beatriz, coop.serena, puzzleState, story, false);
    expect(s1Ev.startedCutsceneId).toBe('scene1');
    // Finish scene1
    stepStory(0.5, coop.beatriz, coop.serena, puzzleState, story, true);
    expect(story.seenCutscenes.has('scene1')).toBe(true);

    // 5. requireLatchId on scene3 (X=132, requires latch-rope-1)
    coop.beatriz.x = 132.5;
    coop.serena.x = 132.0;
    stepStory(DT, coop.beatriz, coop.serena, puzzleState, story, false);
    expect(story.activeCutsceneId).toBeNull();

    puzzleState.latchesActivated.add('latch-rope-1');
    const s3Ev = stepStory(DT, coop.beatriz, coop.serena, puzzleState, story, false);
    expect(s3Ev.startedCutsceneId).toBe('scene3');
    stepStory(0.5, coop.beatriz, coop.serena, puzzleState, story, true);

    // 6. Checkpoint respawn does NOT clear seenCutscenes (scene1/scene3 never replay)
    coop.respawnAtCheckpoint(FOREST_LEVEL, puzzleState, undefined, enemyState);
    coop.beatriz.x = 45.5;
    coop.serena.x = 45.0;
    stepStory(DT, coop.beatriz, coop.serena, puzzleState, story, false);
    expect(story.activeCutsceneId).toBeNull();
    expect(STORY_CUTSCENES.length).toBe(9); // prologue + scene1..scene8
  });
});

describe('7. Zone 8 Ancestral Sanctuary Victory', () => {
  it('requires bossDefeated and triggers victory when Beatriz and Serena unite on their twin altar runes', () => {
    const puzzleState = createPuzzleWorldState(FOREST_LEVEL);
    const enemyState = createEnemyWorldState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    coop.beatriz.x = FOREST_LEVEL.sanctuary.beatrizPadX;
    coop.beatriz.y = FOREST_LEVEL.sanctuary.padY;
    coop.beatriz.grounded = true;
    coop.serena.x = FOREST_LEVEL.sanctuary.serenaPadX;
    coop.serena.y = FOREST_LEVEL.sanctuary.padY;
    coop.serena.grounded = true;

    // Cannot win before defeating Tecelã-Raiz
    for (let i = 0; i < 120; i++) {
      coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
    }
    expect(puzzleState.victory).toBe(false);

    // Once boss is defeated, uniting at the Sanctuary triggers victory!
    enemyState.bossDefeated = true;
    puzzleState.bossDefeated = true;

    let victoryEvent = false;
    for (let i = 0; i < 320; i++) {
      const ev = coop.step(DT, emptyInput(), FOREST_LEVEL, puzzleState, enemyState);
      if (ev.puzzleEvents.victoryTriggered) {
        victoryEvent = true;
        break;
      }
    }
    expect(victoryEvent).toBe(true);
    expect(puzzleState.victory).toBe(true);
    expect(coop.beatriz.state).toBe('victory');
    expect(coop.serena.state).toBe('victory');
  });
});
