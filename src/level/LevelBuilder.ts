import * as THREE from 'three/webgpu';
import type {
  CatId,
  CatRuntime,
  LevelData,
  PlatformDef,
  PuzzleWorldState,
  RopePulleyDef,
} from '../types';

interface DynamicPlatformVisual {
  def: PlatformDef;
  group: THREE.Group;
  coreMat: THREE.MeshStandardNodeMaterial;
  rimMat: THREE.MeshBasicNodeMaterial;
  solidFactor: number;
}

interface RopeVisual {
  def: RopePulleyDef;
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
  targetId: string;
  latchId?: string;
  slab: THREE.Mesh;
  baseY: number;
  mat: THREE.MeshStandardNodeMaterial;
  glowRing: THREE.Mesh;
}

interface LatchVisual {
  id: string;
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
  group: THREE.Group;
  core: THREE.Mesh;
  orbit: THREE.Group;
  baseY: number;
  phase: number;
}

interface CheckpointVisual {
  id: string;
  flameGroup: THREE.Group;
  flameMat: THREE.MeshStandardNodeMaterial;
  runeMat: THREE.MeshBasicNodeMaterial;
  ringMesh: THREE.Mesh;
}

interface SwayItem {
  obj: THREE.Object3D;
  baseRotZ: number;
  amp: number;
  speed: number;
  phase: number;
}

interface PulseItem {
  mat: THREE.MeshStandardNodeMaterial;
  baseIntensity: number;
  amp: number;
  speed: number;
  phase: number;
}

interface WaterVisual {
  caustic: THREE.Mesh;
  causticMat: THREE.MeshBasicNodeMaterial;
  phase: number;
}

interface SanctuaryVisual {
  group: THREE.Group;
  emberRing: THREE.Mesh;
  lumiRing: THREE.Mesh;
  emberPadMat: THREE.MeshStandardNodeMaterial;
  lumiPadMat: THREE.MeshStandardNodeMaterial;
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

export class LevelVisuals {
  public readonly root: THREE.Group;

  private readonly level: LevelData;
  private readonly dynamicPlatforms: DynamicPlatformVisual[] = [];
  private readonly ropeVisuals = new Map<string, RopeVisual>();
  private readonly plateVisuals: PlateVisual[] = [];
  private readonly latchVisuals: LatchVisual[] = [];
  private readonly seesawVisuals = new Map<string, SeesawVisual>();
  private readonly bashOrbVisuals: BashOrbVisual[] = [];
  private readonly fragmentVisuals: FragmentVisual[] = [];
  private readonly checkpointVisuals: CheckpointVisual[] = [];
  private readonly swayItems: SwayItem[] = [];
  private readonly pulseItems: PulseItem[] = [];
  private readonly waterVisuals: WaterVisual[] = [];
  private readonly bashAimGroup: THREE.Group;
  private readonly bashAimRing: THREE.Mesh;
  private readonly bashAimArrow: THREE.Group;
  private readonly sanctuaryVisual: SanctuaryVisual;

  // Shared materials
  private readonly barkMat: THREE.MeshStandardNodeMaterial;
  private readonly mossMat: THREE.MeshStandardNodeMaterial;
  private readonly stoneMat: THREE.MeshStandardNodeMaterial;
  private readonly woodMat: THREE.MeshStandardNodeMaterial;
  private readonly climbMossMat: THREE.MeshStandardNodeMaterial;
  private readonly darkTrunkMat: THREE.MeshStandardNodeMaterial;
  private readonly runeTex: THREE.CanvasTexture;
  private readonly ropeTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene, level: LevelData) {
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

    this.woodMat = new THREE.MeshStandardNodeMaterial({
      map: barkTex,
      color: 0x9c7b64,
      roughness: 0.85,
      metalness: 0.05,
    });

    this.climbMossMat = new THREE.MeshStandardNodeMaterial({
      map: mossTex,
      color: 0x57f0c8,
      emissive: 0x26d8b4,
      emissiveIntensity: 1.15,
      roughness: 0.55,
      metalness: 0.05,
    });

    this.darkTrunkMat = new THREE.MeshStandardNodeMaterial({
      map: barkTex,
      color: 0x3e3940,
      roughness: 0.94,
      metalness: 0.02,
    });

    // Near background trees are rendered organically by AtmosphereVFX (no flat black poles)
    this.buildPlatforms();
    // Water pools are rendered with animated ripples & reflections by AtmosphereVFX
    this.buildFloraAndProps();
    this.buildRopes();
    this.buildPlates();
    this.buildLatches();
    this.buildSeesaws();
    this.buildBashOrbs();
    this.buildFragments();
    this.buildCheckpoints();
    this.buildHazards();
    this.sanctuaryVisual = this.buildSanctuary();

    const aimParts = this.buildBashAimArrow();
    this.bashAimGroup = aimParts.group;
    this.bashAimRing = aimParts.ring;
    this.bashAimArrow = aimParts.arrow;
    this.root.add(this.bashAimGroup);

    scene.add(this.root);
  }

  private buildBackgroundForestTrunks(): void {
    const rand = mulberry32(4207);
    const trunkGroup = new THREE.Group();
    trunkGroup.name = 'MidgroundAncientTrunks';

    for (let x = 2; x <= 164; x += 9.5) {
      // Leave clearing directly behind the Ancestral Sanctuary Tree
      if (x > 149 && x < 161) continue;

      const offsetX = x + (rand() - 0.5) * 3.8;
      const z = -3.4 - rand() * 4.5;
      const radiusBottom = 0.65 + rand() * 0.75;
      const radiusTop = radiusBottom * (0.55 + rand() * 0.25);
      const height = 22 + rand() * 10;

      const trunkGeo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 8, 1);
      const trunk = new THREE.Mesh(trunkGeo, this.darkTrunkMat);
      trunk.position.set(offsetX, height * 0.5 - 4.5, z);
      trunk.rotation.z = (rand() - 0.5) * 0.09;
      trunkGroup.add(trunk);

      // Subtle glowing moss vein on some trunks
      if (rand() > 0.45) {
        const veinColor = x < 68 ? 0x45e8d8 : x < 104 ? 0x8e96ff : 0xffcb74;
        const veinMat = new THREE.MeshBasicNodeMaterial({
          color: veinColor,
          transparent: true,
          opacity: 0.38,
        });
        const vein = new THREE.Mesh(new THREE.BoxGeometry(0.08, height * 0.45, 0.08), veinMat);
        vein.position.set(0, -height * 0.1 + rand() * 3, radiusBottom * 0.75);
        trunk.add(vein);
      }

      // Overarching branch silhouette high up
      if (rand() > 0.35) {
        const bLen = 3.5 + rand() * 4.5;
        const branch = new THREE.Mesh(
          new THREE.CylinderGeometry(radiusTop * 0.3, radiusTop * 0.55, bLen, 6),
          this.darkTrunkMat,
        );
        const dir = rand() > 0.5 ? 1 : -1;
        branch.position.set(dir * bLen * 0.35, height * 0.22 + rand() * 3, 0);
        branch.rotation.z = dir * -1.15;
        trunk.add(branch);
      }
    }

