import type {
  AABB,
  BombRuntime,
  CatId,
  CatRuntime,
  CrateRuntime,
  EnemyKind,
  EnemyRuntime,
  EnemyWorldState,
  LevelData,
  PlatformDef,
  PuzzleWorldState,
} from '../types';
import { PHYSICS, aabbOverlap } from './Physics';

export interface CatActionsThisStep {
  meows: { catId: CatId; x: number; y: number; radius: number }[];
  growls: {
    catId: CatId;
    x: number;
    y: number;
    facing: 1 | -1;
    radius: number;
  }[];
  attacks: {
    catId: CatId;
    x: number;
    y: number;
    facing: 1 | -1;
    rangeX: number;
    rangeY: number;
  }[];
  crateDropRequests: { catId: CatId; crateId: string }[];
}

export interface EnemyEvents {
  enemyDamaged: {
    enemyId: string;
    kind: EnemyKind;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    source: 'crate' | 'bomb' | 'attack';
  }[];
  enemyDefeated: { enemyId: string; kind: EnemyKind; x: number; y: number }[];
  enemyBlocked: { enemyId: string; x: number; y: number }[];
  crateDropped: { crateId: string; x: number; y: number }[];
  crateSmashed: { crateId: string; x: number; y: number; hitEnemy: boolean }[];
  bombHit: {
    bombId: string;
    catId: CatId;
    kind: 'growl' | 'attack' | 'bash';
    x: number;
    y: number;
  }[];
  bombExploded: { bombId: string; x: number; y: number }[];
  obstacleDestroyed: {
    obstacleId: string;
    kind: 'crackedWall' | 'armoredWeb';
    x: number;
    y: number;
  }[];
  bellRung: {
    bellId: string;
    x: number;
    y: number;
    linkedHazardIds: string[];
  }[];
  catDamaged: {
    catId: CatId;
    amount: number;
    source: 'enemy' | 'bomb' | 'thorn';
    knockbackX: number;
    x: number;
    y: number;
  }[];
  bossPhaseChanged: { phase: 1 | 2 | 3; x: number; y: number } | null;
  bossDefeated: boolean;
}

export function createEmptyCatActions(): CatActionsThisStep {
  return {
    meows: [],
    growls: [],
    attacks: [],
    crateDropRequests: [],
  };
}

export function createEmptyEnemyEvents(): EnemyEvents {
  return {
    enemyDamaged: [],
    enemyDefeated: [],
    enemyBlocked: [],
    crateDropped: [],
    crateSmashed: [],
    bombHit: [],
    bombExploded: [],
    obstacleDestroyed: [],
    bellRung: [],
    catDamaged: [],
    bossPhaseChanged: null,
    bossDefeated: false,
  };
}

let bombSeqCounter = 1;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pointToAabbDist(px: number, py: number, box: AABB): number {
  const halfW = box.w * 0.5;
  const halfH = box.h * 0.5;
  const dx = Math.max(0, Math.abs(px - box.x) - halfW);
  const dy = Math.max(0, Math.abs(py - box.y) - halfH);
  return Math.hypot(dx, dy);
}

function getEnemyDimensions(kind: EnemyKind): { w: number; h: number } {
  if (kind === 'boss') return { w: 3.4, h: 2.5 };
  if (kind === 'shieldBeetle') return { w: 1.65, h: 1.2 };
  return { w: 1.5, h: 1.05 };
}

function spawnBombForNest(
  nest: LevelData['bombNests'][number],
): BombRuntime {
  const id = `${nest.id}-bomb-${bombSeqCounter++}`;
  return {
    id,
    nestId: nest.id,
    x: nest.x,
    y: nest.y + 0.45,
    vx: 0,
    vy: 0,
    radius: 0.48,
    fuseTimer: nest.fuseSec,
    maxFuse: nest.fuseSec,
    active: true,
    explodedTimer: 0,
    lastTouchedBy: null,
    bashed: false,
  };
}

export function createEnemyWorldState(level: LevelData): EnemyWorldState {
  const enemies = new Map<string, EnemyRuntime>();
  for (const def of level.enemies) {
    const { w, h } = getEnemyDimensions(def.kind);
    enemies.set(def.id, {
      def,
      x: def.x,
      y: def.y,
      vx: 0,
      vy: 0,
      w,
      h,
      facing: def.facing ?? -1,
      hp: def.maxHp,
      maxHp: def.maxHp,
      state: 'patrol',
      stateTimer: def.kind === 'boss' ? 2.4 : 0,
      lureTargetX: null,
      exposedTimer: 0,
      stunTimer: 0,
      bossPhase: 1,
      invulnTimer: 0,
      animTime: 0,
      defeatAnim: 0,
    });
  }

  const crates = new Map<string, CrateRuntime>();
  for (const def of level.dropCrates) {
    crates.set(def.id, {
      def,
      x: def.spawnX,
      y: def.spawnY,
      vx: 0,
      vy: 0,
      state: 'hanging',
      respawnTimer: 0,
      restingOnPlateId: null,
    });
  }

  const bombs: BombRuntime[] = [];
  const nestRespawnTimers = new Map<string, number>();
  for (const nest of level.bombNests) {
    bombs.push(spawnBombForNest(nest));
    nestRespawnTimers.set(nest.id, 0);
  }

  const bells = new Map<string, EnemyWorldState['bells'] extends Map<string, infer V> ? V : never>();
  for (const def of level.acousticBells) {
    bells.set(def.id, {
      def,
      activeTimer: 0,
      ringAnim: 0,
    });
  }

  const thorns = new Map<string, EnemyWorldState['thorns'] extends Map<string, infer V> ? V : never>();
  for (const def of level.retractableThorns) {
    thorns.set(def.id, {
      def,
      cycleTime: def.phaseOffsetSec,
      phase: 'retracted',
      extension: 0,
      pausedTimer: 0,
    });
  }

  return {
    enemies,
    crates,
    bombs,
    nestRespawnTimers,
    bells,
    thorns,
    bossDefeated: false,
  };
}

