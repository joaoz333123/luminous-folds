export type CatId = 'beatriz' | 'serena';

export type CatState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'wallSlide'
  | 'holdRope'
  | 'climbRope'
  | 'crouchBoost'
  | 'bashAim'
  | 'bashLaunch'
  | 'victory'
  | 'climbTree'
  | 'downed'
  | 'lickRevive'
  | 'cutscene';

export type ActionAnim = 'none' | 'meow' | 'growl' | 'attack' | 'lickRevive';

export type IdleSocialState = 'none' | 'groom' | 'playFight' | 'chase';

export type IdleSocialRole = 'none' | 'actor' | 'receiver';

export type CutscenePose =
  | 'none'
  | 'sleep'
  | 'nuzzle'
  | 'cower'
  | 'headBunt'
  | 'alertStance'
  | 'lookAtHorizon'
  | 'unisonMeow'
  | 'snarl'
  | 'lick';

export type BashTargetKind = 'orb' | 'partner' | 'bomb' | null;

export interface Vec2 {
  x: number;
  y: number;
}

export interface AABB {
  /** Center X in world units */
  x: number;
  /** Center Y in world units */
  y: number;
  /** Full width */
  w: number;
  /** Full height */
  h: number;
}

// ============================================================================
// Level Definitions
// ============================================================================

export type PlatformStyle = 'moss' | 'stone' | 'wood' | 'bridge' | 'wall' | 'gate';

export interface PlatformDef extends AABB {
  id: string;
  depth?: number;
  style: PlatformStyle;
  climbableWall?: boolean;
  oneWay?: boolean;
  /** If false, platform is initially retracted/open (for light bridges) or closed (for gates). */
  initiallySolid?: boolean;
  /** 'bridge' becomes solid when triggered; 'gate' becomes non-solid (opens) when triggered. */
  triggerBehavior?: 'bridge' | 'gate';
  /** Trigger source ID: may reference a latch ID, a pressure plate ID, or 'boss-defeated'. */
  linkedTriggerId?: string;
  glowColor?: number;
}

export interface RopePulleyDef {
  id: string;
  /** High wheel position above the pull-handle side */
  holdWheelX: number;
  holdWheelY: number;
  /** Ground pad where a kitten holds/pulls the counterweight rope */
  holdPadX: number;
  holdPadY: number;
  /** High wheel position above the climbable rope side */
  climbWheelX: number;
  climbWheelY: number;
  /** Lowest Y of the climbing rope when nobody is holding the pull-handle (out of reach) */
  slackBottomY: number;
  /** Lowest Y of the climbing rope when held or permanently latched (easy to grab & climb) */
  tautBottomY: number;
  /** Target platform Y reachable from top of the climbing rope */
  targetLedgeY: number;
  /** Optional latch ID that permanently locks the rope taut */
  latchId?: string;
  color: number;
}

export interface PressurePlateDef {
  id: string;
  x: number;
  y: number;
  w: number;
  targetId: string;
  latchId?: string;
  color: number;
  label?: string;
}

export interface LatchDef {
  id: string;
  x: number;
  y: number;
  targetId: string;
  color: number;
  label: string;
}

export interface SeesawDef {
  id: string;
  pivotX: number;
  pivotY: number;
  length: number;
  thickness: number;
  maxAngle: number;
}

export interface BashOrbDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: number;
}

export interface SpiritFragmentDef {
  id: string;
  x: number;
  y: number;
  value: number;
}

export interface CheckpointDef {
  id: string;
  zoneIndex: number;
  x: number;
  y: number;
  name: string;
}

export interface HazardDef extends AABB {
  id: string;
  kind: 'thorns' | 'darkWater';
}

export interface WaterPoolDef extends AABB {
  id: string;
  harmful: boolean;
  tint: number;
}

export interface DiegeticHintDef {
  id: string;
  x: number;
  y: number;
  title: string;
  keys: string;
  radius: number;
}

export interface ZoneDef {
  index: number;
  name: string;
  subtitle: string;
  startX: number;
  endX: number;
  ambientColor: number;
  fogColor: number;
  moonColor: number;
  accentColor: number;
}

