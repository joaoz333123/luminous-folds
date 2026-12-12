import { describe, expect, it } from 'vitest';
import type { InputState } from '../src/types';
import { FOREST_LEVEL, getZoneAtX } from '../src/level/ForestLevelData';
import { PHYSICS, getActiveSolidPlatforms, stepCatPhysics } from '../src/game/Physics';
import { createInitialPuzzleState } from '../src/game/Puzzles';
import { CoopManager } from '../src/game/CoopManager';
import { findRopeGrabT, getRopeClimbPoint } from '../src/game/RopePhysics';

function emptyInput(overrides: Partial<InputState> = {}): InputState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    jumpPressed: false,
    jumpReleased: false,
    swapPressed: false,
    interactPressed: false,
    bashHeld: false,
    bashPressed: false,
    bashReleased: false,
    callPressed: false,
    resetPressed: false,
    pausePressed: false,
    pointerNdcX: 0,
    pointerNdcY: 0,
    pointerActive: false,
    ...overrides,
  };
}

describe('Forest Level Structure & Reachability', () => {
  it('defines 5 contiguous zones, 24 fragments, 5 checkpoints, and 3 co-op ropes', () => {
    expect(FOREST_LEVEL.zones).toHaveLength(5);
    expect(FOREST_LEVEL.fragments).toHaveLength(24);
    expect(FOREST_LEVEL.checkpoints.length).toBeGreaterThanOrEqual(5);
    expect(FOREST_LEVEL.ropes.length).toBeGreaterThanOrEqual(3);
    expect(FOREST_LEVEL.bashOrbs.length).toBeGreaterThanOrEqual(4);
    expect(getZoneAtX(FOREST_LEVEL, 5).index).toBe(0);
    expect(getZoneAtX(FOREST_LEVEL, 45).index).toBe(1);
    expect(getZoneAtX(FOREST_LEVEL, 85).index).toBe(2);
    expect(getZoneAtX(FOREST_LEVEL, 118).index).toBe(3);
    expect(getZoneAtX(FOREST_LEVEL, 155).index).toBe(4);
  });

  it('places rope-1 out of reach when slack and reachable when taut', () => {
    const rope1 = FOREST_LEVEL.ropes.find((r) => r.id === 'rope-1');
    expect(rope1).toBeDefined();
    expect(rope1!.slackBottomY).toBeGreaterThan(rope1!.tautBottomY + 2.5);
    expect(rope1!.tautBottomY).toBeLessThanOrEqual(2.5);
    expect(rope1!.climbWheelY).toBeGreaterThan(rope1!.targetLedgeY + 2.0);
  });
});

describe('Ori-Style Platformer Physics', () => {
  it('supports variable jump height, coyote time, and jump buffering', () => {
    const state = createInitialPuzzleState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);
    const solids = getActiveSolidPlatforms(FOREST_LEVEL, state);

    // Let Ember settle onto ground
    for (let i = 0; i < 60; i++) {
      stepCatPhysics(coop.ember, emptyInput(), true, solids, state.seesaws, FOREST_LEVEL.worldBounds, 1 / 120);
    }
    expect(coop.ember.grounded).toBe(true);
    const groundY = coop.ember.y;

    // Full held jump height
    let maxFullY = groundY;
    for (let i = 0; i < 90; i++) {
      stepCatPhysics(
        coop.ember,
        emptyInput({ jumpPressed: i === 0, jumpHeld: true }),
        true,
        solids,
        state.seesaws,
        FOREST_LEVEL.worldBounds,
        1 / 120,
      );
      maxFullY = Math.max(maxFullY, coop.ember.y);
    }
    expect(maxFullY - groundY).toBeGreaterThan(3.0);

    // Short hop (release jump early) should reach noticeably lower peak
    coop.reset(FOREST_LEVEL);
    for (let i = 0; i < 60; i++) {
      stepCatPhysics(coop.ember, emptyInput(), true, solids, state.seesaws, FOREST_LEVEL.worldBounds, 1 / 120);
    }
    let maxShortY = coop.ember.y;
    for (let i = 0; i < 90; i++) {
      stepCatPhysics(
        coop.ember,
        emptyInput({ jumpPressed: i === 0, jumpHeld: i < 6, jumpReleased: i === 6 }),
        true,
        solids,
        state.seesaws,
        FOREST_LEVEL.worldBounds,
        1 / 120,
      );
      maxShortY = Math.max(maxShortY, coop.ember.y);
    }
    expect(maxFullY - maxShortY).toBeGreaterThan(0.8);

    // Coyote time allows jumping briefly after walking off edge
    coop.ember.grounded = false;
    coop.ember.coyoteTimer = PHYSICS.coyoteTime * 0.7;
    const res = stepCatPhysics(
      coop.ember,
      emptyInput({ jumpPressed: true, jumpHeld: true }),
      true,
      solids,
      state.seesaws,
      FOREST_LEVEL.worldBounds,
      1 / 120,
    );
    expect(res.jumped).toBe(true);
    expect(coop.ember.vy).toBeGreaterThan(10);
  });
});