/**
 * Cleanly resets alive enemies (including Boss back to Phase 1 if not defeated),
 * unseated crates, and living bombs when the pair respawns at a checkpoint.
 */
export function resetZoneEnemiesOnRespawn(
  level: LevelData,
  puzzleState: PuzzleWorldState,
  enemyState: EnemyWorldState,
): void {
  for (const enemy of enemyState.enemies.values()) {
    if (enemy.state === 'defeated') continue;
    enemy.x = enemy.def.x;
    enemy.y = enemy.def.y;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.facing = enemy.def.facing ?? -1;
    enemy.hp = enemy.def.maxHp;
    enemy.state = 'patrol';
    enemy.stateTimer = enemy.def.kind === 'boss' ? 2.4 : 0;
    enemy.lureTargetX = null;
    enemy.exposedTimer = 0;
    enemy.stunTimer = 0;
    enemy.bossPhase = 1;
    enemy.invulnTimer = 0;
  }

  for (const crate of enemyState.crates.values()) {
    if (crate.state === 'grounded' && crate.restingOnPlateId !== null) {
      continue;
    }
    crate.x = crate.def.spawnX;
    crate.y = crate.def.spawnY;
    crate.vx = 0;
    crate.vy = 0;
    crate.state = 'hanging';
    crate.respawnTimer = 0;
    crate.restingOnPlateId = null;
  }

  enemyState.bombs.length = 0;
  for (const nest of level.bombNests) {
    enemyState.bombs.push(spawnBombForNest(nest));
    enemyState.nestRespawnTimers.set(nest.id, 0);
  }

  for (const bell of enemyState.bells.values()) {
    bell.activeTimer = 0;
    bell.ringAnim = 0;
  }

  for (const thorn of enemyState.thorns.values()) {
    thorn.pausedTimer = 0;
    thorn.cycleTime = thorn.def.phaseOffsetSec;
    thorn.phase = 'retracted';
    thorn.extension = 0;
  }

  enemyState.bossDefeated = puzzleState.bossDefeated;
}

function applyBossDamage(
  boss: EnemyRuntime,
  source: 'crate' | 'bomb' | 'attack',
  puzzleState: PuzzleWorldState,
  enemyState: EnemyWorldState,
  events: EnemyEvents,
): void {
  boss.hp = Math.max(0, boss.hp - 1);
  boss.invulnTimer = 1.25;
  boss.lureTargetX = null;
  boss.exposedTimer = 0;
  boss.stunTimer = 0;

  events.enemyDamaged.push({
    enemyId: boss.def.id,
    kind: 'boss',
    x: boss.x,
    y: boss.y,
    hp: boss.hp,
    maxHp: boss.maxHp,
    source,
  });

  if (boss.hp <= 0) {
    boss.state = 'defeated';
    boss.defeatAnim = 1.0;
    boss.vx = 0;
    enemyState.bossDefeated = true;
    puzzleState.bossDefeated = true;
    events.bossDefeated = true;
    events.enemyDefeated.push({
      enemyId: boss.def.id,
      kind: 'boss',
      x: boss.x,
      y: boss.y,
    });
  } else {
    const nextPhase: 1 | 2 | 3 = boss.hp === 2 ? 2 : 3;
    boss.bossPhase = nextPhase;
    boss.state = 'patrol';
    boss.stateTimer = nextPhase === 3 ? 2.1 : 1.5;
    events.bossPhaseChanged = {
      phase: nextPhase,
      x: boss.x,
      y: boss.y,
    };
  }
}

function defeatStandardEnemy(
  enemy: EnemyRuntime,
  source: 'crate' | 'bomb' | 'attack',
  events: EnemyEvents,
): void {
  enemy.hp = 0;
  enemy.state = 'defeated';
  enemy.defeatAnim = 1.0;
  enemy.vx = 0;
  enemy.lureTargetX = null;
  events.enemyDamaged.push({
    enemyId: enemy.def.id,
    kind: enemy.def.kind,
    x: enemy.x,
    y: enemy.y,
    hp: 0,
    maxHp: enemy.maxHp,
    source,
  });
  events.enemyDefeated.push({
    enemyId: enemy.def.id,
    kind: enemy.def.kind,
    x: enemy.x,
    y: enemy.y,
  });
}

function triggerCrateDrop(
  crate: CrateRuntime,
  events: EnemyEvents,
): boolean {
  if (crate.state !== 'hanging') return false;
  crate.state = 'falling';
  crate.vx = 0;
  crate.vy = -1.5;
  crate.restingOnPlateId = null;
  events.crateDropped.push({
    crateId: crate.def.id,
    x: crate.x,
    y: crate.y,
  });
  return true;
}