export interface ClimbableTreeBranchDef {
  y: number;
  offsetX: number;
  w: number;
}

export interface ClimbableTreeDef {
  id: string;
  x: number;
  baseY: number;
  topY: number;
  trunkWidth: number;
  canopyRadius: number;
  branches: ClimbableTreeBranchDef[];
  glowColor?: number;
}

export interface DropCrateDef {
  id: string;
  treeId: string;
  spawnX: number;
  spawnY: number;
  w: number;
  h: number;
  landingZoneX: number;
  landingZoneY: number;
  respawnSec?: number;
  color?: number;
}

export interface AcousticBellDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  linkedHazardIds: string[];
  pauseDurationSec: number;
  color: number;
}

export interface RetractableThornDef extends AABB {
  id: string;
  retractedSec: number;
  telegraphSec: number;
  extendedSec: number;
  phaseOffsetSec: number;
}

export type DestructibleKind = 'crackedWall' | 'armoredWeb';

export interface DestructibleDef extends AABB {
  id: string;
  kind: DestructibleKind;
  depth?: number;
  color?: number;
}

export interface BombNestDef {
  id: string;
  x: number;
  y: number;
  respawnSec: number;
  fuseSec: number;
  color?: number;
}

export type EnemyKind = 'spider' | 'shieldBeetle' | 'boss';

export interface EnemySpawnDef {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  maxHp: number;
  facing?: 1 | -1;
  guardGateId?: string;
}

export interface SanctuaryDef {
  x: number;
  y: number;
  beatrizPadX: number;
  serenaPadX: number;
  padY: number;
  radius: number;
}

export interface LevelData {
  name: string;
  spawnBeatriz: Vec2;
  spawnSerena: Vec2;
  worldBounds: { minX: number; maxX: number; minY: number; maxY: number };
  zones: ZoneDef[];
  platforms: PlatformDef[];
  ropes: RopePulleyDef[];
  plates: PressurePlateDef[];
  latches: LatchDef[];
  seesaws: SeesawDef[];
  bashOrbs: BashOrbDef[];
  fragments: SpiritFragmentDef[];
  checkpoints: CheckpointDef[];
  hazards: HazardDef[];
  waterPools: WaterPoolDef[];
  hints: DiegeticHintDef[];
  sanctuary: SanctuaryDef;
  trees: ClimbableTreeDef[];
  dropCrates: DropCrateDef[];
  acousticBells: AcousticBellDef[];
  retractableThorns: RetractableThornDef[];
  destructibles: DestructibleDef[];
  bombNests: BombNestDef[];
  enemies: EnemySpawnDef[];
}

// ============================================================================
// Cat & Input Runtime
// ============================================================================

export interface CatRuntime {
  id: CatId;
  name: 'Beatriz' | 'Serena';
  breedVariant: 'Red Tabby Scottish Fold' | 'Lilac Scottish Fold';
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  state: CatState;
  grounded: boolean;
  onWall: -1 | 0 | 1;
  coyoteTimer: number;
  jumpBufferTimer: number;
  wallJumpLockTimer: number;
  jumpCombo: number;
  jumpComboResetTimer: number;
  /** Squash/stretch animation multipliers */
  scaleX: number;
  scaleY: number;
  animTime: number;
  /** ID of rope currently held as counterweight */
  holdingRopeId: string | null;
  /** ID of rope currently being climbed */
  climbingRopeId: string | null;
  /** Normalized progress along climbing rope (0 = top wheel, 1 = bottom tip) */
  ropeClimbT: number;
  /** Swing velocity when on rope */
  ropeSwingVel: number;
  /** True when crouched as a springboard for the partner cat */
  isBoostPad: boolean;
  /** Active Spirit Bash state */
  bashTargetId: string | null;
  bashTargetKind: BashTargetKind;
  bashTargetX: number;
  bashTargetY: number;
  bashAngle: number;
  bashTimer: number;
  /** True if follow-me AI is guiding the inactive cat */
  following: boolean;
  /** Invulnerability / respawn flash */
  invulnTimer: number;
  /** Aura color hex */
  auraColor: number;
  /** Vitality & downed/revive state */
  hp: number;
  maxHp: number;
  bleedoutTimer: number;
  reviveProgress: number;
  /** Last grounded safe position away from edges/hazards for deterministic downed placement */
  lastSafePos: Vec2;
  /** ID of climbable tree trunk currently latched onto */
  climbingTreeId: string | null;
  /** Action cooldowns & expressive action animation */
  meowCooldown: number;
  growlCooldown: number;
  attackCooldown: number;
  actionAnim: ActionAnim;
  actionAnimTimer: number;
  /** Autonomous idle social behavior & cutscene posing */
  idleSocialState: IdleSocialState;
  idleSocialRole: IdleSocialRole;
  cutscenePose: CutscenePose;
  idleTimer: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  jumpReleased: boolean;
  /** Explicit Space press decoupled from Up (W/ArrowUp) for tree/rope jump-off */
  spacePressed: boolean;
  swapPressed: boolean;
  interactPressed: boolean;
  /** Continuous interact hold for licking/reviving a downed sister */
  interactHeld: boolean;
  bashHeld: boolean;
  bashPressed: boolean;
  bashReleased: boolean;
  meowPressed: boolean;
  growlPressed: boolean;
  attackPressed: boolean;
  skipPressed: boolean;
  callPressed: boolean;
  resetPressed: boolean;
  pausePressed: boolean;
  pointerNdcX: number;
  pointerNdcY: number;
  pointerActive: boolean;
}

