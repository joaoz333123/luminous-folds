import * as THREE from 'three/webgpu';
import {
  color,
  float,
  mix,
  sin,
  smoothstep,
  time as tslTime,
  uniform,
  uv,
} from 'three/tsl';
import type {
  AcousticBellDef,
  BombNestDef,
  DropCrateDef,
  EnemyRuntime,
  EnemySpawnDef,
  EnemyWorldState,
  LevelData,
  RetractableThornDef,
} from '../types';

// ============================================================================
// Procedural Canvas Textures (headless-safe, shared across instances)
// ============================================================================

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSpiderAbdomenTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep obsidian-violet base carapace
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#0e0b1a');
  bg.addColorStop(0.5, '#19132e');
  bg.addColorStop(1, '#0b0814');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Bioluminescent lilac-violet dorsal veins & hourglass runes
  ctx.strokeStyle = 'rgba(182, 125, 255, 0.82)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const x = 24 + i * 42;
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.bezierCurveTo(x + 14, 88, x - 14, 168, x + 4, 234);
    ctx.stroke();
  }

  // Glowing lilac dorsal diamond motif
  ctx.fillStyle = 'rgba(210, 165, 255, 0.86)';
  for (let y = 52; y <= 192; y += 64) {
    ctx.beginPath();
    ctx.moveTo(128, y - 22);
    ctx.lineTo(148, y);
    ctx.lineTo(128, y + 22);
    ctx.lineTo(108, y);
    ctx.closePath();
    ctx.fill();
  }

  // Fine branching capillary filaments
  ctx.strokeStyle = 'rgba(145, 92, 230, 0.45)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 24; i++) {
    const sx = (i * 47) % 256;
    const sy = (i * 83) % 240;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + ((i % 2 === 0 ? 1 : -1) * 26), sy + 18);
    ctx.stroke();
  }

  return finalizeTexture(canvas);
}

function createCrateTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep forest amber-timber base
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#3a2417');
  grad.addColorStop(0.5, '#4d301d');
  grad.addColorStop(1, '#2b180e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Carved timber planks
  ctx.strokeStyle = 'rgba(18, 9, 4, 0.72)';
  ctx.lineWidth = 4;
  for (let y = 32; y < 256; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Outer carved bevel border
  ctx.strokeStyle = '#6c4527';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 238);

  // Luminous golden sap-rune diamond inlaid in center
  ctx.strokeStyle = '#ffd16b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 42);
  ctx.lineTo(214, 128);
  ctx.lineTo(128, 214);
  ctx.lineTo(42, 128);
  ctx.closePath();
  ctx.stroke();

  const coreGlow = ctx.createRadialGradient(128, 128, 6, 128, 128, 52);
  coreGlow.addColorStop(0, 'rgba(255, 244, 195, 0.96)');
  coreGlow.addColorStop(0.45, 'rgba(255, 196, 84, 0.72)');
  coreGlow.addColorStop(1, 'rgba(255, 160, 42, 0)');
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(128, 128, 52, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas);
}

function createBombTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2a1638');
  grad.addColorStop(0.5, '#3b1c45');
  grad.addColorStop(1, '#1c0f29');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Glowing volatile fungal veins & spore blisters
  ctx.strokeStyle = 'rgba(255, 168, 72, 0.85)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 8; i++) {
    const x = 16 + i * 32;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (i % 2 === 0 ? 18 : -18), 128, x, 256);
    ctx.stroke();
  }

  for (let i = 0; i < 14; i++) {
    const cx = (i * 59 + 24) % 236;
    const cy = (i * 91 + 36) % 210;
    const r = 8 + (i % 3) * 5;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0, 'rgba(255, 240, 175, 0.95)');
    g.addColorStop(0.55, 'rgba(255, 124, 58, 0.72)');
    g.addColorStop(1, 'rgba(255, 70, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas);
}

function createSymbolBadgeTexture(
  symbol: '?' | '!',
  accentHex: string,
  haloRgba: string,
): THREE.CanvasTexture | null {
  const canvas = makeCanvas(128, 128);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 128, 128);

  // Soft dark-rimmed circular glow backing for high silhouette contrast
  const halo = ctx.createRadialGradient(64, 64, 14, 64, 64, 58);
  halo.addColorStop(0, 'rgba(12, 10, 24, 0.88)');
  halo.addColorStop(0.68, haloRgba);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  // Crisp glowing emblem glyph
  ctx.font = 'bold 82px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 16;
  ctx.fillStyle = accentHex;
  ctx.fillText(symbol, 64, 68);

  // Bright core highlight
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff9ee';
  ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText(symbol, 64, 67);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Internal Visual Rig Structures
// ============================================================================

interface ArticulatedLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  side: -1 | 1;
  index: number; // 0..3 front-to-back
  baseHipY: number;
  baseHipYaw: number;
  baseHipRoll: number;
}

interface SpiderVisual {
  id: string;
  def: EnemySpawnDef;
  root: THREE.Group;
  facingGroup: THREE.Group;
  bodyGroup: THREE.Group;
  abdomenMesh: THREE.Mesh;
  legs: ArticulatedLeg[];
  eyeMat: THREE.MeshStandardNodeMaterial;
  lureBadge: THREE.Mesh;
  alertBadge: THREE.Mesh;
  squashRing: THREE.Mesh;
  squashRingMat: THREE.MeshBasicNodeMaterial;
  currentYaw: number;
  localDefeatTime: number;
  wasDefeated: boolean;
}

interface BeetleVisual {
  id: string;
  def: EnemySpawnDef;
  root: THREE.Group;
  facingGroup: THREE.Group;
  bodyGroup: THREE.Group;
  shieldGroup: THREE.Group;
  shieldRimMat: THREE.MeshStandardNodeMaterial;
  wingLeft: THREE.Group;
  wingRight: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardNodeMaterial;
  legs: THREE.Group[];
  currentYaw: number;
  wingOpen: number;
}

interface BossPlateVisual {
  group: THREE.Group;
  slabMat: THREE.MeshStandardNodeMaterial;
  crackMesh: THREE.Mesh;
  shatterProgress: number;
}

interface BossVisual {
  id: string;
  def: EnemySpawnDef;
  root: THREE.Group;
  facingGroup: THREE.Group;
  bodyGroup: THREE.Group;
  crownGroup: THREE.Group;
  legs: ArticulatedLeg[];
  plates: BossPlateVisual[];
  bodyMat: THREE.MeshStandardNodeMaterial;
  abdomenMat: THREE.MeshStandardNodeMaterial;
  eyeMat: THREE.MeshStandardNodeMaterial;
  silkCrownMat: THREE.MeshStandardNodeMaterial;
  chargeAura: THREE.Mesh;
  chargeAuraMat: THREE.MeshBasicNodeMaterial;
  lureBadge: THREE.Mesh;
  purifyGroup: THREE.Group;
  purifyHalo: THREE.Mesh;
  purifyPillar: THREE.Mesh;
  purifyMat: THREE.MeshBasicNodeMaterial;
  currentYaw: number;
  localDefeatTime: number;
  wasDefeated: boolean;
}

interface CrateVisual {
  id: string;
  def: DropCrateDef;
  crateGroup: THREE.Group;
  crateMesh: THREE.Mesh;
  crateMat: THREE.MeshStandardNodeMaterial;
  tetherGroup: THREE.Group;
  tetherMat: THREE.MeshStandardNodeMaterial;
  sproutGroup: THREE.Group;
  sproutMat: THREE.MeshStandardNodeMaterial;
  landingGroup: THREE.Group;
  landingOuterMat: THREE.MeshBasicNodeMaterial;
  landingInnerMat: THREE.MeshBasicNodeMaterial;
  landingRingOuter: THREE.Mesh;
  landingRingInner: THREE.Mesh;
}

interface BombNestVisual {
  id: string;
  def: BombNestDef;
  root: THREE.Group;
  coreMat: THREE.MeshStandardNodeMaterial;
  regrowBud: THREE.Mesh;
}

interface BombVisual {
  root: THREE.Group;
  bulbGroup: THREE.Group;
  bulbMesh: THREE.Mesh;
  bulbMat: THREE.MeshStandardNodeMaterial;
  sparkMesh: THREE.Mesh;
  auraMesh: THREE.Mesh;
  auraMat: THREE.MeshBasicNodeMaterial;
  blastGroup: THREE.Group;
  blastSphere: THREE.Mesh;
  blastRing: THREE.Mesh;
  blastMat: THREE.MeshBasicNodeMaterial;
  assignedBombId: string | null;
  usedFrame: number;
  pulsePhase: number;
  rollAngle: number;
  lastActive: boolean;
  lastX: number;
  lastY: number;
  flashTimer: number;
}

interface ThornVisual {
  id: string;
  def: RetractableThornDef;
  root: THREE.Group;
  riftGroup: THREE.Group;
  riftGlowMat: THREE.MeshStandardNodeMaterial;
  spikeCluster: THREE.Group;
  spikeMat: THREE.MeshStandardNodeMaterial;
}

interface BellVisual {
  id: string;
  def: AcousticBellDef;
  root: THREE.Group;
  swingPivot: THREE.Group;
  clapperPivot: THREE.Group;
  bellMat: THREE.MeshStandardNodeMaterial;
  clapperMat: THREE.MeshStandardNodeMaterial;
  waveRings: THREE.Mesh[];
  waveRingMats: THREE.MeshBasicNodeMaterial[];
}

// ============================================================================
// EnemyVisuals — Shared Geometries & NodeMaterials, Zero Per-Frame Allocations
// ============================================================================

export class EnemyVisuals {
  public readonly group: THREE.Group;

  private readonly spiders: SpiderVisual[] = [];
  private readonly beetles: BeetleVisual[] = [];
  private readonly bosses: BossVisual[] = [];
  private readonly crates: CrateVisual[] = [];
  private readonly bombNests: BombNestVisual[] = [];
  private readonly bombPool: BombVisual[] = [];
  private readonly thorns: ThornVisual[] = [];
  private readonly bells: BellVisual[] = [];

  // Shared Geometries & Materials
  private readonly sharedObsidianMat: THREE.MeshStandardNodeMaterial;
  private readonly sharedChitinJointMat: THREE.MeshStandardNodeMaterial;
  private readonly sharedSpiderAbdomenMat: THREE.MeshStandardNodeMaterial;
  private readonly sharedLureBadgeMat: THREE.MeshBasicNodeMaterial;
  private readonly sharedAlertBadgeMat: THREE.MeshBasicNodeMaterial;
  private readonly sharedWoodFrameMat: THREE.MeshStandardNodeMaterial;
  private readonly sharedBombSparkMat: THREE.MeshStandardNodeMaterial;
  private readonly sharedBombNestCupMat: THREE.MeshStandardNodeMaterial;
  private readonly sharedBombGeo: THREE.SphereGeometry;
  private readonly sharedBombStemGeo: THREE.ConeGeometry;
  private readonly sharedBlastSphereGeo: THREE.SphereGeometry;
  private readonly sharedBlastRingGeo: THREE.TorusGeometry;
  private readonly sharedBombTex: THREE.CanvasTexture | null;

  private readonly disposables: { dispose: () => void }[] = [];
  private frameCounter = 0;

  // Scratch Color objects to guarantee 0 allocations in update()
  private readonly scratchColorA = new THREE.Color();
  private readonly scratchColorB = new THREE.Color();