function detonateBomb(
  bomb: BombRuntime,
  beatriz: CatRuntime,
  serena: CatRuntime,
  level: LevelData,
  puzzleState: PuzzleWorldState,
  enemyState: EnemyWorldState,
  events: EnemyEvents,
): void {
  if (!bomb.active) return;

  bomb.active = false;
  bomb.explodedTimer = 0.45;
  bomb.vx = 0;
  bomb.vy = 0;

  const nest = level.bombNests.find((n) => n.id === bomb.nestId);
  if (nest) {
    enemyState.nestRespawnTimers.set(nest.id, nest.respawnSec);
  }

  events.bombExploded.push({
    bombId: bomb.id,
    x: bomb.x,
    y: bomb.y,
  });

  const blastRadius = 2.85;

  // 1. Destroy cracked walls & armored webs within blast radius
  for (const obstacle of level.destructibles) {
    if (puzzleState.destroyedObstacles.has(obstacle.id)) continue;
    if (pointToAabbDist(bomb.x, bomb.y, obstacle) <= blastRadius) {
      puzzleState.destroyedObstacles.add(obstacle.id);
      events.obstacleDestroyed.push({
        obstacleId: obstacle.id,
        kind: obstacle.kind,
        x: obstacle.x,
        y: obstacle.y,
      });
    }
  }

  // 2. Damage / defeat enemies within blast radius
  for (const enemy of enemyState.enemies.values()) {
    if (enemy.state === 'defeated' || enemy.invulnTimer > 0) continue;
    const dist = pointToAabbDist(bomb.x, bomb.y, {
      x: enemy.x,
      y: enemy.y,
      w: enemy.w,
      h: enemy.h,
    });
    if (dist > blastRadius) continue;

    if (enemy.def.kind === 'boss') {
      if (enemy.bossPhase === 2 || enemy.bossPhase === 3) {
        applyBossDamage(enemy, 'bomb', puzzleState, enemyState, events);
      } else {
        events.enemyBlocked.push({
          enemyId: enemy.def.id,
          x: enemy.x,
          y: enemy.y,
        });
      }
    } else {
      defeatStandardEnemy(enemy, 'bomb', events);
    }
  }

  // 3. Friendly-fire hazard if a cat stands right on top of the blast (<= 1.6u)
  for (const cat of [beatriz, serena]) {
    if (
      cat.invulnTimer > 0 ||
      cat.state === 'downed' ||
      cat.state === 'cutscene'
    ) {
      continue;
    }
    const dist = pointToAabbDist(bomb.x, bomb.y, {
      x: cat.x,
      y: cat.y,
      w: cat.w * 0.8,
      h: cat.h * 0.8,
    });
    if (dist <= 1.6) {
      const dir = cat.x >= bomb.x ? 1 : -1;
      events.catDamaged.push({
        catId: cat.id,
        amount: 1,
        source: 'bomb',
        knockbackX: dir * 7.0,
        x: cat.x,
        y: cat.y,
      });
    }
  }
}