// ============================================================================
// Puzzle, Acoustic & Enemy Runtime States
// ============================================================================

export interface RopeRuntime {
  def: RopePulleyDef;
  /** 0 = slack/high, 1 = fully taut/lowered */
  tension: number;
  heldByCat: CatId | null;
  climbedByCat: CatId | null;
  permanentlyLatched: boolean;
  /** Verlet nodes for the climbable side (top to bottom) */
  climbNodes: { x: number; y: number; oldX: number; oldY: number }[];
  /** Verlet nodes for the pull/hold side (top wheel to pull handle) */
  holdNodes: { x: number; y: number; oldX: number; oldY: number }[];
}

export interface SeesawRuntime {
  def: SeesawDef;
  angle: number;
  angularVel: number;
}

export interface AcousticPulse {
  x: number;
  y: number;
  time: number;
  kind: 'meow' | 'growl';
  catId: CatId;
  radius: number;
}

export type CrateState = 'hanging' | 'falling' | 'grounded' | 'respawning';

export interface CrateRuntime {
  def: DropCrateDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: CrateState;
  respawnTimer: number;
  restingOnPlateId: string | null;
}

export interface BombRuntime {
  id: string;
  nestId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fuseTimer: number;
  maxFuse: number;
  active: boolean;
  explodedTimer: number;
  lastTouchedBy: CatId | null;
  bashed: boolean;
}

export interface BellRuntime {
  def: AcousticBellDef;
  activeTimer: number;
  ringAnim: number;
}

export type RetractableThornPhase = 'retracted' | 'telegraph' | 'extended' | 'paused';

export interface RetractableThornRuntime {
  def: RetractableThornDef;
  cycleTime: number;
  phase: RetractableThornPhase;
  extension: number;
  pausedTimer: number;
}

export type EnemyAIState =
  | 'patrol'
  | 'lured'
  | 'alert'
  | 'stunned'
  | 'exposed'
  | 'charging'
  | 'defeated';

export interface EnemyRuntime {
  def: EnemySpawnDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  state: EnemyAIState;
  stateTimer: number;
  lureTargetX: number | null;
  exposedTimer: number;
  stunTimer: number;
  bossPhase: 1 | 2 | 3;
  invulnTimer: number;
  animTime: number;
  defeatAnim: number;
}

export interface EnemyWorldState {
  enemies: Map<string, EnemyRuntime>;
  crates: Map<string, CrateRuntime>;
  bombs: BombRuntime[];
  nestRespawnTimers: Map<string, number>;
  bells: Map<string, BellRuntime>;
  thorns: Map<string, RetractableThornRuntime>;
  bossDefeated: boolean;
}