    this.root.add(trunkGroup);
  }

  private buildPlatforms(): void {
    const rand = mulberry32(9001);

    for (const def of this.level.platforms) {
      const depth = def.depth ?? 3.2;

      if (def.triggerBehavior === 'bridge' || def.triggerBehavior === 'gate') {
        this.buildDynamicPlatform(def, depth);
        continue;
      }

      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);

      if (def.style === 'wall') {
        // Towering ancient border trunks vs climbable cavern stone pillars
        if (def.id.startsWith('bound-')) {
          const trunk = new THREE.Mesh(
            createTiledBoxGeometry(def.w + 0.6, def.h, depth + 0.8, 3.8),
            this.darkTrunkMat,
          );
          group.add(trunk);
        } else {
          const body = new THREE.Mesh(createTiledBoxGeometry(def.w, def.h, depth, 2.6), this.stoneMat);
          body.castShadow = true;
          body.receiveShadow = true;
          group.add(body);

          if (def.climbableWall) {
            // Glowing climbable emerald-cyan moss bands on both vertical faces
            const stripH = Math.max(0.6, def.h - 0.35);
            const stripGeo = new THREE.BoxGeometry(0.14, stripH, depth * 0.76);
            const leftStrip = new THREE.Mesh(stripGeo, this.climbMossMat);
            leftStrip.position.set(-def.w * 0.5 - 0.03, 0, 0.08);
            group.add(leftStrip);

            const rightStrip = new THREE.Mesh(stripGeo, this.climbMossMat);
            rightStrip.position.set(def.w * 0.5 + 0.03, 0, 0.08);
            group.add(rightStrip);

            // Tiny luminous moss tufts along climbable wall edges
            const tuftCount = Math.max(3, Math.floor(def.h * 1.1));
            const tuftGeo = new THREE.SphereGeometry(0.11, 6, 5);
            for (let i = 0; i < tuftCount; i++) {
              const ty = -def.h * 0.42 + (i / Math.max(1, tuftCount - 1)) * (def.h * 0.84);
              for (const side of [-1, 1]) {
                const tuft = new THREE.Mesh(tuftGeo, this.climbMossMat);
                tuft.position.set(side * (def.w * 0.5 + 0.06), ty, (rand() - 0.5) * 0.9);
                tuft.scale.set(0.7, 1.35, 1.1);
                group.add(tuft);
              }
            }
          }
        }
        this.root.add(group);
        continue;
      }

      if (def.style === 'stone') {
        const bodyH = Math.max(0.2, def.h - 0.14);
        const body = new THREE.Mesh(
          createTiledBoxGeometry(def.w, bodyH, depth, 3.0),
          this.stoneMat,
        );
        body.position.y = -0.07;
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        // Moonlight-catching beveled stone lip flush with top
        const capMat = new THREE.MeshStandardNodeMaterial({
          map: this.stoneMat.map,
          color: 0x7b92ba,
          emissive: def.glowColor ?? 0x18385c,
          emissiveIntensity: def.glowColor ? 0.55 : 0.22,
          roughness: 0.72,
          metalness: 0.16,
        });
        const cap = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.14, 0.18, depth + 0.14), capMat);
        cap.position.y = def.h * 0.5 - 0.09;
        cap.receiveShadow = true;
        group.add(cap);

        // Front glowing crystal rim strip for sharp silhouette readability
        const rimColor = def.glowColor ?? 0x62d9f7;
        const rimMat = new THREE.MeshBasicNodeMaterial({
          color: rimColor,
          transparent: true,
          opacity: 0.42,
        });
        const rim = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.06, 0.045, 0.05), rimMat);
        rim.position.set(0, def.h * 0.5 - 0.05, depth * 0.5 + 0.06);
        group.add(rim);

        if (def.h < 2.2) {
          this.addUnderRootsAndStalactites(group, def.w, def.h, depth, true, rand);
        }

        this.root.add(group);
        continue;
      }

      // 'moss' or 'wood' — lush sculpted bark body + overhanging emerald moss cap + glowing rim + under-roots
      const isWood = def.style === 'wood';
      const bodyH = Math.max(0.25, def.h - 0.16);
      const body = new THREE.Mesh(
        createTiledBoxGeometry(def.w, bodyH, depth, 3.2),
        isWood ? this.woodMat : this.barkMat,
      );
      body.position.y = -0.08;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // Sculpted overhanging velvety emerald moss cap flush with physics topY
      const capHeight = 0.22;
      const cap = new THREE.Mesh(
        createTiledBoxGeometry(def.w + 0.24, capHeight, depth + 0.24, 2.4),
        this.mossMat,
      );
      cap.position.y = def.h * 0.5 - capHeight * 0.5 + 0.01;
      cap.receiveShadow = true;
      group.add(cap);

      // Soft rounded moss overhang cushions along the front lip so edges feel organic, never boxy
      const cushionStep = 1.35;
      const cushionCount = Math.max(2, Math.floor(def.w / cushionStep));
      const cushionGeo = new THREE.SphereGeometry(0.24, 8, 6);
      for (let i = 0; i < cushionCount; i++) {
        const t = (i + 0.5) / cushionCount;
        const jitter = (rand() - 0.5) * 0.28;
        const cx = -def.w * 0.46 + t * def.w * 0.92 + jitter;
        const cushion = new THREE.Mesh(cushionGeo, this.mossMat);
        cushion.position.set(cx, def.h * 0.5 - 0.19 - rand() * 0.05, depth * 0.5 + 0.03);
        cushion.scale.set(1.6 + rand() * 0.95, 0.48 + rand() * 0.24, 0.72);
        group.add(cushion);
      }

      // Continuous subtle bioluminescent top edge glow (positioned cleanly above cushions — no dashed occlusion)
      const rimColor = def.glowColor ?? 0x4eead8;
      const rimMat = new THREE.MeshBasicNodeMaterial({
        color: rimColor,
        transparent: true,
        opacity: def.glowColor ? 0.55 : 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rim = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.18, 0.04, 0.06), rimMat);
      rim.position.set(0, def.h * 0.5 + 0.005, depth * 0.5 + 0.11);
      group.add(rim);

      // Sculpted under-roots & hanging vines on floating branches / elevated ledges
      if (def.h <= 2.4 || def.oneWay) {
        this.addUnderRootsAndStalactites(group, def.w, def.h, depth, false, rand);
      }

      this.root.add(group);
    }
  }

  private addUnderRootsAndStalactites(
    group: THREE.Group,
    w: number,
    h: number,
    d: number,
    isStone: boolean,
    rand: () => number,
  ): void {
    const count = Math.max(2, Math.floor(w * 0.85));
    const mat = isStone ? this.stoneMat : this.barkMat;
    const lobeGeo = new THREE.SphereGeometry(0.42, 8, 6);

    for (let i = 0; i < count; i++) {
      const rx = -w * 0.38 + (i / Math.max(1, count - 1)) * w * 0.76 + (rand() - 0.5) * 0.22;
      const lobe = new THREE.Mesh(lobeGeo, mat);
      const sx = 0.85 + rand() * 0.75;
      const sy = 0.42 + rand() * 0.38;
      const sz = 0.75 + rand() * 0.45;
      lobe.scale.set(sx, sy, sz);
      lobe.position.set(rx, -h * 0.5 - sy * 0.12, (rand() - 0.5) * (d * 0.32));
      group.add(lobe);

      // Delicate glowing vine hanging down from bark ledges
      if (!isStone && rand() > 0.42) {
        const vineLen = 0.6 + rand() * 1.2;
        const vinePivot = new THREE.Group();
        vinePivot.position.set(rx + 0.12, -h * 0.5, d * 0.36);

        const vineMat = new THREE.MeshStandardNodeMaterial({
          color: 0x2c8c72,
          emissive: 0x35e8cf,
          emissiveIntensity: 0.75,
          roughness: 0.6,
        });
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, vineLen, 5), vineMat);
        stem.position.y = -vineLen * 0.5;
        vinePivot.add(stem);

        const dew = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 6, 5),
          new THREE.MeshBasicNodeMaterial({ color: 0x7efcf0 }),
        );
        dew.position.y = -vineLen;
        vinePivot.add(dew);

        group.add(vinePivot);
        this.swayItems.push({
          obj: vinePivot,
          baseRotZ: 0,
          amp: 0.07 + rand() * 0.05,
          speed: 1.1 + rand() * 0.7,
          phase: rand() * Math.PI * 2,
        });
      }
    }
  }

  private buildDynamicPlatform(def: PlatformDef, depth: number): void {
    const group = new THREE.Group();
    group.position.set(def.x, def.y, 0);

    const glowColor = def.glowColor ?? 0x5ce8ff;

    const coreMat = new THREE.MeshStandardNodeMaterial({
      map: this.runeTex,
      color: glowColor,
      emissive: glowColor,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: def.initiallySolid ? 0.88 : 0.14,
    });

    const core = new THREE.Mesh(createTiledBoxGeometry(def.w, def.h, depth * 0.78, 2.2), coreMat);
    group.add(core);

    const rimMat = new THREE.MeshBasicNodeMaterial({
      color: glowColor,
      transparent: true,
      opacity: def.initiallySolid ? 0.9 : 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const topRim = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.08, 0.07, depth * 0.86), rimMat);
    topRim.position.y = def.h * 0.5;
    group.add(topRim);

    // Carved rune emitter sockets on both ends of the light bridge
    const socketGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.42, 6);
    const socketMat = new THREE.MeshStandardNodeMaterial({
      color: 0x3b4d6e,
      emissive: glowColor,
      emissiveIntensity: 0.85,
      roughness: 0.45,
      metalness: 0.35,
    });
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(socketGeo, socketMat);
      socket.position.set(side * (def.w * 0.5), 0, 0);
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

  private buildWaterPools(): void {
    const rand = mulberry32(3344);
    for (const pool of this.level.waterPools) {
      const group = new THREE.Group();
      group.position.set(pool.x, pool.y, 0);

      // Glossy reflective water top surface (MeshPhysicalNodeMaterial, zero GLSL)
      const waterMat = new THREE.MeshPhysicalNodeMaterial({
        color: pool.tint,
        emissive: pool.tint,
        emissiveIntensity: 0.28,
        roughness: 0.08,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.68,
      });

      const surface = new THREE.Mesh(new THREE.BoxGeometry(pool.w, pool.h, 3.2), waterMat);
      group.add(surface);

      // Luminous top shimmer meniscus strip
      const causticMat = new THREE.MeshBasicNodeMaterial({
        color: pool.tint,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const caustic = new THREE.Mesh(new THREE.PlaneGeometry(pool.w - 0.1, 2.8), causticMat);
      caustic.rotation.x = -Math.PI * 0.5;
      caustic.position.y = pool.h * 0.5 + 0.02;
      group.add(caustic);

      // Subtle glowing shoreline foam line
      const foam = new THREE.Mesh(
        new THREE.BoxGeometry(pool.w, 0.04, 0.08),
        new THREE.MeshBasicNodeMaterial({
          color: 0xcffaff,
          transparent: true,
          opacity: 0.72,
        }),
      );
      foam.position.set(0, pool.h * 0.5 + 0.02, 1.56);
      group.add(foam);

      this.root.add(group);
      this.waterVisuals.push({
        caustic,
        causticMat,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  private buildFloraAndProps(): void {
    const rand = mulberry32(7711);
    const floraGroup = new THREE.Group();
    floraGroup.name = 'BioluminescentFlora';

    const mushroomPalette = [0x4cf4e8, 0xa87eff, 0xffbe66, 0x56d9ff];
    const stemMat = new THREE.MeshStandardNodeMaterial({
      color: 0xd8ebe6,
      emissive: 0x1b4042,
      emissiveIntensity: 0.35,
      roughness: 0.7,
    });
    const fernMat = new THREE.MeshStandardNodeMaterial({
      color: 0x1f7a5c,
      emissive: 0x0b3830,
      emissiveIntensity: 0.32,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const rockMat = new THREE.MeshStandardNodeMaterial({
      map: this.stoneMat.map,
      color: 0x455873,
      roughness: 0.9,
      metalness: 0.08,
    });

    const isBlockedX = (x: number, y: number): boolean => {
      for (const p of this.level.plates) {
        if (Math.abs(x - p.x) < p.w * 0.7 + 0.7 && Math.abs(y - p.y) < 1.2) return true;
      }
      for (const l of this.level.latches) {
        if (Math.abs(x - l.x) < 1.1 && Math.abs(y - l.y) < 1.5) return true;
      }
      for (const cp of this.level.checkpoints) {
        if (Math.abs(x - cp.x) < 1.3 && Math.abs(y - cp.y) < 1.5) return true;
      }
      for (const h of this.level.hazards) {
        if (Math.abs(x - h.x) < h.w * 0.55 + 0.5 && Math.abs(y - h.y) < 1.2) return true;
      }
      for (const r of this.level.ropes) {
        if (Math.abs(x - r.holdPadX) < 1.3 && Math.abs(y - r.holdPadY) < 1.3) return true;
      }
      if (Math.abs(x - this.level.sanctuary.x) < 5.6 && Math.abs(y - this.level.sanctuary.y) < 1.5) {
        return true;
      }
      return false;
    };

    for (const plat of this.level.platforms) {
      if (plat.style === 'wall' || plat.style === 'bridge' || plat.style === 'gate') continue;
      if (plat.w < 2.2) continue;

      const topY = plat.y + plat.h * 0.5;
      const depth = plat.depth ?? 3.2;
      const startX = plat.x - plat.w * 0.5 + 0.7;
      const endX = plat.x + plat.w * 0.5 - 0.7;

      for (let x = startX; x <= endX; x += 1.65 + rand() * 1.45) {
        if (isBlockedX(x, topY)) continue;

        const zBack = -0.7 - rand() * (depth * 0.34);
        const zFront = 0.78 + rand() * (depth * 0.25);
        const choice = rand();

        if (choice < 0.42) {
          // Glowing bioluminescent mushroom cluster
          const cluster = new THREE.Group();
          const z = rand() > 0.3 ? zBack : zFront;
          cluster.position.set(x, topY, z);

          const col = mushroomPalette[Math.floor(rand() * mushroomPalette.length)];
          const capMat = new THREE.MeshStandardNodeMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 1.45,
            roughness: 0.35,
          });
          this.pulseItems.push({
            mat: capMat,
            baseIntensity: 1.35,
            amp: 0.35,
            speed: 1.4 + rand() * 1.1,
            phase: rand() * Math.PI * 2,
          });

          const count = 2 + Math.floor(rand() * 3);
          for (let m = 0; m < count; m++) {
            const mh = 0.22 + rand() * 0.42;
            const cr = 0.14 + rand() * 0.22;
            const mx = (m - (count - 1) * 0.5) * 0.24 + (rand() - 0.5) * 0.08;
            const mz = (rand() - 0.5) * 0.22;

            const stem = new THREE.Mesh(
              new THREE.CylinderGeometry(cr * 0.2, cr * 0.32, mh, 6),
              stemMat,
            );
            stem.position.set(mx, mh * 0.5, mz);
            stem.rotation.z = (rand() - 0.5) * 0.22;
            cluster.add(stem);

            const cap = new THREE.Mesh(
              new THREE.SphereGeometry(cr, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
              capMat,
            );
            cap.position.set(mx, mh, mz);
            cap.scale.set(1.15, 0.72, 1.15);
            cluster.add(cap);
          }

          floraGroup.add(cluster);
        } else if (choice < 0.75) {
          // Swaying fern fan tuft
          const fernCluster = new THREE.Group();
          fernCluster.position.set(x, topY, rand() > 0.4 ? zBack : zFront);

          const blades = 3 + Math.floor(rand() * 3);
          for (let b = 0; b < blades; b++) {
            const bh = 0.48 + rand() * 0.52;
            const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, bh, 4), fernMat);
            blade.scale.set(1.0, 1.0, 0.25);
            const pivot = new THREE.Group();
            blade.position.y = bh * 0.5;
            pivot.add(blade);
            const baseRot = -0.65 + (b / Math.max(1, blades - 1)) * 1.3;
            pivot.rotation.z = baseRot;
            pivot.rotation.y = (rand() - 0.5) * 0.6;
            fernCluster.add(pivot);

            this.swayItems.push({
              obj: pivot,
              baseRotZ: baseRot,
              amp: 0.06 + rand() * 0.05,
              speed: 1.5 + rand() * 0.8,
              phase: rand() * Math.PI * 2,
            });
          }
          floraGroup.add(fernCluster);
        } else if (choice < 0.9) {
          // Glowing spirit flower reed stalk
          const reedPivot = new THREE.Group();
          reedPivot.position.set(x, topY, zBack);
          const h = 0.7 + rand() * 0.75;
          const stalk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.035, h, 5),
            fernMat,
          );
          stalk.position.y = h * 0.5;
          reedPivot.add(stalk);

          const budColor = rand() > 0.4 ? 0x76f6ff : 0xffd07a;
          const budMat = new THREE.MeshStandardNodeMaterial({
            color: budColor,
            emissive: budColor,
            emissiveIntensity: 2.0,
            roughness: 0.2,
          });
          const bud = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 1), budMat);
          bud.position.y = h + 0.06;
          reedPivot.add(bud);

          floraGroup.add(reedPivot);
          this.swayItems.push({
            obj: reedPivot,
            baseRotZ: (rand() - 0.5) * 0.16,
            amp: 0.08,
            speed: 1.3 + rand() * 0.6,
            phase: rand() * Math.PI * 2,
          });
        } else {
          // Mossy decorative rock seated in back lane
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + rand() * 0.25, 0), rockMat);
          rock.position.set(x, topY + 0.1, zBack);
          rock.scale.set(1.3, 0.68, 1.0);
          rock.rotation.y = rand() * Math.PI;
          floraGroup.add(rock);
        }
      }
    }

    // Extra iconic giant glowing mushroom canopy under Zone 1 Cat Boost ledge
    const boostCapMat = new THREE.MeshStandardNodeMaterial({
      color: 0x52f2e4,
      emissive: 0x3ae2d6,
      emissiveIntensity: 1.35,
      roughness: 0.35,
    });
    const bigCap = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      boostCapMat,
    );
    bigCap.position.set(15.5, 3.65, -0.9);
    bigCap.scale.set(1.8, 0.5, 1.0);
    floraGroup.add(bigCap);

    this.root.add(floraGroup);
  }

  private createPulleyWheel(color: number): THREE.Group {
    const wheel = new THREE.Group();
    const woodRingMat = new THREE.MeshStandardNodeMaterial({
      color: 0x7c5c46,
      roughness: 0.72,
      metalness: 0.18,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.095, 10, 22), woodRingMat);
    wheel.add(rim);

    const spokeGeo = new THREE.BoxGeometry(0.84, 0.08, 0.09);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(spokeGeo, woodRingMat);
      spoke.rotation.z = (i * Math.PI) / 3;
      wheel.add(spoke);
    }

    const hubMat = new THREE.MeshStandardNodeMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 12), hubMat);
    hub.rotation.x = Math.PI * 0.5;
    wheel.add(hub);

    return wheel;
  }

  private buildRopes(): void {
    const frameMat = new THREE.MeshStandardNodeMaterial({
      map: this.woodMat.map,
      color: 0x6f5342,
      roughness: 0.85,
      metalness: 0.08,
    });

    for (const def of this.level.ropes) {
      const group = new THREE.Group();
      group.name = `RopePulley-${def.id}`;

      // Overhead carved timber beam spanning between both pulley wheels (slightly recessed in Z)
      const spanDx = def.climbWheelX - def.holdWheelX;
      const spanDy = def.climbWheelY - def.holdWheelY;
      const spanLen = Math.hypot(spanDx, spanDy);
      const midX = (def.holdWheelX + def.climbWheelX) * 0.5;
      const midY = (def.holdWheelY + def.climbWheelY) * 0.5;
      const spanAngle = Math.atan2(spanDy, spanDx);

      const crossbar = new THREE.Mesh(
        new THREE.BoxGeometry(spanLen + 1.8, 0.34, 0.42),
        frameMat,
      );
      crossbar.position.set(midX, midY + 0.55, -0.55);
      crossbar.rotation.z = spanAngle;
      group.add(crossbar);

      // Rear timber support brackets & vertical posts (behind Z=-0.75 so cats never clip)
      for (const [wx, wy] of [
        [def.holdWheelX, def.holdWheelY],
        [def.climbWheelX, def.climbWheelY],
      ]) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.72), frameMat);
        bracket.position.set(wx, wy + 0.25, -0.35);
        group.add(bracket);

        const postHeight = Math.max(4.5, wy - Math.min(def.holdPadY, def.tautBottomY) + 2.5);
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.24, postHeight, 7),
          this.darkTrunkMat,
        );
        post.position.set(wx, wy + 0.55 - postHeight * 0.5, -1.15);
        group.add(post);
      }

      // Rotating pulley wheels
      const holdWheel = this.createPulleyWheel(def.color);
      holdWheel.position.set(def.holdWheelX, def.holdWheelY, -0.04);
      group.add(holdWheel);

      const climbWheel = this.createPulleyWheel(def.color);
      climbWheel.position.set(def.climbWheelX, def.climbWheelY, -0.04);
      group.add(climbWheel);

      // Luminous braided rope material
      const ropeMat = new THREE.MeshStandardNodeMaterial({
        map: this.ropeTex,
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 1.05,
        roughness: 0.45,
        metalness: 0.05,
      });

      // Overhead rope span between top edges of both wheels
      const topSpan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, spanLen, 8),
        ropeMat,
      );
      topSpan.position.set(midX, midY + 0.44, 0);
      topSpan.rotation.z = spanAngle - Math.PI * 0.5;
      group.add(topSpan);

      // Pre-allocate Verlet rope segment pools (zero per-frame allocations!)
      const segGeo = new THREE.CylinderGeometry(0.068, 0.068, 1.0, 8);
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

      // Glowing grip handle ring on holdPad end
      const handleGroup = new THREE.Group();
      const handleMat = new THREE.MeshStandardNodeMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 1.85,
        roughness: 0.25,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 18), handleMat);
      handleGroup.add(ring);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), handleMat);
      knot.position.y = 0.24;
      handleGroup.add(knot);
      handleGroup.position.set(def.holdPadX, def.holdPadY + 0.35, 0.04);
      group.add(handleGroup);

      // Ground rune pad indicator at holdPad so player knows exactly where to stand & press [E]
      const padRingMat = new THREE.MeshBasicNodeMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const padRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.68, 24), padRingMat);
      padRing.rotation.x = -Math.PI * 0.5;
      padRing.position.set(def.holdPadX, def.holdPadY - 0.36, 0);
      group.add(padRing);

      // Luminous climbing knot/tassel orb at the tip of the climbable rope
      const tipOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), handleMat);
      tipOrb.position.set(def.climbWheelX, def.slackBottomY, 0.04);
      group.add(tipOrb);

      this.root.add(group);
      this.ropeVisuals.set(def.id, {
        def,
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

      // Carved base plinth
      const base = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.35, 0.16, 1.9), this.stoneMat);
      base.position.y = -0.08;
      group.add(base);

      // Glowing rune slab that depresses when stood upon
      const mat = new THREE.MeshStandardNodeMaterial({
        map: this.runeTex,
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(def.w, 0.14, 1.55), mat);
      slab.position.y = 0.04;
      group.add(slab);

      const glowRing = new THREE.Mesh(
        new THREE.RingGeometry(def.w * 0.42, def.w * 0.56, 24),
        new THREE.MeshBasicNodeMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glowRing.rotation.x = -Math.PI * 0.5;
      glowRing.position.y = 0.06;
      group.add(glowRing);

      this.root.add(group);
      this.plateVisuals.push({
        id: def.id,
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
    for (const def of this.level.latches) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);

      // Stone pedestal seated below crystal
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.42, 0.55, 6),
        this.stoneMat,
      );
      pedestal.position.y = -0.45;
      group.add(pedestal);

      // Floating spinning rune crystal
      const crystalMat = new THREE.MeshStandardNodeMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 1.4,
        roughness: 0.18,
        metalness: 0.2,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalMat);
      crystal.scale.set(0.8, 1.35, 0.8);
      crystal.position.y = 0.25;
      group.add(crystal);

      // Orbiting rune halo
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.03, 8, 24),
        new THREE.MeshBasicNodeMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      halo.position.y = 0.25;
      group.add(halo);

      // Vertical confirmation beam (appears on activation)
      const beamMat = new THREE.MeshBasicNodeMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, 6.5, 10, 1, true), beamMat);
      beam.position.y = 3.2;
      group.add(beam);

      this.root.add(group);
      this.latchVisuals.push({
        id: def.id,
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
    for (const def of this.level.seesaws) {
      const rootGroup = new THREE.Group();
      rootGroup.position.set(def.pivotX, def.pivotY, 0);

      // Carved stone & moss fulcrum resting down to basin floor
      const fulcrumHeight = Math.max(2.0, def.pivotY + 0.5);
      const fulcrum = new THREE.Mesh(
        new THREE.ConeGeometry(0.68, fulcrumHeight, 6),
        this.stoneMat,
      );
      fulcrum.position.set(0, -fulcrumHeight * 0.5, -0.05);
      rootGroup.add(fulcrum);

      const axleMat = new THREE.MeshStandardNodeMaterial({
        color: 0x62e8ff,
        emissive: 0x45d8ff,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.95, 12), axleMat);
      axle.rotation.x = Math.PI * 0.5;
      rootGroup.add(axle);

      // Rotating mossy log plank
      const beamGroup = new THREE.Group();
      const log = new THREE.Mesh(
        createTiledBoxGeometry(def.length, def.thickness, 1.7, 2.4),
        this.woodMat,
      );
      log.castShadow = true;
      log.receiveShadow = true;
      beamGroup.add(log);

      const mossTop = new THREE.Mesh(
        new THREE.BoxGeometry(def.length + 0.08, 0.1, 1.78),
        this.mossMat,
      );
      mossTop.position.y = def.thickness * 0.5 + 0.02;
      beamGroup.add(mossTop);

      // Glowing counterweight end markers (warm left, cyan right)
      const leftMarker = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.12, 1.82),
        new THREE.MeshBasicNodeMaterial({ color: 0xffc66e }),
      );
      leftMarker.position.set(-def.length * 0.5 + 0.42, def.thickness * 0.5 + 0.05, 0);
      beamGroup.add(leftMarker);

      const rightMarker = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.12, 1.82),
        new THREE.MeshBasicNodeMaterial({ color: 0x6ff5ff }),
      );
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

      const coreMat = new THREE.MeshStandardNodeMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 2.3,
        roughness: 0.1,
        metalness: 0.1,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(def.radius * 0.55, 1), coreMat);
      group.add(core);

      const ringMat = new THREE.MeshStandardNodeMaterial({
        color: 0xeaf8ff,
        emissive: def.color,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.6,
      });
      const ringA = new THREE.Mesh(
        new THREE.TorusGeometry(def.radius * 0.88, 0.04, 8, 26),
        ringMat,
      );
      group.add(ringA);

      const ringB = new THREE.Mesh(
        new THREE.TorusGeometry(def.radius * 1.12, 0.025, 8, 26),
        ringMat,
      );
      ringB.rotation.x = Math.PI * 0.35;
      group.add(ringB);

      const auraMat = new THREE.MeshBasicNodeMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const aura = new THREE.Mesh(new THREE.SphereGeometry(def.radius * 1.38, 12, 10), auraMat);
      group.add(aura);

      this.root.add(group);
      this.bashOrbVisuals.push({
        id: def.id,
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

  private buildBashAimArrow(): { group: THREE.Group; ring: THREE.Mesh; arrow: THREE.Group } {
    const group = new THREE.Group();
    group.visible = false;
    group.position.z = 0.45;

    // Glowing lock-on circle around the target lantern orb
    const ringMat = new THREE.MeshBasicNodeMaterial({
      color: 0x9ef9ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 32), ringMat);
    group.add(ring);

    const arrow = new THREE.Group();
    const arrowMat = new THREE.MeshBasicNodeMaterial({
      color: 0xfff1a8,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Forward launch shaft pointing along +X (rotated by bashAngle)
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.08), arrowMat);
    shaft.position.set(1.55, 0, 0);
    arrow.add(shaft);

    // Arrowhead chevron
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 4), arrowMat);
    head.rotation.z = -Math.PI * 0.5;
    head.position.set(2.58, 0, 0);
    arrow.add(head);

    // Recoil counter-tail on opposite side (classic Ori dual-direction Bash indicator)
    const tailMat = new THREE.MeshBasicNodeMaterial({
      color: 0x72e6ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.06), tailMat);
    tail.position.set(-1.35, 0, 0);
    arrow.add(tail);

    group.add(arrow);
    return { group, ring, arrow };
  }

  private buildFragments(): void {
    const coreMat = new THREE.MeshStandardNodeMaterial({
      color: 0xaafaff,
      emissive: 0x62ecff,
      emissiveIntensity: 2.5,
      roughness: 0.1,
      metalness: 0.15,
    });
    const moteMat = new THREE.MeshBasicNodeMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraMat = new THREE.MeshBasicNodeMaterial({
      color: 0x6cecff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const coreGeo = new THREE.OctahedronGeometry(0.24, 0);
    const auraGeo = new THREE.SphereGeometry(0.45, 10, 8);
    const moteGeo = new THREE.SphereGeometry(0.055, 6, 5);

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
        group,
        core,
        orbit,
        baseY: def.y,
        phase: idx * 0.85,
      });
    });
  }

  private buildCheckpoints(): void {
    for (const def of this.level.checkpoints) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, -0.55);

      // Moonlit carved Spirit Well monolith
      const shrineStoneMat = new THREE.MeshStandardNodeMaterial({
        map: this.stoneMat.map,
        color: 0x456b8e,
        emissive: 0x163957,
        emissiveIntensity: 0.48,
        roughness: 0.72,
        metalness: 0.14,
      });
      const monolith = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.52, 1.9, 8),
        shrineStoneMat,
      );
      monolith.position.y = 0.45;
      group.add(monolith);

      const archTop = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.09, 8, 20, Math.PI),
        shrineStoneMat,
      );
      archTop.position.y = 1.42;
      group.add(archTop);

      // Glowing carved rune crescent inset
      const runeMat = new THREE.MeshBasicNodeMaterial({
        color: 0x62dcff,
        transparent: true,
        opacity: 0.5,
      });
      const runeInset = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 16), runeMat);
      runeInset.position.set(0, 0.92, 0.44);
      group.add(runeInset);

      // Animated blue-gold Spirit Flame crown (visible & blazing when activated)
      const flameGroup = new THREE.Group();
      flameGroup.position.set(0, 1.48, 0.05);

      const flameMat = new THREE.MeshStandardNodeMaterial({
        color: 0x8ef5ff,
        emissive: 0x6ce8ff,
        emissiveIntensity: 0.4,
        roughness: 0.15,
        transparent: true,
        opacity: 0.4,
      });

      const flameMain = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.82, 7), flameMat);
      flameMain.position.y = 0.32;
      flameGroup.add(flameMain);

      const flameCore = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.55, 6),
        new THREE.MeshBasicNodeMaterial({
          color: 0xffe6a3,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flameCore.position.y = 0.24;
      flameGroup.add(flameCore);

      group.add(flameGroup);

      // Ground sanctuary aura ring
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.88, 24),
        new THREE.MeshBasicNodeMaterial({
          color: 0x76eeff,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ringMesh.rotation.x = -Math.PI * 0.5;
      ringMesh.position.set(0, -0.46, 0.55);
      group.add(ringMesh);

      this.root.add(group);
      this.checkpointVisuals.push({
        id: def.id,
        flameGroup,
        flameMat,
        runeMat,
        ringMesh,
      });
    }
  }

  private buildHazards(): void {
    const rand = mulberry32(6060);
    const brambleMat = new THREE.MeshStandardNodeMaterial({
      color: 0x261224,
      emissive: 0x450d26,
      emissiveIntensity: 0.65,
      roughness: 0.8,
    });
    const tipMat = new THREE.MeshStandardNodeMaterial({
      color: 0xff4c78,
      emissive: 0xff2b63,
      emissiveIntensity: 2.1,
      roughness: 0.3,
    });

    for (const def of this.level.hazards) {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, 0);

      // Twisted dark base ridge
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(def.w, def.h * 0.4, 2.2),
        brambleMat,
      );
      base.position.y = -def.h * 0.3;
      group.add(base);

      // Sharp jagged obsidian-crimson thorns across hazard span
      const spikeCount = Math.max(4, Math.floor(def.w * 2.4));
      for (let i = 0; i < spikeCount; i++) {
        const sx = -def.w * 0.46 + (i / Math.max(1, spikeCount - 1)) * def.w * 0.92;
        const sh = def.h * (0.7 + rand() * 0.55);
        const sz = (rand() - 0.5) * 1.4;

        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, sh, 5), brambleMat);
        spike.position.set(sx, -def.h * 0.45 + sh * 0.5, sz);
        spike.rotation.z = (rand() - 0.5) * 0.48;
        group.add(spike);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, sh * 0.36, 5), tipMat);
        tip.position.y = sh * 0.38;
        spike.add(tip);
      }

      this.root.add(group);
    }
  }

  private buildSanctuary(): SanctuaryVisual {
    const s = this.level.sanctuary;
    const group = new THREE.Group();
    group.name = 'AncestralSpiritTreeSanctuary';
    group.position.set(s.x, s.y, 0);

    // Towering ancient Spirit Tree rooted directly behind the twin altar pads
    const treeGroup = new THREE.Group();
    treeGroup.position.set(0, 0, -2.6);

    const trunkMat = new THREE.MeshStandardNodeMaterial({
      map: this.barkMat.map,
      color: 0x7c7482,
      emissive: 0x1e2c45,
      emissiveIntensity: 0.45,
      roughness: 0.78,
    });
    const veinMat = new THREE.MeshStandardNodeMaterial({
      color: 0x9af6ff,
      emissive: 0x7cecff,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });

    // Sculpted lower root flare & towering main trunk
    const trunkBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 2.35, 4.5, 10), trunkMat);
    trunkBase.position.y = 2.1;
    treeGroup.add(trunkBase);

    const trunkUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.12, 7.8, 10), trunkMat);
    trunkUpper.position.y = 8.0;
    treeGroup.add(trunkUpper);

    // Spreading gnarled roots hugging the sanctuary stone
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const rootMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.48, 3.8, 7), trunkMat);
      rootMesh.position.set(Math.cos(ang) * 1.9, 0.6, Math.sin(ang) * 1.3);
      rootMesh.rotation.z = -Math.cos(ang) * 0.85;
      rootMesh.rotation.x = Math.sin(ang) * 0.65;
      treeGroup.add(rootMesh);
    }

    // Spiraling glowing sap veins ascending the Spirit Tree trunk
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const angle = t * Math.PI * 3.2;
      const rad = 1.65 - t * 0.82;
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), veinMat);
      vein.position.set(Math.cos(angle) * rad, 0.9 + t * 9.5, Math.sin(angle) * rad * 0.65 + 0.55);
      vein.rotation.z = -Math.sin(angle) * 0.45;
      treeGroup.add(vein);
    }

    // Overarching sanctuary boughs
    for (const side of [-1, 1]) {
      const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.58, 6.8, 8), trunkMat);
      bough.position.set(side * 2.8, 10.6, 0.2);
      bough.rotation.z = side * -1.05;
      treeGroup.add(bough);
    }

    // Shimmering floating golden-cyan canopy crown
    const canopyLeaves = new THREE.Group();
    canopyLeaves.position.set(0, 12.2, 0.4);
    const rand = mulberry32(8888);
    const leafColors = [0x82f5ff, 0xffe08a, 0xc3adff, 0x62ebd4];
    for (let i = 0; i < 36; i++) {
      const col = leafColors[i % leafColors.length];
      const lMat = new THREE.MeshStandardNodeMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.55,
        roughness: 0.3,
        transparent: true,
        opacity: 0.88,
      });
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + rand() * 0.65, 0), lMat);
      const a = rand() * Math.PI * 2;
      const r = 0.8 + rand() * 4.8;
      leaf.position.set(Math.cos(a) * r * 1.35, (rand() - 0.35) * 3.0, Math.sin(a) * r * 0.65);
      leaf.scale.set(1.25, 0.65, 1.0);
      canopyLeaves.add(leaf);
    }
    treeGroup.add(canopyLeaves);
    group.add(treeGroup);

    // Carved sanctuary stone dais
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.3, 0.24, 12), this.stoneMat);
    dais.position.y = 0.08;
    group.add(dais);

    // Twin Ember (amber) & Lumi (lilac) floor altar runes
    const emberPadMat = new THREE.MeshStandardNodeMaterial({
      map: this.runeTex,
      color: 0xffb357,
      emissive: 0xff9f38,
      emissiveIntensity: 1.7,
      roughness: 0.25,
    });
    const emberPad = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.14, 18), emberPadMat);
    emberPad.position.set(s.emberPadX - s.x, s.padY - s.y - 0.06, 0.1);
    group.add(emberPad);

    const emberRing = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.24, 28),
      new THREE.MeshBasicNodeMaterial({
        color: 0xffc670,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    emberRing.rotation.x = -Math.PI * 0.5;
    emberRing.position.set(s.emberPadX - s.x, s.padY - s.y + 0.03, 0.1);
    group.add(emberRing);

    const lumiPadMat = new THREE.MeshStandardNodeMaterial({
      map: this.runeTex,
      color: 0xb799ff,
      emissive: 0x9b7aff,
      emissiveIntensity: 1.7,
      roughness: 0.25,
    });
    const lumiPad = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.14, 18), lumiPadMat);
    lumiPad.position.set(s.lumiPadX - s.x, s.padY - s.y - 0.06, 0.1);
    group.add(lumiPad);

    const lumiRing = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.24, 28),
      new THREE.MeshBasicNodeMaterial({
        color: 0xcbb8ff,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    lumiRing.rotation.x = -Math.PI * 0.5;
    lumiRing.position.set(s.lumiPadX - s.x, s.padY - s.y + 0.03, 0.1);
    group.add(lumiRing);

    // Rising vertical light pillar (scales up dramatically as sanctuaryProgress 0 -> 1)
    const pillarMat = new THREE.MeshBasicNodeMaterial({
      color: 0xfff0c4,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 16, 16, 1, true), pillarMat);
    pillar.position.set(0, 8.0, -0.35);
    group.add(pillar);

    const pillarOuterMat = new THREE.MeshBasicNodeMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillarOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.75, 16, 16, 1, true),
      pillarOuterMat,
    );
    pillarOuter.position.set(0, 8.0, -0.35);
    group.add(pillarOuter);

    this.root.add(group);
    return {
      group,
      emberRing,
      lumiRing,
      emberPadMat,
      lumiPadMat,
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

  public update(
    dt: number,
    time: number,
    puzzleState: PuzzleWorldState,
    ember: CatRuntime,
    lumi: CatRuntime,
    activeCatId: CatId,
  ): void {
    // 1. Dynamic Light Bridges & Spirit Gates
    for (const dp of this.dynamicPlatforms) {
      const triggered = this.isTriggerActive(dp.def.linkedTriggerId, puzzleState);
      const isSolid = dp.def.triggerBehavior === 'gate' ? !triggered : triggered;
      const target = isSolid ? 1 : 0;
      dp.solidFactor += (target - dp.solidFactor) * Math.min(1, dt * 8.5);

      const pulse = 0.88 + 0.12 * Math.sin(time * 4.2 + dp.def.x);
      dp.coreMat.opacity = 0.12 + dp.solidFactor * 0.78;
      dp.coreMat.emissiveIntensity = (0.35 + dp.solidFactor * 1.95) * pulse;
      dp.rimMat.opacity = 0.16 + dp.solidFactor * 0.78;
      dp.group.scale.y = 0.45 + dp.solidFactor * 0.55;
    }

    // 2. Rope Pulleys & Verlet Chains
    for (const [id, rv] of this.ropeVisuals) {
      const runtime = puzzleState.ropes.get(id);
      const tension = runtime ? runtime.tension : 0;
      const dTension = tension - rv.lastTension;
      rv.lastTension = tension;

      // Rotate both carved pulley wheels proportionally to rope travel
      rv.wheelAngle += dTension * 5.2;
      rv.holdWheel.rotation.z = rv.wheelAngle;
      rv.climbWheel.rotation.z = rv.wheelAngle;

      // Glow intensifies when actively held, climbed, or permanently latched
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

    // 3. Pressure Plates
    for (const pv of this.plateVisuals) {
      const pressed =
        Boolean(puzzleState.platesPressed.get(pv.id)) ||
        Boolean(pv.latchId && puzzleState.latchesActivated.has(pv.latchId));
      const targetY = pressed ? pv.baseY - 0.1 : pv.baseY;
      pv.slab.position.y += (targetY - pv.slab.position.y) * Math.min(1, dt * 14);
      pv.mat.emissiveIntensity = pressed ? 2.4 : 0.75 + 0.2 * Math.sin(time * 3.0);
      pv.glowRing.rotation.z = time * (pressed ? 2.2 : 0.6);
    }

    // 4. Spirit Latches
    for (const lv of this.latchVisuals) {
      const active = puzzleState.latchesActivated.has(lv.id);
      lv.crystal.rotation.y = time * (active ? 3.8 : 1.4);
      lv.crystal.position.y = lv.baseY + (active ? 0.22 : 0) + Math.sin(time * 2.6 + lv.baseY) * 0.08;
      lv.halo.rotation.z = -time * (active ? 2.6 : 0.9);
      lv.halo.rotation.x = Math.sin(time * 1.4) * 0.35;
      lv.crystalMat.emissiveIntensity = active ? 2.9 : 1.25 + 0.35 * Math.sin(time * 3.0);
      const targetBeamOpacity = active ? 0.32 + 0.08 * Math.sin(time * 5.0) : 0;
      lv.beamMat.opacity += (targetBeamOpacity - lv.beamMat.opacity) * Math.min(1, dt * 5);
    }

    // 5. Seesaw Counterweight Logs
    for (const [id, sv] of this.seesawVisuals) {
      const runtime = puzzleState.seesaws.get(id);
      if (runtime) {
        sv.beamGroup.rotation.z = runtime.angle;
      }
    }

    // 6. Spirit Bash Lantern Orbs + Dynamic 3D Aim Arrow
    for (const bv of this.bashOrbVisuals) {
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

    const activeCat = activeCatId === 'ember' ? ember : lumi;
    if (activeCat.state === 'bashAim') {
      this.bashAimGroup.visible = true;
      this.bashAimGroup.position.set(activeCat.bashTargetX, activeCat.bashTargetY, 0.45);
      this.bashAimArrow.rotation.z = activeCat.bashAngle;
      const pulse = 1.0 + 0.09 * Math.sin(time * 16.0);
      this.bashAimRing.scale.set(pulse, pulse, 1);
      this.bashAimRing.rotation.z = time * 3.2;
    } else {
      this.bashAimGroup.visible = false;
    }

    // 7. Collectible Spirit Fragments
    for (const fv of this.fragmentVisuals) {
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

    // 8. Spirit Well Checkpoints
    for (const cpv of this.checkpointVisuals) {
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

    // 9. Swaying Forest Flora & Pulsing Mushrooms
    for (const item of this.swayItems) {
      item.obj.rotation.z = item.baseRotZ + Math.sin(time * item.speed + item.phase) * item.amp;
    }
    for (const p of this.pulseItems) {
      p.mat.emissiveIntensity = p.baseIntensity + Math.sin(time * p.speed + p.phase) * p.amp;
    }

    // 10. Water Pool Shimmer
    for (const wv of this.waterVisuals) {
      wv.caustic.scale.x = 0.985 + 0.015 * Math.sin(time * 2.2 + wv.phase);
      wv.causticMat.opacity = 0.44 + 0.16 * Math.sin(time * 2.6 + wv.phase);
    }

    // 11. Ancestral Spirit Tree Sanctuary
    const prog = Math.max(0, Math.min(1, puzzleState.sanctuaryProgress));
    const sv = this.sanctuaryVisual;
    sv.emberRing.rotation.z = time * (0.9 + prog * 3.0);
    sv.lumiRing.rotation.z = -time * (0.9 + prog * 3.0);
    sv.emberPadMat.emissiveIntensity = 1.6 + prog * 2.0 + 0.25 * Math.sin(time * 3.5);
    sv.lumiPadMat.emissiveIntensity = 1.6 + prog * 2.0 + 0.25 * Math.cos(time * 3.5);
    sv.veinMat.emissiveIntensity = 1.7 + prog * 2.4 + 0.3 * Math.sin(time * 2.4);

    // Gentle sway in the Spirit Tree canopy crown
    sv.canopyLeaves.rotation.z = Math.sin(time * 0.7) * 0.035;
    sv.canopyLeaves.position.y = 12.2 + Math.sin(time * 1.1) * 0.16;

    // Rising vertical light pillar as sanctuary charges (0 -> 1)
    const pillarScaleXZ = 0.4 + prog * 1.45;
    const pillarScaleY = 0.25 + prog * 1.15;
    sv.pillar.scale.set(pillarScaleXZ, pillarScaleY, pillarScaleXZ);
    sv.pillar.position.y = 8.0 * pillarScaleY;
    sv.pillarMat.opacity = 0.07 + prog * 0.62;

    sv.pillarOuter.scale.set(0.5 + prog * 1.6, pillarScaleY, 0.5 + prog * 1.6);
    sv.pillarOuter.position.y = 8.0 * pillarScaleY;
    sv.pillarOuterMat.opacity = 0.04 + prog * 0.34;
  }
}