export function stepEnemySystem(
  dt: number,
  beatriz: CatRuntime,
  serena: CatRuntime,
  level: LevelData,
  puzzleState: PuzzleWorldState,
  enemyState: EnemyWorldState,
  actions: CatActionsThisStep,
  solids: PlatformDef[],
  cutsceneActive = false,
): EnemyEvents {
  const events = createEmptyEnemyEvents();
  if (dt <= 0) return events;

  // During cutscenes, freeze combat/hazards cleanly while keeping gentle animation ticks
  if (cutsceneActive) {
    for (const enemy of enemyState.enemies.values()) {
      enemy.animTime += dt * 0.35;
    }
    for (const bell of enemyState.bells.values()) {
      bell.ringAnim = Math.max(0, bell.ringAnim - dt * 1.4);
    }
    return events;
  }

  const liveCats = [beatriz, serena].filter(
    (c) => c.state !== 'downed' && c.state !== 'cutscene',
  );

  // ---------------------------------------------------------------------------
  // A. Process Cat Meows (Acoustic Bells + Spider / Boss Phase 1 Lure)
  // ---------------------------------------------------------------------------
  for (const meow of actions.meows) {
    // 1. Acoustic Bells
    for (const bell of enemyState.bells.values()) {
      const dist = Math.hypot(meow.x - bell.def.x, meow.y - bell.def.y);
      const triggerRange = Math.max(meow.radius, bell.def.radius + 4.5);
      if (dist <= triggerRange) {
        bell.activeTimer = bell.def.pauseDurationSec;
        bell.ringAnim = 1.0;

        for (const hzId of bell.def.linkedHazardIds) {
          const thorn = enemyState.thorns.get(hzId);
          if (thorn) {
            thorn.pausedTimer = Math.max(
              thorn.pausedTimer,
              bell.def.pauseDurationSec,
            );
            thorn.phase = 'paused';
          }
        }

        events.bellRung.push({
          bellId: bell.def.id,
          x: bell.def.x,
          y: bell.def.y,
          linkedHazardIds: [...bell.def.linkedHazardIds],
        });
      }
    }

    // 2. Lure Spiders & Boss (Phase 1 / Phase 3)
    for (const enemy of enemyState.enemies.values()) {
      if (enemy.state === 'defeated') continue;
      const canBeLured =
        enemy.def.kind === 'spider' ||
        (enemy.def.kind === 'boss' &&
          (enemy.bossPhase === 1 || enemy.bossPhase === 3) &&
          enemy.state !== 'charging' &&
          enemy.state !== 'exposed');
      if (!canBeLured) continue;

      const dist = Math.hypot(meow.x - enemy.x, meow.y - enemy.y);
      if (dist > meow.radius) continue;

      const minLureX = enemy.def.patrolMinX - 1.0;
      const maxLureX = enemy.def.patrolMaxX + 1.0;
      let targetX = clamp(meow.x, minLureX, maxLureX);

      // Forgiving drop-zone magnet: if cat meowed near a hanging crate's landing zone
      // inside this enemy's corridor, guide the lured enemy smoothly under the crate
      for (const crate of enemyState.crates.values()) {
        if (crate.state !== 'hanging') continue;
        const zoneX = crate.def.landingZoneX;
        if (
          zoneX >= minLureX - 0.5 &&
          zoneX <= maxLureX + 0.5 &&
          Math.abs(meow.x - zoneX) <= 2.4
        ) {
          targetX = clamp(zoneX, minLureX, maxLureX);
          break;
        }
      }

      enemy.state = 'lured';
      enemy.stateTimer = 4.0;
      enemy.lureTargetX = targetX;
      enemy.facing = targetX >= enemy.x ? 1 : -1;
    }
  }

  // ---------------------------------------------------------------------------
  // B. Process Cat Growls (Stun Spiders, Expose Shield Beetles/Boss F3, Push Bombs)
  // ---------------------------------------------------------------------------
  for (const growl of actions.growls) {
    for (const enemy of enemyState.enemies.values()) {
      if (enemy.state === 'defeated') continue;
      const dist = pointToAabbDist(growl.x, growl.y, {
        x: enemy.x,
        y: enemy.y,
        w: enemy.w,
        h: enemy.h,
      });

      if (enemy.def.kind === 'spider' && dist <= growl.radius) {
        const pushDir = enemy.x >= growl.x ? 1 : -1;
        enemy.state = 'stunned';
        enemy.stunTimer = 0.75;
        enemy.stateTimer = 0.75;
        enemy.vx = pushDir * 6.8;
        enemy.lureTargetX = null;
      } else if (enemy.def.kind === 'shieldBeetle' && dist <= growl.radius + 0.35) {
        enemy.state = 'exposed';
        enemy.exposedTimer = 3.2;
        enemy.stateTimer = 3.2;
        enemy.vx = 0;
        // Lock shield toward the growling cat so the glowing rear is exposed
        enemy.facing = growl.x >= enemy.x ? 1 : -1;
      } else if (
        enemy.def.kind === 'boss' &&
        enemy.bossPhase === 3 &&
        dist <= growl.radius + 1.0
      ) {
        enemy.state = 'exposed';
        enemy.exposedTimer = 3.5;
        enemy.stateTimer = 3.5;
        enemy.vx = 0;
        enemy.facing = growl.x >= enemy.x ? 1 : -1;
      }
    }

    // Safely blow Living Bombs forward without detonating in the cat's face
    for (const bomb of enemyState.bombs) {
      if (!bomb.active) continue;
      const dist = Math.hypot(bomb.x - growl.x, bomb.y - growl.y);
      if (dist <= growl.radius + 0.3) {
        bomb.vx = growl.facing * 9.5;
        bomb.vy = 4.2;
        bomb.lastTouchedBy = growl.catId;
        bomb.bashed = false;
        if (bomb.fuseTimer >= bomb.maxFuse) {
          bomb.fuseTimer = bomb.maxFuse - 0.01;
        }
        events.bombHit.push({
          bombId: bomb.id,
          catId: growl.catId,
          kind: 'growl',
          x: bomb.x,
          y: bomb.y,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // C. Process Cat Attacks & Explicit Crate Drop Requests
  // ---------------------------------------------------------------------------
  for (const req of actions.crateDropRequests) {
    const crate = enemyState.crates.get(req.crateId);
    if (crate) {
      triggerCrateDrop(crate, events);
    }
  }

  for (const atk of actions.attacks) {
    const hitCenterX = atk.x + atk.facing * 0.85;
    const hitBox: AABB = {
      x: hitCenterX,
      y: atk.y,
      w: atk.rangeX,
      h: atk.rangeY,
    };

    // 1. Cut vines / knock hanging crates off tree branches
    for (const crate of enemyState.crates.values()) {
      if (crate.state !== 'hanging') continue;
      const dist = Math.hypot(crate.x - hitCenterX, crate.y - atk.y);
      const distFromCat = Math.hypot(crate.x - atk.x, crate.y - atk.y);
      if (dist <= 1.85 || distFromCat <= 2.0) {
        triggerCrateDrop(crate, events);
      }
    }

    // 2. Volley-deflect Living Bombs
    for (const bomb of enemyState.bombs) {
      if (!bomb.active) continue;
      const dist = Math.hypot(bomb.x - hitCenterX, bomb.y - atk.y);
      const distFromCat = Math.hypot(bomb.x - atk.x, bomb.y - atk.y);
      if (dist <= 1.65 || distFromCat <= 1.85) {
        bomb.vx = atk.facing * 13.5;
        bomb.vy = 7.8;
        bomb.fuseTimer = Math.min(
          bomb.maxFuse,
          Math.max(bomb.fuseTimer + 1.5, 3.0),
        );
        bomb.lastTouchedBy = atk.catId;
        bomb.bashed = false;
        events.bombHit.push({
          bombId: bomb.id,
          catId: atk.catId,
          kind: 'attack',
          x: bomb.x,
          y: bomb.y,
        });
      }
    }

    // 3. Melee vs Enemies (no solo-spam: shielded/front enemies spark harmlessly!)
    for (const enemy of enemyState.enemies.values()) {
      if (enemy.state === 'defeated' || enemy.invulnTimer > 0) continue;
      const enemyBox: AABB = {
        x: enemy.x,
        y: enemy.y,
        w: enemy.w,
        h: enemy.h,
      };
      if (!aabbOverlap(hitBox, enemyBox)) continue;

      if (enemy.def.kind === 'spider') {
        events.enemyBlocked.push({
          enemyId: enemy.def.id,
          x: enemy.x,
          y: enemy.y,
        });
      } else if (enemy.def.kind === 'shieldBeetle') {
        const attackerBehind = (atk.x - enemy.x) * enemy.facing < -0.1;
        if (enemy.state === 'exposed' || attackerBehind) {
          enemy.hp = Math.max(0, enemy.hp - 1);
          enemy.invulnTimer = 0.45;
          if (enemy.hp <= 0) {
            defeatStandardEnemy(enemy, 'attack', events);
          } else {
            events.enemyDamaged.push({
              enemyId: enemy.def.id,
              kind: 'shieldBeetle',
              x: enemy.x,
              y: enemy.y,
              hp: enemy.hp,
              maxHp: enemy.maxHp,
              source: 'attack',
            });
          }
        } else {
          events.enemyBlocked.push({
            enemyId: enemy.def.id,
            x: enemy.x,
            y: enemy.y,
          });
        }
      } else if (enemy.def.kind === 'boss') {
        if (enemy.bossPhase === 3 && enemy.state === 'exposed') {
          applyBossDamage(enemy, 'attack', puzzleState, enemyState, events);
        } else {
          events.enemyBlocked.push({
            enemyId: enemy.def.id,
            x: enemy.x,
            y: enemy.y,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // D. Step Drop Crates (Gravity, Enemy Crush, Plate Seating, Auto-Respawn)
  // ---------------------------------------------------------------------------
  for (const crate of enemyState.crates.values()) {
    const respawnDuration = crate.def.respawnSec ?? 3.2;

    if (crate.state === 'hanging') {
      crate.x = crate.def.spawnX;
      crate.y = crate.def.spawnY;
      crate.vx = 0;
      crate.vy = 0;
      continue;
    }

    if (crate.state === 'falling') {
      const prevBottom = crate.y - crate.def.h * 0.5;
      crate.vy = Math.max(-24, crate.vy - PHYSICS.crateGravity * dt);
      crate.y += crate.vy * dt;

      const crateBox: AABB = {
        x: crate.x,
        y: crate.y,
        w: crate.def.w + 0.35,
        h: crate.def.h + 0.25,
      };

      // Check enemy smash
      let hitEnemy = false;
      for (const enemy of enemyState.enemies.values()) {
        if (enemy.state === 'defeated' || enemy.invulnTimer > 0) continue;
        if (
          !aabbOverlap(crateBox, {
            x: enemy.x,
            y: enemy.y,
            w: enemy.w,
            h: enemy.h,
          })
        ) {
          continue;
        }

        if (enemy.def.kind === 'boss') {
          if (enemy.bossPhase === 1 || enemy.bossPhase === 3) {
            applyBossDamage(enemy, 'crate', puzzleState, enemyState, events);
            hitEnemy = true;
          } else {
            events.enemyBlocked.push({
              enemyId: enemy.def.id,
              x: enemy.x,
              y: enemy.y,
            });
            hitEnemy = true;
          }
        } else {
          defeatStandardEnemy(enemy, 'crate', events);
          hitEnemy = true;
        }
        break;
      }

      if (hitEnemy) {
        crate.state = 'respawning';
        crate.respawnTimer = respawnDuration;
        crate.vy = 0;
        events.crateSmashed.push({
          crateId: crate.def.id,
          x: crate.x,
          y: crate.y,
          hitEnemy: true,
        });
        continue;
      }

      // Check landing on solid non-oneWay platform
      const currBottom = crate.y - crate.def.h * 0.5;
      let landedY: number | null = null;

      for (const p of solids) {
        if (p.oneWay) continue;
        const horiz = Math.abs(crate.x - p.x) < (crate.def.w + p.w) * 0.5 - 0.05;
        if (!horiz) continue;
        const pTop = p.y + p.h * 0.5;
        if (prevBottom >= pTop - 0.45 && currBottom <= pTop + 0.04) {
          if (landedY === null || pTop > landedY) {
            landedY = pTop;
          }
        }
      }

      if (landedY === null && currBottom <= crate.def.landingZoneY) {
        landedY = crate.def.landingZoneY;
      }

      if (landedY !== null) {
        crate.y = landedY + crate.def.h * 0.5;
        crate.vy = 0;
        crate.state = 'grounded';
        crate.respawnTimer = respawnDuration;
        events.crateSmashed.push({
          crateId: crate.def.id,
          x: crate.x,
          y: crate.y,
          hitEnemy: false,
        });
      } else if (crate.y < level.worldBounds.minY) {
        crate.state = 'respawning';
        crate.respawnTimer = Math.min(2.0, respawnDuration);
        crate.vy = 0;
      }
      continue;
    }

    if (crate.state === 'grounded') {
      // Do NOT despawn while seated on an active unlatched pressure plate!
      if (crate.restingOnPlateId !== null) {
        crate.respawnTimer = respawnDuration;
      } else {
        crate.respawnTimer -= dt;
        if (crate.respawnTimer <= 0) {
          crate.state = 'respawning';
          crate.respawnTimer = 0.75;
        }
      }
      continue;
    }

    if (crate.state === 'respawning') {
      crate.respawnTimer -= dt;
      if (crate.respawnTimer <= 0) {
        crate.x = crate.def.spawnX;
        crate.y = crate.def.spawnY;
        crate.vx = 0;
        crate.vy = 0;
        crate.state = 'hanging';
        crate.respawnTimer = 0;
        crate.restingOnPlateId = null;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // E. Step Living Bombs & Bomb Nests
  // ---------------------------------------------------------------------------
  for (const nest of level.bombNests) {
    const hasAliveForNest = enemyState.bombs.some(
      (b) => b.nestId === nest.id && b.active,
    );
    if (!hasAliveForNest) {
      const remaining = (enemyState.nestRespawnTimers.get(nest.id) ?? 0) - dt;
      if (remaining <= 0) {
        enemyState.bombs.push(spawnBombForNest(nest));
        enemyState.nestRespawnTimers.set(nest.id, 0);
      } else {
        enemyState.nestRespawnTimers.set(nest.id, remaining);
      }
    }
  }

  for (let i = enemyState.bombs.length - 1; i >= 0; i--) {
    const bomb = enemyState.bombs[i];
    if (!bomb.active) {
      bomb.explodedTimer -= dt;
      if (bomb.explodedTimer <= 0) {
        enemyState.bombs.splice(i, 1);
      }
      continue;
    }

    // Ignite fuse when a live cat touches/approaches closely
    if (bomb.lastTouchedBy === null) {
      for (const cat of liveCats) {
        if (Math.hypot(cat.x - bomb.x, cat.y - bomb.y) <= 1.35) {
          bomb.lastTouchedBy = cat.id;
          bomb.vy = Math.max(bomb.vy, 1.5);
          break;
        }
      }
    }

    const inMotion =
      bomb.lastTouchedBy !== null || Math.hypot(bomb.vx, bomb.vy) > 0.15;

    if (inMotion) {
      bomb.fuseTimer -= dt;

      // Gravity & bounce physics
      bomb.vy = Math.max(-22, bomb.vy - 26 * dt);
      const prevX = bomb.x;
      const prevY = bomb.y;
      bomb.x += bomb.vx * dt;
      bomb.y += bomb.vy * dt;

      const bombBox: AABB = {
        x: bomb.x,
        y: bomb.y,
        w: bomb.radius * 2,
        h: bomb.radius * 2,
      };

      // Collide with non-oneWay solid platforms
      for (const p of solids) {
        if (p.oneWay) continue;
        if (!aabbOverlap(bombBox, p)) continue;

        const pTop = p.y + p.h * 0.5;
        const pBottom = p.y - p.h * 0.5;
        const prevBottom = prevY - bomb.radius;

        if (bomb.vy <= 0 && prevBottom >= pTop - 0.35) {
          bomb.y = pTop + bomb.radius;
          bomb.vy = Math.abs(bomb.vy) > 3.2 ? -bomb.vy * 0.42 : 0;
          bomb.vx *= Math.exp(-4.5 * dt);
        } else if (bomb.vy > 0 && prevY + bomb.radius <= pBottom + 0.35) {
          bomb.y = pBottom - bomb.radius;
          bomb.vy = -bomb.vy * 0.35;
        } else if (prevX < p.x) {
          bomb.x = p.x - p.w * 0.5 - bomb.radius;
          bomb.vx = -bomb.vx * 0.55;
        } else {
          bomb.x = p.x + p.w * 0.5 + bomb.radius;
          bomb.vx = -bomb.vx * 0.55;
        }
        bombBox.x = bomb.x;
        bombBox.y = bomb.y;
      }

      // World horizontal clamp
      bomb.x = clamp(
        bomb.x,
        level.worldBounds.minX + bomb.radius,
        level.worldBounds.maxX - bomb.radius,
      );

      // Out-of-bounds pitfall recovery -> clean respawn at nest
      if (bomb.y < level.worldBounds.minY) {
        bomb.active = false;
        bomb.explodedTimer = 0;
        const nest = level.bombNests.find((n) => n.id === bomb.nestId);
        if (nest) {
          enemyState.nestRespawnTimers.set(
            nest.id,
            Math.min(2.0, nest.respawnSec),
          );
        }
        enemyState.bombs.splice(i, 1);
        continue;
      }

      // Direct-impact detonation when thrown/bashed into destructibles or enemies
      let impactTrigger = false;
      const speed = Math.hypot(bomb.vx, bomb.vy);
      if (bomb.bashed || speed > 4.2) {
        for (const obs of level.destructibles) {
          if (puzzleState.destroyedObstacles.has(obs.id)) continue;
          if (pointToAabbDist(bomb.x, bomb.y, obs) <= bomb.radius + 0.6) {
            impactTrigger = true;
            break;
          }
        }
        if (!impactTrigger) {
          for (const enemy of enemyState.enemies.values()) {
            if (enemy.state === 'defeated') continue;
            const d = pointToAabbDist(bomb.x, bomb.y, {
              x: enemy.x,
              y: enemy.y,
              w: enemy.w,
              h: enemy.h,
            });
            if (d <= bomb.radius + 0.65) {
              impactTrigger = true;
              break;
            }
          }
        }
      }

      if (bomb.fuseTimer <= 0 || impactTrigger) {
        detonateBomb(
          bomb,
          beatriz,
          serena,
          level,
          puzzleState,
          enemyState,
          events,
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // F. Step Acoustic Bells & Retractable Thorns
  // ---------------------------------------------------------------------------
  for (const bell of enemyState.bells.values()) {
    bell.activeTimer = Math.max(0, bell.activeTimer - dt);
    bell.ringAnim = Math.max(0, bell.ringAnim - dt * 1.4);
  }

  let bossRef: EnemyRuntime | null = null;
  for (const enemy of enemyState.enemies.values()) {
    if (enemy.def.kind === 'boss') {
      bossRef = enemy;
      break;
    }
  }

  for (const thorn of enemyState.thorns.values()) {
    const isBossThorn = thorn.def.id.includes('boss');
    if (
      isBossThorn &&
      (enemyState.bossDefeated || (bossRef !== null && bossRef.bossPhase === 1))
    ) {
      thorn.phase = 'retracted';
      thorn.extension = Math.max(0, thorn.extension - dt * 4.5);
      continue;
    }

    if (thorn.pausedTimer > 0) {
      thorn.pausedTimer = Math.max(0, thorn.pausedTimer - dt);
      thorn.phase = 'paused';
      thorn.extension = Math.max(0, thorn.extension - dt * 5.0);
      continue;
    }

    const { retractedSec, telegraphSec, extendedSec } = thorn.def;
    const period = Math.max(0.5, retractedSec + telegraphSec + extendedSec);
    thorn.cycleTime += dt;
    const t = ((thorn.cycleTime % period) + period) % period;

    if (t < retractedSec) {
      thorn.phase = 'retracted';
      thorn.extension = Math.max(0, thorn.extension - dt * 6.0);
    } else if (t < retractedSec + telegraphSec) {
      thorn.phase = 'telegraph';
      const targetExt = 0.2;
      thorn.extension += (targetExt - thorn.extension) * Math.min(1, dt * 10);
    } else {
      thorn.phase = 'extended';
      thorn.extension = Math.min(1, thorn.extension + dt * 9.5);
    }

    if (thorn.phase === 'extended' && thorn.extension > 0.55) {
      const thornBox: AABB = {
        x: thorn.def.x,
        y: thorn.def.y,
        w: thorn.def.w * 0.88,
        h: thorn.def.h * 0.85,
      };
      for (const cat of liveCats) {
        if (cat.invulnTimer > 0) continue;
        const hurtbox: AABB = {
          x: cat.x,
          y: cat.y,
          w: cat.w * 0.72,
          h: cat.h * 0.72,
        };
        if (aabbOverlap(hurtbox, thornBox)) {
          events.catDamaged.push({
            catId: cat.id,
            amount: 1,
            source: 'thorn',
            knockbackX: cat.x >= thorn.def.x ? 5.5 : -5.5,
            x: cat.x,
            y: cat.y,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // G. Step Enemy AI & Contact Damage
  // ---------------------------------------------------------------------------
  for (const enemy of enemyState.enemies.values()) {
    enemy.animTime += dt;
    if (enemy.invulnTimer > 0) {
      enemy.invulnTimer = Math.max(0, enemy.invulnTimer - dt);
    }

    if (enemy.state === 'defeated') {
      enemy.defeatAnim = Math.max(0, enemy.defeatAnim - dt * 1.8);
      continue;
    }

    const { def } = enemy;
    let nearestCat: CatRuntime | null = null;
    let nearestDist = Infinity;
    for (const cat of liveCats) {
      const d = Math.hypot(cat.x - enemy.x, cat.y - enemy.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestCat = cat;
      }
    }

    if (def.kind === 'spider') {
      if (enemy.state === 'stunned') {
        enemy.stunTimer -= dt;
        enemy.vx *= Math.exp(-6.0 * dt);
        if (enemy.stunTimer <= 0) {
          enemy.state = 'patrol';
        }
      } else if (enemy.state === 'lured' && enemy.lureTargetX !== null) {
        enemy.stateTimer -= dt;
        const dx = enemy.lureTargetX - enemy.x;
        if (Math.abs(dx) > 0.16) {
          enemy.facing = dx > 0 ? 1 : -1;
          enemy.vx = enemy.facing * 3.1;
        } else {
          enemy.vx = 0;
        }
        if (enemy.stateTimer <= 0) {
          enemy.lureTargetX = null;
          enemy.state = 'patrol';
        }
      } else {
        // Patrol or alert pursue within corridor
        const alertCat =
          nearestCat &&
          Math.abs(nearestCat.y - enemy.y) < 1.35 &&
          Math.abs(nearestCat.x - enemy.x) < 3.6 &&
          nearestCat.x >= def.patrolMinX - 0.6 &&
          nearestCat.x <= def.patrolMaxX + 0.6
            ? nearestCat
            : null;

        if (alertCat) {
          enemy.state = 'alert';
          const dx = alertCat.x - enemy.x;
          if (Math.abs(dx) > 0.2) {
            enemy.facing = dx > 0 ? 1 : -1;
            enemy.vx = enemy.facing * 3.3;
          } else {
            enemy.vx = 0;
          }
        } else {
          enemy.state = 'patrol';
          if (enemy.x <= def.patrolMinX + 0.05) enemy.facing = 1;
          else if (enemy.x >= def.patrolMaxX - 0.05) enemy.facing = -1;
          enemy.vx = enemy.facing * 2.35;
        }
      }
    } else if (def.kind === 'shieldBeetle') {
      if (enemy.state === 'exposed') {
        enemy.exposedTimer -= dt;
        enemy.vx = 0;
        if (enemy.exposedTimer <= 0) {
          enemy.state = 'patrol';
        }
      } else {
        const frontCat =
          nearestCat &&
          Math.abs(nearestCat.y - enemy.y) < 1.5 &&
          Math.abs(nearestCat.x - enemy.x) < 4.2 &&
          nearestCat.x >= def.patrolMinX - 1.0 &&
          nearestCat.x <= def.patrolMaxX + 1.0
            ? nearestCat
            : null;

        if (frontCat) {
          enemy.state = 'alert';
          const dx = frontCat.x - enemy.x;
          if (Math.abs(dx) > 0.35) {
            enemy.facing = dx > 0 ? 1 : -1;
          }
          enemy.vx = enemy.facing * 1.65;
        } else {
          enemy.state = 'patrol';
          if (enemy.x <= def.patrolMinX + 0.05) enemy.facing = 1;
          else if (enemy.x >= def.patrolMaxX - 0.05) enemy.facing = -1;
          enemy.vx = enemy.facing * 1.85;
        }
      }
    } else if (def.kind === 'boss') {
      const arenaEngaged = liveCats.some(
        (c) => c.x >= def.patrolMinX - 7.5 && c.x <= def.patrolMaxX + 7.5,
      );

      if (!arenaEngaged) {
        enemy.vx = 0;
      } else if (enemy.state === 'exposed') {
        enemy.exposedTimer -= dt;
        enemy.vx = 0;
        if (enemy.exposedTimer <= 0) {
          enemy.state = 'patrol';
          enemy.stateTimer = 2.0;
        }
      } else if (enemy.state === 'lured' && enemy.lureTargetX !== null) {
        enemy.stateTimer -= dt;
        const dx = enemy.lureTargetX - enemy.x;
        if (Math.abs(dx) > 0.22) {
          enemy.facing = dx > 0 ? 1 : -1;
          enemy.vx = enemy.facing * 3.2;
        } else {
          enemy.vx = 0;
        }
        if (enemy.stateTimer <= 0) {
          enemy.lureTargetX = null;
          enemy.state = 'patrol';
        }
      } else if (enemy.bossPhase === 3 && enemy.state === 'charging') {
        enemy.stateTimer -= dt;
        // First 0.85s: clear telegraph pause (prime window to Growl!)
        if (enemy.stateTimer > 1.1) {
          enemy.vx = 0;
          if (nearestCat) {
            enemy.facing = nearestCat.x >= enemy.x ? 1 : -1;
          }
        } else if (enemy.stateTimer > 0) {
          enemy.vx = enemy.facing * 7.6;
        } else {
          enemy.state = 'patrol';
          enemy.stateTimer = 2.1;
          enemy.vx = 0;
        }
      } else {
        enemy.state = 'patrol';
        const speed = enemy.bossPhase === 1 ? 2.6 : enemy.bossPhase === 2 ? 3.3 : 3.0;
        if (enemy.x <= def.patrolMinX + 0.1) enemy.facing = 1;
        else if (enemy.x >= def.patrolMaxX - 0.1) enemy.facing = -1;
        enemy.vx = enemy.facing * speed;

        if (enemy.bossPhase === 3) {
          enemy.stateTimer -= dt;
          if (enemy.stateTimer <= 0) {
            enemy.state = 'charging';
            enemy.stateTimer = 1.95;
            enemy.vx = 0;
            if (nearestCat) {
              enemy.facing = nearestCat.x >= enemy.x ? 1 : -1;
            }
          }
        }
      }
    }

    // Integrate enemy X and clamp within patrol bounds
    enemy.x += enemy.vx * dt;
    const boundMargin = enemy.state === 'lured' ? 1.0 : 0.0;
    const minX = def.patrolMinX - boundMargin;
    const maxX = def.patrolMaxX + boundMargin;
    if (enemy.x < minX) {
      enemy.x = minX;
      if (enemy.vx < 0) enemy.vx = 0;
    } else if (enemy.x > maxX) {
      enemy.x = maxX;
      if (enemy.vx > 0) enemy.vx = 0;
    }

    // Contact damage against live cats (not while stunned or exposed!)
    if (enemy.state !== 'stunned' && enemy.state !== 'exposed') {
      const contactBox: AABB = {
        x: enemy.x,
        y: enemy.y,
        w: enemy.w * 0.72,
        h: enemy.h * 0.72,
      };
      for (const cat of liveCats) {
        if (cat.invulnTimer > 0) continue;
        const catBox: AABB = {
          x: cat.x,
          y: cat.y,
          w: cat.w * 0.72,
          h: cat.h * 0.72,
        };
        if (aabbOverlap(catBox, contactBox)) {
          const knockDir = cat.x >= enemy.x ? 1 : -1;
          events.catDamaged.push({
            catId: cat.id,
            amount: 1,
            source: 'enemy',
            knockbackX: knockDir * 7.5,
            x: cat.x,
            y: cat.y,
          });
        }
      }
    }
  }

  return events;
}