export interface PuzzleWorldState {
  ropes: Map<string, RopeRuntime>;
  platesPressed: Map<string, boolean>;
  latchesActivated: Set<string>;
  seesaws: Map<string, SeesawRuntime>;
  bashCooldowns: Map<string, number>;
  collectedFragments: Set<string>;
  activatedCheckpoints: Set<string>;
  currentCheckpointId: string;
  sanctuaryProgress: number;
  victory: boolean;
  elapsedSeconds: number;
  deaths: number;
  destroyedObstacles: Set<string>;
  bossDefeated: boolean;
  lastAcousticPulse: AcousticPulse | null;
}

// ============================================================================
// Story, Cutscenes & Gemini TTS Narration
// ============================================================================

export type NarrationClipId =
  | 'prologue_1'
  | 'prologue_2'
  | 'prologue_3'
  | 'prologue_4'
  | 'scene1'
  | 'scene2'
  | 'scene3'
  | 'scene4'
  | 'scene5'
  | 'scene6'
  | 'scene7'
  | 'scene8_1'
  | 'scene8_2'
  | 'toast_fragment'
  | 'toast_downed'
  | 'toast_revive'
  | 'victory';

export interface NarrationClipMeta {
  url: string;
  durationSec: number;
  text: string;
}

export interface NarrationManifest {
  model: string;
  voice: string;
  clips: Partial<Record<NarrationClipId, NarrationClipMeta>>;
}

export type MirelaMode = 'none' | 'reflection' | 'embrace';

export interface CutsceneCameraOverride {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lerpSpeed?: number;
}

export interface CutsceneCardDef {
  text: string;
  clipId: NarrationClipId;
  minDurationSec: number;
  beatrizPose?: CutscenePose;
  serenaPose?: CutscenePose;
  camera?: CutsceneCameraOverride;
  mirelaMode?: MirelaMode;
  triggerPulseCat?: CatId | 'both';
}

export interface CutsceneDef {
  id: string;
  title: string;
  triggerX?: number;
  onStart?: boolean;
  onSanctuaryComplete?: boolean;
  requireLatchId?: string;
  skipGuardSec: number;
  musicCue: string;
  beatrizMarkOffsetX?: number;
  serenaMarkOffsetX?: number;
  cards: CutsceneCardDef[];
}

export type StoryToastId = 'firstFragment' | 'firstDowned' | 'firstRevive';

export interface StoryToastDef {
  id: StoryToastId;
  text: string;
  clipId: NarrationClipId;
  durationSec: number;
}

export interface StoryState {
  activeCutsceneId: string | null;
  activeCardIndex: number;
  cardElapsed: number;
  cutsceneElapsed: number;
  seenCutscenes: Set<string>;
  seenToasts: Set<string>;
  activeToast: { text: string; timer: number; clipId: NarrationClipId } | null;
  mirelaMode: MirelaMode;
  mirelaAnchor: Vec2 | null;
  cameraOverride: CutsceneCameraOverride | null;
}

// ============================================================================
// HUD Snapshot
// ============================================================================

export interface HudCutsceneSnapshot {
  active: boolean;
  title: string;
  text: string;
  skippable: boolean;
  cardIndex: number;
  totalCards: number;
}

export interface HudBossSnapshot {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
}

export interface GameHudSnapshot {
  screen: 'title' | 'playing' | 'paused' | 'victory';
  activeCat: CatId;
  beatrizStatus: string;
  serenaStatus: string;
  beatrizHp: number;
  serenaHp: number;
  maxHp: number;
  beatrizBleedout: number;
  serenaBleedout: number;
  downedPartnerDir: -1 | 0 | 1;
  zoneName: string;
  zoneSubtitle: string;
  fragmentsCollected: number;
  fragmentsTotal: number;
  elapsedSeconds: number;
  deaths: number;
  rendererBackend: 'WebGPU' | 'WebGL2';
  fps: number;
  activeHint: { title: string; keys: string } | null;
  interactionPrompt: string | null;
  sanctuaryProgress: number;
  soundMuted: boolean;
  narrationMuted: boolean;
  cutscene: HudCutsceneSnapshot | null;
  toastText: string | null;
  bossHud: HudBossSnapshot | null;
}