  constructor(level: LevelData) {
    this.group = new THREE.Group();
    this.group.name = 'enemy_visuals_root';

    // --- Shared Procedural Textures ---
    const abdomenTex = createSpiderAbdomenTexture();
    const crateTex = createCrateTexture();
    this.sharedBombTex = createBombTexture();
    const lureTex = createSymbolBadgeTexture('?', '#ffbe4d', 'rgba(255, 179, 71, 0.45)');
    const alertTex = createSymbolBadgeTexture('!', '#ff3355', 'rgba(255, 48, 84, 0.5)');

    for (const tex of [abdomenTex, crateTex, this.sharedBombTex, lureTex, alertTex]) {
      if (tex) this.disposables.push(tex);
    }

    // --- Shared Materials (100% WebGPU NodeMaterials, 0 GLSL/ShaderMaterial) ---
    this.sharedObsidianMat = new THREE.MeshStandardNodeMaterial({
      color: 0x161428,
      roughness: 0.34,
      metalness: 0.3,
      emissive: 0x1d1238,
      emissiveIntensity: 0.32,
    });

    this.sharedChitinJointMat = new THREE.MeshStandardNodeMaterial({
      color: 0x261d42,
      roughness: 0.42,
      metalness: 0.2,
      emissive: 0x7645c9,
      emissiveIntensity: 0.55,
    });

    this.sharedSpiderAbdomenMat = new THREE.MeshStandardNodeMaterial({
      color: abdomenTex ? 0xffffff : 0x23173a,
      ...(abdomenTex ? { map: abdomenTex } : {}),
      roughness: 0.38,
      metalness: 0.18,
      emissive: 0x6f3fd1,
      emissiveIntensity: 0.62,
    });

    this.sharedLureBadgeMat = new THREE.MeshBasicNodeMaterial({
      ...(lureTex ? { map: lureTex } : {}),
      color: 0xffd27a,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.sharedAlertBadgeMat = new THREE.MeshBasicNodeMaterial({
      ...(alertTex ? { map: alertTex } : {}),
      color: 0xff5470,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.sharedWoodFrameMat = new THREE.MeshStandardNodeMaterial({
      color: 0x2b1910,
      roughness: 0.78,
      metalness: 0.08,
      emissive: 0x2a1406,
      emissiveIntensity: 0.2,
    });

    this.sharedBombSparkMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      emissive: 0xffe066,
      emissiveIntensity: 3.0,
      roughness: 0.1,
    });

    this.sharedBombNestCupMat = new THREE.MeshStandardNodeMaterial({
      color: 0x1e1836,
      roughness: 0.72,
      metalness: 0.08,
      emissive: 0x301748,
      emissiveIntensity: 0.42,
    });

    this.disposables.push(
      this.sharedObsidianMat,
      this.sharedChitinJointMat,
      this.sharedSpiderAbdomenMat,
      this.sharedLureBadgeMat,
      this.sharedAlertBadgeMat,
      this.sharedWoodFrameMat,
      this.sharedBombSparkMat,
      this.sharedBombNestCupMat,
    );

    // --- Shared Geometries ---
    const unitSphereGeo = new THREE.SphereGeometry(1, 16, 14);
    const lowSphereGeo = new THREE.SphereGeometry(1, 10, 8);
    const legUpperGeo = new THREE.CapsuleGeometry(0.055, 0.36, 4, 8);
    const legLowerGeo = new THREE.ConeGeometry(0.05, 0.46, 7);
    const badgeGeo = new THREE.PlaneGeometry(0.62, 0.62);
    const squashRingGeo = new THREE.TorusGeometry(0.65, 0.04, 8, 28);

    const crateBoxGeo = new THREE.BoxGeometry(1, 1, 0.92);
    const crateFrameBarGeo = new THREE.BoxGeometry(1.06, 0.1, 0.98);
    const tetherRopeGeo = new THREE.CylinderGeometry(0.036, 0.045, 0.72, 8);
    const tetherKnotGeo = new THREE.TorusGeometry(0.11, 0.035, 8, 16);
    const sproutGeo = new THREE.OctahedronGeometry(0.38, 1);
    const landingOuterGeo = new THREE.RingGeometry(0.58, 0.74, 32);
    const landingInnerGeo = new THREE.RingGeometry(0.24, 0.33, 24);

    this.sharedBombGeo = new THREE.SphereGeometry(1, 16, 14);
    this.sharedBombStemGeo = new THREE.ConeGeometry(0.28, 0.46, 7);
    this.sharedBlastSphereGeo = new THREE.SphereGeometry(1, 16, 12);
    this.sharedBlastRingGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 32);

    const thornBaseGeo = new THREE.BoxGeometry(1, 0.24, 0.9);
    const thornSlitGeo = new THREE.BoxGeometry(0.92, 0.08, 0.32);
    const thornSpikeGeo = new THREE.ConeGeometry(0.11, 1.0, 7);

    // Sculpted Ori-style flared botanical bell via LatheGeometry (1 mesh!)
    const bellProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.02, 0.42),
      new THREE.Vector2(0.16, 0.36),
      new THREE.Vector2(0.22, 0.18),
      new THREE.Vector2(0.26, -0.06),
      new THREE.Vector2(0.36, -0.28),
      new THREE.Vector2(0.41, -0.35),
      new THREE.Vector2(0.34, -0.36),
      new THREE.Vector2(0.24, -0.18),
    ];
    const bellDomeGeo = new THREE.LatheGeometry(bellProfile, 20);
    const bellWaveGeo = new THREE.TorusGeometry(0.5, 0.024, 8, 36);

    const beetleShieldGeo = new THREE.CylinderGeometry(0.54, 0.62, 0.88, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84);
    const beetleHornGeo = new THREE.ConeGeometry(0.08, 0.42, 7);
    const beetleWingGeo = new THREE.SphereGeometry(0.48, 12, 10, 0, Math.PI, 0, Math.PI);
    const beetleCoreGeo = new THREE.OctahedronGeometry(0.32, 1);

    const bossPlateGeo = new THREE.BoxGeometry(0.62, 0.22, 0.56);
    const bossCrackGeo = new THREE.BoxGeometry(0.66, 0.07, 0.14);
    const bossAntlerGeo = new THREE.CylinderGeometry(0.04, 0.11, 1.25, 7);
    const bossChargeAuraGeo = new THREE.ConeGeometry(1.4, 2.5, 16, 1, true);
    const bossPurifyHaloGeo = new THREE.RingGeometry(1.1, 2.2, 40);
    const bossPurifyPillarGeo = new THREE.CylinderGeometry(1.15, 1.65, 9.0, 18, 1, true);

    this.disposables.push(
      unitSphereGeo,
      lowSphereGeo,
      legUpperGeo,
      legLowerGeo,
      badgeGeo,
      squashRingGeo,
      crateBoxGeo,
      crateFrameBarGeo,
      tetherRopeGeo,
      tetherKnotGeo,
      sproutGeo,
      landingOuterGeo,
      landingInnerGeo,
      this.sharedBombGeo,
      this.sharedBombStemGeo,
      this.sharedBlastSphereGeo,
      this.sharedBlastRingGeo,
      thornBaseGeo,
      thornSlitGeo,
      thornSpikeGeo,
      bellDomeGeo,
      bellWaveGeo,
      beetleShieldGeo,
      beetleHornGeo,
      beetleWingGeo,
      beetleCoreGeo,
      bossPlateGeo,
      bossCrackGeo,
      bossAntlerGeo,
      bossChargeAuraGeo,
      bossPurifyHaloGeo,
      bossPurifyPillarGeo,
    );

    // --- 1. Build Enemies (Spiders, Shield Beetles & Boss "Tecelã-Raiz") ---
    for (const def of level.enemies) {
      if (def.kind === 'spider') {
        this.spiders.push(
          this.buildSpider(
            def,
            unitSphereGeo,
            lowSphereGeo,
            legUpperGeo,
            legLowerGeo,
            badgeGeo,
            squashRingGeo,
          ),
        );
      } else if (def.kind === 'shieldBeetle') {
        this.beetles.push(
          this.buildShieldBeetle(
            def,
            unitSphereGeo,
            lowSphereGeo,
            beetleShieldGeo,
            beetleHornGeo,
            beetleWingGeo,
            beetleCoreGeo,
            legLowerGeo,
          ),
        );
      } else if (def.kind === 'boss') {
        this.bosses.push(
          this.buildBoss(
            def,
            unitSphereGeo,
            lowSphereGeo,
            legUpperGeo,
            legLowerGeo,
            bossPlateGeo,
            bossCrackGeo,
            bossAntlerGeo,
            bossChargeAuraGeo,
            bossPurifyHaloGeo,
            bossPurifyPillarGeo,
            badgeGeo,
            abdomenTex,
          ),
        );
      }
    }

    // --- 2. Build Drop Crates / Heavy Runic Sap-Fruits + Ground Landing Rings ---
    for (const def of level.dropCrates) {
      this.crates.push(
        this.buildCrate(
          def,
          crateTex,
          crateBoxGeo,
          crateFrameBarGeo,
          tetherRopeGeo,
          tetherKnotGeo,
          sproutGeo,
          landingOuterGeo,
          landingInnerGeo,
        ),
      );
    }

    // --- 3. Build Bomb Nests & Pre-Allocated Living Bomb Pool ---
    for (const def of level.bombNests) {
      this.bombNests.push(this.buildBombNest(def, unitSphereGeo, thornSpikeGeo));
    }
    const poolSize = Math.max(8, level.bombNests.length * 2 + 4);
    for (let i = 0; i < poolSize; i++) {
      this.bombPool.push(this.buildPooledBomb());
    }

    // --- 4. Build Retractable Thorns ---
    for (const def of level.retractableThorns) {
      this.thorns.push(
        this.buildRetractableThorn(def, thornBaseGeo, thornSlitGeo, thornSpikeGeo),
      );
    }

