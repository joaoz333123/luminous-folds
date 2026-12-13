import * as THREE from 'three/webgpu';
import type {
  AcousticPulse,
  BashTargetKind,
  CatId,
  CatRuntime,
  DestructibleDef,
  LevelData,
  PlatformDef,
  PuzzleWorldState,
  RopePulleyDef,
  Vec2,
} from '../types';
import { LivingFoliage } from './LivingFoliage';

interface DynamicPlatformVisual {
  def: PlatformDef;
  group: THREE.Group;
  coreMat: THREE.MeshStandardNodeMaterial;
  rimMat: THREE.MeshBasicNodeMaterial;
  solidFactor: number;
}

interface DestructibleVisual {
  def: DestructibleDef;
  group: THREE.Group;
  glowMat: THREE.MeshStandardNodeMaterial;
  intactFactor: number;
  baseColor: number;
}

interface RopeVisual {
  def: RopePulleyDef;
  worldX: number;
  holdWheel: THREE.Group;
  climbWheel: THREE.Group;
  holdSegments: THREE.Mesh[];
  climbSegments: THREE.Mesh[];
  ropeMat: THREE.MeshStandardNodeMaterial;
  handleGroup: THREE.Group;
  handleMat: THREE.MeshStandardNodeMaterial;
  padRingMat: THREE.MeshBasicNodeMaterial;
  tipOrb: THREE.Mesh;
  wheelAngle: number;
  lastTension: number;
}

interface PlateVisual {
  id: string;
  worldX: number;
  targetId: string;
  latchId?: string;
  slab: THREE.Mesh;
  baseY: number;
  mat: THREE.MeshStandardNodeMaterial;
  glowRing: THREE.Mesh;
}

interface LatchVisual {
  id: string;
  worldX: number;
  crystal: THREE.Mesh;
  halo: THREE.Mesh;
  beam: THREE.Mesh;
  crystalMat: THREE.MeshStandardNodeMaterial;
  beamMat: THREE.MeshBasicNodeMaterial;
  baseY: number;
}

interface SeesawVisual {
  id: string;
  beamGroup: THREE.Group;
}

interface BashOrbVisual {
  id: string;
  worldX: number;
  group: THREE.Group;
  core: THREE.Mesh;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  coreMat: THREE.MeshStandardNodeMaterial;
  auraMat: THREE.MeshBasicNodeMaterial;
  baseY: number;
}

interface FragmentVisual {
  id: string;
  worldX: number;
  group: THREE.Group;
  core: THREE.Mesh;
  orbit: THREE.Group;
  baseY: number;
  phase: number;
}

interface CheckpointVisual {
  id: string;
  worldX: number;
  flameGroup: THREE.Group;
  flameMat: THREE.MeshStandardNodeMaterial;
  runeMat: THREE.MeshBasicNodeMaterial;
  ringMesh: THREE.Mesh;
}

interface SwayItem {
  obj: THREE.Object3D;
  worldX: number;
  baseRotZ: number;
  amp: number;
  speed: number;
  phase: number;
}

interface SanctuaryVisual {
  group: THREE.Group;
  beatrizRing: THREE.Mesh;
  serenaRing: THREE.Mesh;
  beatrizPadMat: THREE.MeshStandardNodeMaterial;
  serenaPadMat: THREE.MeshStandardNodeMaterial;
  pillar: THREE.Mesh;
  pillarOuter: THREE.Mesh;
  pillarMat: THREE.MeshBasicNodeMaterial;
  pillarOuterMat: THREE.MeshBasicNodeMaterial;
  canopyLeaves: THREE.Group;
  veinMat: THREE.MeshStandardNodeMaterial;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createTiledBoxGeometry(w: number, h: number, d: number, tileSize = 3.2): THREE.BoxGeometry {
  const geom = new THREE.BoxGeometry(w, h, d);
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const uv = geom.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);

    if (nx > 0.5) {
      uv.setXY(i, (pz + d * 0.5) / tileSize, (py + h * 0.5) / tileSize);
    } else if (ny > 0.5) {
      uv.setXY(i, (px + w * 0.5) / tileSize, (pz + d * 0.5) / tileSize);
    } else {
      uv.setXY(i, (px + w * 0.5) / tileSize, (py + h * 0.5) / tileSize);
    }
  }
  uv.needsUpdate = true;
  return geom;
}

function createMossTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#143c32';
    ctx.fillRect(0, 0, 256, 256);
    const rand = mulberry32(101);
    for (let i = 0; i < 650; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 2 + rand() * 9;
      const pick = rand();
      if (pick < 0.45) ctx.fillStyle = 'rgba(24, 92, 66, 0.55)';
      else if (pick < 0.8) ctx.fillStyle = 'rgba(38, 128, 92, 0.45)';
      else if (pick < 0.94) ctx.fillStyle = 'rgba(13, 56, 48, 0.6)';
      else ctx.fillStyle = 'rgba(84, 224, 200, 0.32)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1a2338';
    ctx.fillRect(0, 0, 256, 256);
    const rand = mulberry32(202);
    for (let i = 0; i < 240; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const w = 14 + rand() * 44;
      const h = 8 + rand() * 22;
      const v = Math.floor(24 + rand() * 28);
      ctx.fillStyle = `rgba(${v}, ${v + 12}, ${v + 34}, 0.55)`;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = 'rgba(110, 212, 245, 0.16)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 28; i++) {
      ctx.beginPath();
      let cx = rand() * 256;
      let cy = rand() * 256;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (rand() - 0.5) * 42;
        cy += (rand() - 0.5) * 28;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRuneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1f33';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = 'rgba(170, 245, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 14, 248, 100);
    ctx.lineWidth = 2;
    for (let x = 24; x < 240; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x + 14, 64);
      ctx.lineTo(x, 100);
      ctx.lineTo(x - 14, 64);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = 'rgba(210, 252, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(x, 64, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRopeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#4e6f6e';
    ctx.fillRect(0, 0, 64, 128);
    for (let y = -64; y < 192; y += 14) {
      ctx.strokeStyle = 'rgba(195, 255, 245, 0.72)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 26);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(20, 48, 52, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y + 6);
      ctx.lineTo(64, y + 32);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBacklightHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(125, 242, 232, 0.55)');
    grad.addColorStop(0.45, 'rgba(72, 188, 224, 0.24)');
    grad.addColorStop(1.0, 'rgba(18, 62, 104, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LevelVisuals {
  public readonly root: THREE.Group;
  public readonly livingFoliage: LivingFoliage;

  private readonly scene: THREE.Scene;
  private readonly level: LevelData;
  private readonly dynamicPlatforms: DynamicPlatformVisual[] = [];
  private readonly destructibles: DestructibleVisual[] = [];
  private readonly ropeVisuals = new Map<string, RopeVisual>();
  private readonly plateVisuals: PlateVisual[] = [];
  private readonly latchVisuals: LatchVisual[] = [];
  private readonly seesawVisuals = new Map<string, SeesawVisual>();
  private readonly bashOrbVisuals: BashOrbVisual[] = [];
  private readonly fragmentVisuals: FragmentVisual[] = [];
  private readonly checkpointVisuals: CheckpointVisual[] = [];
  private readonly swayItems: SwayItem[] = [];

  private readonly bashAimGroup: THREE.Group;
  private readonly bashAimRing: THREE.Mesh;
  private readonly bashAimRingMat: THREE.MeshBasicNodeMaterial;
  private readonly bashAimArrow: THREE.Group;
  private readonly bashAimArrowMat: THREE.MeshBasicNodeMaterial;
  private readonly bashAimTailMat: THREE.MeshBasicNodeMaterial;

  private readonly sanctuaryVisual: SanctuaryVisual;

  // Shared pooled materials (zero per-loop allocations!)
  private readonly barkMat: THREE.MeshStandardNodeMaterial;
  private readonly mossMat: THREE.MeshStandardNodeMaterial;
  private readonly stoneMat: THREE.MeshStandardNodeMaterial;
  private readonly stoneCapMat: THREE.MeshStandardNodeMaterial;
  private readonly woodMat: THREE.MeshStandardNodeMaterial;
  private readonly climbMossMat: THREE.MeshStandardNodeMaterial;
  private readonly darkTrunkMat: THREE.MeshStandardNodeMaterial;
  private readonly hangingVineMat: THREE.MeshStandardNodeMaterial;
  private readonly vineDewMat: THREE.MeshBasicNodeMaterial;
  private readonly mossRimMat: THREE.MeshBasicNodeMaterial;
  private readonly stoneRimMat: THREE.MeshBasicNodeMaterial;
  private readonly treeCanopyMat: THREE.MeshStandardNodeMaterial;
  private readonly treeCanopyBackMat: THREE.MeshStandardNodeMaterial;
  private readonly treeBacklightMat: THREE.MeshBasicNodeMaterial;
  private readonly treeClimbStripMat: THREE.MeshStandardNodeMaterial;

  private readonly runeTex: THREE.CanvasTexture;
  private readonly ropeTex: THREE.CanvasTexture;
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(scene: THREE.Scene, level: LevelData) {
    this.scene = scene;
    this.level = level;
    this.root = new THREE.Group();
    this.root.name = 'LevelVisualsRoot';

    const loader = new THREE.TextureLoader();
    const barkTex = loader.load('/assets/bark-moss-albedo.jpg');
    barkTex.wrapS = THREE.RepeatWrapping;
    barkTex.wrapT = THREE.RepeatWrapping;
    barkTex.colorSpace = THREE.SRGBColorSpace;

    const mossTex = createMossTexture();
    const stoneTex = createStoneTexture();
    this.runeTex = createRuneTexture();
    this.ropeTex = createRopeTexture();
    const backlightTex = createBacklightHaloTexture();

    this.disposables.push(barkTex, mossTex, stoneTex, this.runeTex, this.ropeTex, backlightTex);

    this.barkMat = new THREE.MeshStandardNodeMaterial({
      map: barkTex,
      color: 0xb8b0a8,
      roughness: 0.9,
      metalness: 0.04,
    });

    this.mossMat = new THREE.MeshStandardNodeMaterial({
      map: mossTex,
      color: 0x3ba87c,
      roughness: 0.88,
      metalness: 0.02,
      emissive: 0x0b362d,
      emissiveIntensity: 0.32,
    });

    this.stoneMat = new THREE.MeshStandardNodeMaterial({
      map: stoneTex,
      color: 0x5c6e8f,
      roughness: 0.84,
      metalness: 0.12,
    });

    this.stoneCapMat = new THREE.MeshStandardNodeMaterial({
      map: stoneTex,
      color: 0x7b92ba,
      emissive: 0x18385c,
      emissiveIntensity: 0.24,
      roughness: 0.72,
      metalness: 0.16,
    });

    this.woodMat = new THREE.MeshStandardNodeMaterial({
      map: barkTex,
      color: 0x9c7b64,
      roughness: 0.85,
      metalness: 0.05,
    });

    this.climbMossMat = new THREE.MeshStandardNodeMaterial({
      map: mossTex,
      color: 0x2a8f7a,
      emissive: 0x177064,
      emissiveIntensity: 0.42,
      roughness: 0.65,
      metalness: 0.05,
    });

    this.treeClimbStripMat = new THREE.MeshStandardNodeMaterial({
      map: mossTex,
      color: 0x3ad8a8,
      emissive: 0x38d9a9,
      emissiveIntensity: 0.62,
      roughness: 0.55,
      metalness: 0.04,
    });

    this.darkTrunkMat = new THREE.MeshStandardNodeMaterial({
      map: barkTex,
      color: 0x3e3940,
      roughness: 0.94,
      metalness: 0.02,
    });

    this.hangingVineMat = new THREE.MeshStandardNodeMaterial({
      color: 0x2c8c72,
      emissive: 0x35e8cf,
      emissiveIntensity: 0.75,
      roughness: 0.6,
    });

    this.vineDewMat = new THREE.MeshBasicNodeMaterial({
      color: 0x7efcf0,
    });

    this.mossRimMat = new THREE.MeshBasicNodeMaterial({
      color: 0x4eead8,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.stoneRimMat = new THREE.MeshBasicNodeMaterial({
      color: 0x62d9f7,
      transparent: true,
      opacity: 0.42,
    });

    this.treeCanopyMat = new THREE.MeshStandardNodeMaterial({
      color: 0x103542,
      emissive: 0x0a2e3c,
      emissiveIntensity: 0.48,
      roughness: 0.86,
      metalness: 0.02,
    });

    this.treeCanopyBackMat = new THREE.MeshStandardNodeMaterial({
      color: 0x0b2434,
      emissive: 0x144b5e,
      emissiveIntensity: 0.55,
      roughness: 0.88,
      metalness: 0.02,
    });

    this.treeBacklightMat = new THREE.MeshBasicNodeMaterial({
      map: backlightTex,
      color: 0x7ef2ec,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.disposables.push(
      this.barkMat,
      this.mossMat,
      this.stoneMat,
      this.stoneCapMat,
      this.woodMat,
      this.climbMossMat,
      this.treeClimbStripMat,
      this.darkTrunkMat,
      this.hangingVineMat,
      this.vineDewMat,
      this.mossRimMat,
      this.stoneRimMat,
      this.treeCanopyMat,
      this.treeCanopyBackMat,
      this.treeBacklightMat,
    );

    this.buildPlatforms();
    this.buildClimbableTrees();
    this.buildDestructibles();
    this.buildRopes();
    this.buildPlates();
    this.buildLatches();
    this.buildSeesaws();
    this.buildBashOrbs();
    this.buildFragments();
    this.buildCheckpoints();
    this.buildHazards();
    this.sanctuaryVisual = this.buildSanctuary();

    // GPU-instanced living grass, wildflowers, mushrooms, ferns & moss cushions (~6 draw calls total)
    this.livingFoliage = new LivingFoliage(level);
    this.root.add(this.livingFoliage.root);

    const aimParts = this.buildBashAimArrow();
    this.bashAimGroup = aimParts.group;
    this.bashAimRing = aimParts.ring;
    this.bashAimRingMat = aimParts.ringMat;
    this.bashAimArrow = aimParts.arrow;
    this.bashAimArrowMat = aimParts.arrowMat;
    this.bashAimTailMat = aimParts.tailMat;
    this.root.add(this.bashAimGroup);

    scene.add(this.root);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposables.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.disposables.push(mat);
    return mat;
  }

  private freezeStaticTree(rootObj: THREE.Object3D, excludeSet?: Set<THREE.Object3D>): void {
    rootObj.updateMatrixWorld(true);
    rootObj.traverse((obj) => {
      if (excludeSet?.has(obj)) return;
      obj.matrixAutoUpdate = false;
    });
  }

  private buildPlatforms(): void {
    const rand = mulberry32(9001);
    const underLobeGeo = this.trackGeo(new THREE.SphereGeometry(0.42, 7, 5));
    const vineStemUnitGeo = this.trackGeo(new THREE.CylinderGeometry(0.018, 0.012, 1.0, 5));
    const vineDewGeo = this.trackGeo(new THREE.SphereGeometry(0.055, 6, 5));
    const wallTuftGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 6, 5));

    const stoneCapByColor = new Map<number, THREE.MeshStandardNodeMaterial>();
    const stoneRimByColor = new Map<number, THREE.MeshBasicNodeMaterial>();
    const mossRimByColor = new Map<number, THREE.MeshBasicNodeMaterial>();

    for (const def of this.level.platforms) {
      const depth = def.depth ?? 3.2;

      if (def.triggerBehavior === 'bridge' || def.triggerBehavior === 'gate') {
        this.buildDynamicPlatform(def, depth);
        continue;
      }

      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);
      const swayExcludes = new Set<THREE.Object3D>();

      if (def.style === 'wall') {
        if (def.id.startsWith('bound-')) {
          continue;
        }
        const body = new THREE.Mesh(
          this.trackGeo(createTiledBoxGeometry(def.w, def.h, depth, 2.6)),
          this.stoneMat,
        );
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        if (def.climbableWall) {
          const stripH = Math.max(0.6, def.h - 0.35);
          const stripGeo = this.trackGeo(new THREE.BoxGeometry(0.14, stripH, depth * 0.76));
          const leftStrip = new THREE.Mesh(stripGeo, this.climbMossMat);
          leftStrip.position.set(-def.w * 0.5 - 0.03, 0, 0.08);
          group.add(leftStrip);

          const rightStrip = new THREE.Mesh(stripGeo, this.climbMossMat);
          rightStrip.position.set(def.w * 0.5 + 0.03, 0, 0.08);
          group.add(rightStrip);

          const tuftCount = Math.max(3, Math.floor(def.h * 1.1));
          for (let i = 0; i < tuftCount; i++) {
            const ty = -def.h * 0.42 + (i / Math.max(1, tuftCount - 1)) * (def.h * 0.84);
            for (const side of [-1, 1]) {
              const tuft = new THREE.Mesh(wallTuftGeo, this.climbMossMat);
              tuft.position.set(side * (def.w * 0.5 + 0.06), ty, (rand() - 0.5) * 0.9);
              tuft.scale.set(0.7, 1.35, 1.1);
              group.add(tuft);
            }
          }
        }
        this.root.add(group);
        this.freezeStaticTree(group);
        continue;
      }

      if (def.style === 'stone') {
        const bodyH = Math.max(0.2, def.h - 0.14);
        const body = new THREE.Mesh(
          this.trackGeo(createTiledBoxGeometry(def.w, bodyH, depth, 3.0)),
          this.stoneMat,
        );
        body.position.y = -0.07;
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        let capMat = this.stoneCapMat;
        if (def.glowColor) {
          capMat = stoneCapByColor.get(def.glowColor) ?? this.trackMat(
            new THREE.MeshStandardNodeMaterial({
              map: this.stoneMat.map,
              color: 0x7b92ba,
              emissive: def.glowColor,
              emissiveIntensity: 0.55,
              roughness: 0.72,
              metalness: 0.16,
            }),
          );
          stoneCapByColor.set(def.glowColor, capMat);
        }
        const cap = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(def.w + 0.14, 0.18, depth + 0.14)),
          capMat,
        );
        cap.position.y = def.h * 0.5 - 0.09;
        cap.receiveShadow = true;
        group.add(cap);

        let rimMat = this.stoneRimMat;
        if (def.glowColor) {
          rimMat = stoneRimByColor.get(def.glowColor) ?? this.trackMat(
            new THREE.MeshBasicNodeMaterial({
              color: def.glowColor,
              transparent: true,
              opacity: 0.46,
            }),
          );
          stoneRimByColor.set(def.glowColor, rimMat);
        }
        const rim = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(def.w + 0.06, 0.045, 0.05)),
          rimMat,
        );
        rim.position.set(0, def.h * 0.5 - 0.05, depth * 0.5 + 0.06);
        group.add(rim);

        if (def.h < 2.2) {
          this.addUnderRootsAndStalactites(
            group,
            def.x,
            def.w,
            def.h,
            depth,
            true,
            rand,
            underLobeGeo,
            vineStemUnitGeo,
            vineDewGeo,
            swayExcludes,
          );
        }

        this.root.add(group);
        this.freezeStaticTree(group, swayExcludes);
        continue;
      }

      // 'moss' or 'wood' — sculpted bark body + overhanging emerald moss cap + glowing rim
      // (organic front moss cushions, grass & wildflowers are GPU-instanced in LivingFoliage)
      const isWood = def.style === 'wood';
      const bodyH = Math.max(0.25, def.h - 0.16);
      const body = new THREE.Mesh(
        this.trackGeo(createTiledBoxGeometry(def.w, bodyH, depth, 3.2)),
        isWood ? this.woodMat : this.barkMat,
      );
      body.position.y = -0.08;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const capHeight = 0.22;
      const cap = new THREE.Mesh(
        this.trackGeo(createTiledBoxGeometry(def.w + 0.24, capHeight, depth + 0.24, 2.4)),
        this.mossMat,
      );
      cap.position.y = def.h * 0.5 - capHeight * 0.5 + 0.01;
      cap.receiveShadow = true;
      group.add(cap);

      let rimMat = this.mossRimMat;
      if (def.glowColor) {
        rimMat = mossRimByColor.get(def.glowColor) ?? this.trackMat(
          new THREE.MeshBasicNodeMaterial({
            color: def.glowColor,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        mossRimByColor.set(def.glowColor, rimMat);
      }
      const rim = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(def.w + 0.18, 0.04, 0.06)),
        rimMat,
      );
      rim.position.set(0, def.h * 0.5 + 0.005, depth * 0.5 + 0.11);
      group.add(rim);

      if (def.h <= 2.4 || def.oneWay) {
        this.addUnderRootsAndStalactites(
          group,
          def.x,
          def.w,
          def.h,
          depth,
          false,
          rand,
          underLobeGeo,
          vineStemUnitGeo,
          vineDewGeo,
          swayExcludes,
        );
      }

      this.root.add(group);
      this.freezeStaticTree(group, swayExcludes);
    }
  }

  private addUnderRootsAndStalactites(
    group: THREE.Group,
    platX: number,
    w: number,
    h: number,
    d: number,
    isStone: boolean,
    rand: () => number,
    lobeGeo: THREE.BufferGeometry,
    vineStemUnitGeo: THREE.BufferGeometry,
    vineDewGeo: THREE.BufferGeometry,
    swayExcludes: Set<THREE.Object3D>,
  ): void {
    const count = Math.max(2, Math.min(8, Math.floor(w * 0.65)));
    const mat = isStone ? this.stoneMat : this.barkMat;

    for (let i = 0; i < count; i++) {
      const rx = -w * 0.38 + (i / Math.max(1, count - 1)) * w * 0.76 + (rand() - 0.5) * 0.22;
      const lobe = new THREE.Mesh(lobeGeo, mat);
      const sx = 0.85 + rand() * 0.75;
      const sy = 0.42 + rand() * 0.38;
      const sz = 0.75 + rand() * 0.45;
      lobe.scale.set(sx, sy, sz);
      lobe.position.set(rx, -h * 0.5 - sy * 0.12, (rand() - 0.5) * (d * 0.32));
      group.add(lobe);

      // Shared materials & geometries for delicate hanging bioluminescent vines (0 leak!)
      if (!isStone && rand() > 0.5) {
        const vineLen = 0.65 + rand() * 1.15;
        const vinePivot = new THREE.Group();
        vinePivot.position.set(rx + 0.12, -h * 0.5, d * 0.36);

        const stem = new THREE.Mesh(vineStemUnitGeo, this.hangingVineMat);
        stem.scale.y = vineLen;
        stem.position.y = -vineLen * 0.5;
        vinePivot.add(stem);

        const dew = new THREE.Mesh(vineDewGeo, this.vineDewMat);
        dew.position.y = -vineLen;
        vinePivot.add(dew);

        group.add(vinePivot);
        swayExcludes.add(vinePivot);
        this.swayItems.push({
          obj: vinePivot,
          worldX: platX + rx + 0.12,
          baseRotZ: 0,
          amp: 0.07 + rand() * 0.05,
          speed: 1.1 + rand() * 0.7,
          phase: rand() * Math.PI * 2,
        });
      }
    }
  }

  /**
   * Rich 2.5D Climbable Trees (Ori-style):
   * - Recessed sculpted bark trunk (Z=-0.35) + glowing emerald-cyan climbable moss grip strips
   * - Layered one-way branches (Z=0) with velvety moss top & bioluminescent rim
   * - Layered dark canopy crown lobes with moonlit rim backlight halo (Z=-1.1..-1.65)
   */
  private buildClimbableTrees(): void {
    if (!this.level.trees || this.level.trees.length === 0) return;

    const rand = mulberry32(55109);
    const nubGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 6, 5));
    const canopyLobeGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.0, 1));
    const haloGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    const vineStemGeo = this.trackGeo(new THREE.CylinderGeometry(0.018, 0.012, 1.0, 5));
    const vineDewGeo = this.trackGeo(new THREE.SphereGeometry(0.06, 6, 5));

    const treeStripByColor = new Map<number, THREE.MeshStandardNodeMaterial>();
    const branchRimByColor = new Map<number, THREE.MeshBasicNodeMaterial>();

    for (const tree of this.level.trees) {
      const group = new THREE.Group();
      group.name = `ClimbableTree-${tree.id}`;
      group.position.set(tree.x, tree.baseY, 0);
      const swayExcludes = new Set<THREE.Object3D>();

      const trunkH = Math.max(2.5, tree.topY - tree.baseY);
      const halfW = Math.max(0.35, tree.trunkWidth * 0.5);
      const topR = halfW * 0.72;
      const botR = halfW * 1.18;

      // 1. Main sculpted trunk recessed slightly to Z=-0.35 so Beatriz & Serena climb cleanly on Z=0
      const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(topR, botR, trunkH, 10, 2));
      const trunk = new THREE.Mesh(trunkGeo, this.barkMat);
      trunk.position.set(0, trunkH * 0.5, -0.35);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      group.add(trunk);

      // Gnarled root buttresses anchoring trunk to moss ground
      for (const side of [-1, 0, 1]) {
        const rootGeo = this.trackGeo(new THREE.CylinderGeometry(halfW * 0.25, halfW * 0.58, 1.85, 6));
        const rootMesh = new THREE.Mesh(rootGeo, this.barkMat);
        rootMesh.position.set(side * (halfW * 0.9), 0.55, side === 0 ? -0.95 : -0.32);
        rootMesh.rotation.z = side * -0.58;
        rootMesh.rotation.x = side === 0 ? -0.45 : 0.1;
        rootMesh.receiveShadow = true;
        group.add(rootMesh);
      }

      // 2. Luminous vertical climbable moss/claw grip strips along both trunk edges
      let stripMat = this.treeClimbStripMat;
      if (tree.glowColor) {
        stripMat = treeStripByColor.get(tree.glowColor) ?? this.trackMat(
          new THREE.MeshStandardNodeMaterial({
            map: this.mossMat.map,
            color: tree.glowColor,
            emissive: tree.glowColor,
            emissiveIntensity: 0.65,
            roughness: 0.55,
            metalness: 0.04,
          }),
        );
        treeStripByColor.set(tree.glowColor, stripMat);
      }

      const stripH = Math.max(1.0, trunkH - 0.5);
      const stripGeo = this.trackGeo(new THREE.BoxGeometry(0.14, stripH, 0.42));
      for (const side of [-1, 1]) {
        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.set(side * (halfW * 0.92), trunkH * 0.5, -0.08);
        group.add(strip);
      }

      // Glowing stepped bark claw-footholds ascending the trunk face
      const nubCount = Math.max(4, Math.floor(trunkH * 1.15));
      for (let i = 0; i < nubCount; i++) {
        const ny = 0.6 + (i / Math.max(1, nubCount - 1)) * (trunkH - 1.2);
        const side = i % 2 === 0 ? -1 : 1;
        const nub = new THREE.Mesh(nubGeo, stripMat);
        nub.position.set(side * (halfW * 0.72), ny, 0.06);
        nub.scale.set(1.15, 0.72, 0.85);
        group.add(nub);
      }

      // 3. Layered climbable one-way branches (Z=0 gameplay plane)
      let branchRimMat = this.mossRimMat;
      if (tree.glowColor) {
        branchRimMat = branchRimByColor.get(tree.glowColor) ?? this.trackMat(
          new THREE.MeshBasicNodeMaterial({
            color: tree.glowColor,
            transparent: true,
            opacity: 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        branchRimByColor.set(tree.glowColor, branchRimMat);
      }

      for (const b of tree.branches) {
        const localY = b.y - tree.baseY;
        const bGroup = new THREE.Group();
        bGroup.position.set(b.offsetX, localY, 0);

        const plankH = 0.36;
        const plankDepth = 2.25;
        const plank = new THREE.Mesh(
          this.trackGeo(createTiledBoxGeometry(b.w, plankH, plankDepth, 2.4)),
          this.woodMat,
        );
        plank.position.y = -plankH * 0.5;
        plank.castShadow = true;
        plank.receiveShadow = true;
        bGroup.add(plank);

        // Velvety emerald moss cap flush with b.y (exact physics topY)
        const mossCap = new THREE.Mesh(
          this.trackGeo(createTiledBoxGeometry(b.w + 0.16, 0.14, plankDepth + 0.12, 2.2)),
          this.mossMat,
        );
        mossCap.position.y = -0.06;
        mossCap.receiveShadow = true;
        bGroup.add(mossCap);

        // Luminous top front rim for crystal-clear platform silhouette
        const rim = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(b.w + 0.1, 0.045, 0.05)),
          branchRimMat,
        );
        rim.position.set(0, 0.005, plankDepth * 0.5 + 0.06);
        bGroup.add(rim);

        // Diagonal wooden strut curving down to join the main trunk cleanly
        const strutLen = Math.max(0.8, Math.hypot(b.offsetX, 0.95));
        const strut = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.11, 0.18, strutLen, 6)),
          this.barkMat,
        );
        strut.position.set(-b.offsetX * 0.45, -0.52, -0.25);
        strut.rotation.z = Math.atan2(0.85, b.offsetX || 0.01) - Math.PI * 0.5;
        bGroup.add(strut);

        group.add(bGroup);
      }

      // 4. Backlit Ori-style layered silhouette canopy crown (Z=-1.1..-1.65)
      const crownY = trunkH + 0.6;
      const rad = Math.max(2.2, tree.canopyRadius);
      const canopyGroup = new THREE.Group();
      canopyGroup.position.set(0, crownY, -1.25);

      // Moonlit backlight aura disc behind foliage lobes
      const halo = new THREE.Mesh(haloGeo, this.treeBacklightMat);
      halo.scale.set(rad * 3.1, rad * 2.25, 1);
      halo.position.set(0, 0.35, -0.55);
      canopyGroup.add(halo);

      const lobeSpecs = [
        { x: 0, y: 0.7, z: -0.05, sx: 1.35, sy: 0.78, sz: 0.65, back: false },
        { x: -rad * 0.58, y: 0.12, z: -0.18, sx: 1.05, sy: 0.68, sz: 0.6, back: true },
        { x: rad * 0.6, y: 0.18, z: -0.16, sx: 1.08, sy: 0.7, sz: 0.6, back: true },
        { x: -rad * 0.28, y: 1.1, z: -0.22, sx: 0.92, sy: 0.64, sz: 0.55, back: false },
        { x: rad * 0.32, y: 1.05, z: -0.24, sx: 0.95, sy: 0.66, sz: 0.55, back: false },
      ];
      for (const sp of lobeSpecs) {
        const lobe = new THREE.Mesh(
          canopyLobeGeo,
          sp.back ? this.treeCanopyBackMat : this.treeCanopyMat,
        );
        lobe.position.set(sp.x, sp.y, sp.z);
        lobe.scale.set(rad * 0.56 * sp.sx, rad * 0.52 * sp.sy, rad * 0.42 * sp.sz);
        lobe.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI, (rand() - 0.5) * 0.3);
        canopyGroup.add(lobe);
      }

      // 2 delicate glowing hanging vines trailing from canopy eaves
      for (const side of [-1, 1]) {
        const vLen = 1.4 + rand() * 1.3;
        const vinePivot = new THREE.Group();
        vinePivot.position.set(side * rad * 0.55, -0.2, 0.35);

        const stem = new THREE.Mesh(vineStemGeo, this.hangingVineMat);
        stem.scale.y = vLen;
        stem.position.y = -vLen * 0.5;
        vinePivot.add(stem);

        const dew = new THREE.Mesh(vineDewGeo, this.vineDewMat);
        dew.position.y = -vLen;
        vinePivot.add(dew);

        canopyGroup.add(vinePivot);
        swayExcludes.add(vinePivot);
        this.swayItems.push({
          obj: vinePivot,
          worldX: tree.x + side * rad * 0.55,
          baseRotZ: 0,
          amp: 0.065 + rand() * 0.04,
          speed: 0.95 + rand() * 0.55,
          phase: rand() * Math.PI * 2,
        });
      }

      group.add(canopyGroup);
      swayExcludes.add(canopyGroup);
      this.swayItems.push({
        obj: canopyGroup,
        worldX: tree.x,
        baseRotZ: 0,
        amp: 0.024,
        speed: 0.72 + rand() * 0.25,
        phase: rand() * Math.PI * 2,
      });

      this.root.add(group);
      this.freezeStaticTree(group, swayExcludes);
    }
  }

  /**
   * Destructible obstacles blasted open via Volatile Bombs:
   * - `crackedWall`: stone barrier laced with pulsing molten-amber fracture veins
   * - `armoredWeb`: dense silver-violet spider-silk lattice with glowing central weave knot
   */
  private buildDestructibles(): void {
    if (!this.level.destructibles || this.level.destructibles.length === 0) return;

    for (const def of this.level.destructibles) {
      const group = new THREE.Group();
      group.name = `Destructible-${def.id}`;
      group.position.set(def.x, def.y, 0);

      const depth = def.depth ?? 2.6;

      if (def.kind === 'crackedWall') {
        const crackColor = def.color ?? 0xff8c42;
        const body = new THREE.Mesh(
          this.trackGeo(createTiledBoxGeometry(def.w, def.h, depth, 2.2)),
          this.stoneMat,
        );
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        const veinMat = this.trackMat(
          new THREE.MeshStandardNodeMaterial({
            color: crackColor,
            emissive: crackColor,
            emissiveIntensity: 1.8,
            roughness: 0.25,
          }),
        );

        // Glowing jagged fracture seams on front face telegraphing bomb vulnerability
        const seamAngles = [-0.52, 0.44, -0.18, 0.72];
        for (let i = 0; i < seamAngles.length; i++) {
          const seamLen = Math.min(def.w, def.h) * (0.58 + (i % 2) * 0.26);
          const seam = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(seamLen, 0.085, 0.09)),
            veinMat,
          );
          seam.position.set(
            (i - 1.5) * (def.w * 0.15),
            ((i % 2) - 0.5) * (def.h * 0.34),
            depth * 0.5 + 0.03,
          );
          seam.rotation.z = seamAngles[i];
          group.add(seam);
        }

        // Central glowing core fissure
        const coreCrack = new THREE.Mesh(
          this.trackGeo(new THREE.OctahedronGeometry(Math.min(def.w, def.h) * 0.19, 0)),
          veinMat,
        );
        coreCrack.position.set(0, 0, depth * 0.5 + 0.04);
        coreCrack.scale.set(1.1, 1.35, 0.4);
        group.add(coreCrack);

        this.destructibles.push({
          def,
          group,
          glowMat: veinMat,
          intactFactor: 1,
          baseColor: crackColor,
        });
      } else {
        // 'armoredWeb' — dense taut crystalline spider-silk barricade
        const webColor = def.color ?? 0xc49aff;
        const silkMat = this.trackMat(
          new THREE.MeshStandardNodeMaterial({
            color: 0xd9d2f2,
            emissive: webColor,
            emissiveIntensity: 1.15,
            roughness: 0.32,
            transparent: true,
            opacity: 0.9,
          }),
        );

        // Criss-crossing tensioned silk cables spanning full AABB
        const diagLen = Math.hypot(def.w, def.h) * 0.95;
        const diagAngle = Math.atan2(def.h, def.w);
        const strandGeo = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, diagLen, 6));
        for (const side of [-1, 1]) {
          const strand = new THREE.Mesh(strandGeo, silkMat);
          strand.rotation.z = side * (Math.PI * 0.5 - diagAngle);
          strand.position.z = side * 0.14;
          group.add(strand);
        }

        const crossCount = Math.max(3, Math.floor(def.h * 1.1));
        const horizGeo = this.trackGeo(new THREE.CylinderGeometry(0.038, 0.038, def.w * 1.02, 5));
        for (let i = 0; i < crossCount; i++) {
          const t = (i + 0.5) / crossCount;
          const bar = new THREE.Mesh(horizGeo, silkMat);
          bar.rotation.z = Math.PI * 0.5 + (i % 2 === 0 ? 0.08 : -0.08);
          bar.position.set(0, -def.h * 0.45 + t * def.h * 0.9, (i % 2 === 0 ? 1 : -1) * 0.18);
          group.add(bar);
        }

        // Translucent silk membrane
        const sheetMat = this.trackMat(
          new THREE.MeshBasicNodeMaterial({
            color: webColor,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const sheet = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(def.w, def.h)), sheetMat);
        group.add(sheet);

        // Pulsing armored silk knot at center
        const knot = new THREE.Mesh(
          this.trackGeo(new THREE.OctahedronGeometry(Math.min(def.w, def.h) * 0.22, 1)),
          silkMat,
        );
        knot.scale.set(1.0, 1.0, 0.55);
        group.add(knot);

        this.destructibles.push({
          def,
          group,
          glowMat: silkMat,
          intactFactor: 1,
          baseColor: webColor,
        });
      }

      this.root.add(group);
    }
  }

  private buildDynamicPlatform(def: PlatformDef, depth: number): void {
    const group = new THREE.Group();
    group.position.set(def.x, def.y, 0);

    const glowColor = def.glowColor ?? (def.triggerBehavior === 'gate' ? 0xb78eff : 0x5ce8ff);

    const coreMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        map: this.runeTex,
        color: glowColor,
        emissive: glowColor,
        emissiveIntensity: 1.6,
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: def.initiallySolid ? 0.88 : 0.14,
      }),
    );

    const core = new THREE.Mesh(
      this.trackGeo(createTiledBoxGeometry(def.w, def.h, depth * 0.78, 2.2)),
      coreMat,
    );
    group.add(core);

    const rimMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: glowColor,
        transparent: true,
        opacity: def.initiallySolid ? 0.9 : 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const topRim = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(def.w + 0.08, 0.07, depth * 0.86)),
      rimMat,
    );
    topRim.position.y = def.h * 0.5;
    group.add(topRim);

    const socketGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.42, 6));
    const socketMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        color: 0x3b4d6e,
        emissive: glowColor,
        emissiveIntensity: 0.85,
        roughness: 0.45,
        metalness: 0.35,
      }),
    );
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(socketGeo, socketMat);
      socket.position.set(
        def.triggerBehavior === 'gate' ? 0 : side * (def.w * 0.5),
        def.triggerBehavior === 'gate' ? side * (def.h * 0.5) : 0,
        0,
      );
      group.add(socket);
    }

    this.root.add(group);
    this.dynamicPlatforms.push({
      def,
      group,
      coreMat,
      rimMat,
      solidFactor: def.initiallySolid ? 1 : 0,
    });
  }

  private createPulleyWheel(
    hubMat: THREE.MeshStandardNodeMaterial,
    woodRingMat: THREE.MeshStandardNodeMaterial,
    rimGeo: THREE.BufferGeometry,
    spokeGeo: THREE.BufferGeometry,
    hubGeo: THREE.BufferGeometry,
  ): THREE.Group {
    const wheel = new THREE.Group();
    wheel.add(new THREE.Mesh(rimGeo, woodRingMat));

    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(spokeGeo, woodRingMat);
      spoke.rotation.z = (i * Math.PI) / 3;
      wheel.add(spoke);
    }

    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.x = Math.PI * 0.5;
    wheel.add(hub);

    return wheel;
  }

  private buildRopes(): void {
    const frameMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        map: this.woodMat.map,
        color: 0x6f5342,
        roughness: 0.85,
        metalness: 0.08,
      }),
    );
    const woodRingMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        color: 0x7c5c46,
        roughness: 0.72,
        metalness: 0.18,
      }),
    );
    const rimGeo = this.trackGeo(new THREE.TorusGeometry(0.46, 0.095, 10, 22));
    const spokeGeo = this.trackGeo(new THREE.BoxGeometry(0.84, 0.08, 0.09));
    const hubGeo = this.trackGeo(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 12));
    const segGeo = this.trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 1.0, 8));
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.24, 0.055, 8, 18));
    const knotGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 8, 6));
    const padRingGeo = this.trackGeo(new THREE.RingGeometry(0.45, 0.68, 24));
    const tipOrbGeo = this.trackGeo(new THREE.OctahedronGeometry(0.18, 1));
    const bracketGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.72, 0.72));

    for (const def of this.level.ropes) {
      const group = new THREE.Group();
      group.name = `RopePulley-${def.id}`;

      const spanDx = def.climbWheelX - def.holdWheelX;
      const spanDy = def.climbWheelY - def.holdWheelY;
      const spanLen = Math.hypot(spanDx, spanDy);
      const midX = (def.holdWheelX + def.climbWheelX) * 0.5;
      const midY = (def.holdWheelY + def.climbWheelY) * 0.5;
      const spanAngle = Math.atan2(spanDy, spanDx);

      const crossbar = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(spanLen + 1.8, 0.34, 0.42)),
        frameMat,
      );
      crossbar.position.set(midX, midY + 0.55, -0.55);
      crossbar.rotation.z = spanAngle;
      group.add(crossbar);

      for (const [wx, wy] of [
        [def.holdWheelX, def.holdWheelY],
        [def.climbWheelX, def.climbWheelY],
      ]) {
        const bracket = new THREE.Mesh(bracketGeo, frameMat);
        bracket.position.set(wx, wy + 0.25, -0.35);
        group.add(bracket);

        const postHeight = Math.max(4.5, wy - Math.min(def.holdPadY, def.tautBottomY) + 2.5);
        const post = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.16, 0.24, postHeight, 7)),
          this.darkTrunkMat,
        );
        post.position.set(wx, wy + 0.55 - postHeight * 0.5, -1.15);
        group.add(post);
      }

      const hubMat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 1.9,
          roughness: 0.2,
        }),
      );

      const holdWheel = this.createPulleyWheel(hubMat, woodRingMat, rimGeo, spokeGeo, hubGeo);
      holdWheel.position.set(def.holdWheelX, def.holdWheelY, -0.04);
      group.add(holdWheel);

      const climbWheel = this.createPulleyWheel(hubMat, woodRingMat, rimGeo, spokeGeo, hubGeo);
      climbWheel.position.set(def.climbWheelX, def.climbWheelY, -0.04);
      group.add(climbWheel);

      const ropeMat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          map: this.ropeTex,
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 1.05,
          roughness: 0.45,
          metalness: 0.05,
        }),
      );

      const topSpan = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, spanLen, 8)),
        ropeMat,
      );
      topSpan.position.set(midX, midY + 0.44, 0);
      topSpan.rotation.z = spanAngle - Math.PI * 0.5;
      group.add(topSpan);

      const holdSegments: THREE.Mesh[] = [];
      const climbSegments: THREE.Mesh[] = [];

      for (let i = 0; i < 20; i++) {
        const seg = new THREE.Mesh(segGeo, ropeMat);
        seg.visible = false;
        group.add(seg);
        holdSegments.push(seg);
      }
      for (let i = 0; i < 24; i++) {
        const seg = new THREE.Mesh(segGeo, ropeMat);
        seg.visible = false;
        group.add(seg);
        climbSegments.push(seg);
      }

      const handleGroup = new THREE.Group();
      const handleMat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 1.85,
          roughness: 0.25,
        }),
      );
      handleGroup.add(new THREE.Mesh(ringGeo, handleMat));
      const knot = new THREE.Mesh(knotGeo, handleMat);
      knot.position.y = 0.24;
      handleGroup.add(knot);
      handleGroup.position.set(def.holdPadX, def.holdPadY + 0.35, 0.04);
      group.add(handleGroup);

      const padRingMat = this.trackMat(
        new THREE.MeshBasicNodeMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const padRing = new THREE.Mesh(padRingGeo, padRingMat);
      padRing.rotation.x = -Math.PI * 0.5;
      padRing.position.set(def.holdPadX, def.holdPadY - 0.36, 0);
      group.add(padRing);

      const tipOrb = new THREE.Mesh(tipOrbGeo, handleMat);
      tipOrb.position.set(def.climbWheelX, def.slackBottomY, 0.04);
      group.add(tipOrb);

      this.root.add(group);
      this.ropeVisuals.set(def.id, {
        def,
        worldX: (def.holdWheelX + def.climbWheelX) * 0.5,
        holdWheel,
        climbWheel,
        holdSegments,
        climbSegments,
        ropeMat,
        handleGroup,
        handleMat,
        padRingMat,
        tipOrb,
        wheelAngle: 0,
        lastTension: 0,
      });
    }
  }

  private buildPlates(): void {
    for (const def of this.level.plates) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);

      const base = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(def.w + 0.35, 0.16, 1.9)),
        this.stoneMat,
      );
      base.position.y = -0.08;
      group.add(base);

      const mat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          map: this.runeTex,
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 0.9,
          roughness: 0.3,
        }),
      );
      const slab = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(def.w, 0.14, 1.55)),
        mat,
      );
      slab.position.y = 0.04;
      group.add(slab);

      const glowRing = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(def.w * 0.42, def.w * 0.56, 24)),
        this.trackMat(
          new THREE.MeshBasicNodeMaterial({
            color: def.color,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      glowRing.rotation.x = -Math.PI * 0.5;
      glowRing.position.y = 0.06;
      group.add(glowRing);

      this.root.add(group);
      this.plateVisuals.push({
        id: def.id,
        worldX: def.x,
        targetId: def.targetId,
        latchId: def.latchId,
        slab,
        baseY: 0.04,
        mat,
        glowRing,
      });
    }
  }

  private buildLatches(): void {
    const pedestalGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 0.55, 6));
    const crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(0.32, 0));
    const haloGeo = this.trackGeo(new THREE.TorusGeometry(0.48, 0.03, 8, 24));
    const beamGeo = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.32, 6.5, 10, 1, true));

    for (const def of this.level.latches) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);

      const pedestal = new THREE.Mesh(pedestalGeo, this.stoneMat);
      pedestal.position.y = -0.45;
      group.add(pedestal);

      const crystalMat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 1.4,
          roughness: 0.18,
          metalness: 0.2,
        }),
      );
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.scale.set(0.8, 1.35, 0.8);
      crystal.position.y = 0.25;
      group.add(crystal);

      const halo = new THREE.Mesh(
        haloGeo,
        this.trackMat(
          new THREE.MeshBasicNodeMaterial({
            color: def.color,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      halo.position.y = 0.25;
      group.add(halo);

      const beamMat = this.trackMat(
        new THREE.MeshBasicNodeMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 3.2;
      group.add(beam);

      this.root.add(group);
      this.latchVisuals.push({
        id: def.id,
        worldX: def.x,
        crystal,
        halo,
        beam,
        crystalMat,
        beamMat,
        baseY: 0.25,
      });
    }
  }

  private buildSeesaws(): void {
    const axleMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        color: 0x62e8ff,
        emissive: 0x45d8ff,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      }),
    );
    const leftMarkerMat = this.trackMat(new THREE.MeshBasicNodeMaterial({ color: 0xffc66e }));
    const rightMarkerMat = this.trackMat(new THREE.MeshBasicNodeMaterial({ color: 0x6ff5ff }));
    const axleGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 1.95, 12));
    const markerGeo = this.trackGeo(new THREE.BoxGeometry(0.65, 0.12, 1.82));

    for (const def of this.level.seesaws) {
      const rootGroup = new THREE.Group();
      rootGroup.position.set(def.pivotX, def.pivotY, 0);

      const fulcrumHeight = Math.max(2.0, def.pivotY + 0.5);
      const fulcrum = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.68, fulcrumHeight, 6)),
        this.stoneMat,
      );
      fulcrum.position.set(0, -fulcrumHeight * 0.5, -0.05);
      rootGroup.add(fulcrum);

      const axle = new THREE.Mesh(axleGeo, axleMat);
      axle.rotation.x = Math.PI * 0.5;
      rootGroup.add(axle);

      const beamGroup = new THREE.Group();
      const log = new THREE.Mesh(
        this.trackGeo(createTiledBoxGeometry(def.length, def.thickness, 1.7, 2.4)),
        this.woodMat,
      );
      log.castShadow = true;
      log.receiveShadow = true;
      beamGroup.add(log);

      const mossTop = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(def.length + 0.08, 0.1, 1.78)),
        this.mossMat,
      );
      mossTop.position.y = def.thickness * 0.5 + 0.02;
      beamGroup.add(mossTop);

      const leftMarker = new THREE.Mesh(markerGeo, leftMarkerMat);
      leftMarker.position.set(-def.length * 0.5 + 0.42, def.thickness * 0.5 + 0.05, 0);
      beamGroup.add(leftMarker);

      const rightMarker = new THREE.Mesh(markerGeo, rightMarkerMat);
      rightMarker.position.set(def.length * 0.5 - 0.42, def.thickness * 0.5 + 0.05, 0);
      beamGroup.add(rightMarker);

      rootGroup.add(beamGroup);
      this.root.add(rootGroup);
      this.seesawVisuals.set(def.id, { id: def.id, beamGroup });
    }
  }

  private buildBashOrbs(): void {
    for (const def of this.level.bashOrbs) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);

      const coreMat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 2.3,
          roughness: 0.1,
          metalness: 0.1,
        }),
      );
      const core = new THREE.Mesh(
        this.trackGeo(new THREE.OctahedronGeometry(def.radius * 0.55, 1)),
        coreMat,
      );
      group.add(core);

      const ringMat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          color: 0xeaf8ff,
          emissive: def.color,
          emissiveIntensity: 1.4,
          roughness: 0.2,
          metalness: 0.6,
        }),
      );
      const ringA = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(def.radius * 0.88, 0.04, 8, 26)),
        ringMat,
      );
      group.add(ringA);

      const ringB = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(def.radius * 1.12, 0.025, 8, 26)),
        ringMat,
      );
      ringB.rotation.x = Math.PI * 0.35;
      group.add(ringB);

      const auraMat = this.trackMat(
        new THREE.MeshBasicNodeMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const aura = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(def.radius * 1.38, 12, 10)),
        auraMat,
      );
      group.add(aura);

      this.root.add(group);
      this.bashOrbVisuals.push({
        id: def.id,
        worldX: def.x,
        group,
        core,
        ringA,
        ringB,
        coreMat,
        auraMat,
        baseY: def.y,
      });
    }
  }

  private buildBashAimArrow(): {
    group: THREE.Group;
    ring: THREE.Mesh;
    ringMat: THREE.MeshBasicNodeMaterial;
    arrow: THREE.Group;
    arrowMat: THREE.MeshBasicNodeMaterial;
    tailMat: THREE.MeshBasicNodeMaterial;
  } {
    const group = new THREE.Group();
    group.visible = false;
    group.position.z = 0.45;

    const ringMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0x9ef9ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.95, 1.12, 32)), ringMat);
    group.add(ring);

    const arrow = new THREE.Group();
    const arrowMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0xfff1a8,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const shaft = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.75, 0.14, 0.08)), arrowMat);
    shaft.position.set(1.55, 0, 0);
    arrow.add(shaft);

    const head = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.32, 0.62, 4)), arrowMat);
    head.rotation.z = -Math.PI * 0.5;
    head.position.set(2.58, 0, 0);
    arrow.add(head);

    const tailMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0x72e6ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const tail = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.92, 0.09, 0.06)), tailMat);
    tail.position.set(-1.38, 0, 0);
    arrow.add(tail);

    group.add(arrow);
    return { group, ring, ringMat, arrow, arrowMat, tailMat };
  }

  private buildFragments(): void {
    const coreMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        color: 0xaafaff,
        emissive: 0x62ecff,
        emissiveIntensity: 2.5,
        roughness: 0.1,
        metalness: 0.15,
      }),
    );
    const moteMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0xffe4a0,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const auraMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0x6cecff,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const coreGeo = this.trackGeo(new THREE.OctahedronGeometry(0.24, 0));
    const auraGeo = this.trackGeo(new THREE.SphereGeometry(0.45, 10, 8));
    const moteGeo = this.trackGeo(new THREE.SphereGeometry(0.055, 6, 5));

    this.level.fragments.forEach((def, idx) => {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0.08);

      const core = new THREE.Mesh(coreGeo, coreMat);
      core.scale.set(0.75, 1.35, 0.75);
      group.add(core);

      const aura = new THREE.Mesh(auraGeo, auraMat);
      group.add(aura);

      const orbit = new THREE.Group();
      const m1 = new THREE.Mesh(moteGeo, moteMat);
      m1.position.set(0.36, 0.05, 0);
      orbit.add(m1);
      const m2 = new THREE.Mesh(moteGeo, moteMat);
      m2.position.set(-0.36, -0.05, 0.08);
      orbit.add(m2);
      group.add(orbit);

      this.root.add(group);
      this.fragmentVisuals.push({
        id: def.id,
        worldX: def.x,
        group,
        core,
        orbit,
        baseY: def.y,
        phase: idx * 0.85,
      });
    });
  }

  private buildCheckpoints(): void {
    const shrineStoneMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        map: this.stoneMat.map,
        color: 0x456b8e,
        emissive: 0x163957,
        emissiveIntensity: 0.48,
        roughness: 0.72,
        metalness: 0.14,
      }),
    );
    const flameCoreMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0xffe6a3,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const ringMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0x76eeff,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const monolithGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.52, 1.9, 8));
    const archTopGeo = this.trackGeo(new THREE.TorusGeometry(0.46, 0.09, 8, 20, Math.PI));
    const runeInsetGeo = this.trackGeo(new THREE.RingGeometry(0.16, 0.24, 16));
    const flameMainGeo = this.trackGeo(new THREE.ConeGeometry(0.24, 0.82, 7));
    const flameCoreGeo = this.trackGeo(new THREE.ConeGeometry(0.12, 0.55, 6));
    const groundRingGeo = this.trackGeo(new THREE.RingGeometry(0.68, 0.88, 24));

    for (const def of this.level.checkpoints) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, -0.55);

      const monolith = new THREE.Mesh(monolithGeo, shrineStoneMat);
      monolith.position.y = 0.45;
      group.add(monolith);

      const archTop = new THREE.Mesh(archTopGeo, shrineStoneMat);
      archTop.position.y = 1.42;
      group.add(archTop);

      const runeMat = this.trackMat(
        new THREE.MeshBasicNodeMaterial({
          color: 0x62dcff,
          transparent: true,
          opacity: 0.5,
        }),
      );
      const runeInset = new THREE.Mesh(runeInsetGeo, runeMat);
      runeInset.position.set(0, 0.92, 0.44);
      group.add(runeInset);

      const flameGroup = new THREE.Group();
      flameGroup.position.set(0, 1.48, 0.05);

      const flameMat = this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          color: 0x8ef5ff,
          emissive: 0x6ce8ff,
          emissiveIntensity: 0.4,
          roughness: 0.15,
          transparent: true,
          opacity: 0.4,
        }),
      );

      const flameMain = new THREE.Mesh(flameMainGeo, flameMat);
      flameMain.position.y = 0.32;
      flameGroup.add(flameMain);

      const flameCore = new THREE.Mesh(flameCoreGeo, flameCoreMat);
      flameCore.position.y = 0.24;
      flameGroup.add(flameCore);

      group.add(flameGroup);

      const ringMesh = new THREE.Mesh(groundRingGeo, ringMat);
      ringMesh.rotation.x = -Math.PI * 0.5;
      ringMesh.position.set(0, -0.46, 0.55);
      group.add(ringMesh);

      this.root.add(group);
      this.checkpointVisuals.push({
        id: def.id,
        worldX: def.x,
        flameGroup,
        flameMat,
        runeMat,
        ringMesh,
      });
    }
  }

  private buildHazards(): void {
    const rand = mulberry32(6060);
    const brambleMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        color: 0x261224,
        emissive: 0x450d26,
        emissiveIntensity: 0.65,
        roughness: 0.8,
      }),
    );
    const tipMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        color: 0xff4c78,
        emissive: 0xff2b63,
        emissiveIntensity: 2.1,
        roughness: 0.3,
      }),
    );
    const unitSpikeGeo = this.trackGeo(new THREE.ConeGeometry(0.14, 1.0, 5));
    const unitTipGeo = this.trackGeo(new THREE.ConeGeometry(0.055, 0.36, 5));

    for (const def of this.level.hazards) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);

      const base = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(def.w, def.h * 0.4, 2.2)),
        brambleMat,
      );
      base.position.y = -def.h * 0.3;
      group.add(base);

      const spikeCount = Math.max(4, Math.min(28, Math.floor(def.w * 2.1)));
      for (let i = 0; i < spikeCount; i++) {
        const sx = -def.w * 0.46 + (i / Math.max(1, spikeCount - 1)) * def.w * 0.92;
        const sh = def.h * (0.7 + rand() * 0.55);
        const sz = (rand() - 0.5) * 1.4;

        const spike = new THREE.Mesh(unitSpikeGeo, brambleMat);
        spike.scale.y = sh;
        spike.position.set(sx, -def.h * 0.45 + sh * 0.5, sz);
        spike.rotation.z = (rand() - 0.5) * 0.48;
        group.add(spike);

        const tip = new THREE.Mesh(unitTipGeo, tipMat);
        tip.position.y = 0.38;
        spike.add(tip);
      }

      this.root.add(group);
      this.freezeStaticTree(group);
    }
  }

  private buildSanctuary(): SanctuaryVisual {
    const s = this.level.sanctuary;
    const group = new THREE.Group();
    group.name = 'AncestralSpiritTreeSanctuary';
    group.position.set(s.x, s.y, 0);

    const treeGroup = new THREE.Group();
    treeGroup.position.set(0, 0, -2.6);

    const trunkMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        map: this.barkMat.map,
        color: 0x7c7482,
        emissive: 0x1e2c45,
        emissiveIntensity: 0.45,
        roughness: 0.78,
      }),
    );
    const veinMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        color: 0x9af6ff,
        emissive: 0x7cecff,
        emissiveIntensity: 1.9,
        roughness: 0.2,
      }),
    );

    const trunkBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.05, 2.35, 4.5, 10)),
      trunkMat,
    );
    trunkBase.position.y = 2.1;
    treeGroup.add(trunkBase);

    const trunkUpper = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.72, 1.12, 7.8, 10)),
      trunkMat,
    );
    trunkUpper.position.y = 8.0;
    treeGroup.add(trunkUpper);

    const rootGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.48, 3.8, 7));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const rootMesh = new THREE.Mesh(rootGeo, trunkMat);
      rootMesh.position.set(Math.cos(ang) * 1.9, 0.6, Math.sin(ang) * 1.3);
      rootMesh.rotation.z = -Math.cos(ang) * 0.85;
      rootMesh.rotation.x = Math.sin(ang) * 0.65;
      treeGroup.add(rootMesh);
    }

    const veinGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.95, 0.14));
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const angle = t * Math.PI * 3.2;
      const rad = 1.65 - t * 0.82;
      const vein = new THREE.Mesh(veinGeo, veinMat);
      vein.position.set(Math.cos(angle) * rad, 0.9 + t * 9.5, Math.sin(angle) * rad * 0.65 + 0.55);
      vein.rotation.z = -Math.sin(angle) * 0.45;
      treeGroup.add(vein);
    }

    const boughGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.58, 6.8, 8));
    for (const side of [-1, 1]) {
      const bough = new THREE.Mesh(boughGeo, trunkMat);
      bough.position.set(side * 2.8, 10.6, 0.2);
      bough.rotation.z = side * -1.05;
      treeGroup.add(bough);
    }

    // Shimmering golden-cyan-lilac canopy crown using 4 shared materials (zero loop leak!)
    const canopyLeaves = new THREE.Group();
    canopyLeaves.position.set(0, 12.2, 0.4);
    const rand = mulberry32(8888);
    const leafColors = [0x82f5ff, 0xffe08a, 0xc3adff, 0x62ebd4];
    const leafMats = leafColors.map((col) =>
      this.trackMat(
        new THREE.MeshStandardNodeMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.55,
          roughness: 0.3,
          transparent: true,
          opacity: 0.88,
        }),
      ),
    );
    const leafGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.65, 0));

    for (let i = 0; i < 36; i++) {
      const leaf = new THREE.Mesh(leafGeo, leafMats[i % leafMats.length]);
      const a = rand() * Math.PI * 2;
      const r = 0.8 + rand() * 4.8;
      const sc = 0.72 + rand() * 0.95;
      leaf.position.set(Math.cos(a) * r * 1.35, (rand() - 0.35) * 3.0, Math.sin(a) * r * 0.65);
      leaf.scale.set(sc * 1.25, sc * 0.65, sc);
      canopyLeaves.add(leaf);
    }
    treeGroup.add(canopyLeaves);
    group.add(treeGroup);

    // Carved sanctuary stone dais
    const dais = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(3.8, 4.3, 0.24, 12)),
      this.stoneMat,
    );
    dais.position.y = 0.08;
    group.add(dais);

    // Twin Beatriz (amber) & Serena (lilac) floor altar runes
    const padGeo = this.trackGeo(new THREE.CylinderGeometry(0.95, 1.05, 0.14, 18));
    const altarRingGeo = this.trackGeo(new THREE.RingGeometry(1.05, 1.24, 28));

    const beatrizPadMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        map: this.runeTex,
        color: 0xffb357,
        emissive: 0xff9f38,
        emissiveIntensity: 1.7,
        roughness: 0.25,
      }),
    );
    const beatrizPad = new THREE.Mesh(padGeo, beatrizPadMat);
    beatrizPad.position.set(s.beatrizPadX - s.x, s.padY - s.y - 0.06, 0.1);
    group.add(beatrizPad);

    const beatrizRing = new THREE.Mesh(
      altarRingGeo,
      this.trackMat(
        new THREE.MeshBasicNodeMaterial({
          color: 0xffc670,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    beatrizRing.rotation.x = -Math.PI * 0.5;
    beatrizRing.position.set(s.beatrizPadX - s.x, s.padY - s.y + 0.03, 0.1);
    group.add(beatrizRing);

    const serenaPadMat = this.trackMat(
      new THREE.MeshStandardNodeMaterial({
        map: this.runeTex,
        color: 0xb799ff,
        emissive: 0x9b7aff,
        emissiveIntensity: 1.7,
        roughness: 0.25,
      }),
    );
    const serenaPad = new THREE.Mesh(padGeo, serenaPadMat);
    serenaPad.position.set(s.serenaPadX - s.x, s.padY - s.y - 0.06, 0.1);
    group.add(serenaPad);

    const serenaRing = new THREE.Mesh(
      altarRingGeo,
      this.trackMat(
        new THREE.MeshBasicNodeMaterial({
          color: 0xcbb8ff,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    serenaRing.rotation.x = -Math.PI * 0.5;
    serenaRing.position.set(s.serenaPadX - s.x, s.padY - s.y + 0.03, 0.1);
    group.add(serenaRing);

    const pillarMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0xfff0c4,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const pillar = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.42, 0.72, 16, 16, 1, true)),
      pillarMat,
    );
    pillar.position.set(0, 8.0, -0.35);
    group.add(pillar);

    const pillarOuterMat = this.trackMat(
      new THREE.MeshBasicNodeMaterial({
        color: 0x7ef2ff,
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const pillarOuter = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.15, 1.75, 16, 16, 1, true)),
      pillarOuterMat,
    );
    pillarOuter.position.set(0, 8.0, -0.35);
    group.add(pillarOuter);

    this.root.add(group);
    return {
      group,
      beatrizRing,
      serenaRing,
      beatrizPadMat,
      serenaPadMat,
      pillar,
      pillarOuter,
      pillarMat,
      pillarOuterMat,
      canopyLeaves,
      veinMat,
    };
  }

  private isTriggerActive(triggerId: string | undefined, puzzleState: PuzzleWorldState): boolean {
    if (!triggerId) return false;
    if (triggerId === 'boss-defeated') return puzzleState.bossDefeated;
    if (puzzleState.platesPressed.get(triggerId)) return true;
    if (puzzleState.latchesActivated.has(triggerId)) return true;

    for (const latch of this.level.latches) {
      if (latch.targetId === triggerId && puzzleState.latchesActivated.has(latch.id)) {
        return true;
      }
    }
    for (const plate of this.level.plates) {
      if (plate.id === triggerId || plate.targetId === triggerId) {
        if (puzzleState.platesPressed.get(plate.id)) return true;
        if (plate.latchId && puzzleState.latchesActivated.has(plate.latchId)) return true;
      }
    }
    return false;
  }

  private updateRopeSegments(
    segments: THREE.Mesh[],
    nodes: { x: number; y: number }[],
    zOffset: number,
  ): void {
    const segCount = Math.min(segments.length, Math.max(0, nodes.length - 1));
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (i >= segCount) {
        seg.visible = false;
        continue;
      }
      const a = nodes[i];
      const b = nodes[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.001) {
        seg.visible = false;
        continue;
      }
      seg.visible = true;
      seg.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, zOffset);
      seg.scale.set(1, len + 0.04, 1);
      seg.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;
    }
  }

  /**
   * Updates the 3D Spirit Bash directional indicator:
   * - `'bomb'`: fiery orange-amber arrow (0xff8b3d) points where the BOMB flies;
   *   opposite recoil tail shows the active cat's aura color.
   * - `'orb'` / `'partner'`: golden arrow (0xfff1a8) points where the cat launches.
   */
  public updateBashAimArrow(
    visible: boolean,
    targetX: number,
    targetY: number,
    angle: number,
    targetKind: BashTargetKind,
    activeCatId: CatId,
    time: number,
  ): void {
    if (!visible) {
      this.bashAimGroup.visible = false;
      return;
    }

    this.bashAimGroup.visible = true;
    this.bashAimGroup.position.set(targetX, targetY, 0.45);
    this.bashAimArrow.rotation.z = angle;

    const pulse = 1.0 + 0.09 * Math.sin(time * 16.0);
    this.bashAimRing.scale.set(pulse, pulse, 1);
    this.bashAimRing.rotation.z = time * 3.2;

    if (targetKind === 'bomb') {
      this.bashAimArrowMat.color.setHex(0xff8b3d);
      this.bashAimRingMat.color.setHex(0xff9f52);
      this.bashAimTailMat.color.setHex(activeCatId === 'beatriz' ? 0xffb347 : 0x9ec5ff);
    } else {
      this.bashAimArrowMat.color.setHex(0xfff1a8);
      this.bashAimRingMat.color.setHex(0x9ef9ff);
      this.bashAimTailMat.color.setHex(0x72e6ff);
    }
  }

  public updateFoliage(
    timeSec: number,
    beatriz: Vec2,
    serena: Vec2,
    lastPulse: AcousticPulse | null,
  ): void {
    this.livingFoliage.update(timeSec, beatriz, serena, lastPulse);
  }

  public update(
    dt: number,
    time: number,
    puzzleState: PuzzleWorldState,
    beatriz: CatRuntime,
    serena: CatRuntime,
    activeCatId: CatId,
    cameraX?: number,
  ): void {
    const hasCam = cameraX !== undefined;
    const cullDist = 46;
    // 1. Dynamic Light Bridges & Spirit / Boss Gates
    for (const dp of this.dynamicPlatforms) {
      const triggered = this.isTriggerActive(dp.def.linkedTriggerId, puzzleState);
      const isSolid = dp.def.triggerBehavior === 'gate' ? !triggered : triggered;
      const target = isSolid ? 1 : 0;
      dp.solidFactor += (target - dp.solidFactor) * Math.min(1, dt * 8.5);

      const pulse = 0.88 + 0.12 * Math.sin(time * 4.2 + dp.def.x);
      if (dp.def.triggerBehavior === 'gate') {
        dp.coreMat.opacity = 0.04 + dp.solidFactor * 0.86;
        dp.coreMat.emissiveIntensity = (0.15 + dp.solidFactor * 2.0) * pulse;
        dp.rimMat.opacity = 0.04 + dp.solidFactor * 0.84;
        dp.group.scale.y = Math.max(0.05, dp.solidFactor);
        dp.group.visible = dp.solidFactor > 0.06;
      } else {
        dp.coreMat.opacity = 0.12 + dp.solidFactor * 0.78;
        dp.coreMat.emissiveIntensity = (0.35 + dp.solidFactor * 1.95) * pulse;
        dp.rimMat.opacity = 0.16 + dp.solidFactor * 0.78;
        dp.group.scale.y = 0.45 + dp.solidFactor * 0.55;
      }
    }

    // 2. Destructible Cracked Walls & Armored Webs
    for (const d of this.destructibles) {
      const destroyed = puzzleState.destroyedObstacles.has(d.def.id);
      const target = destroyed ? 0 : 1;
      d.intactFactor += (target - d.intactFactor) * Math.min(1, dt * 11.0);

      if (d.intactFactor < 0.04) {
        d.group.visible = false;
      } else {
        d.group.visible = true;
        const sc = 0.4 + d.intactFactor * 0.6;
        d.group.scale.set(sc, sc, sc);
        const pulse =
          d.def.kind === 'crackedWall'
            ? 1.45 + 0.65 * Math.sin(time * 3.8 + d.def.x)
            : 0.95 + 0.35 * Math.sin(time * 2.9 + d.def.x);
        d.glowMat.emissiveIntensity = pulse;
      }
    }

    // 3. Rope Pulleys & Verlet Chains
    for (const [id, rv] of this.ropeVisuals) {
      if (hasCam && Math.abs(rv.worldX - cameraX) > cullDist + 10) continue;
      const runtime = puzzleState.ropes.get(id);
      const tension = runtime ? runtime.tension : 0;
      const dTension = tension - rv.lastTension;
      rv.lastTension = tension;

      rv.wheelAngle += dTension * 5.2;
      rv.holdWheel.rotation.z = rv.wheelAngle;
      rv.climbWheel.rotation.z = rv.wheelAngle;

      const activeGlow =
        runtime && (runtime.heldByCat !== null || runtime.climbedByCat !== null || runtime.permanentlyLatched);
      rv.ropeMat.emissiveIntensity = activeGlow
        ? 1.9 + 0.35 * Math.sin(time * 5.0)
        : 0.95 + tension * 0.65;
      rv.handleMat.emissiveIntensity = activeGlow ? 2.5 : 1.55 + 0.35 * Math.sin(time * 3.2);
      rv.padRingMat.opacity = activeGlow ? 0.85 : 0.42 + 0.2 * Math.sin(time * 2.8);

      if (runtime && runtime.holdNodes.length >= 2) {
        this.updateRopeSegments(rv.holdSegments, runtime.holdNodes, 0.04);
        const lastHold = runtime.holdNodes[runtime.holdNodes.length - 1];
        rv.handleGroup.position.set(lastHold.x, lastHold.y, 0.06);
      } else {
        const fallbackHold = [
          { x: rv.def.holdWheelX, y: rv.def.holdWheelY },
          { x: rv.def.holdPadX, y: rv.def.holdPadY + 0.4 },
        ];
        this.updateRopeSegments(rv.holdSegments, fallbackHold, 0.04);
        rv.handleGroup.position.set(rv.def.holdPadX, rv.def.holdPadY + 0.4, 0.06);
      }

      if (runtime && runtime.climbNodes.length >= 2) {
        this.updateRopeSegments(rv.climbSegments, runtime.climbNodes, 0.04);
        const lastClimb = runtime.climbNodes[runtime.climbNodes.length - 1];
        rv.tipOrb.position.set(lastClimb.x, lastClimb.y, 0.06);
      } else {
        const bottomY = rv.def.slackBottomY + (rv.def.tautBottomY - rv.def.slackBottomY) * tension;
        const fallbackClimb = [
          { x: rv.def.climbWheelX, y: rv.def.climbWheelY },
          { x: rv.def.climbWheelX, y: bottomY },
        ];
        this.updateRopeSegments(rv.climbSegments, fallbackClimb, 0.04);
        rv.tipOrb.position.set(rv.def.climbWheelX, bottomY, 0.06);
      }
      rv.tipOrb.rotation.y = time * 2.4;
    }

    // 4. Pressure Plates
    for (const pv of this.plateVisuals) {
      if (hasCam && Math.abs(pv.worldX - cameraX) > cullDist) continue;
      const pressed =
        Boolean(puzzleState.platesPressed.get(pv.id)) ||
        Boolean(pv.latchId && puzzleState.latchesActivated.has(pv.latchId));
      const targetY = pressed ? pv.baseY - 0.1 : pv.baseY;
      pv.slab.position.y += (targetY - pv.slab.position.y) * Math.min(1, dt * 14);
      pv.mat.emissiveIntensity = pressed ? 2.4 : 0.75 + 0.2 * Math.sin(time * 3.0);
      pv.glowRing.rotation.z = time * (pressed ? 2.2 : 0.6);
    }

    // 5. Spirit Latches
    for (const lv of this.latchVisuals) {
      if (hasCam && Math.abs(lv.worldX - cameraX) > cullDist) continue;
      const active = puzzleState.latchesActivated.has(lv.id);
      lv.crystal.rotation.y = time * (active ? 3.8 : 1.4);
      lv.crystal.position.y = lv.baseY + (active ? 0.22 : 0) + Math.sin(time * 2.6 + lv.baseY) * 0.08;
      lv.halo.rotation.z = -time * (active ? 2.6 : 0.9);
      lv.halo.rotation.x = Math.sin(time * 1.4) * 0.35;
      lv.crystalMat.emissiveIntensity = active ? 2.9 : 1.25 + 0.35 * Math.sin(time * 3.0);
      const targetBeamOpacity = active ? 0.32 + 0.08 * Math.sin(time * 5.0) : 0;
      lv.beamMat.opacity += (targetBeamOpacity - lv.beamMat.opacity) * Math.min(1, dt * 5);
    }

    // 6. Seesaw Counterweight Logs
    for (const [id, sv] of this.seesawVisuals) {
      const runtime = puzzleState.seesaws.get(id);
      if (runtime) {
        sv.beamGroup.rotation.z = runtime.angle;
      }
    }

    // 7. Spirit Bash Lantern Orbs + Dynamic 3D Aim Arrow (orb/partner/bomb)
    for (const bv of this.bashOrbVisuals) {
      if (hasCam && Math.abs(bv.worldX - cameraX) > cullDist) continue;
      const cd = puzzleState.bashCooldowns.get(bv.id) ?? 0;
      const ready = cd <= 0.02;
      bv.group.position.y = bv.baseY + Math.sin(time * 2.2 + bv.baseY) * 0.1;
      bv.core.rotation.y = time * 1.8;
      bv.core.rotation.x = time * 0.9;
      bv.ringA.rotation.z = time * 1.6;
      bv.ringB.rotation.y = -time * 2.1;
      bv.coreMat.emissiveIntensity = ready ? 2.2 + 0.4 * Math.sin(time * 4.0) : 0.55;
      bv.auraMat.opacity = ready ? 0.24 : 0.08;
    }

    const activeCat = activeCatId === 'beatriz' ? beatriz : serena;
    this.updateBashAimArrow(
      activeCat.state === 'bashAim',
      activeCat.bashTargetX,
      activeCat.bashTargetY,
      activeCat.bashAngle,
      activeCat.bashTargetKind,
      activeCatId,
      time,
    );

    // 8. Collectible Spirit Fragments
    for (const fv of this.fragmentVisuals) {
      if (hasCam && Math.abs(fv.worldX - cameraX) > cullDist) continue;
      const collected = puzzleState.collectedFragments.has(fv.id);
      if (collected) {
        if (fv.group.visible) {
          fv.group.scale.multiplyScalar(Math.max(0, 1 - dt * 10));
          if (fv.group.scale.x < 0.05) {
            fv.group.visible = false;
          }
        }
        continue;
      }
      fv.group.visible = true;
      fv.group.scale.setScalar(1);
      fv.group.position.y = fv.baseY + Math.sin(time * 2.7 + fv.phase) * 0.14;
      fv.core.rotation.y = time * 2.2 + fv.phase;
      fv.orbit.rotation.z = time * 3.1 + fv.phase;
      fv.orbit.rotation.x = Math.sin(time * 1.6 + fv.phase) * 0.5;
    }

    // 9. Spirit Well Checkpoints
    for (const cpv of this.checkpointVisuals) {
      if (hasCam && Math.abs(cpv.worldX - cameraX) > cullDist) continue;
      const activated = puzzleState.activatedCheckpoints.has(cpv.id);
      const isCurrent = puzzleState.currentCheckpointId === cpv.id;
      if (activated) {
        const flicker = 0.92 + 0.16 * Math.sin(time * 9.5) + 0.08 * Math.cos(time * 15.0);
        cpv.flameGroup.scale.set(1.05, 1.15 * flicker, 1.05);
        cpv.flameGroup.rotation.y = time * 2.4;
        cpv.flameMat.opacity = 0.92;
        cpv.flameMat.emissiveIntensity = isCurrent ? 2.7 : 1.9;
        cpv.runeMat.opacity = 0.95;
        cpv.ringMesh.rotation.z = time * 1.4;
      } else {
        cpv.flameGroup.scale.set(0.4, 0.35, 0.4);
        cpv.flameMat.opacity = 0.25;
        cpv.flameMat.emissiveIntensity = 0.5;
        cpv.runeMat.opacity = 0.35 + 0.15 * Math.sin(time * 2.4);
      }
    }

    // 10. Swaying Hanging Vines & Tree Canopies
    for (const item of this.swayItems) {
      if (hasCam && Math.abs(item.worldX - cameraX) > cullDist) continue;
      item.obj.rotation.z = item.baseRotZ + Math.sin(time * item.speed + item.phase) * item.amp;
    }

    // 11. GPU-Instanced Living Grass, Wildflowers & Flora
    this.livingFoliage.update(time, beatriz, serena, puzzleState.lastAcousticPulse);

    // 12. Ancestral Spirit Tree Sanctuary
    const prog = Math.max(0, Math.min(1, puzzleState.sanctuaryProgress));
    const sv = this.sanctuaryVisual;
    sv.beatrizRing.rotation.z = time * (0.9 + prog * 3.0);
    sv.serenaRing.rotation.z = -time * (0.9 + prog * 3.0);
    sv.beatrizPadMat.emissiveIntensity = 1.6 + prog * 2.0 + 0.25 * Math.sin(time * 3.5);
    sv.serenaPadMat.emissiveIntensity = 1.6 + prog * 2.0 + 0.25 * Math.cos(time * 3.5);
    sv.veinMat.emissiveIntensity = 1.7 + prog * 2.4 + 0.3 * Math.sin(time * 2.4);

    sv.canopyLeaves.rotation.z = Math.sin(time * 0.7) * 0.035;
    sv.canopyLeaves.position.y = 12.2 + Math.sin(time * 1.1) * 0.16;

    const pillarScaleXZ = 0.4 + prog * 1.45;
    const pillarScaleY = 0.25 + prog * 1.15;
    sv.pillar.scale.set(pillarScaleXZ, pillarScaleY, pillarScaleXZ);
    sv.pillar.position.y = 8.0 * pillarScaleY;
    sv.pillarMat.opacity = 0.07 + prog * 0.62;

    sv.pillarOuter.scale.set(0.5 + prog * 1.6, pillarScaleY, 0.5 + prog * 1.6);
    sv.pillarOuter.position.y = 8.0 * pillarScaleY;
    sv.pillarOuterMat.opacity = 0.04 + prog * 0.34;
  }

  public dispose(): void {
    this.livingFoliage.dispose();
    this.scene.remove(this.root);
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