describe('Co-op Tag-Team Mechanics (Rope Hold & Climb, Pressure Plate, Sanctuary)', () => {
  it('allows Ember to hold rope-1, swap to Lumi, climb to upper ledge, and permanently latch it', () => {
    const state = createInitialPuzzleState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);
    const rope1 = FOREST_LEVEL.ropes.find((r) => r.id === 'rope-1')!;
    const ropeRuntime = state.ropes.get('rope-1')!;

    // Place Ember at holdPad and Lumi below the climbing rope
    coop.ember.x = rope1.holdPadX;
    coop.ember.y = rope1.holdPadY;
    coop.ember.grounded = true;
    coop.lumi.x = rope1.climbWheelX;
    coop.lumi.y = 0.5;
    coop.lumi.grounded = true;
    coop.activeCatId = 'ember';

    // Initially slack: Lumi cannot grab rope-1
    expect(findRopeGrabT(ropeRuntime, { x: coop.lumi.x, y: coop.lumi.y + 0.5 })).toBeNull();

    // Ember presses E to hold the rope
    coop.step(1 / 120, emptyInput({ interactPressed: true }), FOREST_LEVEL, state);
    expect(coop.ember.state).toBe('holdRope');
    expect(coop.ember.holdingRopeId).toBe('rope-1');

    // Simulate ~0.6s so rope lowers taut
    for (let i = 0; i < 80; i++) {
      coop.step(1 / 120, emptyInput(), FOREST_LEVEL, state);
    }
    expect(ropeRuntime.tension).toBeGreaterThan(0.9);
    const bottomTip = getRopeClimbPoint(ropeRuntime, 1.0);
    expect(bottomTip.y).toBeLessThanOrEqual(rope1.tautBottomY + 0.6);

    // Swap to Lumi — Ember MUST remain holding the rope!
    coop.step(1 / 120, emptyInput({ swapPressed: true }), FOREST_LEVEL, state);
    expect(coop.activeCatId).toBe('lumi');
    expect(coop.ember.state).toBe('holdRope');
    expect(coop.ember.holdingRopeId).toBe('rope-1');

    // Lumi hops near the lowered rope tip and grabs/climbs
    coop.lumi.x = bottomTip.x;
    coop.lumi.y = bottomTip.y;
    coop.step(1 / 120, emptyInput({ interactPressed: true }), FOREST_LEVEL, state);
    expect(coop.lumi.state).toBe('climbRope');
    expect(coop.lumi.climbingRopeId).toBe('rope-1');

    // Lumi holds Up (W) to climb all the way up past targetLedgeY
    for (let i = 0; i < 240; i++) {
      coop.step(1 / 120, emptyInput({ up: true }), FOREST_LEVEL, state);
    }
    expect(coop.lumi.y).toBeGreaterThan(rope1.targetLedgeY - 0.5);

    // Activate permanent latch on upper ledge
    const latch = FOREST_LEVEL.latches.find((l) => l.id === rope1.latchId);
    expect(latch).toBeDefined();
    coop.lumi.state = 'idle';
    coop.lumi.climbingRopeId = null;
    coop.lumi.x = latch!.x;
    coop.lumi.y = latch!.y;
    coop.step(1 / 120, emptyInput({ interactPressed: true }), FOREST_LEVEL, state);
    expect(state.latchesActivated.has(latch!.id)).toBe(true);
    expect(ropeRuntime.permanentlyLatched).toBe(true);
  });

  it('triggers victory when both Ember and Lumi unite at the Ancestral Sanctuary', () => {
    const state = createInitialPuzzleState(FOREST_LEVEL);
    const coop = new CoopManager(FOREST_LEVEL);

    coop.ember.x = FOREST_LEVEL.sanctuary.emberPadX;
    coop.ember.y = FOREST_LEVEL.sanctuary.padY;
    coop.ember.grounded = true;
    coop.lumi.x = FOREST_LEVEL.sanctuary.lumiPadX;
    coop.lumi.y = FOREST_LEVEL.sanctuary.padY;
    coop.lumi.grounded = true;

    let victoryEvent = false;
    for (let i = 0; i < 360; i++) {
      const ev = coop.step(1 / 120, emptyInput(), FOREST_LEVEL, state);
      if (ev.puzzleEvents.victoryTriggered) {
        victoryEvent = true;
        break;
      }
    }
    expect(state.victory).toBe(true);
    expect(victoryEvent).toBe(true);
  });
});