    // --- 5. Build Acoustic Bells ---
    for (const def of level.acousticBells) {
      this.bells.push(
        this.buildAcousticBell(def, bellDomeGeo, lowSphereGeo, tetherRopeGeo, bellWaveGeo),
      );
    }
  }

  // ==========================================================================
  // Rig Builders
  // ==========================================================================

  private buildArticulatedSpiderLegs(
    parent: THREE.Group,
    legUpperGeo: THREE.BufferGeometry,
    legLowerGeo: THREE.BufferGeometry,
    legScale: number,
    matUpper: THREE.MeshStandardNodeMaterial,
    matJoint: THREE.MeshStandardNodeMaterial,
    lowSphereGeo: THREE.BufferGeometry,
  ): ArticulatedLeg[] {
    const legs: ArticulatedLeg[] = [];
    const zOffsets = [0.22, 0.08, -0.08, -0.22];
    const yawAngles = [0.58, 0.18, -0.22, -0.62];

    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1] as const) {
        const hip = new THREE.Group();
        const baseY = 0.42 * legScale;
        hip.position.set(side * 0.24 * legScale, baseY, zOffsets[i] * legScale);
        const baseYaw = side * yawAngles[i];
        const baseRoll = -side * 0.58;
        hip.rotation.set(0, baseYaw, baseRoll);

        // Femur extending outward & slightly upward
        const femur = new THREE.Mesh(legUpperGeo, matUpper);
        femur.scale.setScalar(legScale);
        femur.position.set(side * 0.2 * legScale, 0.1 * legScale, 0);
        femur.rotation.z = -side * 1.15;
        femur.castShadow = true;
        hip.add(femur);

        // Luminous chitin knee joint
        const knee = new THREE.Group();
        knee.position.set(side * 0.4 * legScale, 0.2 * legScale, 0);
        hip.add(knee);

        const jointDot = new THREE.Mesh(lowSphereGeo, matJoint);
        jointDot.scale.setScalar(0.068 * legScale);
        knee.add(jointDot);

        // Tibia / tarsus reaching sharply down to the ground
        const tibia = new THREE.Mesh(legLowerGeo, matUpper);
        tibia.scale.setScalar(legScale);
        tibia.position.set(side * 0.12 * legScale, -0.28 * legScale, 0);
        tibia.rotation.z = Math.PI + side * 0.36;
        tibia.castShadow = true;
        knee.add(tibia);

        parent.add(hip);
        legs.push({
          hip,
          knee,
          side,
          index: i,
          baseHipY: baseY,
          baseHipYaw: baseYaw,
          baseHipRoll: baseRoll,
        });
      }
    }
    return legs;
  }

  private buildSpider(
    def: EnemySpawnDef,
    unitSphereGeo: THREE.SphereGeometry,
    lowSphereGeo: THREE.SphereGeometry,
    legUpperGeo: THREE.BufferGeometry,
    legLowerGeo: THREE.BufferGeometry,
    badgeGeo: THREE.PlaneGeometry,
    squashRingGeo: THREE.TorusGeometry,
  ): SpiderVisual {
    const root = new THREE.Group();
    root.name = `enemy_spider_${def.id}`;
    root.position.set(def.x, def.y, 0);
    this.group.add(root);

    const facingGroup = new THREE.Group();
    const initialYaw = (def.facing ?? -1) === 1 ? 1.24 : -1.24;
    facingGroup.rotation.y = initialYaw;
    root.add(facingGroup);

    const bodyGroup = new THREE.Group();
    facingGroup.add(bodyGroup);

    // Obsidian cephalothorax (front)
    const cephalo = new THREE.Mesh(unitSphereGeo, this.sharedObsidianMat);
    cephalo.position.set(0, 0.44, 0.22);
    cephalo.scale.set(0.32, 0.25, 0.34);
    cephalo.castShadow = true;
    cephalo.receiveShadow = true;
    bodyGroup.add(cephalo);

    // Veined bioluminescent lilac abdomen (back)
    const abdomenMesh = new THREE.Mesh(unitSphereGeo, this.sharedSpiderAbdomenMat);
    abdomenMesh.position.set(0, 0.56, -0.34);
    abdomenMesh.scale.set(0.44, 0.38, 0.54);
    abdomenMesh.castShadow = true;
    abdomenMesh.receiveShadow = true;
    bodyGroup.add(abdomenMesh);

    // 6 Glowing Cluster Eyes (unique per spider so alert/lured colors shift cleanly)
    const eyeMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      emissive: 0xff4578,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    });
    this.disposables.push(eyeMat);

    const eyeOffsets: [number, number, number, number][] = [
      [-0.08, 0.49, 0.52, 0.056],
      [0.08, 0.49, 0.52, 0.056],
      [-0.17, 0.46, 0.47, 0.042],
      [0.17, 0.46, 0.47, 0.042],
      [-0.12, 0.56, 0.48, 0.036],
      [0.12, 0.56, 0.48, 0.036],
    ];
    for (const [ex, ey, ez, er] of eyeOffsets) {
      const eye = new THREE.Mesh(lowSphereGeo, eyeMat);
      eye.position.set(ex, ey, ez);
      eye.scale.setScalar(er);
      bodyGroup.add(eye);
    }

    // Twin front chelicerae mandibles
    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(legLowerGeo, this.sharedChitinJointMat);
      fang.position.set(side * 0.1, 0.32, 0.52);
      fang.scale.set(0.45, 0.38, 0.45);
      fang.rotation.set(0.32, 0, Math.PI - side * 0.25);
      bodyGroup.add(fang);
    }

    // 8 Articulated 2-Segment Legs
    const legs = this.buildArticulatedSpiderLegs(
      bodyGroup,
      legUpperGeo,
      legLowerGeo,
      1.05,
      this.sharedObsidianMat,
      this.sharedChitinJointMat,
      lowSphereGeo,
    );

    // Floating Indicator Quads: ? (amber lured) and ! (crimson alert)
    const lureBadge = new THREE.Mesh(badgeGeo, this.sharedLureBadgeMat);
    lureBadge.position.set(0, 1.48, 0.25);
    lureBadge.visible = false;
    root.add(lureBadge);

    const alertBadge = new THREE.Mesh(badgeGeo, this.sharedAlertBadgeMat);
    alertBadge.position.set(0, 1.52, 0.25);
    alertBadge.visible = false;
    root.add(alertBadge);

    // Pooled silk-burst squash ring when crushed
    const squashRingMat = new THREE.MeshBasicNodeMaterial({
      color: 0xdcb8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(squashRingMat);
    const squashRing = new THREE.Mesh(squashRingGeo, squashRingMat);
    squashRing.rotation.x = Math.PI * 0.5;
    squashRing.position.set(0, 0.08, 0);
    squashRing.visible = false;
    root.add(squashRing);

    return {
      id: def.id,
      def,
      root,
      facingGroup,
      bodyGroup,
      abdomenMesh,
      legs,
      eyeMat,
      lureBadge,
      alertBadge,
      squashRing,
      squashRingMat,
      currentYaw: initialYaw,
      localDefeatTime: 0,
      wasDefeated: false,
    };
  }

  private buildShieldBeetle(
    def: EnemySpawnDef,
    unitSphereGeo: THREE.SphereGeometry,
    lowSphereGeo: THREE.SphereGeometry,
    shieldGeo: THREE.BufferGeometry,
    hornGeo: THREE.BufferGeometry,
    wingGeo: THREE.BufferGeometry,
    coreGeo: THREE.BufferGeometry,
    legGeo: THREE.BufferGeometry,
  ): BeetleVisual {
    const root = new THREE.Group();
    root.name = `enemy_beetle_${def.id}`;
    root.position.set(def.x, def.y, 0);
    this.group.add(root);

    const facingGroup = new THREE.Group();
    const initialYaw = (def.facing ?? -1) === 1 ? 1.32 : -1.32;
    facingGroup.rotation.y = initialYaw;
    root.add(facingGroup);

    const bodyGroup = new THREE.Group();
    facingGroup.add(bodyGroup);

    const armorMat = new THREE.MeshStandardNodeMaterial({
      color: 0x15223d,
      roughness: 0.26,
      metalness: 0.55,
      emissive: 0x13284f,
      emissiveIntensity: 0.45,
    });
    const shieldRimMat = new THREE.MeshStandardNodeMaterial({
      color: 0x7bc2ff,
      roughness: 0.2,
      metalness: 0.35,
      emissive: 0x4aa8ff,
      emissiveIntensity: 1.85,
    });
    const coreMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffe4a8,
      roughness: 0.14,
      metalness: 0.1,
      emissive: 0xff9e44,
      emissiveIntensity: 1.2,
    });
    this.disposables.push(armorMat, shieldRimMat, coreMat);

    // Armored lower torso chassis
    const chassis = new THREE.Mesh(unitSphereGeo, armorMat);
    chassis.position.set(0, 0.46, 0);
    chassis.scale.set(0.46, 0.32, 0.62);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyGroup.add(chassis);

    // Imposing Front Obsidian-Blue Carapace Shield & Twin Horns
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(0, 0.56, 0.36);
    bodyGroup.add(shieldGroup);

    const shieldPlate = new THREE.Mesh(shieldGeo, armorMat);
    shieldPlate.position.set(0, 0, -0.05);
    shieldPlate.castShadow = true;
    shieldPlate.receiveShadow = true;
    shieldGroup.add(shieldPlate);

    // Luminous sapphire vertical rune crest down the shield center
    const crest = new THREE.Mesh(hornGeo, shieldRimMat);
    crest.position.set(0, 0.04, 0.52);
    crest.scale.set(1.15, 1.45, 0.5);
    shieldGroup.add(crest);

    // Twin armored beetle mandible horns protruding forward
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, shieldRimMat);
      horn.position.set(side * 0.28, 0.28, 0.46);
      horn.rotation.set(0.82, side * 0.22, -side * 0.26);
      horn.castShadow = true;
      shieldGroup.add(horn);

      const eye = new THREE.Mesh(lowSphereGeo, shieldRimMat);
      eye.position.set(side * 0.26, 0.08, 0.48);
      eye.scale.setScalar(0.068);
      shieldGroup.add(eye);
    }

    // Hinged Dorsal Shell Wings (Elytra) — open wide during 'exposed'!
    const wingLeft = new THREE.Group();
    wingLeft.position.set(0.18, 0.72, -0.02);
    const wingLMesh = new THREE.Mesh(wingGeo, armorMat);
    wingLMesh.scale.set(0.85, 0.72, 1.15);
    wingLMesh.rotation.y = Math.PI * 0.5;
    wingLMesh.castShadow = true;
    wingLeft.add(wingLMesh);
    bodyGroup.add(wingLeft);

    const wingRight = new THREE.Group();
    wingRight.position.set(-0.18, 0.72, -0.02);
    const wingRMesh = new THREE.Mesh(wingGeo, armorMat);
    wingRMesh.scale.set(0.85, 0.72, 1.15);
    wingRMesh.rotation.y = -Math.PI * 0.5;
    wingRMesh.castShadow = true;
    wingRight.add(wingRMesh);
    bodyGroup.add(wingRight);

    // Exposed Luminous Amber-Violet Dorsal Core nestled beneath the wings
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0.68, -0.14);
    coreMesh.scale.set(0.92, 0.85, 1.15);
    bodyGroup.add(coreMesh);

    // 6 Sturdy Armored Beetle Legs
    const legs: THREE.Group[] = [];
    const legZ = [0.24, -0.04, -0.32];
    for (let i = 0; i < 3; i++) {
      for (const side of [-1, 1]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.38, 0.34, legZ[i]);
        const seg = new THREE.Mesh(legGeo, armorMat);
        seg.position.set(side * 0.14, -0.18, 0);
        seg.scale.set(1.25, 0.82, 1.25);
        seg.rotation.z = Math.PI + side * 0.42;
        seg.castShadow = true;
        legPivot.add(seg);
        bodyGroup.add(legPivot);
        legs.push(legPivot);
      }
    }

    return {
      id: def.id,
      def,
      root,
      facingGroup,
      bodyGroup,
      shieldGroup,
      shieldRimMat,
      wingLeft,
      wingRight,
      coreMesh,
      coreMat,
      legs,
      currentYaw: initialYaw,
      wingOpen: 0,
    };
  }

  private buildBoss(
    def: EnemySpawnDef,
    unitSphereGeo: THREE.SphereGeometry,
    lowSphereGeo: THREE.SphereGeometry,
    legUpperGeo: THREE.BufferGeometry,
    legLowerGeo: THREE.BufferGeometry,
    bossPlateGeo: THREE.BoxGeometry,
    bossCrackGeo: THREE.BoxGeometry,
    bossAntlerGeo: THREE.CylinderGeometry,
    bossChargeAuraGeo: THREE.ConeGeometry,
    bossPurifyHaloGeo: THREE.RingGeometry,
    bossPurifyPillarGeo: THREE.CylinderGeometry,
    badgeGeo: THREE.PlaneGeometry,
    abdomenTex: THREE.CanvasTexture | null,
  ): BossVisual {
    const root = new THREE.Group();
    root.name = `enemy_boss_${def.id}`;
    root.position.set(def.x, def.y, 0);
    this.group.add(root);

    const facingGroup = new THREE.Group();
    const initialYaw = (def.facing ?? -1) === 1 ? 1.04 : -1.04;
    facingGroup.rotation.y = initialYaw;
    root.add(facingGroup);

    const bodyGroup = new THREE.Group();
    facingGroup.add(bodyGroup);

    // Unique boss materials so charging glow & golden purification animate cleanly!
    const bodyMat = new THREE.MeshStandardNodeMaterial({
      color: 0x151026,
      roughness: 0.36,
      metalness: 0.32,
      emissive: 0x2a144d,
      emissiveIntensity: 0.45,
    });
    const abdomenMat = new THREE.MeshStandardNodeMaterial({
      color: abdomenTex ? 0xffffff : 0x201338,
      ...(abdomenTex ? { map: abdomenTex } : {}),
      roughness: 0.38,
      metalness: 0.22,
      emissive: 0x7b3fe4,
      emissiveIntensity: 0.8,
    });
    const eyeMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      emissive: 0xff3b6e,
      emissiveIntensity: 3.1,
      roughness: 0.1,
    });
    const silkCrownMat = new THREE.MeshStandardNodeMaterial({
      color: 0xe6d4ff,
      roughness: 0.25,
      metalness: 0.15,
      emissive: 0xb784ff,
      emissiveIntensity: 2.0,
    });
    this.disposables.push(bodyMat, abdomenMat, eyeMat, silkCrownMat);

    // Imposing ~2.6x Matriarch Scale!
    const S = 2.55;

    // Towering Cephalothorax
    const cephalo = new THREE.Mesh(unitSphereGeo, bodyMat);
    cephalo.position.set(0, 0.56 * S, 0.26 * S);
    cephalo.scale.set(0.38 * S, 0.3 * S, 0.42 * S);
    cephalo.castShadow = true;
    cephalo.receiveShadow = true;
    bodyGroup.add(cephalo);

    // Massive Veined Matriarch Abdomen
    const abdomen = new THREE.Mesh(unitSphereGeo, abdomenMat);
    abdomen.position.set(0, 0.72 * S, -0.4 * S);
    abdomen.scale.set(0.56 * S, 0.48 * S, 0.68 * S);
    abdomen.castShadow = true;
    abdomen.receiveShadow = true;
    bodyGroup.add(abdomen);

    // 6 Intense Boss Cluster Eyes
    const bossEyes: [number, number, number, number][] = [
      [-0.11 * S, 0.62 * S, 0.63 * S, 0.068 * S],
      [0.11 * S, 0.62 * S, 0.63 * S, 0.068 * S],
      [-0.22 * S, 0.57 * S, 0.56 * S, 0.05 * S],
      [0.22 * S, 0.57 * S, 0.56 * S, 0.05 * S],
      [-0.14 * S, 0.71 * S, 0.58 * S, 0.044 * S],
      [0.14 * S, 0.71 * S, 0.58 * S, 0.044 * S],
    ];
    for (const [ex, ey, ez, er] of bossEyes) {
      const eye = new THREE.Mesh(lowSphereGeo, eyeMat);
      eye.position.set(ex, ey, ez);
      eye.scale.setScalar(er);
      bodyGroup.add(eye);
    }

    // Crown of Twisted Roots & Luminous Silk Filaments
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.84 * S, 0.08 * S);
    bodyGroup.add(crownGroup);

    const crownConfigs = [
      { x: 0, y: 0.42, z: -0.1, rx: -0.25, rz: 0, s: 1.15 },
      { x: -0.48, y: 0.34, z: -0.02, rx: -0.15, rz: 0.48, s: 0.96 },
      { x: 0.48, y: 0.34, z: -0.02, rx: -0.15, rz: -0.48, s: 0.96 },
      { x: -0.82, y: 0.14, z: -0.16, rx: -0.22, rz: 0.82, s: 0.82 },
      { x: 0.82, y: 0.14, z: -0.16, rx: -0.22, rz: -0.82, s: 0.82 },
    ];
    for (const cfg of crownConfigs) {
      const horn = new THREE.Mesh(bossAntlerGeo, bodyMat);
      horn.position.set(cfg.x, cfg.y, cfg.z);
      horn.rotation.set(cfg.rx, 0, cfg.rz);
      horn.scale.setScalar(cfg.s);
      horn.castShadow = true;
      crownGroup.add(horn);

      const silkTip = new THREE.Mesh(lowSphereGeo, silkCrownMat);
      silkTip.position.set(
        cfg.x - Math.sin(cfg.rz) * 0.62 * cfg.s,
        cfg.y + Math.cos(cfg.rz) * 0.62 * cfg.s,
        cfg.z - 0.12,
      );
      silkTip.scale.setScalar(0.11);
      crownGroup.add(silkTip);
    }

    // 3 Luminous Phase Plates along Dorsal Crest (crack & extinguish 1 -> 2 -> 3!)
    const plates: BossPlateVisual[] = [];
    const platePositions: [number, number, number, number][] = [
      [0, 1.12 * S, -0.06 * S, 0.25],
      [0, 1.24 * S, -0.42 * S, 0.0],
      [0, 1.12 * S, -0.78 * S, -0.32],
    ];
    const darkCrackMat = new THREE.MeshStandardNodeMaterial({
      color: 0x0a0712,
      roughness: 0.9,
      metalness: 0.1,
    });
    this.disposables.push(darkCrackMat);

    for (let i = 0; i < 3; i++) {
      const [px, py, pz, rx] = platePositions[i];
      const pGroup = new THREE.Group();
      pGroup.position.set(px, py, pz);
      pGroup.rotation.x = rx;

      const slabMat = new THREE.MeshStandardNodeMaterial({
        color: 0xffd89c,
        roughness: 0.2,
        metalness: 0.25,
        emissive: i === 2 ? 0xff4f8b : 0xffb347,
        emissiveIntensity: 2.5,
      });
      this.disposables.push(slabMat);

      const slab = new THREE.Mesh(bossPlateGeo, slabMat);
      slab.castShadow = true;
      pGroup.add(slab);

      const crackMesh = new THREE.Mesh(bossCrackGeo, darkCrackMat);
      crackMesh.position.set(0, 0.11, 0);
      crackMesh.rotation.y = i % 2 === 0 ? 0.42 : -0.42;
      crackMesh.visible = false;
      pGroup.add(crackMesh);

      bodyGroup.add(pGroup);
      plates.push({
        group: pGroup,
        slabMat,
        crackMesh,
        shatterProgress: 0,
      });
    }

    // 8 Long Articulated Boss Legs
    const legs = this.buildArticulatedSpiderLegs(
      bodyGroup,
      legUpperGeo,
      legLowerGeo,
      S * 0.92,
      bodyMat,
      silkCrownMat,
      lowSphereGeo,
    );

    // Charging Forward Shock-Aura Cone
    const chargeAuraMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    chargeAuraMat.colorNode = color(0xff2e5c).mul(float(2.8));
    this.disposables.push(chargeAuraMat);

    const chargeAura = new THREE.Mesh(bossChargeAuraGeo, chargeAuraMat);
    chargeAura.position.set(0, 1.35, 1.45);
    chargeAura.rotation.x = -Math.PI * 0.5;
    chargeAura.visible = false;
    facingGroup.add(chargeAura);

    // Floating ? Lure Badge for Boss Phase 1 lure readability
    const lureBadge = new THREE.Mesh(badgeGeo, this.sharedLureBadgeMat);
    lureBadge.position.set(0, 3.65, 0.4);
    lureBadge.scale.setScalar(1.35);
    lureBadge.visible = false;
    root.add(lureBadge);

    // Golden Purification Sequence VFX (on 'defeated')
    const purifyGroup = new THREE.Group();
    purifyGroup.visible = false;
    root.add(purifyGroup);

    const purifyMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    purifyMat.colorNode = color(0xffe184).mul(float(2.5));
    this.disposables.push(purifyMat);

    const purifyHalo = new THREE.Mesh(bossPurifyHaloGeo, purifyMat);
    purifyHalo.rotation.x = -Math.PI * 0.5;
    purifyHalo.position.set(0, 0.14, 0);
    purifyGroup.add(purifyHalo);

    const purifyPillar = new THREE.Mesh(bossPurifyPillarGeo, purifyMat);
    purifyPillar.position.set(0, 4.4, 0);
    purifyGroup.add(purifyPillar);

    return {
      id: def.id,
      def,
      root,
      facingGroup,
      bodyGroup,
      crownGroup,
      legs,
      plates,
      bodyMat,
      abdomenMat,
      eyeMat,
      silkCrownMat,
      chargeAura,
      chargeAuraMat,
      lureBadge,
      purifyGroup,
      purifyHalo,
      purifyPillar,
      purifyMat,
      currentYaw: initialYaw,
      localDefeatTime: 0,
      wasDefeated: false,
    };
  }

  private buildCrate(
    def: DropCrateDef,
    crateTex: THREE.CanvasTexture | null,
    crateBoxGeo: THREE.BoxGeometry,
    crateFrameBarGeo: THREE.BoxGeometry,
    tetherRopeGeo: THREE.CylinderGeometry,
    tetherKnotGeo: THREE.TorusGeometry,
    sproutGeo: THREE.OctahedronGeometry,
    landingOuterGeo: THREE.RingGeometry,
    landingInnerGeo: THREE.RingGeometry,
  ): CrateVisual {
    const accent = def.color ?? 0xffc864;

    const crateGroup = new THREE.Group();
    crateGroup.name = `drop_crate_${def.id}`;
    crateGroup.position.set(def.spawnX, def.spawnY, 0);
    this.group.add(crateGroup);

    const crateMat = new THREE.MeshStandardNodeMaterial({
      color: crateTex ? 0xffffff : 0x5c3922,
      ...(crateTex ? { map: crateTex } : {}),
      roughness: 0.62,
      metalness: 0.12,
      emissive: accent,
      emissiveIntensity: 0.65,
    });
    const tetherMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffe49c,
      roughness: 0.3,
      metalness: 0.1,
      emissive: accent,
      emissiveIntensity: 2.1,
    });
    const sproutMat = new THREE.MeshStandardNodeMaterial({
      color: 0xfff0b8,
      roughness: 0.25,
      metalness: 0.05,
      emissive: 0x9cf7c8,
      emissiveIntensity: 2.2,
    });
    this.disposables.push(crateMat, tetherMat, sproutMat);

    // Scaled heavy runic wood/sap block
    const crateMesh = new THREE.Mesh(crateBoxGeo, crateMat);
    crateMesh.scale.set(def.w, def.h, Math.min(1.05, def.w * 0.92));
    crateMesh.castShadow = true;
    crateMesh.receiveShadow = true;
    crateGroup.add(crateMesh);

    // Reinforced top & bottom dark timber rim bars
    const topBar = new THREE.Mesh(crateFrameBarGeo, this.sharedWoodFrameMat);
    topBar.position.set(0, def.h * 0.46, 0);
    topBar.scale.set(def.w, 1, Math.min(1.05, def.w * 0.92));
    const botBar = new THREE.Mesh(crateFrameBarGeo, this.sharedWoodFrameMat);
    botBar.position.set(0, -def.h * 0.46, 0);
    botBar.scale.set(def.w, 1, Math.min(1.05, def.w * 0.92));
    crateGroup.add(topBar, botBar);

    // Golden Emissive Vine/Silk Tie Connecting Crate to Overhead Branch
    const tetherGroup = new THREE.Group();
    tetherGroup.position.set(0, def.h * 0.5, 0);
    const rope = new THREE.Mesh(tetherRopeGeo, tetherMat);
    rope.position.set(0, 0.34, 0);
    const knot = new THREE.Mesh(tetherKnotGeo, tetherMat);
    knot.position.set(0, 0.04, 0);
    knot.rotation.x = Math.PI * 0.45;
    tetherGroup.add(rope, knot);
    crateGroup.add(tetherGroup);

    // Luminous Respawn Bud/Sprout (scales 0 -> 1 at branch spawn point)
    const sproutGroup = new THREE.Group();
    sproutGroup.position.set(def.spawnX, def.spawnY, 0);
    sproutGroup.visible = false;
    const sproutCore = new THREE.Mesh(sproutGeo, sproutMat);
    sproutCore.scale.set(def.w * 0.65, def.h * 0.72, def.w * 0.65);
    sproutGroup.add(sproutCore);
    this.group.add(sproutGroup);

    // Ground Impact Landing-Zone Indicator at (landingZoneX, landingZoneY)
    const landingGroup = new THREE.Group();
    landingGroup.position.set(def.landingZoneX, def.landingZoneY + 0.045, 0);
    this.group.add(landingGroup);

    const landingOuterMat = new THREE.MeshBasicNodeMaterial({
      color: accent,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const landingInnerMat = new THREE.MeshBasicNodeMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(landingOuterMat, landingInnerMat);

    const ringRadiusScale = Math.max(0.95, def.w * 1.12);
    const landingRingOuter = new THREE.Mesh(landingOuterGeo, landingOuterMat);
    landingRingOuter.rotation.x = -Math.PI * 0.5;
    landingRingOuter.scale.setScalar(ringRadiusScale);

    const landingRingInner = new THREE.Mesh(landingInnerGeo, landingInnerMat);
    landingRingInner.rotation.x = -Math.PI * 0.5;
    landingRingInner.scale.setScalar(ringRadiusScale);

    landingGroup.add(landingRingOuter, landingRingInner);

    return {
      id: def.id,
      def,
      crateGroup,
      crateMesh,
      crateMat,
      tetherGroup,
      tetherMat,
      sproutGroup,
      sproutMat,
      landingGroup,
      landingOuterMat,
      landingInnerMat,
      landingRingOuter,
      landingRingInner,
    };
  }

  private buildBombNest(
    def: BombNestDef,
    unitSphereGeo: THREE.SphereGeometry,
    petalGeo: THREE.ConeGeometry,
  ): BombNestVisual {
    const root = new THREE.Group();
    root.name = `bomb_nest_${def.id}`;
    root.position.set(def.x, def.y, -0.08);
    this.group.add(root);

    const accent = def.color ?? 0xff9244;

    const cupMat = this.sharedBombNestCupMat;
    const coreMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffe4b8,
      roughness: 0.3,
      metalness: 0.05,
      emissive: accent,
      emissiveIntensity: 1.65,
    });
    this.disposables.push(coreMat);

    // Fungal cup base
    const baseCup = new THREE.Mesh(unitSphereGeo, cupMat);
    baseCup.position.set(0, -0.22, 0);
    baseCup.scale.set(0.58, 0.24, 0.52);
    baseCup.receiveShadow = true;
    root.add(baseCup);

    // 4 Organic fungal fronds cradling the living bomb
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const frond = new THREE.Mesh(petalGeo, cupMat);
      frond.position.set(Math.cos(ang) * 0.36, -0.02, Math.sin(ang) * 0.32);
      frond.scale.set(1.35, 0.58, 1.35);
      frond.rotation.z = -Math.cos(ang) * 0.52;
      frond.rotation.x = Math.sin(ang) * 0.52;
      root.add(frond);
    }

    // Glowing spore bed + regrowing bud inside nest
    const sporeBed = new THREE.Mesh(unitSphereGeo, coreMat);
    sporeBed.position.set(0, -0.1, 0);
    sporeBed.scale.set(0.32, 0.12, 0.32);
    root.add(sporeBed);

    const regrowBud = new THREE.Mesh(unitSphereGeo, coreMat);
    regrowBud.position.set(0, 0.06, 0);
    regrowBud.visible = false;
    root.add(regrowBud);

    return {
      id: def.id,
      def,
      root,
      coreMat,
      regrowBud,
    };
  }

  private buildPooledBomb(): BombVisual {
    const root = new THREE.Group();
    root.visible = false;
    this.group.add(root);

    const bulbGroup = new THREE.Group();
    root.add(bulbGroup);

    const bulbMat = new THREE.MeshStandardNodeMaterial({
      color: this.sharedBombTex ? 0xffffff : 0x452052,
      ...(this.sharedBombTex ? { map: this.sharedBombTex } : {}),
      roughness: 0.36,
      metalness: 0.1,
      emissive: 0xff8a3c,
      emissiveIntensity: 1.4,
    });
    const sparkMat = this.sharedBombSparkMat;
    const auraMat = new THREE.MeshBasicNodeMaterial({
      color: 0xff8b3d,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const blastMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    blastMat.colorNode = color(0xffae4a).mul(float(3.0));

    this.disposables.push(bulbMat, auraMat, blastMat);

    const bulbMesh = new THREE.Mesh(this.sharedBombGeo, bulbMat);
    bulbMesh.castShadow = true;
    bulbGroup.add(bulbMesh);

    const stem = new THREE.Mesh(this.sharedBombStemGeo, this.sharedObsidianMat);
    stem.position.set(0, 1.02, 0);
    bulbGroup.add(stem);

    const sparkMesh = new THREE.Mesh(this.sharedBombGeo, sparkMat);
    sparkMesh.position.set(0, 1.32, 0);
    sparkMesh.scale.setScalar(0.24);
    bulbGroup.add(sparkMesh);

    const auraMesh = new THREE.Mesh(this.sharedBlastRingGeo, auraMat);
    auraMesh.scale.setScalar(1.22);
    bulbGroup.add(auraMesh);

    // Pooled detonation flash (sphere + shockwave torus)
    const blastGroup = new THREE.Group();
    blastGroup.visible = false;
    root.add(blastGroup);

    const blastSphere = new THREE.Mesh(this.sharedBlastSphereGeo, blastMat);
    const blastRing = new THREE.Mesh(this.sharedBlastRingGeo, blastMat);
    blastGroup.add(blastSphere, blastRing);

    return {
      root,
      bulbGroup,
      bulbMesh,
      bulbMat,
      sparkMesh,
      auraMesh,
      auraMat,
      blastGroup,
      blastSphere,
      blastRing,
      blastMat,
      assignedBombId: null,
      usedFrame: -1,
      pulsePhase: 0,
      rollAngle: 0,
      lastActive: false,
      lastX: 0,
      lastY: 0,
      flashTimer: 0,
    };
  }

  private buildRetractableThorn(
    def: RetractableThornDef,
    baseGeo: THREE.BoxGeometry,
    slitGeo: THREE.BoxGeometry,
    spikeGeo: THREE.ConeGeometry,
  ): ThornVisual {
    const root = new THREE.Group();
    root.name = `retractable_thorn_${def.id}`;
    // Seat base cleanly at bottom of AABB (def.y - def.h * 0.5)
    root.position.set(def.x, def.y - def.h * 0.5, 0);
    this.group.add(root);

    const riftGroup = new THREE.Group();
    root.add(riftGroup);

    const riftBase = new THREE.Mesh(baseGeo, this.sharedObsidianMat);
    riftBase.scale.set(def.w + 0.25, 1.0, 1.0);
    riftBase.position.set(0, 0.08, 0);
    riftBase.receiveShadow = true;
    riftGroup.add(riftBase);

    const riftGlowMat = new THREE.MeshStandardNodeMaterial({
      color: 0xff5a7a,
      roughness: 0.25,
      metalness: 0.1,
      emissive: 0x8a1c3b,
      emissiveIntensity: 0.9,
    });
    const spikeMat = new THREE.MeshStandardNodeMaterial({
      color: 0x261024,
      roughness: 0.34,
      metalness: 0.24,
      emissive: 0xd9264e,
      emissiveIntensity: 1.25,
    });
    this.disposables.push(riftGlowMat, spikeMat);

    const riftSlit = new THREE.Mesh(slitGeo, riftGlowMat);
    riftSlit.scale.set(def.w, 1.0, 1.0);
    riftSlit.position.set(0, 0.2, 0.04);
    riftGroup.add(riftSlit);

    // Organic row of jagged Ori briar-crystal spikes
    const spikeCluster = new THREE.Group();
    spikeCluster.position.set(0, 0.12, 0);
    root.add(spikeCluster);

    const count = Math.max(3, Math.round(def.w * 2.1));
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
      const sx = frac * (def.w * 0.86);
      const heightVar = 0.84 + ((i * 37) % 10) * 0.032;
      const tiltZ = ((i % 2 === 0 ? 1 : -1) * 0.14) - frac * 0.18;

      const spike = new THREE.Mesh(spikeGeo, spikeMat);
      spike.scale.set(1.0 + (i % 2) * 0.22, def.h * heightVar, 1.0);
      spike.position.set(sx, def.h * heightVar * 0.48, (i % 2 === 0 ? 0.08 : -0.08));
      spike.rotation.z = tiltZ;
      spike.castShadow = true;
      spikeCluster.add(spike);
    }

    return {
      id: def.id,
      def,
      root,
      riftGroup,
      riftGlowMat,
      spikeCluster,
      spikeMat,
    };
  }

  private buildAcousticBell(
    def: AcousticBellDef,
    bellDomeGeo: THREE.LatheGeometry,
    lowSphereGeo: THREE.SphereGeometry,
    ropeGeo: THREE.CylinderGeometry,
    waveGeo: THREE.TorusGeometry,
  ): BellVisual {
    const root = new THREE.Group();
    root.name = `acoustic_bell_${def.id}`;
    root.position.set(def.x, def.y, -0.05);
    this.group.add(root);

    const bellColor = def.color || 0x62f2ff;

    // Hanging mount stem above bell
    const stem = new THREE.Mesh(ropeGeo, this.sharedWoodFrameMat);
    stem.position.set(0, 0.64, 0);
    stem.scale.set(0.9, 0.9, 0.9);
    root.add(stem);

    const swingPivot = new THREE.Group();
    swingPivot.position.set(0, 0.34, 0);
    root.add(swingPivot);

    // Subtle TSL crystalline shimmer on bell body
    const bellMat = new THREE.MeshStandardNodeMaterial({
      color: 0xdaf8ff,
      roughness: 0.2,
      metalness: 0.45,
      emissive: bellColor,
      emissiveIntensity: 1.15,
    });
    const clapperMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.1,
      emissive: bellColor,
      emissiveIntensity: 2.3,
    });
    this.disposables.push(bellMat, clapperMat);

    const dome = new THREE.Mesh(bellDomeGeo, bellMat);
    dome.position.set(0, -0.34, 0);
    dome.scale.setScalar(1.08);
    dome.castShadow = true;
    swingPivot.add(dome);

    const clapperPivot = new THREE.Group();
    clapperPivot.position.set(0, -0.22, 0);
    const clapper = new THREE.Mesh(lowSphereGeo, clapperMat);
    clapper.position.set(0, -0.48, 0);
    clapper.scale.setScalar(0.11);
    clapperPivot.add(clapper);
    swingPivot.add(clapperPivot);

    // 2 Pooled Concentric Cyan Acoustic Wave Rings (using TSL shimmer)
    const waveRings: THREE.Mesh[] = [];
    const waveRingMats: THREE.MeshBasicNodeMaterial[] = [];
    const uWavePulse = sin(tslTime.mul(10.0)).mul(0.15).add(0.85);
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ringCol = mix(color(bellColor), color(0xffffff), smoothstep(0.2, 0.9, uv().y));
      mat.colorNode = ringCol.mul(float(2.3)).mul(uWavePulse);
      this.disposables.push(mat);

      const ring = new THREE.Mesh(waveGeo, mat);
      ring.position.set(0, -0.1, 0.14 + i * 0.02);
      ring.visible = false;
      root.add(ring);
      waveRings.push(ring);
      waveRingMats.push(mat);
    }

    return {
      id: def.id,
      def,
      root,
      swingPivot,
      clapperPivot,
      bellMat,
      clapperMat,
      waveRings,
      waveRingMats,
    };
  }

  // ==========================================================================
  // Per-Frame Update (ZERO Allocations)
  // ==========================================================================

  public update(
    dt: number,
    elapsed: number,
    enemyState: EnemyWorldState,
    _level: LevelData,
    cameraX?: number,
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.0001), 0.05);
    this.frameCounter++;

    this.updateSpiders(safeDt, elapsed, enemyState, cameraX);
    this.updateBeetles(safeDt, elapsed, enemyState, cameraX);
    this.updateBosses(safeDt, elapsed, enemyState, cameraX);
    this.updateCrates(safeDt, elapsed, enemyState, cameraX);
    this.updateBombNestsAndBombs(safeDt, elapsed, enemyState, cameraX);
    this.updateThorns(elapsed, enemyState, cameraX);
    this.updateBells(elapsed, enemyState, cameraX);
  }

  private animateTetrapodalLegs(
    legs: ArticulatedLeg[],
    gaitPhase: number,
    strideAmp: number,
    isStunned: boolean,
    elapsed: number,
  ): void {
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      // Alternating tetrapodal gait: Group A (L0,R1,L2,R3) vs Group B (R0,L1,R2,L3)
      const isGroupA = (leg.index + (leg.side === 1 ? 1 : 0)) % 2 === 0;
      const phase = gaitPhase + (isGroupA ? 0 : Math.PI);

      if (isStunned) {
        const flail = Math.sin(elapsed * 26 + leg.index * 1.3 + leg.side);
        leg.hip.rotation.y = leg.baseHipYaw + flail * 0.28;
        leg.hip.rotation.z = leg.baseHipRoll + leg.side * (0.48 + flail * 0.25);
        leg.knee.rotation.z = leg.side * (0.35 + Math.cos(elapsed * 22 + i) * 0.22);
      } else {
        const swing = Math.sin(phase) * strideAmp;
        const lift = Math.max(0, Math.cos(phase)) * strideAmp;
        leg.hip.rotation.y = leg.baseHipYaw + swing * 0.42;
        leg.hip.rotation.z = leg.baseHipRoll + leg.side * lift * 0.38;
        leg.knee.rotation.z = -leg.side * lift * 0.46;
      }
    }
  }

  private updateSpiders(
    dt: number,
    elapsed: number,
    enemyState: EnemyWorldState,
    cameraX?: number,
  ): void {
    for (let i = 0; i < this.spiders.length; i++) {
      const vis = this.spiders[i];
      const rt = enemyState.enemies.get(vis.id);
      if (!rt) {
        vis.root.visible = false;
        continue;
      }
      if (cameraX !== undefined && Math.abs(rt.x - cameraX) > 48) {
        continue;
      }
      vis.root.visible = true;

      // Ground-seated anchor so squash flattens cleanly onto the floor
      const groundY = rt.y - rt.h * 0.5;
      vis.root.position.set(rt.x, groundY, 0);

      // Smooth 3/4 facing yaw
      const targetYaw = rt.facing === 1 ? 1.24 : -1.24;
      vis.currentYaw += (targetYaw - vis.currentYaw) * (1 - Math.exp(-12 * dt));
      vis.facingGroup.rotation.y = vis.currentYaw;

      if (rt.state === 'defeated') {
        if (!vis.wasDefeated) {
          vis.wasDefeated = true;
          vis.localDefeatTime = 0;
        }
        vis.localDefeatTime += dt;
        const squashT = Math.min(1, Math.max(rt.defeatAnim, vis.localDefeatTime * 3.8));
        const ease = 1 - Math.pow(1 - squashT, 3);

        // Dramatic squash animation flattening onto floor
        vis.facingGroup.scale.set(1 + ease * 0.48, 1 - ease * 0.85, 1 + ease * 0.48);
        vis.eyeMat.emissiveIntensity = Math.max(0, 2.6 * (1 - ease));
        vis.lureBadge.visible = false;
        vis.alertBadge.visible = false;

        // Expanding silk burst ring on crush
        const ringT = Math.min(1, vis.localDefeatTime / 0.48);
        vis.squashRing.visible = ringT < 1;
        if (vis.squashRing.visible) {
          vis.squashRing.scale.setScalar(0.5 + ringT * 2.1);
          vis.squashRingMat.opacity = (1 - ringT) * 0.85;
        }

        // Gently tuck away after squash settles if long defeated
        if (vis.localDefeatTime > 1.8) {
          const sink = Math.min(1, (vis.localDefeatTime - 1.8) * 1.4);
          vis.facingGroup.position.y = -sink * 0.18;
          if (sink >= 1) {
            vis.root.visible = false;
          }
        } else {
          vis.facingGroup.position.y = 0;
        }
        continue;
      }

      // Active / Living Spider
      vis.wasDefeated = false;
      vis.localDefeatTime = 0;
      vis.squashRing.visible = false;
      vis.facingGroup.position.y = 0;
      vis.facingGroup.scale.set(1, 1, 1);

      // Damage invuln flicker
      if (rt.invulnTimer > 0) {
        vis.bodyGroup.visible = Math.floor(elapsed * 24) % 2 === 0;
      } else {
        vis.bodyGroup.visible = true;
      }

      const speed = Math.abs(rt.vx);
      const isMoving = speed > 0.15;
      const gaitFreq = rt.state === 'alert' ? 14 : rt.state === 'lured' ? 10.5 : 8.5;
      const gaitPhase = rt.animTime * gaitFreq;
      const strideAmp = isMoving ? Math.min(1, 0.45 + speed * 0.16) : 0.1;

      this.animateTetrapodalLegs(
        vis.legs,
        gaitPhase,
        strideAmp,
        rt.state === 'stunned',
        elapsed,
      );

      // Subtle spider bob + abdomen pulse
      const bob = isMoving ? Math.abs(Math.sin(gaitPhase)) * 0.055 : Math.sin(elapsed * 3.4) * 0.018;
      vis.bodyGroup.position.y = bob;
      vis.bodyGroup.rotation.x = rt.state === 'stunned' ? -0.32 : rt.state === 'alert' ? 0.12 : 0;
      vis.bodyGroup.rotation.z =
        rt.state === 'stunned' ? Math.sin(elapsed * 34) * 0.14 : Math.sin(gaitPhase) * 0.04;
      const abPulse = 1 + Math.sin(elapsed * 4.5 + i) * 0.04;
      vis.abdomenMesh.scale.set(0.44 * abPulse, 0.38 * abPulse, 0.54);

      // Eye color & floating indicator badges (? amber lured / ! crimson alert)
      if (rt.state === 'lured') {
        vis.eyeMat.emissive.setHex(0xffbe4d);
        vis.eyeMat.emissiveIntensity = 2.8 + Math.sin(elapsed * 10) * 0.4;
        vis.lureBadge.visible = true;
        vis.lureBadge.position.y = 1.46 + Math.sin(elapsed * 6.5) * 0.1;
        vis.lureBadge.scale.setScalar(1.0 + Math.sin(elapsed * 6.5) * 0.08);
        vis.alertBadge.visible = false;
      } else if (rt.state === 'alert') {
        vis.eyeMat.emissive.setHex(0xff1e3c);
        vis.eyeMat.emissiveIntensity = 3.4 + Math.sin(elapsed * 18) * 0.6;
        vis.alertBadge.visible = true;
        vis.alertBadge.position.x = Math.sin(elapsed * 42) * 0.04;
        vis.alertBadge.position.y = 1.54 + Math.abs(Math.sin(elapsed * 10)) * 0.08;
        vis.lureBadge.visible = false;
      } else if (rt.state === 'stunned') {
        vis.eyeMat.emissive.setHex(0xa882ff);
        vis.eyeMat.emissiveIntensity = 1.5;
        vis.lureBadge.visible = false;
        vis.alertBadge.visible = false;
      } else {
        vis.eyeMat.emissive.setHex(0xff4578);
        vis.eyeMat.emissiveIntensity = 2.4;
        vis.lureBadge.visible = false;
        vis.alertBadge.visible = false;
      }
    }
  }

  private updateBeetles(
    dt: number,
    elapsed: number,
    enemyState: EnemyWorldState,
    cameraX?: number,
  ): void {
    for (let i = 0; i < this.beetles.length; i++) {
      const vis = this.beetles[i];
      const rt = enemyState.enemies.get(vis.id);
      if (!rt) {
        vis.root.visible = false;
        continue;
      }
      if (cameraX !== undefined && Math.abs(rt.x - cameraX) > 48) {
        continue;
      }
      vis.root.visible = true;

      const groundY = rt.y - rt.h * 0.5;
      vis.root.position.set(rt.x, groundY, 0);

      const targetYaw = rt.facing === 1 ? 1.32 : -1.32;
      vis.currentYaw += (targetYaw - vis.currentYaw) * (1 - Math.exp(-10 * dt));
      vis.facingGroup.rotation.y = vis.currentYaw;

      if (rt.state === 'defeated') {
        const d = Math.min(1, rt.defeatAnim > 0 ? rt.defeatAnim : 1);
        vis.facingGroup.scale.set(1.15, Math.max(0.18, 1 - d * 0.8), 1.15);
        vis.bodyGroup.rotation.z = d * 0.55;
        vis.coreMat.emissiveIntensity = 0.05;
        vis.shieldRimMat.emissiveIntensity = 0.1;
        if (rt.defeatAnim >= 1) {
          vis.root.visible = false;
        }
        continue;
      }

      vis.facingGroup.scale.set(1, 1, 1);
      vis.bodyGroup.visible =
        rt.invulnTimer > 0 ? Math.floor(elapsed * 24) % 2 === 0 : true;

      const isExposed = rt.state === 'exposed' || rt.state === 'stunned';
      const targetWingOpen = isExposed ? 1.0 : 0.0;
      vis.wingOpen += (targetWingOpen - vis.wingOpen) * (1 - Math.exp(-11 * dt));

      // Hinge armored dorsal wings open to expose glowing amber-violet core!
      vis.wingLeft.rotation.z = -vis.wingOpen * 0.82;
      vis.wingLeft.rotation.y = vis.wingOpen * 0.35;
      vis.wingRight.rotation.z = vis.wingOpen * 0.82;
      vis.wingRight.rotation.y = -vis.wingOpen * 0.35;

      // Exposed dorsal core blasts vivid HDR amber-violet glow
      if (isExposed) {
        const urgentFreq = rt.exposedTimer > 0 && rt.exposedTimer < 1.0 ? 20 : 8;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * urgentFreq);
        this.scratchColorA.setHex(0xffb347);
        this.scratchColorB.setHex(0xd46bff);
        vis.coreMat.emissive.copy(this.scratchColorA).lerp(this.scratchColorB, pulse);
        vis.coreMat.emissiveIntensity = 2.6 + pulse * 1.1;
        vis.coreMesh.scale.setScalar(1.02 + pulse * 0.16);
        vis.coreMesh.rotation.y = elapsed * 4.2;
        vis.bodyGroup.rotation.x = 0.14;
        vis.bodyGroup.rotation.z = Math.sin(elapsed * 26) * 0.05;
      } else {
        vis.coreMat.emissive.setHex(0x8855cc);
        vis.coreMat.emissiveIntensity = 0.55;
        vis.coreMesh.scale.setScalar(0.88);
        vis.bodyGroup.rotation.x = 0;
        vis.bodyGroup.rotation.z = 0;
      }

      // Shield rim pulse (extra bright sapphire flash if hit/alert)
      vis.shieldRimMat.emissiveIntensity =
        rt.invulnTimer > 0
          ? 3.4
          : rt.state === 'alert'
            ? 2.4 + Math.sin(elapsed * 12) * 0.4
            : 1.7 + Math.sin(elapsed * 3.5) * 0.25;

      // 6 sturdy beetle legs marching
      const speed = Math.abs(rt.vx);
      const stepPhase = rt.animTime * 11;
      for (let l = 0; l < vis.legs.length; l++) {
        const alt = l % 2 === 0 ? 1 : -1;
        vis.legs[l].rotation.x =
          speed > 0.1 ? Math.sin(stepPhase + alt * Math.PI * 0.5) * 0.48 : 0;
      }
      vis.bodyGroup.position.y =
        speed > 0.1 ? Math.abs(Math.sin(stepPhase)) * 0.04 : Math.sin(elapsed * 2.5) * 0.012;
    }
  }

  private updateBosses(
    dt: number,
    elapsed: number,
    enemyState: EnemyWorldState,
    cameraX?: number,
  ): void {
    for (let i = 0; i < this.bosses.length; i++) {
      const vis = this.bosses[i];
      const rt = enemyState.enemies.get(vis.id);
      if (!rt) {
        vis.root.visible = false;
        continue;
      }
      if (cameraX !== undefined && Math.abs(rt.x - cameraX) > 60) {
        continue;
      }
      vis.root.visible = true;

      const groundY = rt.y - rt.h * 0.5;
      vis.root.position.set(rt.x, groundY, 0);

      const targetYaw = rt.facing === 1 ? 1.04 : -1.04;
      vis.currentYaw += (targetYaw - vis.currentYaw) * (1 - Math.exp(-8 * dt));
      vis.facingGroup.rotation.y = vis.currentYaw;

      // --- Defeated: Golden Purification Sequence ---
      if (rt.state === 'defeated') {
        if (!vis.wasDefeated) {
          vis.wasDefeated = true;
          vis.localDefeatTime = 0;
        }
        vis.localDefeatTime += dt;
        const p = Math.min(1, vis.localDefeatTime / 2.4);

        vis.chargeAura.visible = false;
        vis.lureBadge.visible = false;
        vis.purifyGroup.visible = p < 1;

        // Wash dark boss materials into radiant golden Ori light
        this.scratchColorA.setHex(0xffe48c);
        vis.bodyMat.emissive.lerp(this.scratchColorA, Math.min(1, dt * 4));
        vis.bodyMat.emissiveIntensity = 0.5 + Math.sin(p * Math.PI) * 3.4;
        vis.abdomenMat.emissive.lerp(this.scratchColorA, Math.min(1, dt * 4));
        vis.abdomenMat.emissiveIntensity = 0.8 + Math.sin(p * Math.PI) * 3.6;
        vis.silkCrownMat.emissive.setHex(0xfff4c2);
        vis.silkCrownMat.emissiveIntensity = 3.2 * (1 - p);
        vis.eyeMat.emissive.setHex(0xfff0b0);
        vis.eyeMat.emissiveIntensity = 2.6 * (1 - p);

        // Extinguish all 3 phase plates into purified gold glow then fade
        for (let pi = 0; pi < vis.plates.length; pi++) {
          vis.plates[pi].crackMesh.visible = true;
          vis.plates[pi].slabMat.emissive.setHex(0xffe28a);
          vis.plates[pi].slabMat.emissiveIntensity = Math.max(0, 2.2 * (1 - p * 1.4));
        }

        // Expanding golden halo & rising purification light pillar
        const beamAlpha = Math.sin(p * Math.PI);
        vis.purifyMat.opacity = beamAlpha * 0.85;
        vis.purifyHalo.scale.setScalar(0.6 + p * 2.4);
        vis.purifyHalo.rotation.z = elapsed * 1.6;
        vis.purifyPillar.scale.set(1 + p * 0.7, 0.5 + beamAlpha * 1.1, 1 + p * 0.7);

        // Sink peacefully and dissolve
        const shrink = Math.max(0.01, 1 - Math.pow(p, 2.1));
        vis.facingGroup.scale.set(1 + p * 0.15, shrink, 1 + p * 0.15);
        vis.facingGroup.visible = p < 0.96;
        if (p >= 1) {
          vis.root.visible = false;
        }
        continue;
      }

      // --- Living Matriarch Boss ("Tecelã-Raiz") ---
      vis.wasDefeated = false;
      vis.localDefeatTime = 0;
      vis.facingGroup.visible = true;
      vis.facingGroup.scale.set(1, 1, 1);
      vis.purifyGroup.visible = false;

      // Determine broken plates from bossPhase (1 -> 0 broken, 2 -> 1 broken, 3 -> 2 broken)
      // Also respect hp directly in case hp drops before bossPhase updates
      const intactByPhase = Math.max(1, 4 - rt.bossPhase);
      const intactPlates = Math.min(intactByPhase, Math.max(0, rt.hp));
      const brokenCount = Math.max(0, 3 - intactPlates);

      for (let pi = 0; pi < vis.plates.length; pi++) {
        const plate = vis.plates[pi];
        const isBroken = pi < brokenCount;
        plate.crackMesh.visible = isBroken;

        const targetShatter = isBroken ? 1.0 : 0.0;
        plate.shatterProgress +=
          (targetShatter - plate.shatterProgress) * (1 - Math.exp(-7 * dt));

        if (isBroken) {
          // Cracked, tilted & extinguished plate
          plate.group.rotation.z = (pi % 2 === 0 ? 1 : -1) * 0.34 * plate.shatterProgress;
          plate.group.scale.setScalar(1 - plate.shatterProgress * 0.16);
          plate.slabMat.color.setHex(0x1f192c);
          plate.slabMat.emissive.setHex(0x3a1828);
          plate.slabMat.emissiveIntensity = 0.12;
        } else {
          // Active luminous dorsal plate (pulses fiercer in later phases!)
          plate.group.rotation.z = 0;
          const platePulse = 0.5 + 0.5 * Math.sin(elapsed * (3.5 + rt.bossPhase * 2.2) + pi);
          plate.group.scale.setScalar(1 + platePulse * 0.06);
          plate.slabMat.color.setHex(0xffe0a8);
          plate.slabMat.emissive.setHex(rt.bossPhase === 3 ? 0xff3b6e : 0xffb84d);
          plate.slabMat.emissiveIntensity = 2.1 + platePulse * 1.1;
        }
      }

      // Boss AI state visuals (charging, exposed/stunned, lured, patrol)
      const isCharging = rt.state === 'charging';
      const isExposed = rt.state === 'exposed' || rt.state === 'stunned';
      const isLured = rt.state === 'lured';
      const isHitFlash = rt.invulnTimer > 0 && Math.floor(elapsed * 26) % 2 === 0;

      if (isHitFlash) {
        vis.bodyMat.emissive.setHex(0xfff0cc);
        vis.bodyMat.emissiveIntensity = 2.8;
        vis.abdomenMat.emissive.setHex(0xfff0cc);
        vis.abdomenMat.emissiveIntensity = 3.0;
      } else if (isCharging) {
        // Intense fiery crimson-magenta charge glow + shock cone!
        const chPulse = 0.5 + 0.5 * Math.sin(elapsed * 22);
        vis.bodyMat.emissive.setHex(0xff204e);
        vis.bodyMat.emissiveIntensity = 2.2 + chPulse * 1.4;
        vis.abdomenMat.emissive.setHex(0xff2e63);
        vis.abdomenMat.emissiveIntensity = 2.5 + chPulse * 1.2;
        vis.eyeMat.emissive.setHex(0xff143c);
        vis.eyeMat.emissiveIntensity = 4.0;
        vis.silkCrownMat.emissive.setHex(0xff4f7b);
        vis.silkCrownMat.emissiveIntensity = 3.2;

        vis.chargeAura.visible = true;
        vis.chargeAura.rotation.y = elapsed * 8;
        vis.chargeAura.scale.setScalar(0.92 + chPulse * 0.24);
        vis.chargeAuraMat.opacity = 0.45 + chPulse * 0.35;
      } else if (isExposed) {
        // Reared back staggered, vulnerable amber-gold glow
        const exPulse = 0.5 + 0.5 * Math.sin(elapsed * 12);
        vis.bodyMat.emissive.setHex(0x6b4518);
        vis.bodyMat.emissiveIntensity = 1.1 + exPulse * 0.6;
        vis.abdomenMat.emissive.setHex(0xffb84d);
        vis.abdomenMat.emissiveIntensity = 2.0 + exPulse * 1.1;
        vis.eyeMat.emissive.setHex(0xffd266);
        vis.eyeMat.emissiveIntensity = 2.2;
        vis.silkCrownMat.emissive.setHex(0xffe092);
        vis.silkCrownMat.emissiveIntensity = 2.4;
        vis.chargeAura.visible = false;
      } else {
        vis.bodyMat.emissive.setHex(0x2a144d);
        vis.bodyMat.emissiveIntensity = 0.48 + (rt.bossPhase - 1) * 0.22;
        vis.abdomenMat.emissive.setHex(rt.bossPhase === 3 ? 0xb82e78 : 0x7b3fe4);
        vis.abdomenMat.emissiveIntensity = 0.82 + (rt.bossPhase - 1) * 0.32;
        vis.eyeMat.emissive.setHex(isLured ? 0xffbe4d : 0xff3b6e);
        vis.eyeMat.emissiveIntensity = 3.0;
        vis.silkCrownMat.emissive.setHex(0xb784ff);
        vis.silkCrownMat.emissiveIntensity = 2.0;
        vis.chargeAura.visible = false;
      }

      // Lure indicator above boss when tempted under a tree crate
      vis.lureBadge.visible = isLured;
      if (isLured) {
        vis.lureBadge.position.y = 3.65 + Math.sin(elapsed * 6.5) * 0.14;
      }

      // Heavy regal 8-leg boss stride & body posture
      const speed = Math.abs(rt.vx);
      const gaitFreq = isCharging ? 15 : 6.2 + rt.bossPhase * 0.8;
      const gaitPhase = rt.animTime * gaitFreq;
      const strideAmp = speed > 0.15 ? Math.min(1, 0.5 + speed * 0.12) : 0.12;
      this.animateTetrapodalLegs(vis.legs, gaitPhase, strideAmp, isExposed, elapsed);

      vis.bodyGroup.position.y = isCharging
        ? -0.22 + Math.abs(Math.sin(gaitPhase)) * 0.1
        : isExposed
          ? 0.18
          : Math.abs(Math.sin(gaitPhase)) * 0.08 + Math.sin(elapsed * 2.4) * 0.04;
      vis.bodyGroup.rotation.x = isCharging ? 0.22 : isExposed ? -0.34 : 0;
      vis.bodyGroup.rotation.z = isCharging
        ? Math.sin(elapsed * 42) * 0.06
        : isExposed
          ? Math.sin(elapsed * 24) * 0.08
          : Math.sin(gaitPhase) * 0.03;
      vis.crownGroup.rotation.z = Math.sin(elapsed * 2.2) * 0.05;
    }
  }

  private updateCrates(
    _dt: number,
    elapsed: number,
    enemyState: EnemyWorldState,
    cameraX?: number,
  ): void {
    for (let i = 0; i < this.crates.length; i++) {
      const vis = this.crates[i];
      const rt = enemyState.crates.get(vis.id);
      if (!rt) {
        vis.crateGroup.visible = false;
        vis.sproutGroup.visible = false;
        vis.landingGroup.visible = false;
        continue;
      }
      if (cameraX !== undefined && Math.abs(rt.x - cameraX) > 48 && Math.abs(vis.def.spawnX - cameraX) > 48) {
        continue;
      }

      const respawnTotal = vis.def.respawnSec ?? 3.2;

      // Check whether any living Spider or Boss is currently inside this crate's drop zone!
      let targetInZone = false;
      if (rt.state === 'hanging') {
        const zoneHalfW = Math.max(1.65, vis.def.w * 1.25);
        for (const enemy of enemyState.enemies.values()) {
          if (enemy.state === 'defeated') continue;
          if (enemy.def.kind !== 'spider' && enemy.def.kind !== 'boss') continue;
          const dx = Math.abs(enemy.x - vis.def.landingZoneX);
          const enemyFootY = enemy.y - enemy.h * 0.5;
          const dy = Math.abs(enemyFootY - vis.def.landingZoneY);
          const extraW = enemy.def.kind === 'boss' ? 1.1 : 0;
          if (dx <= zoneHalfW + extraW && dy <= 2.4) {
            targetInZone = true;
            break;
          }
        }
      }

      // Ground landing-zone ring highlights vividly when a spider or boss steps inside!
      vis.landingGroup.visible = rt.state === 'hanging' || rt.state === 'falling';
      if (vis.landingGroup.visible) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * (targetInZone ? 11 : 3.2));
        if (targetInZone || rt.state === 'falling') {
          vis.landingOuterMat.color.setHex(0xffd95e);
          vis.landingOuterMat.opacity = 0.72 + pulse * 0.28;
          vis.landingInnerMat.color.setHex(0xffffff);
          vis.landingInnerMat.opacity = 0.58 + pulse * 0.35;
          const s = Math.max(0.95, vis.def.w * 1.12) * (1.04 + pulse * 0.14);
          vis.landingRingOuter.scale.setScalar(s);
          vis.landingRingInner.scale.setScalar(s * (0.92 - pulse * 0.14));
        } else {
          vis.landingOuterMat.color.setHex(vis.def.color ?? 0xffc864);
          vis.landingOuterMat.opacity = 0.24 + pulse * 0.14;
          vis.landingInnerMat.color.setHex(0xffe8a8);
          vis.landingInnerMat.opacity = 0.16 + pulse * 0.1;
          const s = Math.max(0.95, vis.def.w * 1.12);
          vis.landingRingOuter.scale.setScalar(s);
          vis.landingRingInner.scale.setScalar(s);
        }
      }

      if (rt.state === 'respawning') {
        vis.crateGroup.visible = false;
        vis.sproutGroup.visible = true;
        // Scale luminous sap-bud smoothly 0 -> 1 over respawn duration
        const ratio = Math.min(
          1,
          Math.max(0, 1 - rt.respawnTimer / Math.max(0.1, respawnTotal)),
        );
        const eased = 0.08 + Math.pow(ratio, 0.85) * 0.92;
        vis.sproutGroup.scale.setScalar(eased);
        vis.sproutGroup.rotation.y = elapsed * 2.8;
        vis.sproutMat.emissiveIntensity = 1.4 + ratio * 1.8;
        continue;
      }

      vis.sproutGroup.visible = false;
      vis.crateGroup.visible = true;
      vis.crateGroup.position.set(rt.x, rt.y, 0);

      if (rt.state === 'hanging') {
        // Subtle breeze dangle & glowing golden tether
        vis.crateGroup.rotation.z = Math.sin(elapsed * 2.1 + i) * 0.045;
        vis.tetherGroup.visible = true;
        const glow = targetInZone
          ? 2.8 + Math.sin(elapsed * 12) * 0.6
          : 1.8 + Math.sin(elapsed * 3.5 + i) * 0.35;
        vis.tetherMat.emissiveIntensity = glow;
        vis.crateMat.emissive.setHex(vis.def.color ?? 0xffc864);
        vis.crateMat.emissiveIntensity = targetInZone ? 1.15 : 0.62;
      } else if (rt.state === 'falling') {
        vis.tetherGroup.visible = false;
        vis.crateGroup.rotation.z = Math.sin(elapsed * 14) * 0.08;
        vis.crateMat.emissive.setHex(0xffe082);
        vis.crateMat.emissiveIntensity = 1.35;
      } else {
        // Grounded: settle flat; luminous cyan-gold harmony if weighing a pressure plate!
        vis.tetherGroup.visible = false;
        vis.crateGroup.rotation.z = 0;
        if (rt.restingOnPlateId) {
          vis.crateMat.emissive.setHex(0x74f5d2);
          vis.crateMat.emissiveIntensity = 1.1 + Math.sin(elapsed * 4.5) * 0.25;
        } else {
          vis.crateMat.emissive.setHex(vis.def.color ?? 0xffc864);
          vis.crateMat.emissiveIntensity = 0.35;
        }
      }
    }
  }

  private updateBombNestsAndBombs(
    dt: number,
    elapsed: number,
    enemyState: EnemyWorldState,
    cameraX?: number,
  ): void {
    // 1. Update fungal Bomb Nests
    for (let i = 0; i < this.bombNests.length; i++) {
      const nest = this.bombNests[i];
      if (cameraX !== undefined && Math.abs(nest.def.x - cameraX) > 48) {
        continue;
      }
      const timer = enemyState.nestRespawnTimers.get(nest.id) ?? 0;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2 + i * 1.4);

      if (timer > 0) {
        const ratio = Math.min(
          1,
          Math.max(0, 1 - timer / Math.max(0.1, nest.def.respawnSec)),
        );
        nest.regrowBud.visible = true;
        nest.regrowBud.scale.setScalar(0.08 + ratio * 0.32);
        nest.coreMat.emissiveIntensity = 0.9 + ratio * 1.3;
      } else {
        nest.regrowBud.visible = false;
        nest.coreMat.emissiveIntensity = 1.45 + pulse * 0.55;
      }
    }

    // 2. Sync Living Bombs using pre-allocated pool (0 allocations!)
    const bombs = enemyState.bombs;
    for (let bIdx = 0; bIdx < bombs.length; bIdx++) {
      const bomb = bombs[bIdx];

      // Find already-assigned slot or grab an unused one
      let slot: BombVisual | null = null;
      for (let p = 0; p < this.bombPool.length; p++) {
        if (this.bombPool[p].assignedBombId === bomb.id) {
          slot = this.bombPool[p];
          break;
        }
      }
      if (!slot) {
        for (let p = 0; p < this.bombPool.length; p++) {
          const cand = this.bombPool[p];
          if (cand.assignedBombId === null && cand.flashTimer <= 0) {
            slot = cand;
            slot.assignedBombId = bomb.id;
            slot.pulsePhase = 0;
            slot.rollAngle = 0;
            slot.lastActive = bomb.active;
            slot.flashTimer = 0;
            break;
          }
        }
      }
      // Emergency pool growth (should almost never trigger)
      if (!slot) {
        slot = this.buildPooledBomb();
        slot.assignedBombId = bomb.id;
        slot.lastActive = bomb.active;
        this.bombPool.push(slot);
      }

      slot.usedFrame = this.frameCounter;
      slot.root.visible = true;
      slot.root.position.set(bomb.x, bomb.y, 0.04);
      slot.lastX = bomb.x;
      slot.lastY = bomb.y;

      if (bomb.active) {
        slot.lastActive = true;
        slot.bulbGroup.visible = true;
        slot.blastGroup.visible = false;

        const maxFuse = Math.max(0.1, bomb.maxFuse);
        const fuseRatio = Math.min(1, Math.max(0, bomb.fuseTimer / maxFuse));
        const danger = 1 - fuseRatio; // 0 (fresh) -> 1 (detonation!)

        // Pulse frequency accelerates smoothly 2Hz -> 14Hz as fuse drops!
        const freqHz = 2.0 + danger * 12.0;
        slot.pulsePhase += dt * freqHz * Math.PI * 2;
        const pulseWave = 0.5 + 0.5 * Math.sin(slot.pulsePhase);

        // Scale swells 1.0 -> 1.38 + rhythmic pulse bulge
        const baseScale = bomb.radius * (1.0 + danger * 0.38 + pulseWave * (0.06 + danger * 0.14));
        slot.bulbGroup.scale.set(
          baseScale * (1 + (pulseWave - 0.5) * danger * 0.12),
          baseScale * (1 - (pulseWave - 0.5) * danger * 0.1),
          baseScale,
        );

        // Roll visibly when moving/volleyball-passed
        slot.rollAngle -= bomb.vx * dt * 1.4;
        slot.bulbGroup.rotation.z = slot.rollAngle;

        // Emissive transitions from bioluminescent amber -> critical crimson-white HDR
        this.scratchColorA.setHex(bomb.bashed ? 0xff7020 : 0xffa63f);
        this.scratchColorB.setHex(0xff2632);
        slot.bulbMat.emissive.copy(this.scratchColorA).lerp(this.scratchColorB, danger);
        slot.bulbMat.emissiveIntensity =
          1.35 + danger * 2.0 + pulseWave * (0.45 + danger * 1.3);

        slot.sparkMesh.scale.setScalar(0.2 + pulseWave * (0.14 + danger * 0.22));
        slot.auraMat.color.setHex(bomb.bashed ? 0xff7b2e : danger > 0.65 ? 0xff3248 : 0xffb84d);
        slot.auraMat.opacity = (bomb.bashed ? 0.72 : 0.34) + pulseWave * 0.32;
      } else {
        // Trigger detonation flash on active -> inactive transition or active explodedTimer
        if (slot.lastActive || (bomb.explodedTimer > 0 && slot.flashTimer <= 0)) {
          slot.lastActive = false;
          slot.flashTimer = 0.42;
        }
        slot.bulbGroup.visible = false;
      }
    }

    // 3. Advance explosion flashes & release unused pool slots cleanly
    for (let p = 0; p < this.bombPool.length; p++) {
      const slot = this.bombPool[p];
      if (slot.assignedBombId !== null && slot.usedFrame !== this.frameCounter) {
        // Bomb vanished from array: if it was active last frame, play explosion flash at last pos!
        if (slot.lastActive) {
          slot.lastActive = false;
          slot.flashTimer = 0.42;
          slot.root.position.set(slot.lastX, slot.lastY, 0.08);
          slot.bulbGroup.visible = false;
        }
        slot.assignedBombId = null;
      }

      if (slot.flashTimer > 0) {
        slot.flashTimer = Math.max(0, slot.flashTimer - dt);
        const t = 1 - slot.flashTimer / 0.42;
        slot.root.visible = true;
        slot.bulbGroup.visible = false;
        slot.blastGroup.visible = true;

        const easeOut = 1 - Math.pow(1 - t, 2.5);
        slot.blastSphere.scale.setScalar(0.55 + easeOut * 2.45);
        slot.blastRing.scale.setScalar(0.75 + easeOut * 2.85);
        slot.blastRing.rotation.z = t * 1.4;
        slot.blastMat.opacity = Math.pow(1 - t, 1.45) * 0.96;
      } else if (slot.assignedBombId === null || !slot.lastActive) {
        slot.blastGroup.visible = false;
        if (!slot.lastActive) {
          slot.root.visible = false;
        }
      }
    }
  }

  private updateThorns(elapsed: number, enemyState: EnemyWorldState, cameraX?: number): void {
    for (let i = 0; i < this.thorns.length; i++) {
      const vis = this.thorns[i];
      if (cameraX !== undefined && Math.abs(vis.def.x - cameraX) > 48) {
        continue;
      }
      const rt = enemyState.thorns.get(vis.id);
      if (!rt) continue;

      const ext = Math.min(1, Math.max(0, rt.extension));

      if (rt.phase === 'paused') {
        // Crystalline cyan harmonic freeze (safe to walk across!)
        const endingSoon = rt.pausedTimer > 0 && rt.pausedTimer < 0.85;
        const flicker = endingSoon
          ? 0.5 + 0.5 * Math.sin(elapsed * 24)
          : 0.5 + 0.5 * Math.sin(elapsed * 4.5 + i);

        vis.riftGroup.position.x = 0;
        vis.riftGlowMat.color.setHex(0xa8fcff);
        vis.riftGlowMat.emissive.setHex(0x4ef0ff);
        vis.riftGlowMat.emissiveIntensity = 1.9 + flicker * 0.9;

        vis.spikeMat.color.setHex(0x3a8ca6);
        vis.spikeMat.emissive.setHex(0x5ef2ff);
        vis.spikeMat.emissiveIntensity = 1.8 + flicker * 0.6;

        vis.spikeCluster.visible = ext > 0.02;
        vis.spikeCluster.scale.set(1, Math.max(0.04, ext), 1);
      } else if (rt.phase === 'telegraph') {
        // Trembling crimson ground rift warning right before spikes shoot up!
        const tremor = Math.sin(elapsed * 46 + i * 2) * 0.045;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 22);
        vis.riftGroup.position.x = tremor;
        vis.riftGlowMat.color.setHex(0xff7088);
        vis.riftGlowMat.emissive.setHex(0xff1e42);
        vis.riftGlowMat.emissiveIntensity = 2.2 + pulse * 1.4;

        vis.spikeMat.color.setHex(0x3a1020);
        vis.spikeMat.emissive.setHex(0xff284b);
        vis.spikeMat.emissiveIntensity = 2.1 + pulse * 0.8;

        // Thorn tips peek warningly out of the trembling fissure
        const peek = Math.max(0.16, ext);
        vis.spikeCluster.visible = true;
        vis.spikeCluster.position.x = tremor * 0.7;
        vis.spikeCluster.scale.set(1, peek, 1);
      } else if (rt.phase === 'extended') {
        vis.riftGroup.position.x = 0;
        vis.spikeCluster.position.x = 0;
        vis.riftGlowMat.color.setHex(0xff4a68);
        vis.riftGlowMat.emissive.setHex(0xd9183b);
        vis.riftGlowMat.emissiveIntensity = 1.9;

        vis.spikeMat.color.setHex(0x280e22);
        vis.spikeMat.emissive.setHex(0xff2448);
        vis.spikeMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 8 + i) * 0.25;

        vis.spikeCluster.visible = true;
        vis.spikeCluster.scale.set(1, Math.max(0.1, ext), 1);
      } else {
        // Retracted dormant rift
        vis.riftGroup.position.x = 0;
        vis.spikeCluster.position.x = 0;
        vis.riftGlowMat.color.setHex(0x4a243d);
        vis.riftGlowMat.emissive.setHex(0x6b1838);
        vis.riftGlowMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 2.5 + i) * 0.15;

        vis.spikeCluster.visible = ext > 0.03;
        if (vis.spikeCluster.visible) {
          vis.spikeCluster.scale.set(1, ext, 1);
        }
      }
    }
  }

  private updateBells(elapsed: number, enemyState: EnemyWorldState, cameraX?: number): void {
    for (let i = 0; i < this.bells.length; i++) {
      const vis = this.bells[i];
      if (cameraX !== undefined && Math.abs(vis.def.x - cameraX) > 48) {
        continue;
      }
      const rt = enemyState.bells.get(vis.id);
      const isActive = rt ? rt.activeTimer > 0 : false;
      const ringAnim = rt ? rt.ringAnim : 0;

      if (isActive || ringAnim > 0.01) {
        const energy = Math.max(
          ringAnim,
          rt ? Math.min(1, rt.activeTimer / Math.max(0.5, vis.def.pauseDurationSec)) : 0,
        );
        const swingAmp = 0.12 + ringAnim * 0.42 + energy * 0.16;
        const swing = Math.sin(elapsed * 14.5 + i) * swingAmp;
        vis.swingPivot.rotation.z = swing;
        vis.clapperPivot.rotation.z = -swing * 1.45;

        vis.bellMat.emissiveIntensity = 2.4 + Math.sin(elapsed * 12) * 0.5;
        vis.clapperMat.emissiveIntensity = 3.2;

        // Radiate 2 concentric cyan acoustic rings while active
        const maxRingScale = Math.max(2.4, vis.def.radius * 0.65);
        for (let r = 0; r < vis.waveRings.length; r++) {
          const cycle = (elapsed * 1.15 + r * 0.5) % 1;
          const ring = vis.waveRings[r];
          const mat = vis.waveRingMats[r];
          ring.visible = true;
          ring.scale.setScalar(0.45 + cycle * maxRingScale);
          mat.opacity = Math.pow(1 - cycle, 1.4) * (0.85 * Math.min(1, energy + 0.35));
        }
      } else {
        // Calm idle sway
        const breeze = Math.sin(elapsed * 1.8 + i * 1.7) * 0.055;
        vis.swingPivot.rotation.z = breeze;
        vis.clapperPivot.rotation.z = -breeze * 0.7;
        vis.bellMat.emissiveIntensity = 1.05 + Math.sin(elapsed * 2.6 + i) * 0.2;
        vis.clapperMat.emissiveIntensity = 2.0;

        for (let r = 0; r < vis.waveRings.length; r++) {
          vis.waveRings[r].visible = false;
        }
      }
    }
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
