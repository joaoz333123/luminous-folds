export type CatId = 'ember' | 'lumi';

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
  | 'victory';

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

export interface SanctuaryDef {
  x: number;
  y: number;
  emberPadX: number;
  lumiPadX: number;
  padY: number;
  radius: number;
}

export interface LevelData {
  name: string;
  spawnEmber: Vec2;
  spawnLumi: Vec2;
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
}

export interface CatRuntime {
  id: CatId;
  name: string;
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
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  jumpReleased: boolean;
  swapPressed: boolean;
  interactPressed: boolean;
  bashHeld: boolean;
  bashPressed: boolean;
  bashReleased: boolean;
  callPressed: boolean;
  resetPressed: boolean;
  pausePressed: boolean;
  pointerNdcX: number;
  pointerNdcY: number;
  pointerActive: boolean;
}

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
}

export interface GameHudSnapshot {
  screen: 'title' | 'playing' | 'paused' | 'victory';
  activeCat: CatId;
  emberStatus: string;
  lumiStatus: string;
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
}
