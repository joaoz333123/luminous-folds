import type {
  AABB,
  CatId,
  CatRuntime,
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
} from './Physics';
import { type PuzzleEvents, stepPuzzles } from './Puzzles';
import { findRopeGrabT, getRopeClimbPoint } from './RopePhysics';

export interface CoopEvents {
  swappedTo: CatId | null;
  jumped: { catId: CatId; combo: number; wall: boolean } | null;
  landed: { catId: CatId; impact: number } | null;
  ropeGrabbed: { catId: CatId; ropeId: string; mode: 'hold' | 'climb' } | null;
  ropeReleased: CatId | null;
  catBoosted: { jumper: CatId; x: number; y: number } | null;
  bashStarted: { catId: CatId; x: number; y: number } | null;
  bashLaunched: { catId: CatId; x: number; y: number; angle: number } | null;
  puzzleEvents: PuzzleEvents;
  interactionPrompt: string | null;
  activeHint: { title: string; keys: string } | null;
  timeScale: number;
}

const EMPTY_INPUT: InputState = {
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
};

function createCatRuntime(id: CatId, x: number, y: number): CatRuntime {
  const isEmber = id === 'ember';
  return {
    id,
    name: isEmber ? 'Ember' : 'Lumi',
    breedVariant: isEmber ? 'Red Tabby Scottish Fold' : 'Lilac Scottish Fold',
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
    bashTargetX: 0,
    bashTargetY: 0,
    bashAngle: Math.PI * 0.35,
    bashTimer: 0,
    following: false,
    invulnTimer: 0,
    auraColor: isEmber ? 0xffb347 : 0x9ec5ff,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hypot2(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export class CoopManager {
  public ember: CatRuntime;
  public lumi: CatRuntime;
  public activeCatId: CatId = 'ember';

  private prevUp = false;
  private readonly ropeRegrabCooldown: Record<CatId, number> = {
    ember: 0,
    lumi: 0,
  };

  constructor(level: LevelData) {
    this.ember = createCatRuntime('ember', level.spawnEmber.x, level.spawnEmber.y);
    this.lumi = createCatRuntime('lumi', level.spawnLumi.x, level.spawnLumi.y);
  }

  public getActiveCat(): CatRuntime {
    return this.activeCatId === 'ember' ? this.ember : this.lumi;
  }

  public getPartnerCat(): CatRuntime {
    return this.activeCatId === 'ember' ? this.lumi : this.ember;
  }

  public reset(level: LevelData): void {
    this.ember = createCatRuntime('ember', level.spawnEmber.x, level.spawnEmber.y);
    this.lumi = createCatRuntime('lumi', level.spawnLumi.x, level.spawnLumi.y);
    this.activeCatId = 'ember';
    this.prevUp = false;
    this.ropeRegrabCooldown.ember = 0;
    this.ropeRegrabCooldown.lumi = 0;
  }

  public teleportPair(x: number, y: number): void {
    for (const [cat, offsetX] of [
      [this.ember, -0.55],
      [this.lumi, 0.55],
    ] as const) {
      cat.x = x + offsetX;
      cat.y = y;
      cat.vx = 0;
      cat.vy = 0;
      cat.grounded = false;
      cat.onWall = 0;
      cat.holdingRopeId = null;
      cat.climbingRopeId = null;
      cat.ropeSwingVel = 0;
      cat.isBoostPad = false;
      cat.bashTargetId = null;
      cat.bashTimer = 0;
      cat.following = false;
      cat.state = 'idle';
      cat.scaleX = 1;
      cat.scaleY = 1;
    }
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
    cat.ropeSwingVel = 0;
    cat.isBoostPad = false;
    cat.bashTargetId = null;
    cat.bashTimer = 0;
    cat.following = false;
    cat.vx = 0;
    cat.vy = 0;
    cat.onWall = 0;
    cat.grounded = false;
    cat.scaleX = 1;
    cat.scaleY = 1;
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
    for (const pool of level.waterPools) {
      if (pool.harmful && aabbOverlap(box, pool)) return false;
    }
    return true;
  }

  public respawnAtCheckpoint(
    level: LevelData,
    state: PuzzleWorldState,
    catId?: CatId,
  ): void {
    const cp =
      level.checkpoints.find((c) => c.id === state.currentCheckpointId) ??
      level.checkpoints[0];
    const cpX = cp ? cp.x : (level.spawnEmber.x + level.spawnLumi.x) * 0.5;
    const cpY = cp ? cp.y : Math.max(level.spawnEmber.y, level.spawnLumi.y);

    if (catId === undefined) {
      this.detachCat(this.ember, state);
      this.detachCat(this.lumi, state);

      if (cp) {
        this.ember.x = cpX - 0.65;
        this.ember.y = cpY + 0.2;
        this.lumi.x = cpX + 0.65;
        this.lumi.y = cpY + 0.2;
      } else {
        this.ember.x = level.spawnEmber.x;
        this.ember.y = level.spawnEmber.y;
        this.lumi.x = level.spawnLumi.x;
        this.lumi.y = level.spawnLumi.y;
      }
      this.ember.invulnTimer = 1.25;
      this.lumi.invulnTimer = 1.25;
      return;
    }

    const victim = catId === 'ember' ? this.ember : this.lumi;
    const partner = catId === 'ember' ? this.lumi : this.ember;
    this.detachCat(victim, state);

    const solids = getActiveSolidPlatforms(level, state);
    const partnerDist = hypot2(victim.x, victim.y, partner.x, partner.y);
    const partnerSafe =
      partner.grounded &&
      partner.invulnTimer <= 0 &&
      partnerDist < 18 &&
      this.isSpotSafe(
        partner.x,
        partner.y,
        partner.w * 0.85,
        partner.h * 0.85,
        level,
        solids,
      );

    if (partnerSafe) {
      const candidates = [
        { x: partner.x - partner.facing * 0.65, y: partner.y + 0.18 },
        { x: partner.x + partner.facing * 0.65, y: partner.y + 0.18 },
        { x: partner.x, y: partner.y + 0.35 },
      ];
      let placed = false;
      for (const c of candidates) {
        if (
          this.isSpotSafe(c.x, c.y, victim.w * 0.9, victim.h * 0.9, level, solids)
        ) {
          victim.x = c.x;
          victim.y = c.y;
          placed = true;
          break;
        }
      }
      if (!placed) {
        victim.x = cpX;
        victim.y = cpY + 0.2;
      }
    } else {
      victim.x = cpX + (catId === 'ember' ? -0.45 : 0.45);
      victim.y = cpY + 0.2;
    }

    victim.invulnTimer = 1.35;
  }

  private syncStaleRopeRefs(state: PuzzleWorldState): void {
    for (const rope of state.ropes.values()) {
      if (rope.heldByCat === 'ember' && this.ember.holdingRopeId !== rope.def.id) {
        rope.heldByCat = null;
      }
      if (rope.heldByCat === 'lumi' && this.lumi.holdingRopeId !== rope.def.id) {
        rope.heldByCat = null;
      }
      if (rope.climbedByCat === 'ember' && this.ember.climbingRopeId !== rope.def.id) {
        rope.climbedByCat = null;
      }
      if (rope.climbedByCat === 'lumi' && this.lumi.climbingRopeId !== rope.def.id) {
        rope.climbedByCat = null;
      }
    }
  }

  private attachToClimbRope(cat: CatRuntime, rope: RopeRuntime, grabT: number): void {
    cat.climbingRopeId = rope.def.id;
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

  private findNearestBashTarget(
    active: CatRuntime,
    partner: CatRuntime,
    level: LevelData,
    state: PuzzleWorldState,
  ): { id: string; x: number; y: number; isPartner: boolean } | null {
    let best: { id: string; x: number; y: number; isPartner: boolean; dist: number } | null =
      null;

    for (const orb of level.bashOrbs) {
      if ((state.bashCooldowns.get(orb.id) ?? 0) > 0) continue;
      const dist = hypot2(active.x, active.y, orb.x, orb.y);
      if (dist <= 3.4 && (!best || dist < best.dist)) {
        best = { id: orb.id, x: orb.x, y: orb.y, isPartner: false, dist };
      }
    }

    const partnerCdKey = `partner:${partner.id}`;
    if ((state.bashCooldowns.get(partnerCdKey) ?? 0) <= 0) {
      const pDist = hypot2(active.x, active.y, partner.x, partner.y);
      if (pDist <= 2.6 && (!best || pDist < best.dist)) {
        best = {
          id: partnerCdKey,
          x: partner.x,
          y: partner.y,
          isPartner: true,
          dist: pDist,
        };
      }
    }

    return best ? { id: best.id, x: best.x, y: best.y, isPartner: best.isPartner } : null;
  }

  private buildFollowerInput(
    follower: CatRuntime,
    leader: CatRuntime,
    level: LevelData,
    solids: PlatformDef[],
    state: PuzzleWorldState,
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

      // Check for hazard directly ahead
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

      // Check if solid floor exists directly ahead (within drop of 2.6u)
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

      // Allow stepping/hopping across small safe gap only if leader is nearby and safe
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

      // Gentle hop up steps or ledges toward leader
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
  ): string | null {
    if (state.victory) return null;

    if (active.state === 'bashAim') {
      return '[WASD / Mouse] Mirar — Solte [Shift] para impulsionar!';
    }
    if (active.state === 'holdRope') {
      return 'Segurando a roldana! Pressione [Tab] para alternar ou [E] para soltar';
    }
    if (active.state === 'climbRope') {
      return '[W/S] Subir/Descer · [A/D] Balançar · [Espaço] Saltar';
    }
    if (active.state === 'crouchBoost') {
      return 'Pronta para impulsionar! [Tab] para alternar ou [E] para levantar';
    }

    // 1. Nearby unactivated Latch
    for (const latch of level.latches) {
      if (state.latchesActivated.has(latch.id)) continue;
      if (hypot2(active.x, active.y, latch.x, latch.y) <= 1.9) {
        return '[E] Ativar Trava Espiritual';
      }
    }

    // 2. Nearby rope hold handle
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

    // 3. Nearby climbable taut rope (or slack rope hint)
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

    // 4. Nearby Bash Orb
    for (const orb of level.bashOrbs) {
      if ((state.bashCooldowns.get(orb.id) ?? 0) > 0) continue;
      if (hypot2(active.x, active.y, orb.x, orb.y) <= 3.4) {
        return '[Shift] Spirit Bash no Orbe de Luz';
      }
    }

    // 5. Partner crouched for Cat Boost
    if (
      partner.isBoostPad &&
      hypot2(active.x, active.y, partner.x, partner.y) <= 2.6
    ) {
      return `Salte sobre as costas de ${partner.name} para Cat Boost!`;
    }

    // 6. Airborne partner Spirit Bash
    if (
      !active.grounded &&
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
  ): CoopEvents {
    this.syncStaleRopeRefs(puzzleState);

    this.ropeRegrabCooldown.ember = Math.max(0, this.ropeRegrabCooldown.ember - dt);
    this.ropeRegrabCooldown.lumi = Math.max(0, this.ropeRegrabCooldown.lumi - dt);

    const events: CoopEvents = {
      swappedTo: null,
      jumped: null,
      landed: null,
      ropeGrabbed: null,
      ropeReleased: null,
      catBoosted: null,
      bashStarted: null,
      bashLaunched: null,
      puzzleEvents: {
        fragmentsCollected: [],
        checkpointsActivated: [],
        latchesActivated: [],
        platesToggled: [],
        hazardsHit: [],
        victoryTriggered: false,
      },
      interactionPrompt: null,
      activeHint: null,
      timeScale: 1,
    };

    const latchesActivatedThisStep: LatchDef[] = [];

    // Manual checkpoint respawn [R]
    if (input.resetPressed && !puzzleState.victory) {
      this.respawnAtCheckpoint(level, puzzleState);
    }

    // Tag-team Swap [Tab / Q] — strictly preserves inactive cat's exact state!
    if (input.swapPressed && !puzzleState.victory) {
      const current = this.getActiveCat();
      if (current.state === 'bashAim') {
        current.state = current.grounded ? 'idle' : 'fall';
        current.bashTargetId = null;
        current.bashTimer = 0;
      }
      this.activeCatId = this.activeCatId === 'ember' ? 'lumi' : 'ember';
      const nextActive = this.getActiveCat();
      nextActive.following = false;
      events.swappedTo = this.activeCatId;
    }

    const active = this.getActiveCat();
    const partner = this.getPartnerCat();

    // Call Partner Follow-Me [F] (safe: only if partner isn't holding rope or boost-crouching)
    if (input.callPressed && !puzzleState.victory) {
      if (
        partner.holdingRopeId === null &&
        partner.climbingRopeId === null &&
        !partner.isBoostPad
      ) {
        partner.following = !partner.following;
      }
    }

    // --- Spirit Bash (Initiate / Aim / Launch) ---
    if (
      !puzzleState.victory &&
      active.state !== 'holdRope' &&
      active.state !== 'climbRope' &&
      active.state !== 'bashAim' &&
      input.bashPressed
    ) {
      const target = this.findNearestBashTarget(
        active,
        partner,
        level,
        puzzleState,
      );
      if (target) {
        active.state = 'bashAim';
        active.bashTargetId = target.id;
        active.bashTargetX = target.x;
        active.bashTargetY = target.y;
        active.bashTimer = 0;
        active.isBoostPad = false;
        active.vx = 0;
        active.vy = 0;

        // Default aim points up-forward or away from target toward movement input
        const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const dy = (input.up ? 1 : 0) - (input.down ? 1 : 0);
        if (dx !== 0 || dy !== 0) {
          active.bashAngle = Math.atan2(dy, dx);
        } else {
          active.bashAngle =
            active.facing === 1 ? Math.PI * 0.34 : Math.PI * 0.66;
        }

        events.bashStarted = {
          catId: active.id,
          x: target.x,
          y: target.y,
        };
      }
    }

    if (active.state === 'bashAim') {
      events.timeScale = 0.08;
      // Track real-time aim duration cleanly whether caller pre-scaled dt or not
      const realDt = dt < 0.003 ? dt / 0.08 : dt;
      active.bashTimer += realDt;
      active.animTime += realDt;

      // Update 360-degree aim from directional keys or pointer NDC
      const aimX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const aimY = (input.up ? 1 : 0) - (input.down ? 1 : 0);
      if (aimX !== 0 || aimY !== 0) {
        active.bashAngle = Math.atan2(aimY, aimX);
      } else if (
        input.pointerActive &&
        (Math.abs(input.pointerNdcX) > 0.04 || Math.abs(input.pointerNdcY) > 0.04)
      ) {
        active.bashAngle = Math.atan2(input.pointerNdcY, input.pointerNdcX);
      }

      if (Math.cos(active.bashAngle) > 0.1) active.facing = 1;
      else if (Math.cos(active.bashAngle) < -0.1) active.facing = -1;

      if (input.bashReleased || !input.bashHeld || active.bashTimer >= 1.5) {
        const launchAngle = active.bashAngle;
        active.vx = Math.cos(launchAngle) * PHYSICS.bashLaunchSpeed;
        active.vy = Math.sin(launchAngle) * PHYSICS.bashLaunchSpeed;
        active.grounded = false;
        active.coyoteTimer = 0;
        active.jumpBufferTimer = 0;
        active.state = 'bashLaunch';
        active.scaleX = 0.7;
        active.scaleY = 1.38;

        if (active.bashTargetId) {
          puzzleState.bashCooldowns.set(active.bashTargetId, 0.65);
          if (active.bashTargetId.startsWith('partner:')) {
            partner.scaleX = 1.28;
            partner.scaleY = 0.74;
          }
        }

        events.bashLaunched = {
          catId: active.id,
          x: active.bashTargetX,
          y: active.bashTargetY,
          angle: launchAngle,
        };
        active.bashTargetId = null;
        active.bashTimer = 0;
        events.timeScale = 1;
      }
    }

    // --- Contextual Interact [E] ---
    if (
      !puzzleState.victory &&
      active.state !== 'bashAim' &&
      input.interactPressed
    ) {
      if (active.state === 'holdRope' && active.holdingRopeId) {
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
      } else {
        let handled = false;

        // (a) Activate nearby Spirit Latch (within 1.9u)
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

        // (b) Grab nearby Rope hold handle (within 1.8u)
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
              active.isBoostPad = false;
              active.following = false;
              active.x = rope.def.holdPadX;
              active.y = rope.def.holdPadY;
              active.vx = 0;
              active.vy = 0;
              active.grounded = true;
              active.facing = rope.def.climbWheelX >= rope.def.holdPadX ? 1 : -1;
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

        // (c) Grab nearby climbable taut rope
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

        // (d) Toggle Crouch Boost pad on ground
        if (!handled && active.grounded) {
          if (active.isBoostPad) {
            active.isBoostPad = false;
            active.state = 'idle';
            active.scaleX = 0.9;
            active.scaleY = 1.12;
          } else {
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

    // --- Auto-grab taut climbing rope when pressing Up/W near it ---
    if (
      !puzzleState.victory &&
      active.state !== 'holdRope' &&
      active.state !== 'climbRope' &&
      active.state !== 'bashAim' &&
      this.ropeRegrabCooldown[active.id] <= 0 &&
      input.up
    ) {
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
          break;
        }
      }
    }

    const worldDt = events.timeScale < 1 ? dt * events.timeScale : dt;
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

        const ropeLen = Math.max(1.5, rope.def.climbWheelY - rope.def.tautBottomY);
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

        // Space leaps off (distinguished cleanly from tapping W to climb),
        // OR reaching the top (t <= 0.1) with directional input hops cleanly onto targetLedgeY!
        const spaceLeap = input.jumpPressed && (!input.up || this.prevUp);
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
            const ledgeLift = Math.max(0.8, rope.def.targetLedgeY - active.y + 1.15);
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
    } else {
      const prevActiveY = active.y;
      const phys = stepCatPhysics(
        active,
        puzzleState.victory ? EMPTY_INPUT : input,
        !puzzleState.victory,
        solids,
        puzzleState.seesaws,
        level.worldBounds,
        worldDt,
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
      if (!puzzleState.victory && partner.isBoostPad) {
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
    } else if (
      partner.following &&
      !partner.isBoostPad &&
      !puzzleState.victory
    ) {
      const aiInput = this.buildFollowerInput(
        partner,
        active,
        level,
        solids,
        puzzleState,
      );
      stepCatPhysics(
        partner,
        aiInput,
        true,
        solids,
        puzzleState.seesaws,
        level.worldBounds,
        worldDt,
      );
      // Keep follower trot gentle and controllable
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
      );
    }

    // --- Step Puzzles (Plates, Seesaws, Verlet Ropes, Fragments, Checkpoints, Hazards, Sanctuary) ---
    const puzzleEvents = stepPuzzles(
      level,
      puzzleState,
      this.ember,
      this.lumi,
      worldDt,
    );
    if (latchesActivatedThisStep.length > 0) {
      puzzleEvents.latchesActivated.push(...latchesActivatedThisStep);
    }
    events.puzzleEvents = puzzleEvents;

    // Celebrate in Sanctuary on victory!
    if (puzzleState.victory) {
      this.ember.state = 'victory';
      this.lumi.state = 'victory';
      this.ember.isBoostPad = false;
      this.lumi.isBoostPad = false;
      this.ember.following = false;
      this.lumi.following = false;
    }

    events.interactionPrompt = this.computeInteractionPrompt(
      active,
      partner,
      level,
      puzzleState,
    );
    events.activeHint = this.computeActiveHint(active, level);

    this.prevUp = input.up;
    return events;
  }
}
