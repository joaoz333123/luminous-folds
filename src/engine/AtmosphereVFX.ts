import * as THREE from 'three/webgpu';
import type { LevelData, MirelaMode, Vec2, WaterPoolDef } from '../types.ts';

interface HangingVineEntry {
  group: THREE.Group;
  worldX: number;
  phase: number;
  speed: number;
  amp: number;
}

interface GodRayEntry {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicNodeMaterial;
  baseX: number;
  baseOpacity: number;
  driftAmp: number;
  driftSpeed: number;
  pulseSpeed: number;
  phase: number;
}

interface WaterPoolVisual {
  worldX: number;
  surfaceMap: THREE.Texture;
  bumpMap: THREE.Texture;
  foamMap: THREE.Texture;
  reflectionMat: THREE.MeshBasicNodeMaterial;
  reflectionMesh: THREE.Mesh;
  foamMat: THREE.MeshBasicNodeMaterial;
  harmful: boolean;
  phase: number;
  speedScale: number;
}

interface AmbientSpore {
  x: number;
  y: number;
  z: number;
  baseSize: number;
  riseSpeed: number;
  swayAmp: number;
  swayFreq: number;
  pulseFreq: number;
  phase: number;
  r: number;
  g: number;
  b: number;
}

interface DynamicParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  age: number;
  life: number;
  startSize: number;
  endSize: number;
  r: number;
  g: number;
  b: number;
  // Optional Bezier arc tracking for swap beam sparks
  isArc: boolean;
  p0x: number;
  p0y: number;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  arcOffsetX: number;
  arcOffsetY: number;
}

interface SwapRibbon {
  active: boolean;
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicNodeMaterial;
  positions: Float32Array;
  age: number;
  life: number;
  p0x: number;
  p0y: number;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  baseColor: THREE.Color;
}

interface AcousticRing {
  active: boolean;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicNodeMaterial;
  age: number;
  life: number;
  delay: number;
  maxRadius: number;
}

const AMBIENT_SPORE_COUNT = 320;
const SPORE_WINDOW_HALF_W = 28;
const SPORE_WINDOW_MIN_DY = -11;
const SPORE_WINDOW_MAX_DY = 13.5;
const MAX_DYNAMIC_PARTICLES = 440;
const MAX_SWAP_RIBBONS = 6;
const MAX_ACOUSTIC_RINGS = 10;
const RIBBON_SEGMENTS = 24;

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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function makeCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function fallbackTexture(r: number, g: number, b: number, a: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export class AtmosphereVFX {
  private readonly scene: THREE.Scene;
  private readonly root = new THREE.Group();
  private readonly bounds: LevelData['worldBounds'];

  private readonly hangingVines: HangingVineEntry[] = [];
  private readonly godRays: GodRayEntry[] = [];
  private readonly waterVisuals: WaterPoolVisual[] = [];
  private readonly mistTextures: THREE.Texture[] = [];

  private readonly ambientSpores: AmbientSpore[] = [];
  private readonly ambientMesh: THREE.InstancedMesh;

  private readonly dynamicParticles: DynamicParticle[] = [];
  private readonly dynamicMesh: THREE.InstancedMesh;
  private dynamicCursor = 0;

  private readonly swapRibbons: SwapRibbon[] = [];
  private ribbonCursor = 0;

  private readonly acousticRings: AcousticRing[] = [];
  private ringCursor = 0;

  // Mirela spiritual silhouette (visible only during Scene #4 water reflection & Scene #8 Sanctuary embrace)
  private readonly mirelaGroup = new THREE.Group();
  private readonly mirelaBodyMesh: THREE.Mesh;
  private readonly mirelaBodyMat: THREE.MeshBasicNodeMaterial;
  private readonly mirelaHaloMesh: THREE.Mesh;
  private readonly mirelaHaloMat: THREE.MeshBasicNodeMaterial;
  private mirelaOpacity = 0;
  private mirelaMoteTimer = 0;

  // Reusable math objects (zero allocations in update loop)
  private readonly dummyMatrix = new THREE.Matrix4();
  private readonly dummyPos = new THREE.Vector3();
  private readonly dummyQuat = new THREE.Quaternion();
  private readonly dummyScale = new THREE.Vector3();
  private readonly scratchColor = new THREE.Color();

  private readonly texturesToDispose: THREE.Texture[] = [];
  private readonly geometriesToDispose: THREE.BufferGeometry[] = [];
  private readonly materialsToDispose: THREE.Material[] = [];

  private readonly minSporeY: number;
  private readonly maxSporeY: number;
  private readonly minSporeX: number;
  private readonly maxSporeX: number;

  constructor(scene: THREE.Scene, level: LevelData) {
    this.scene = scene;
    this.bounds = level.worldBounds;
    this.root.name = 'AtmosphereVFX';
    this.scene.add(this.root);

    this.minSporeX = this.bounds.minX - 10;
    this.maxSporeX = this.bounds.maxX + 10;
    this.minSporeY = this.bounds.minY - 1.5;
    this.maxSporeY = this.bounds.maxY + 11;

    const loader = new THREE.TextureLoader();

    // 1. Six-plane Ori 2.5D parallax environment
    this.buildFarCanopyBackdrop(loader);
    this.buildMidFarMysticalRidges();
    this.buildMidgroundForest(loader);
    this.buildNearTreesAndVines(level);
    this.buildVolumetricGodRays(level);
    this.buildForegroundSilhouettes(level);

    // 2. Reflective animated water pools
    this.buildWaterPools(level.waterPools);

    // 3. Ambient bioluminescent spores & fireflies (320 orbs wrapped in cameraX ± 28u window)
    const orbTex = this.createSoftOrbTexture();
    this.ambientMesh = this.buildAmbientSpores(orbTex);

    // 4. Dynamic VFX particle pool, luminous swap beam ribbons & acoustic ring pool
    const sparkTex = this.createSparkOrbTexture();
    this.dynamicMesh = this.buildDynamicParticlePool(sparkTex);
    this.buildSwapRibbonPool();
    this.buildAcousticRingPool();

    // 5. Mirela spirit silhouette (hidden until Scene #4 reflection or Scene #8 embrace)
    const mirelaParts = this.buildMirelaSpirit(orbTex);
    this.mirelaBodyMesh = mirelaParts.bodyMesh;
    this.mirelaBodyMat = mirelaParts.bodyMat;
    this.mirelaHaloMesh = mirelaParts.haloMesh;
    this.mirelaHaloMat = mirelaParts.haloMat;
  }

  private sampleTerrainY(level: LevelData, x: number): { lowY: number; highY: number } {
    let lowY = level.spawnBeatriz.y - 1.0;
    let highY = level.spawnBeatriz.y + 6.0;
    let found = false;

    for (let i = 0; i < level.platforms.length; i++) {
      const p = level.platforms[i];
      if (Math.abs(p.x - x) <= p.w * 0.5 + 8) {
        const topY = p.y + p.h * 0.5;
        if (!found) {
          lowY = topY;
          highY = topY;
          found = true;
        } else {
          if (topY < lowY) lowY = topY;
          if (topY > highY) highY = topY;
        }
      }
    }

    return { lowY, highY };
  }

  // ---------------------------------------------------------------------------
  // LAYER 1: Far Canopy Backdrop (Z = -34)
  // ---------------------------------------------------------------------------
  private buildFarCanopyBackdrop(loader: THREE.TextureLoader): void {
    const spanW = Math.max(470, this.bounds.maxX - this.bounds.minX + 180);
    const centerX = (this.bounds.minX + this.bounds.maxX) * 0.5;
    const centerY = (this.bounds.minY + this.bounds.maxY) * 0.5 + 5.5;
    const height = 74;

    const farTex = loader.load('/assets/bg-canopy-far.jpg');
    farTex.colorSpace = THREE.SRGBColorSpace;
    farTex.wrapS = THREE.MirroredRepeatWrapping;
    farTex.wrapT = THREE.ClampToEdgeWrapping;
    const tileWidth = height * (16 / 9);
    farTex.repeat.set(Math.max(1, spanW / tileWidth), 1);
    this.texturesToDispose.push(farTex);

    const farGeo = new THREE.PlaneGeometry(spanW, height);
    const farMat = new THREE.MeshBasicNodeMaterial({
      map: farTex,
      color: 0x9ac0ea,
      fog: false,
      depthWrite: false,
    });
    this.geometriesToDispose.push(farGeo);
    this.materialsToDispose.push(farMat);

    const farMesh = new THREE.Mesh(farGeo, farMat);
    farMesh.position.set(centerX, centerY, -34);
    farMesh.renderOrder = -60;
    farMesh.updateMatrix();
    farMesh.matrixAutoUpdate = false;
    this.root.add(farMesh);

    // Subtle deep indigo atmospheric luminescence overlay (Z = -33.2)
    const glowTex = this.createFarGlowOverlayTexture();
    const glowGeo = new THREE.PlaneGeometry(spanW, height);
    const glowMat = new THREE.MeshBasicNodeMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.geometriesToDispose.push(glowGeo);
    this.materialsToDispose.push(glowMat);

    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.position.set(centerX, centerY, -33.2);
    glowMesh.renderOrder = -58;
    glowMesh.updateMatrix();
    glowMesh.matrixAutoUpdate = false;
    this.root.add(glowMesh);
  }

  // ---------------------------------------------------------------------------
  // LAYER 2: Mid-Far Mystical Ridges & Glowing Spirit Tree Silhouettes (Z = -23)
  // ---------------------------------------------------------------------------
  private buildMidFarMysticalRidges(): void {
    const spanW = Math.max(450, this.bounds.maxX - this.bounds.minX + 140);
    const centerX = (this.bounds.minX + this.bounds.maxX) * 0.5;
    const centerY = (this.bounds.minY + this.bounds.maxY) * 0.5 + 1.5;
    const height = 46;

    const ridgeTex = this.createMysticalRidgesTexture();
    ridgeTex.wrapS = THREE.MirroredRepeatWrapping;
    ridgeTex.wrapT = THREE.ClampToEdgeWrapping;
    ridgeTex.repeat.set(Math.max(1.5, spanW / 76), 1);

    const ridgeGeo = new THREE.PlaneGeometry(spanW, height);
    const ridgeMat = new THREE.MeshBasicNodeMaterial({
      map: ridgeTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: true,
    });
    this.geometriesToDispose.push(ridgeGeo);
    this.materialsToDispose.push(ridgeMat);

    const ridgeMesh = new THREE.Mesh(ridgeGeo, ridgeMat);
    ridgeMesh.position.set(centerX, centerY, -23);
    ridgeMesh.renderOrder = -50;
    ridgeMesh.updateMatrix();
    ridgeMesh.matrixAutoUpdate = false;
    this.root.add(ridgeMesh);

    // Drifting cyan-violet valley mist band (Z = -21.2)
    const mistTex = this.createValleyMistTexture();
    mistTex.wrapS = THREE.RepeatWrapping;
    mistTex.wrapT = THREE.ClampToEdgeWrapping;
    mistTex.repeat.set(Math.max(2, spanW / 44), 1);
    this.mistTextures.push(mistTex);

    const mistGeo = new THREE.PlaneGeometry(spanW, 20);
    const mistMat = new THREE.MeshBasicNodeMaterial({
      map: mistTex,
      color: 0x56c8e8,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.geometriesToDispose.push(mistGeo);
    this.materialsToDispose.push(mistMat);

    const mistMesh = new THREE.Mesh(mistGeo, mistMat);
    mistMesh.position.set(centerX, this.bounds.minY + 8, -21.2);
    mistMesh.renderOrder = -48;
    mistMesh.updateMatrix();
    mistMesh.matrixAutoUpdate = false;
    this.root.add(mistMesh);
  }

  // ---------------------------------------------------------------------------
  // LAYER 3: Midground Ancient Forest Layer (Z = -13.5)
  // ---------------------------------------------------------------------------
  private buildMidgroundForest(loader: THREE.TextureLoader): void {
    const spanW = Math.max(430, this.bounds.maxX - this.bounds.minX + 110);
    const centerX = (this.bounds.minX + this.bounds.maxX) * 0.5;
    const centerY = (this.bounds.minY + this.bounds.maxY) * 0.5 + 0.5;
    const height = 34;

    const midTex = loader.load('/assets/bg-forest-mid.jpg');
    midTex.colorSpace = THREE.SRGBColorSpace;
    midTex.wrapS = THREE.MirroredRepeatWrapping;
    midTex.wrapT = THREE.ClampToEdgeWrapping;
    const tileW = height * (16 / 9);
    midTex.repeat.set(Math.max(1.5, spanW / tileW), 1);
    this.texturesToDispose.push(midTex);

    // Feathered canopy-window alphaMap so distant Spirit Trees shine through the opaque JPG
    const alphaTex = this.createMidgroundAlphaMaskTexture();
    alphaTex.wrapS = THREE.MirroredRepeatWrapping;
    alphaTex.wrapT = THREE.ClampToEdgeWrapping;
    alphaTex.repeat.set(Math.max(1.5, spanW / tileW), 1);

    const midGeo = new THREE.PlaneGeometry(spanW, height);
    const midMat = new THREE.MeshBasicNodeMaterial({
      map: midTex,
      alphaMap: alphaTex,
      color: 0xaad0ee,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: true,
    });
    this.geometriesToDispose.push(midGeo);
    this.materialsToDispose.push(midMat);

    const midMesh = new THREE.Mesh(midGeo, midMat);
    midMesh.position.set(centerX, centerY, -13.5);
    midMesh.renderOrder = -40;
    midMesh.updateMatrix();
    midMesh.matrixAutoUpdate = false;
    this.root.add(midMesh);
  }

  // ---------------------------------------------------------------------------
  // LAYER 4: Near Background Sculpted Trees & Hanging Glowing Vines (Z = -5.5)
  // ---------------------------------------------------------------------------
  private buildNearTreesAndVines(level: LevelData): void {
    const rng = mulberry32(42197);

    const barkMat = new THREE.MeshStandardNodeMaterial({
      color: 0x203c56,
      emissive: 0x0e253b,
      emissiveIntensity: 0.45,
      roughness: 0.9,
      metalness: 0.04,
    });
    const mossMat = new THREE.MeshStandardNodeMaterial({
      color: 0x1d4f4c,
      emissive: 0x10474a,
      emissiveIntensity: 0.5,
      roughness: 0.85,
      metalness: 0.02,
    });
    const vineStemMat = new THREE.MeshStandardNodeMaterial({
      color: 0x1a595c,
      emissive: 0x26b6c9,
      emissiveIntensity: 0.75,
      roughness: 0.6,
    });
    const podCyanMat = new THREE.MeshBasicNodeMaterial({ color: 0x7efaff });
    const podEmeraldMat = new THREE.MeshBasicNodeMaterial({ color: 0x6affc2 });
    const podLilacMat = new THREE.MeshBasicNodeMaterial({ color: 0xd0a8ff });
    const podMaterials = [podCyanMat, podEmeraldMat, podLilacMat];

    const podGeo = new THREE.SphereGeometry(0.11, 8, 8);
    this.geometriesToDispose.push(podGeo);
    this.materialsToDispose.push(
      barkMat,
      mossMat,
      vineStemMat,
      podCyanMat,
      podEmeraldMat,
      podLilacMat
    );

    const startX = Math.min(-25, this.bounds.minX - 25);
    const endX = Math.max(445, this.bounds.maxX + 35);
    let cursorX = startX;

    while (cursorX <= endX) {
      const x = cursorX + (rng() - 0.5) * 4.0;
      const z = -8.6 - rng() * 2.8;
      const { lowY, highY } = this.sampleTerrainY(level, x);
      const baseY = lowY - 6.5;
      const trunkHeight = Math.max(18, highY - lowY + 17 + rng() * 6);
      const lean = (rng() - 0.5) * 2.4;
      const radius = 0.34 + rng() * 0.24;

      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, baseY, z);

      // Curved sculpted ancient trunk
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lean * 0.35, trunkHeight * 0.34, (rng() - 0.5) * 0.6),
        new THREE.Vector3(lean * 0.75, trunkHeight * 0.7, (rng() - 0.5) * 0.6),
        new THREE.Vector3(lean, trunkHeight, 0),
      ]);
      const trunkGeo = new THREE.TubeGeometry(trunkCurve, 12, radius, 7, false);
      this.geometriesToDispose.push(trunkGeo);
      const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
      treeGroup.add(trunkMesh);

      // Gnarled mossy spreading roots
      for (let r = 0; r < 3; r++) {
        const dir = r === 0 ? -1 : r === 1 ? 1 : rng() > 0.5 ? 0.65 : -0.65;
        const rootLen = 2.6 + rng() * 2.4;
        const rootCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * radius * 0.4, 3.6 + rng() * 1.4, 0.1),
          new THREE.Vector3(dir * rootLen * 0.55, 1.8 + rng() * 0.7, 0.35),
          new THREE.Vector3(dir * rootLen, -0.8, 0.2),
        ]);
        const rootGeo = new THREE.TubeGeometry(rootCurve, 7, radius * 0.42, 5, false);
        this.geometriesToDispose.push(rootGeo);
        const rootMesh = new THREE.Mesh(rootGeo, r === 1 ? mossMat : barkMat);
        treeGroup.add(rootMesh);
      }

      // Sweeping canopy boughs + dangling bioluminescent vines
      const boughCount = 2 + (rng() > 0.45 ? 1 : 0);
      for (let b = 0; b < boughCount; b++) {
        const side = b % 2 === 0 ? 1 : -1;
        const attachH = trunkHeight * (0.58 + rng() * 0.24);
        const reachX = side * (3.6 + rng() * 3.8);
        const archY = attachH + 1.4 + rng() * 2.2;
        const tipY = archY - 0.8 + rng() * 1.4;

        const boughCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(lean * 0.65, attachH, 0),
          new THREE.Vector3(lean * 0.7 + reachX * 0.5, archY, 0.3),
          new THREE.Vector3(lean * 0.75 + reachX, tipY, 0.45),
        ]);
        const boughGeo = new THREE.TubeGeometry(boughCurve, 8, radius * 0.34, 5, false);
        this.geometriesToDispose.push(boughGeo);
        const boughMesh = new THREE.Mesh(boughGeo, barkMat);
        treeGroup.add(boughMesh);

        // Hang 1–2 glowing vine strands along each bough
        const vinesOnBough = 1 + (rng() > 0.42 ? 1 : 0);
        for (let v = 0; v < vinesOnBough; v++) {
          const t = 0.42 + v * 0.34 + rng() * 0.12;
          const anchor = boughCurve.getPoint(Math.min(0.95, t));
          const vineLen = 2.8 + rng() * 4.4;

          const vineGroup = new THREE.Group();
          vineGroup.position.copy(anchor);

          const vineCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3((rng() - 0.5) * 0.32, -vineLen * 0.5, 0.08),
            new THREE.Vector3((rng() - 0.5) * 0.26, -vineLen, 0.12),
          ]);
          const vineGeo = new THREE.TubeGeometry(vineCurve, 7, 0.04, 4, false);
          this.geometriesToDispose.push(vineGeo);
          const vineMesh = new THREE.Mesh(vineGeo, vineStemMat);
          vineGroup.add(vineMesh);

          // Luminous droplet pods hanging along the vine
          const podMat = podMaterials[Math.floor(rng() * podMaterials.length)];
          const podCount = 2 + Math.floor(rng() * 3);
          for (let p = 0; p < podCount; p++) {
            const pt = vineCurve.getPoint((p + 1) / podCount);
            const pod = new THREE.Mesh(podGeo, podMat);
            const scale = 0.65 + (p === podCount - 1 ? 0.65 : rng() * 0.45);
            pod.position.copy(pt);
            pod.scale.set(scale * 0.85, scale * 1.35, scale * 0.85);
            vineGroup.add(pod);
          }

          treeGroup.add(vineGroup);
          this.hangingVines.push({
            group: vineGroup,
            worldX: x + lean * 0.7 + reachX * Math.min(0.95, t),
            phase: rng() * Math.PI * 2,
            speed: 0.75 + rng() * 0.65,
            amp: 0.045 + rng() * 0.045,
          });
        }
      }

      this.root.add(treeGroup);
      treeGroup.updateMatrixWorld(true);
      treeGroup.matrixAutoUpdate = false;
      for (const child of treeGroup.children) {
        if (!this.hangingVines.some((hv) => hv.group === child)) {
          child.matrixAutoUpdate = false;
        }
      }
      cursorX += 24.0 + rng() * 10.0;
    }
  }

  // ---------------------------------------------------------------------------
  // LAYER 5: Volumetric God Rays (38 slanted light shafts across 0..412, Z = -8 to -2)
  // ---------------------------------------------------------------------------
  private buildVolumetricGodRays(level: LevelData): void {
    const rng = mulberry32(88317);
    const rayTex = this.createGodRayTexture();
    const rayCount = 38;
    const span = this.bounds.maxX - this.bounds.minX;

    const rayTints = [0x90d6ff, 0x70ecff, 0xb9d8ff, 0x86ffe8, 0xd8c8ff];

    for (let i = 0; i < rayCount; i++) {
      const frac = (i + 0.5) / rayCount;
      // Gently pull final ray toward the Spirit Tree Sanctuary for dramatic framing
      const baseX =
        i === rayCount - 1
          ? level.sanctuary.x - 1.5
          : this.bounds.minX + frac * span + (rng() - 0.5) * 4.5;
      const { highY } = this.sampleTerrainY(level, baseX);
      const isSanctuaryRay = Math.abs(baseX - level.sanctuary.x) < 12;

      const width = isSanctuaryRay ? 7.8 : 4.0 + rng() * 4.2;
      const height = isSanctuaryRay ? 34 : 23 + rng() * 11;
      const z = -2.2 - rng() * 5.6; // Z = -8 to -2

      const geo = new THREE.PlaneGeometry(width, height);
      const tint = isSanctuaryRay
        ? 0xfff0b8
        : rayTints[Math.floor(rng() * rayTints.length)];
      const baseOpacity = isSanctuaryRay ? 0.30 : 0.15 + rng() * 0.11;

      const mat = new THREE.MeshBasicNodeMaterial({
        map: rayTex,
        color: tint,
        transparent: true,
        opacity: baseOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });

      this.geometriesToDispose.push(geo);
      this.materialsToDispose.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(baseX, highY + 7.0 + rng() * 2.5, z);
      mesh.rotation.z = -(0.34 + rng() * 0.16);
      mesh.renderOrder = -12;
      this.root.add(mesh);

      this.godRays.push({
        mesh,
        material: mat,
        baseX,
        baseOpacity,
        driftAmp: 0.45 + rng() * 0.75,
        driftSpeed: 0.18 + rng() * 0.22,
        pulseSpeed: 0.35 + rng() * 0.45,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // LAYER 6: Foreground Silhouettes (Z = +3.8 to +5.4, upper & lower margins)
  // ---------------------------------------------------------------------------
  private buildForegroundSilhouettes(level: LevelData): void {
    const rng = mulberry32(99103);

    const silhouetteMat = new THREE.MeshBasicNodeMaterial({
      color: 0x091a26,
      fog: false,
    });
    const fernTex = this.createForegroundFernTexture();
    const fernMat = new THREE.MeshBasicNodeMaterial({
      map: fernTex,
      color: 0x0b2130,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
      fog: false,
    });
    const hangMossTex = this.createForegroundHangingMossTexture();
    const hangMossMat = new THREE.MeshBasicNodeMaterial({
      map: hangMossTex,
      color: 0x0d2636,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      fog: false,
    });

    this.materialsToDispose.push(silhouetteMat, fernMat, hangMossMat);

    const fernGeo = new THREE.PlaneGeometry(3.6, 2.7);
    const hangMossGeo = new THREE.PlaneGeometry(2.8, 4.2);
    this.geometriesToDispose.push(fernGeo, hangMossGeo);

    // Lower screen-margin silhouetted fern fronds & dark mossy root arcs
    let cursorX = Math.min(-20, this.bounds.minX - 20);
    const fgEndX = Math.max(435, this.bounds.maxX + 25);
    while (cursorX <= fgEndX) {
      const x = cursorX + (rng() - 0.5) * 2.5;
      const { lowY } = this.sampleTerrainY(level, x);
      const z = 3.9 + rng() * 1.3; // Z = +3.9 to +5.2

      // Layered silhouetted fern cluster nestled low at the bottom viewport margin
      const frondCount = 2 + (rng() > 0.5 ? 1 : 0);
      for (let f = 0; f < frondCount; f++) {
        const fern = new THREE.Mesh(fernGeo, fernMat);
        const scale = 0.72 + rng() * 0.55;
        fern.position.set(
          x + (f - 0.5) * 1.4,
          lowY - 3.6 + rng() * 0.85,
          z + (rng() - 0.5) * 0.25
        );
        fern.scale.set(scale * (rng() > 0.5 ? 1 : -1), scale, 1);
        fern.rotation.z = (rng() - 0.5) * 0.45;
        fern.renderOrder = 30;
        fern.updateMatrix();
        fern.matrixAutoUpdate = false;
        this.root.add(fern);
      }

      cursorX += 8.8 + rng() * 4.5;
    }

    // Upper screen-margin overhanging branches & trailing silhouette moss
    cursorX = Math.min(-18, this.bounds.minX - 18);
    while (cursorX <= fgEndX) {
      const x = cursorX + (rng() - 0.5) * 3.0;
      const { highY } = this.sampleTerrainY(level, x);
      const z = 4.1 + rng() * 1.25; // Z = +4.1 to +5.35
      const topY = Math.max(highY + 7.2, this.bounds.maxY - 1.5);
      const side = rng() > 0.5 ? 1 : -1;

      const branchCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x - side * 4.2, topY + 2.6, z),
        new THREE.Vector3(x - side * 1.1, topY + 0.9, z),
        new THREE.Vector3(x + side * 2.8, topY - 0.2, z),
      ]);
      const branchGeo = new THREE.TubeGeometry(branchCurve, 8, 0.26 + rng() * 0.14, 5, false);
      this.geometriesToDispose.push(branchGeo);
      const branchMesh = new THREE.Mesh(branchGeo, silhouetteMat);
      branchMesh.renderOrder = 31;
      branchMesh.updateMatrix();
      branchMesh.matrixAutoUpdate = false;
      this.root.add(branchMesh);

      // Trailing hanging moss silhouette swaying gently at the top frame edge
      const mossGroup = new THREE.Group();
      mossGroup.position.set(x + side * 0.6, topY + 0.6, z + 0.05);
      const mossMesh = new THREE.Mesh(hangMossGeo, hangMossMat);
      mossMesh.position.y = -1.9;
      mossMesh.scale.set(0.75 + rng() * 0.45, 0.75 + rng() * 0.45, 1);
      mossMesh.renderOrder = 32;
      mossGroup.add(mossMesh);
      this.root.add(mossGroup);

      this.hangingVines.push({
        group: mossGroup,
        worldX: x + side * 0.6,
        phase: rng() * Math.PI * 2,
        speed: 0.6 + rng() * 0.45,
        amp: 0.03 + rng() * 0.03,
      });

      cursorX += 14.5 + rng() * 6.5;
    }
  }

  // ---------------------------------------------------------------------------
  // REFLECTIVE ANIMATED WATER POOLS
  // ---------------------------------------------------------------------------
  private buildWaterPools(pools: WaterPoolDef[]): void {
    if (pools.length === 0) return;

    const baseRippleTex = this.createWaterRippleTexture();
    const baseBumpTex = this.createWaterBumpTexture();
    const baseFoamTex = this.createWaterFoamTexture();
    const baseReflectTex = this.createWaterReflectionTexture();

    for (let i = 0; i < pools.length; i++) {
      const pool = pools[i];
      const surfaceY = pool.y + pool.h * 0.5;
      const poolDepth = 3.25;
      const isShallow = pool.h < 0.35;

      // Clone textures so each pool can independently tile & animate smoothly
      const surfaceMap = baseRippleTex.clone();
      surfaceMap.needsUpdate = true;
      surfaceMap.wrapS = THREE.RepeatWrapping;
      surfaceMap.wrapT = THREE.RepeatWrapping;
      surfaceMap.repeat.set(Math.max(1.5, pool.w / 4.2), 1.4);

      const bumpMap = baseBumpTex.clone();
      bumpMap.needsUpdate = true;
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.repeat.set(Math.max(1.5, pool.w / 3.5), 1.6);

      const foamMap = baseFoamTex.clone();
      foamMap.needsUpdate = true;
      foamMap.wrapS = THREE.RepeatWrapping;
      foamMap.wrapT = THREE.ClampToEdgeWrapping;
      foamMap.repeat.set(Math.max(2, pool.w / 3.2), 1);

      this.texturesToDispose.push(surfaceMap, bumpMap, foamMap);

      // 1. Deep translucent tinted water body
      const bodyGeo = new THREE.BoxGeometry(pool.w, pool.h, poolDepth);
      const bodyMat = new THREE.MeshStandardNodeMaterial({
        color: pool.harmful ? 0x1c0830 : 0x062d3d,
        emissive: pool.harmful ? 0x3b0c68 : pool.tint,
        emissiveIntensity: pool.harmful ? 0.35 : 0.18,
        roughness: 0.25,
        metalness: 0.1,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      this.geometriesToDispose.push(bodyGeo);
      this.materialsToDispose.push(bodyMat);

      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.position.set(pool.x, pool.y, -0.3);
      bodyMesh.renderOrder = 4;
      this.root.add(bodyMesh);

      // 2. Mirrored soft bioluminescent glow beneath the surface
      const reflGeo = new THREE.PlaneGeometry(pool.w * 0.96, Math.max(0.28, pool.h * 0.88));
      const reflMat = new THREE.MeshBasicNodeMaterial({
        map: baseReflectTex,
        color: pool.harmful ? 0xba4cff : pool.tint,
        transparent: true,
        opacity: pool.harmful ? 0.44 : 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.geometriesToDispose.push(reflGeo);
      this.materialsToDispose.push(reflMat);

      const reflMesh = new THREE.Mesh(reflGeo, reflMat);
      if (isShallow) {
        // Horizontal mirrored sky sheen right under shallow sanctuary/cavern basins
        reflMesh.rotation.x = -Math.PI * 0.5;
        reflMesh.position.set(pool.x, surfaceY - 0.02, -0.1);
      } else {
        reflMesh.position.set(pool.x, pool.y + pool.h * 0.04, 0.55);
      }
      reflMesh.renderOrder = 5;
      this.root.add(reflMesh);

      // 3. Shimmering reflective water surface (MeshPhysicalNodeMaterial with clearcoat & low roughness)
      const surfGeo = new THREE.PlaneGeometry(pool.w, poolDepth + 0.15);
      const surfMat = new THREE.MeshPhysicalNodeMaterial({
        color: pool.harmful ? 0x2b0d4c : 0x0f5d78,
        emissive: pool.harmful ? 0x7b24dc : pool.tint,
        emissiveMap: surfaceMap,
        emissiveIntensity: pool.harmful ? 0.85 : 0.62,
        map: surfaceMap,
        bumpMap,
        bumpScale: 0.14,
        roughness: 0.07,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      });
      this.geometriesToDispose.push(surfGeo);
      this.materialsToDispose.push(surfMat);

      const surfMesh = new THREE.Mesh(surfGeo, surfMat);
      surfMesh.rotation.x = -Math.PI * 0.5;
      surfMesh.position.set(pool.x, surfaceY, -0.15);
      surfMesh.renderOrder = 6;
      this.root.add(surfMesh);

      // 4. Luminous waterline meniscus / foam rim along the front 2.5D edge
      const foamHeight = isShallow ? 0.12 : 0.24;
      const foamGeo = new THREE.PlaneGeometry(pool.w, foamHeight);
      const foamMat = new THREE.MeshBasicNodeMaterial({
        map: foamMap,
        color: pool.harmful ? 0xe078ff : 0xb4ffff,
        transparent: true,
        opacity: pool.harmful ? 0.92 : 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.geometriesToDispose.push(foamGeo);
      this.materialsToDispose.push(foamMat);

      const foamMesh = new THREE.Mesh(foamGeo, foamMat);
      foamMesh.position.set(pool.x, surfaceY + 0.015, 1.54);
      foamMesh.renderOrder = 7;
      this.root.add(foamMesh);

      this.waterVisuals.push({
        worldX: pool.x,
        surfaceMap,
        bumpMap,
        foamMap,
        reflectionMat: reflMat,
        reflectionMesh: reflMesh,
        foamMat,
        harmful: pool.harmful,
        phase: i * 1.37,
        speedScale: pool.harmful ? 1.45 : 0.9,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // AMBIENT BIOLUMINESCENT SPORES & FIREFLIES (340 orbs)
  // ---------------------------------------------------------------------------
  private buildAmbientSpores(orbTex: THREE.Texture): THREE.InstancedMesh {
    const rng = mulberry32(13379);
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicNodeMaterial({
      map: orbTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.geometriesToDispose.push(geo);
    this.materialsToDispose.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, AMBIENT_SPORE_COUNT);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.renderOrder = 14;

    // Signature Ori bioluminescent palette: cyan, emerald, warm gold, lilac
    const palette = [
      new THREE.Color(0x5ef2ff),
      new THREE.Color(0x4effb8),
      new THREE.Color(0xffd26a),
      new THREE.Color(0xc69cff),
    ];

    for (let i = 0; i < AMBIENT_SPORE_COUNT; i++) {
      const col = palette[Math.floor(rng() * palette.length)];
      const spore: AmbientSpore = {
        // Seed relative to initial camera window; wrapped smoothly around cameraX ± 28u every frame
        x: (rng() * 2 - 1) * SPORE_WINDOW_HALF_W,
        y: SPORE_WINDOW_MIN_DY + rng() * (SPORE_WINDOW_MAX_DY - SPORE_WINDOW_MIN_DY),
        z: -9.5 + rng() * 12.2, // Spans from background through gameplay plane to near foreground
        baseSize: 0.14 + rng() * 0.34,
        riseSpeed: 0.14 + rng() * 0.42,
        swayAmp: 0.25 + rng() * 0.9,
        swayFreq: 0.45 + rng() * 0.95,
        pulseFreq: 1.1 + rng() * 2.2,
        phase: rng() * Math.PI * 2,
        r: col.r,
        g: col.g,
        b: col.b,
      };
      this.ambientSpores.push(spore);

      this.dummyPos.set(spore.x, spore.y, spore.z);
      this.dummyScale.set(spore.baseSize, spore.baseSize, 1);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      mesh.setMatrixAt(i, this.dummyMatrix);
      mesh.setColorAt(i, col);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.needsUpdate = true;
    }

    this.root.add(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // DYNAMIC VFX POOL (Burst, Trail, Swap Beam Particles & Ribbons)
  // ---------------------------------------------------------------------------
  private buildDynamicParticlePool(sparkTex: THREE.Texture): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicNodeMaterial({
      map: sparkTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.geometriesToDispose.push(geo);
    this.materialsToDispose.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, MAX_DYNAMIC_PARTICLES);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.renderOrder = 22;

    const zeroColor = new THREE.Color(0, 0, 0);
    this.dummyPos.set(0, -9999, 0);
    this.dummyScale.set(0.0001, 0.0001, 0.0001);
    this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);

    for (let i = 0; i < MAX_DYNAMIC_PARTICLES; i++) {
      this.dynamicParticles.push({
        active: false,
        x: 0,
        y: -9999,
        z: 0.6,
        vx: 0,
        vy: 0,
        gravity: 0,
        drag: 2.5,
        age: 0,
        life: 0.5,
        startSize: 0.3,
        endSize: 0.02,
        r: 1,
        g: 1,
        b: 1,
        isArc: false,
        p0x: 0,
        p0y: 0,
        p1x: 0,
        p1y: 0,
        p2x: 0,
        p2y: 0,
        arcOffsetX: 0,
        arcOffsetY: 0,
      });
      mesh.setMatrixAt(i, this.dummyMatrix);
      mesh.setColorAt(i, zeroColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.needsUpdate = true;
    }

    this.root.add(mesh);
    return mesh;
  }

  private buildSwapRibbonPool(): void {
    const ribbonTex = this.createSwapRibbonTexture();

    for (let i = 0; i < MAX_SWAP_RIBBONS; i++) {
      const vertCount = (RIBBON_SEGMENTS + 1) * 2;
      const positions = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);
      const indices: number[] = [];

      for (let s = 0; s <= RIBBON_SEGMENTS; s++) {
        const u = s / RIBBON_SEGMENTS;
        uvs[s * 4 + 0] = u;
        uvs[s * 4 + 1] = 0;
        uvs[s * 4 + 2] = u;
        uvs[s * 4 + 3] = 1;

        if (s < RIBBON_SEGMENTS) {
          const base = s * 2;
          indices.push(base, base + 1, base + 2);
          indices.push(base + 1, base + 3, base + 2);
        }
      }

      const geometry = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(positions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('position', posAttr);
      geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geometry.setIndex(indices);

      const material = new THREE.MeshBasicNodeMaterial({
        map: ribbonTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });

      this.geometriesToDispose.push(geometry);
      this.materialsToDispose.push(material);

      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 21;
      this.root.add(mesh);

      this.swapRibbons.push({
        active: false,
        mesh,
        geometry,
        material,
        positions,
        age: 0,
        life: 0.48,
        p0x: 0,
        p0y: 0,
        p1x: 0,
        p1y: 0,
        p2x: 0,
        p2y: 0,
        baseColor: new THREE.Color(0xffffff),
      });
    }
  }

  private buildAcousticRingPool(): void {
    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 36);
    this.geometriesToDispose.push(ringGeo);

    for (let i = 0; i < MAX_ACOUSTIC_RINGS; i++) {
      const mat = new THREE.MeshBasicNodeMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      this.materialsToDispose.push(mat);

      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 23;
      this.root.add(mesh);

      this.acousticRings.push({
        active: false,
        mesh,
        material: mat,
        age: 0,
        life: 0.65,
        delay: 0,
        maxRadius: 6,
      });
    }
  }

  private buildMirelaSpirit(orbTex: THREE.Texture): {
    bodyMesh: THREE.Mesh;
    bodyMat: THREE.MeshBasicNodeMaterial;
    haloMesh: THREE.Mesh;
    haloMat: THREE.MeshBasicNodeMaterial;
  } {
    this.mirelaGroup.name = 'MirelaSpiritSilhouette';
    this.mirelaGroup.visible = false;

    const mirelaTex = this.createMirelaSilhouetteTexture();
    const bodyGeo = new THREE.PlaneGeometry(1.9, 1.9);
    const bodyMat = new THREE.MeshBasicNodeMaterial({
      map: mirelaTex,
      color: 0xdceeff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });

    const haloGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const haloMat = new THREE.MeshBasicNodeMaterial({
      map: orbTex,
      color: 0xbadcff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });

    this.geometriesToDispose.push(bodyGeo, haloGeo);
    this.materialsToDispose.push(bodyMat, haloMat);

    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.z = -0.05;
    haloMesh.renderOrder = 18;

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.z = 0.05;
    bodyMesh.renderOrder = 19;

    this.mirelaGroup.add(haloMesh, bodyMesh);
    this.root.add(this.mirelaGroup);

    return { bodyMesh, bodyMat, haloMesh, haloMat };
  }

  private createMirelaSilhouetteTexture(): THREE.Texture {
    const S = 256;
    const canvas = makeCanvas(S, S);
    if (!canvas) return fallbackTexture(220, 238, 255, 220);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, S, S);

      // Soft pearlescent spirit backlight
      const aura = ctx.createRadialGradient(128, 128, 16, 128, 128, 112);
      aura.addColorStop(0.0, 'rgba(235, 246, 255, 0.55)');
      aura.addColorStop(0.5, 'rgba(175, 214, 255, 0.22)');
      aura.addColorStop(1.0, 'rgba(130, 180, 255, 0.0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(128, 128, 112, 0, Math.PI * 2);
      ctx.fill();

      // Gentle seated Scottish Fold mother silhouette (rounded head, folded-down ears, curled tail)
      const bodyGrad = ctx.createLinearGradient(0, 52, 0, 226);
      bodyGrad.addColorStop(0.0, 'rgba(255, 252, 245, 0.94)');
      bodyGrad.addColorStop(0.55, 'rgba(205, 232, 255, 0.78)');
      bodyGrad.addColorStop(1.0, 'rgba(160, 200, 255, 0.18)');
      ctx.fillStyle = bodyGrad;

      // Seated torso
      ctx.beginPath();
      ctx.ellipse(128, 168, 44, 52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Curled graceful tail wrapping base
      ctx.strokeStyle = 'rgba(225, 242, 255, 0.85)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(162, 198);
      ctx.quadraticCurveTo(204, 188, 194, 148);
      ctx.quadraticCurveTo(188, 128, 174, 136);
      ctx.stroke();

      // Iconic round Scottish Fold head
      ctx.beginPath();
      ctx.arc(128, 96, 36, 0, Math.PI * 2);
      ctx.fill();

      // Signature wide folded-forward Scottish Fold ear caps
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(128 + side * 30, 74, 16, 10, side * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gentle closed smiling maternal eyes (two delicate warm crescents)
      ctx.strokeStyle = 'rgba(105, 145, 195, 0.65)';
      ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(128 + side * 13, 98, 7, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }

      // Starlight spirit heart glow on chest
      const heart = ctx.createRadialGradient(128, 146, 2, 128, 146, 28);
      heart.addColorStop(0.0, 'rgba(255, 245, 210, 0.95)');
      heart.addColorStop(0.5, 'rgba(255, 215, 155, 0.4)');
      heart.addColorStop(1.0, 'rgba(255, 215, 155, 0.0)');
      ctx.fillStyle = heart;
      ctx.beginPath();
      ctx.arc(128, 146, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private allocParticle(): DynamicParticle {
    const p = this.dynamicParticles[this.dynamicCursor];
    this.dynamicCursor = (this.dynamicCursor + 1) % MAX_DYNAMIC_PARTICLES;
    return p;
  }

  public spawnBurst(
    x: number,
    y: number,
    color: number,
    count = 16,
    speed = 5.5
  ): void {
    this.scratchColor.setHex(color);
    const n = clamp(Math.round(count), 1, 64);

    for (let i = 0; i < n; i++) {
      const p = this.allocParticle();
      const angle = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.42 + Math.random() * 0.78);

      p.active = true;
      p.isArc = false;
      p.x = x + (Math.random() - 0.5) * 0.16;
      p.y = y + (Math.random() - 0.5) * 0.16;
      p.z = 0.55 + (Math.random() - 0.5) * 0.45;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd + speed * 0.16;
      p.gravity = -4.2;
      p.drag = 2.8;
      p.age = 0;
      p.life = 0.34 + Math.random() * 0.38;
      p.startSize = 0.24 + Math.random() * 0.28;
      p.endSize = 0.02;
      // HDR luminance lift so bursts blossom with Bloom
      p.r = Math.min(2.2, this.scratchColor.r * 1.45 + 0.15);
      p.g = Math.min(2.2, this.scratchColor.g * 1.45 + 0.15);
      p.b = Math.min(2.2, this.scratchColor.b * 1.45 + 0.15);
    }
  }

  public spawnTrail(x: number, y: number, color: number): void {
    this.scratchColor.setHex(color);
    const p = this.allocParticle();

    p.active = true;
    p.isArc = false;
    p.x = x + (Math.random() - 0.5) * 0.24;
    p.y = y + (Math.random() - 0.5) * 0.22;
    p.z = 0.42 + (Math.random() - 0.5) * 0.2;
    p.vx = (Math.random() - 0.5) * 0.6;
    p.vy = 0.45 + Math.random() * 0.65;
    p.gravity = 0.4;
    p.drag = 2.1;
    p.age = 0;
    p.life = 0.26 + Math.random() * 0.24;
    p.startSize = 0.22 + Math.random() * 0.16;
    p.endSize = 0.01;
    p.r = this.scratchColor.r * 1.3;
    p.g = this.scratchColor.g * 1.3;
    p.b = this.scratchColor.b * 1.3;
  }

  public spawnSwapBeam(from: Vec2, to: Vec2, color: number): void {
    this.scratchColor.setHex(color);

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const arcLift = clamp(1.1 + dist * 0.24, 1.2, 5.2);

    const p0x = from.x;
    const p0y = from.y + 0.08;
    const p2x = to.x;
    const p2y = to.y + 0.08;
    const p1x = (p0x + p2x) * 0.5;
    const p1y = (p0y + p2y) * 0.5 + arcLift;

    // 1. Activate luminous Bezier energy ribbon connecting Ember & Lumi
    const ribbon = this.swapRibbons[this.ribbonCursor];
    this.ribbonCursor = (this.ribbonCursor + 1) % MAX_SWAP_RIBBONS;
    ribbon.active = true;
    ribbon.age = 0;
    ribbon.life = 0.46;
    ribbon.p0x = p0x;
    ribbon.p0y = p0y;
    ribbon.p1x = p1x;
    ribbon.p1y = p1y;
    ribbon.p2x = p2x;
    ribbon.p2y = p2y;
    ribbon.baseColor.copy(this.scratchColor).multiplyScalar(1.65);
    ribbon.material.color.copy(ribbon.baseColor);
    ribbon.material.opacity = 1;
    ribbon.mesh.visible = true;
    this.updateRibbonGeometry(ribbon, 0.34);

    // 2. Spawn luminous arc of traveling sparkling motes along the curve
    const sparkCount = 22;
    for (let i = 0; i < sparkCount; i++) {
      const p = this.allocParticle();
      const t = i / (sparkCount - 1);
      const inv = 1 - t;
      const bx = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
      const by = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;

      p.active = true;
      p.isArc = true;
      p.p0x = p0x;
      p.p0y = p0y;
      p.p1x = p1x;
      p.p1y = p1y;
      p.p2x = p2x;
      p.p2y = p2y;
      p.x = bx;
      p.y = by;
      p.z = 0.72 + (Math.random() - 0.5) * 0.25;
      p.vx = t; // Store starting parameter along arc in vx
      p.vy = 0.65 + Math.random() * 0.75; // Travel speed along arc in vy
      p.arcOffsetX = (Math.random() - 0.5) * 0.45;
      p.arcOffsetY = (Math.random() - 0.5) * 0.45;
      p.gravity = 0;
      p.drag = 0;
      p.age = 0;
      p.life = 0.36 + Math.random() * 0.24;
      p.startSize = 0.26 + Math.sin(t * Math.PI) * 0.22;
      p.endSize = 0.02;
      p.r = Math.min(2.3, this.scratchColor.r * 1.65 + 0.2);
      p.g = Math.min(2.3, this.scratchColor.g * 1.65 + 0.2);
      p.b = Math.min(2.3, this.scratchColor.b * 1.65 + 0.2);
    }

    // Small arrival bloom spark burst on the newly active kitten
    this.spawnBurst(to.x, to.y + 0.08, color, 10, 3.8);
  }

  /**
   * Expanding concentric luminous acoustic rings (Meow, Growl, Acoustic Bell, Explosion shockwave).
   */
  public spawnAcousticRing(x: number, y: number, color: number, radius = 8.5): void {
    const ringCount = radius >= 5 ? 2 : 1;
    for (let k = 0; k < ringCount; k++) {
      const ring = this.acousticRings[this.ringCursor];
      this.ringCursor = (this.ringCursor + 1) % MAX_ACOUSTIC_RINGS;

      ring.active = true;
      ring.age = 0;
      ring.delay = k * 0.1;
      ring.life = 0.52 + Math.min(0.35, radius * 0.032);
      ring.maxRadius = Math.max(1.8, radius * (k === 0 ? 1.0 : 0.78));
      ring.mesh.position.set(x, y, 0.58 + k * 0.04);
      ring.mesh.scale.setScalar(0.18);
      ring.mesh.visible = k === 0;
      ring.material.color.setHex(color);
      ring.material.opacity = k === 0 ? 0.9 : 0;
    }

    // Subtle acoustic sparkle halo
    this.spawnBurst(x, y, color, 8, Math.min(4.5, radius * 0.45));
  }

  /**
   * Dramatic Volatile Bomb explosion blast with shockwave ring & fiery sparks.
   */
  public spawnExplosionBurst(x: number, y: number, color = 0xff7b38): void {
    this.spawnAcousticRing(x, y, color, 4.2);
    this.spawnBurst(x, y, color, 28, 8.2);
    this.spawnBurst(x, y, 0xffe49c, 16, 5.2);
  }

  /**
   * Soft rising warm healing particles for Licking/Reviving and affectionate Idle Grooming.
   */
  public spawnHealMotes(x: number, y: number, color = 0xffdfa8, count = 10): void {
    this.scratchColor.setHex(color);
    const n = clamp(Math.round(count), 1, 32);
    for (let i = 0; i < n; i++) {
      const p = this.allocParticle();
      p.active = true;
      p.isArc = false;
      p.x = x + (Math.random() - 0.5) * 0.85;
      p.y = y + (Math.random() - 0.5) * 0.35;
      p.z = 0.65 + (Math.random() - 0.5) * 0.3;
      p.vx = (Math.random() - 0.5) * 0.7;
      p.vy = 1.15 + Math.random() * 1.4;
      p.gravity = 0.35;
      p.drag = 1.2;
      p.age = 0;
      p.life = 0.65 + Math.random() * 0.55;
      p.startSize = 0.16 + Math.random() * 0.18;
      p.endSize = 0.02;
      p.r = Math.min(2.1, this.scratchColor.r * 1.45 + 0.15);
      p.g = Math.min(2.1, this.scratchColor.g * 1.45 + 0.15);
      p.b = Math.min(2.1, this.scratchColor.b * 1.45 + 0.15);
    }
  }

  /**
   * Directional claw swipe / metallic shield clang sparks.
   */
  public spawnClawSparks(x: number, y: number, color: number, facing: 1 | -1 = 1): void {
    this.scratchColor.setHex(color);
    for (let i = 0; i < 14; i++) {
      const p = this.allocParticle();
      const spread = (Math.random() - 0.5) * 1.35;
      const spd = 3.8 + Math.random() * 4.8;
      p.active = true;
      p.isArc = false;
      p.x = x + facing * 0.25 + (Math.random() - 0.5) * 0.2;
      p.y = y + (Math.random() - 0.5) * 0.35;
      p.z = 0.68 + (Math.random() - 0.5) * 0.25;
      p.vx = Math.cos(spread) * spd * facing;
      p.vy = Math.sin(spread) * spd + 1.2;
      p.gravity = -5.5;
      p.drag = 3.2;
      p.age = 0;
      p.life = 0.22 + Math.random() * 0.24;
      p.startSize = 0.2 + Math.random() * 0.16;
      p.endSize = 0.015;
      p.r = Math.min(2.4, this.scratchColor.r * 1.65 + 0.25);
      p.g = Math.min(2.4, this.scratchColor.g * 1.65 + 0.25);
      p.b = Math.min(2.4, this.scratchColor.b * 1.65 + 0.25);
    }
  }

  /**
   * Emits soft silver-pearl spirit motes for Mirela's appearances (Scene #4 reflection & Scene #8 embrace).
   */
  public spawnMirelaMotes(x: number, y: number, count = 24): void {
    const n = clamp(Math.round(count), 1, 48);
    for (let i = 0; i < n; i++) {
      const p = this.allocParticle();
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.35;
      const rad = 0.25 + Math.random() * 0.95;
      p.active = true;
      p.isArc = false;
      p.x = x + Math.cos(ang) * rad;
      p.y = y + Math.sin(ang) * rad * 0.85;
      p.z = 0.5 + (Math.random() - 0.5) * 0.4;
      p.vx = Math.cos(ang) * (0.35 + Math.random() * 0.55);
      p.vy = 0.85 + Math.random() * 1.35;
      p.gravity = 0.15;
      p.drag = 0.9;
      p.age = 0;
      p.life = 0.9 + Math.random() * 0.85;
      p.startSize = 0.18 + Math.random() * 0.22;
      p.endSize = 0.02;
      const warm = i % 3 === 0;
      p.r = warm ? 1.85 : 1.45;
      p.g = warm ? 1.65 : 1.65;
      p.b = warm ? 1.35 : 2.0;
    }
  }

  /**
   * Updates Mirela's spiritual silhouette during Scene #4 (water reflection) & Scene #8 (Sanctuary embrace).
   */
  public updateMirela(
    mode: MirelaMode,
    anchor: Vec2 | null,
    dt: number,
    time: number,
  ): void {
    const safeDt = clamp(dt, 0.0001, 0.1);
    const active = mode !== 'none' && anchor !== null;
    const targetOpacity = active ? (mode === 'reflection' ? 0.68 : 0.9) : 0;

    this.mirelaOpacity += (targetOpacity - this.mirelaOpacity) * (1 - Math.exp(-safeDt * 3.8));
    if (this.mirelaOpacity < 0.015) {
      this.mirelaGroup.visible = false;
      return;
    }

    this.mirelaGroup.visible = true;
    if (anchor) {
      if (mode === 'reflection') {
        // Inverted rippling spirit reflection on the mirror cavern water surface
        const wobbleX = Math.sin(time * 3.2) * 0.06;
        this.mirelaGroup.position.set(anchor.x + wobbleX, anchor.y - 0.52, 0.35);
        this.mirelaBodyMesh.scale.set(1.0 + Math.sin(time * 4.5) * 0.04, -0.92, 1);
        this.mirelaBodyMat.color.setHex(0xcbe8ff);
        this.mirelaHaloMat.color.setHex(0x88d8ff);
      } else {
        // Gentle luminous descent embracing Beatriz & Serena in the Ancestral Sanctuary
        const hoverY = Math.sin(time * 1.9) * 0.14;
        this.mirelaGroup.position.set(anchor.x, anchor.y + 1.5 + hoverY, 0.45);
        this.mirelaBodyMesh.scale.set(1.18, 1.18, 1);
        this.mirelaBodyMat.color.setHex(0xfff2d8);
        this.mirelaHaloMat.color.setHex(0xd8c6ff);
      }

      this.mirelaMoteTimer -= safeDt;
      if (this.mirelaMoteTimer <= 0) {
        this.mirelaMoteTimer = mode === 'embrace' ? 0.22 : 0.38;
        this.spawnMirelaMotes(
          this.mirelaGroup.position.x,
          this.mirelaGroup.position.y,
          mode === 'embrace' ? 5 : 3,
        );
      }
    }

    const shimmer = 0.88 + 0.12 * Math.sin(time * 3.8);
    this.mirelaBodyMat.opacity = this.mirelaOpacity * shimmer;
    this.mirelaHaloMat.opacity = this.mirelaOpacity * 0.55 * shimmer;
    this.mirelaHaloMesh.scale.setScalar(1.0 + Math.sin(time * 2.1) * 0.08);
  }

  private updateRibbonGeometry(ribbon: SwapRibbon, halfWidth: number): void {
    const pos = ribbon.positions;
    const { p0x, p0y, p1x, p1y, p2x, p2y } = ribbon;

    for (let s = 0; s <= RIBBON_SEGMENTS; s++) {
      const t = s / RIBBON_SEGMENTS;
      const inv = 1 - t;

      const cx = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
      const cy = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;

      // Tangent derivative of quadratic Bezier
      let tx = 2 * inv * (p1x - p0x) + 2 * t * (p2x - p1x);
      let ty = 2 * inv * (p1y - p0y) + 2 * t * (p2y - p1y);
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;

      // Perpendicular normal in XY plane, tapered cleanly to tips
      const taper = Math.sin(t * Math.PI);
      const w = halfWidth * (0.18 + 0.82 * taper);
      const nx = -ty * w;
      const ny = tx * w;

      const i0 = s * 6;
      pos[i0 + 0] = cx + nx;
      pos[i0 + 1] = cy + ny;
      pos[i0 + 2] = 0.65;

      pos[i0 + 3] = cx - nx;
      pos[i0 + 4] = cy - ny;
      pos[i0 + 5] = 0.65;
    }

    const attr = ribbon.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // FRAME UPDATE
  // ---------------------------------------------------------------------------
  public update(dt: number, time: number, cameraX: number, cameraY: number): void {
    const safeDt = clamp(dt, 0.0001, 0.1);

    // 1. Drift background valley mist
    for (let i = 0; i < this.mistTextures.length; i++) {
      this.mistTextures[i].offset.x = (time * 0.012 * (i % 2 === 0 ? 1 : -0.8)) % 1;
    }

    // 2. Gently sway hanging bioluminescent vines & foreground moss
    for (let i = 0; i < this.hangingVines.length; i++) {
      const v = this.hangingVines[i];
      if (Math.abs(v.worldX - cameraX) > 46) continue;
      v.group.rotation.z = Math.sin(time * v.speed + v.phase) * v.amp;
    }

    // 3. Breathe and drift volumetric moonlight god rays
    for (let i = 0; i < this.godRays.length; i++) {
      const ray = this.godRays[i];
      if (Math.abs(ray.baseX - cameraX) > 48) continue;
      ray.mesh.position.x =
        ray.baseX + Math.sin(time * ray.driftSpeed + ray.phase) * ray.driftAmp;
      const breathe = 0.72 + 0.28 * Math.sin(time * ray.pulseSpeed + ray.phase);
      ray.material.opacity = ray.baseOpacity * breathe;
    }

    // 4. Animate reflective water ripples, caustics, foam & under-surface glow
    for (let i = 0; i < this.waterVisuals.length; i++) {
      const w = this.waterVisuals[i];
      if (Math.abs(w.worldX - cameraX) > 48) continue;
      const spd = w.speedScale;
      w.surfaceMap.offset.x = (time * 0.055 * spd + w.phase) % 1;
      w.surfaceMap.offset.y = Math.sin(time * 0.45 * spd + w.phase) * 0.08;
      w.bumpMap.offset.x = (-time * 0.04 * spd + w.phase) % 1;
      w.bumpMap.offset.y = (time * 0.025 * spd) % 1;
      w.foamMap.offset.x = (time * 0.09 * spd + w.phase) % 1;

      const shimmer = 0.82 + 0.18 * Math.sin(time * 2.1 * spd + w.phase);
      w.reflectionMat.opacity = (w.harmful ? 0.42 : 0.36) * shimmer;
      w.foamMat.opacity = (w.harmful ? 0.92 : 0.84) * (0.86 + 0.14 * Math.cos(time * 2.6 + w.phase));
      w.reflectionMesh.scale.y = 0.96 + 0.05 * Math.sin(time * 1.4 + w.phase);
    }

    // 5. Update 320 ambient bioluminescent spores wrapped smoothly inside cameraX ± 28u window
    const winW = SPORE_WINDOW_HALF_W * 2;
    const winH = SPORE_WINDOW_MAX_DY - SPORE_WINDOW_MIN_DY;
    const minWX = cameraX - SPORE_WINDOW_HALF_W;
    const minWY = cameraY + SPORE_WINDOW_MIN_DY;

    for (let i = 0; i < AMBIENT_SPORE_COUNT; i++) {
      const s = this.ambientSpores[i];
      s.y += s.riseSpeed * safeDt;

      // Wrap X and Y cleanly around camera so spore density stays lush across all 412 units!
      let relX = (s.x - minWX) % winW;
      if (relX < 0) relX += winW;
      const wrappedX = minWX + relX;

      let relY = (s.y - minWY) % winH;
      if (relY < 0) relY += winH;
      const wrappedY = minWY + relY;

      const drawX = wrappedX + Math.sin(time * s.swayFreq + s.phase) * s.swayAmp;
      const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * s.pulseFreq + s.phase));
      const size = s.baseSize * (0.72 + 0.38 * twinkle);

      this.dummyPos.set(drawX, wrappedY, s.z);
      this.dummyScale.set(size, size, 1);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.ambientMesh.setMatrixAt(i, this.dummyMatrix);

      const lum = 0.55 + twinkle * 0.95;
      this.scratchColor.setRGB(s.r * lum, s.g * lum, s.b * lum);
      this.ambientMesh.setColorAt(i, this.scratchColor);
    }
    this.ambientMesh.instanceMatrix.needsUpdate = true;
    if (this.ambientMesh.instanceColor) {
      this.ambientMesh.instanceColor.needsUpdate = true;
    }

    // 6. Update dynamic VFX particles
    let anyParticleUpdated = false;
    for (let i = 0; i < MAX_DYNAMIC_PARTICLES; i++) {
      const p = this.dynamicParticles[i];
      if (!p.active) continue;
      anyParticleUpdated = true;

      p.age += safeDt;
      if (p.age >= p.life) {
        p.active = false;
        this.dummyPos.set(0, -9999, 0);
        this.dummyScale.set(0.0001, 0.0001, 0.0001);
        this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        this.dynamicMesh.setMatrixAt(i, this.dummyMatrix);
        this.scratchColor.setRGB(0, 0, 0);
        this.dynamicMesh.setColorAt(i, this.scratchColor);
        continue;
      }

      const u = p.age / p.life;
      if (p.isArc) {
        const t = clamp(p.vx + u * p.vy * 0.45, 0, 1);
        const inv = 1 - t;
        const bx = inv * inv * p.p0x + 2 * inv * t * p.p1x + t * t * p.p2x;
        const by = inv * inv * p.p0y + 2 * inv * t * p.p1y + t * t * p.p2y;
        p.x = bx + p.arcOffsetX * u * 1.4;
        p.y = by + p.arcOffsetY * u * 1.4 + u * 0.25;
      } else {
        const damp = Math.exp(-p.drag * safeDt);
        p.vx *= damp;
        p.vy = p.vy * damp + p.gravity * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
      }

      const fade = (1 - u) * (1 - u);
      const size = THREE.MathUtils.lerp(p.startSize, p.endSize, u);
      this.dummyPos.set(p.x, p.y, p.z);
      this.dummyScale.set(size, size, 1);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.dynamicMesh.setMatrixAt(i, this.dummyMatrix);

      this.scratchColor.setRGB(p.r * fade, p.g * fade, p.b * fade);
      this.dynamicMesh.setColorAt(i, this.scratchColor);
    }

    if (anyParticleUpdated) {
      this.dynamicMesh.instanceMatrix.needsUpdate = true;
      if (this.dynamicMesh.instanceColor) {
        this.dynamicMesh.instanceColor.needsUpdate = true;
      }
    }

    // 7. Update luminous swap beam ribbons
    for (let i = 0; i < MAX_SWAP_RIBBONS; i++) {
      const ribbon = this.swapRibbons[i];
      if (!ribbon.active) continue;

      ribbon.age += safeDt;
      if (ribbon.age >= ribbon.life) {
        ribbon.active = false;
        ribbon.mesh.visible = false;
        ribbon.material.opacity = 0;
        continue;
      }

      const u = ribbon.age / ribbon.life;
      const env = Math.sin(Math.min(1, u * 3.5) * Math.PI * 0.5) * (1 - u) * (1 - u);
      ribbon.material.opacity = clamp(env * 1.1, 0, 1);
      this.updateRibbonGeometry(ribbon, 0.34 * (1 - u * 0.65));
    }

    // 8. Update pooled expanding acoustic rings (Meow, Growl, Bell, Explosions)
    for (let i = 0; i < MAX_ACOUSTIC_RINGS; i++) {
      const ring = this.acousticRings[i];
      if (!ring.active) continue;

      if (ring.delay > 0) {
        ring.delay -= safeDt;
        continue;
      }

      ring.mesh.visible = true;
      ring.age += safeDt;
      if (ring.age >= ring.life) {
        ring.active = false;
        ring.mesh.visible = false;
        ring.material.opacity = 0;
        continue;
      }

      const u = ring.age / ring.life;
      const eased = 1 - (1 - u) * (1 - u);
      const r = 0.25 + eased * ring.maxRadius;
      ring.mesh.scale.setScalar(r);
      ring.material.opacity = clamp((1 - u) * (1 - u) * 0.85, 0, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // PROCEDURAL PAINTERLY CANVAS TEXTURES (100% WebGPU-safe, Zero GLSL)
  // ---------------------------------------------------------------------------
  private createFarGlowOverlayTexture(): THREE.Texture {
    const canvas = makeCanvas(512, 512);
    if (!canvas) return fallbackTexture(30, 60, 120, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0.0, 'rgba(38, 72, 145, 0.45)');
      grad.addColorStop(0.42, 'rgba(42, 130, 178, 0.32)');
      grad.addColorStop(0.75, 'rgba(18, 56, 92, 0.16)');
      grad.addColorStop(1.0, 'rgba(6, 18, 34, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      const moonHalo = ctx.createRadialGradient(256, 190, 18, 256, 190, 220);
      moonHalo.addColorStop(0.0, 'rgba(130, 228, 255, 0.5)');
      moonHalo.addColorStop(0.5, 'rgba(70, 150, 220, 0.2)');
      moonHalo.addColorStop(1.0, 'rgba(10, 30, 60, 0.0)');
      ctx.fillStyle = moonHalo;
      ctx.fillRect(0, 0, 512, 512);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createMysticalRidgesTexture(): THREE.Texture {
    const W = 1024;
    const H = 512;
    const canvas = makeCanvas(W, H);
    if (!canvas) return fallbackTexture(12, 30, 50, 200);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, W, H);

      // Far misty ridge silhouette
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) {
        const t = (x / W) * Math.PI * 2;
        const y =
          H * 0.52 -
          Math.sin(t * 2 + 0.4) * 42 -
          Math.cos(t * 5) * 18 -
          Math.sin(t * 9) * 7;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      const farRidgeGrad = ctx.createLinearGradient(0, H * 0.35, 0, H);
      farRidgeGrad.addColorStop(0, 'rgba(18, 48, 76, 0.88)');
      farRidgeGrad.addColorStop(0.6, 'rgba(10, 30, 52, 0.94)');
      farRidgeGrad.addColorStop(1, 'rgba(6, 18, 32, 0.98)');
      ctx.fillStyle = farRidgeGrad;
      ctx.fill();

      // Distant Glowing Spirit Tree silhouettes on the ridge crests
      const treeSpecs = [
        { cx: 230, baseY: 255, scale: 1.05, glow: 'rgba(110, 232, 255, 0.45)' },
        { cx: 640, baseY: 238, scale: 1.25, glow: 'rgba(130, 245, 255, 0.52)' },
        { cx: 890, baseY: 268, scale: 0.85, glow: 'rgba(135, 195, 255, 0.38)' },
      ];

      for (const tree of treeSpecs) {
        // Bioluminescent Spirit Tree halo
        const halo = ctx.createRadialGradient(
          tree.cx,
          tree.baseY - 90 * tree.scale,
          8,
          tree.cx,
          tree.baseY - 90 * tree.scale,
          125 * tree.scale
        );
        halo.addColorStop(0, tree.glow);
        halo.addColorStop(0.55, 'rgba(68, 178, 224, 0.16)');
        halo.addColorStop(1, 'rgba(20, 60, 100, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(tree.cx, tree.baseY - 90 * tree.scale, 125 * tree.scale, 0, Math.PI * 2);
        ctx.fill();

        // Trunk silhouette
        ctx.fillStyle = '#0d2640';
        ctx.beginPath();
        ctx.moveTo(tree.cx - 18 * tree.scale, tree.baseY + 25);
        ctx.quadraticCurveTo(tree.cx - 8 * tree.scale, tree.baseY - 35 * tree.scale, tree.cx - 5 * tree.scale, tree.baseY - 82 * tree.scale);
        ctx.lineTo(tree.cx + 6 * tree.scale, tree.baseY - 82 * tree.scale);
        ctx.quadraticCurveTo(tree.cx + 10 * tree.scale, tree.baseY - 35 * tree.scale, tree.cx + 22 * tree.scale, tree.baseY + 25);
        ctx.closePath();
        ctx.fill();

        // Crown cloud lobes
        const lobes = [
          { ox: 0, oy: -102, r: 52 },
          { ox: -44, oy: -82, r: 38 },
          { ox: 46, oy: -80, r: 40 },
          { ox: -24, oy: -116, r: 34 },
          { ox: 28, oy: -114, r: 34 },
        ];
        ctx.fillStyle = 'rgba(24, 68, 104, 0.9)';
        for (const l of lobes) {
          ctx.beginPath();
          ctx.arc(
            tree.cx + l.ox * tree.scale,
            tree.baseY + l.oy * tree.scale,
            l.r * tree.scale,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

      // Closer darker ridge with cyan valley mist along the base
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 14) {
        const t = (x / W) * Math.PI * 2;
        const y =
          H * 0.66 -
          Math.cos(t * 3 + 1.1) * 30 -
          Math.sin(t * 6) * 14 -
          Math.cos(t * 11) * 6;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      const nearRidgeGrad = ctx.createLinearGradient(0, H * 0.55, 0, H);
      nearRidgeGrad.addColorStop(0, 'rgba(9, 28, 46, 0.94)');
      nearRidgeGrad.addColorStop(1, 'rgba(5, 16, 28, 1.0)');
      ctx.fillStyle = nearRidgeGrad;
      ctx.fill();

      // Soft cyan valley mist veil
      const mistGrad = ctx.createLinearGradient(0, H * 0.5, 0, H * 0.92);
      mistGrad.addColorStop(0, 'rgba(72, 198, 228, 0.0)');
      mistGrad.addColorStop(0.52, 'rgba(78, 212, 238, 0.22)');
      mistGrad.addColorStop(1, 'rgba(20, 68, 94, 0.05)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, H * 0.5, W, H * 0.5);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createValleyMistTexture(): THREE.Texture {
    const canvas = makeCanvas(512, 256);
    if (!canvas) return fallbackTexture(80, 180, 220, 90);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 256);
      const blobs = [
        { x: 90, y: 135, rx: 145, ry: 55, a: 0.55 },
        { x: 256, y: 118, rx: 165, ry: 64, a: 0.65 },
        { x: 420, y: 140, rx: 145, ry: 52, a: 0.55 },
        { x: 0, y: 140, rx: 110, ry: 50, a: 0.45 },
        { x: 512, y: 140, rx: 110, ry: 50, a: 0.45 },
      ];
      for (const b of blobs) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(1, b.ry / b.rx);
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, b.rx);
        g.addColorStop(0, `rgba(145, 235, 255, ${b.a})`);
        g.addColorStop(0.55, `rgba(76, 175, 215, ${b.a * 0.4})`);
        g.addColorStop(1, 'rgba(20, 70, 110, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createMidgroundAlphaMaskTexture(): THREE.Texture {
    const canvas = makeCanvas(512, 512);
    if (!canvas) return fallbackTexture(200, 200, 200, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Grayscale alphaMap: white = opaque midground trunks/ground, dark = translucent sky openings
      const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
      bgGrad.addColorStop(0.0, 'rgb(30, 30, 30)');
      bgGrad.addColorStop(0.18, 'rgb(165, 165, 165)');
      bgGrad.addColorStop(0.55, 'rgb(185, 185, 185)');
      bgGrad.addColorStop(0.86, 'rgb(235, 235, 235)');
      bgGrad.addColorStop(1.0, 'rgb(190, 190, 190)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 512, 512);

      // Soft archway canopy openings so distant glowing Spirit Trees shine through
      const openings = [
        { x: 256, y: 185, r: 150 },
        { x: 118, y: 155, r: 95 },
        { x: 398, y: 165, r: 105 },
      ];
      for (const o of openings) {
        const g = ctx.createRadialGradient(o.x, o.y, 12, o.x, o.y, o.r);
        g.addColorStop(0, 'rgba(35, 35, 35, 0.85)');
        g.addColorStop(0.65, 'rgba(80, 80, 80, 0.42)');
        g.addColorStop(1, 'rgba(180, 180, 180, 0.0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createGodRayTexture(): THREE.Texture {
    const W = 256;
    const H = 512;
    const canvas = makeCanvas(W, H);
    if (!canvas) return fallbackTexture(180, 220, 255, 100);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, W, H);

      // Soft central shaft plus subtle canopy-filtered sub-filaments
      const beams = [
        { cx: 128, w: 96, a: 0.72 },
        { cx: 92, w: 38, a: 0.42 },
        { cx: 166, w: 42, a: 0.44 },
        { cx: 132, w: 28, a: 0.48 },
      ];

      for (const b of beams) {
        const hGrad = ctx.createLinearGradient(b.cx - b.w, 0, b.cx + b.w, 0);
        hGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        hGrad.addColorStop(0.32, `rgba(215, 245, 255, ${b.a * 0.55})`);
        hGrad.addColorStop(0.5, `rgba(255, 255, 255, ${b.a})`);
        hGrad.addColorStop(0.68, `rgba(215, 245, 255, ${b.a * 0.55})`);
        hGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = hGrad;
        ctx.fillRect(b.cx - b.w, 0, b.w * 2, H);
      }

      // Vertical feather mask so top and bottom dissolve seamlessly
      ctx.globalCompositeOperation = 'destination-in';
      const vGrad = ctx.createLinearGradient(0, 0, 0, H);
      vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
      vGrad.addColorStop(0.14, 'rgba(255, 255, 255, 0.95)');
      vGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.52)');
      vGrad.addColorStop(0.88, 'rgba(255, 255, 255, 0.14)');
      vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createForegroundFernTexture(): THREE.Texture {
    const W = 256;
    const H = 256;
    const canvas = makeCanvas(W, H);
    if (!canvas) return fallbackTexture(10, 20, 30, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';

      // Arched central fern stem
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(42, 248);
      ctx.quadraticCurveTo(95, 118, 224, 34);
      ctx.stroke();

      // Tapered curved leaflets along both sides of the stem
      const leafPairs = 14;
      for (let i = 1; i <= leafPairs; i++) {
        const t = i / (leafPairs + 1);
        const inv = 1 - t;
        const sx = inv * inv * 42 + 2 * inv * t * 95 + t * t * 224;
        const sy = inv * inv * 248 + 2 * inv * t * 118 + t * t * 34;

        const tx = 2 * inv * (95 - 42) + 2 * t * (224 - 95);
        const ty = 2 * inv * (118 - 248) + 2 * t * (34 - 118);
        const baseAngle = Math.atan2(ty, tx);
        const leafLen = (1 - t * 0.62) * 58 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5);

        for (const side of [-1, 1]) {
          const ang = baseAngle + side * 0.92;
          const tipX = sx + Math.cos(ang) * leafLen;
          const tipY = sy + Math.sin(ang) * leafLen;
          const perpX = -Math.sin(ang) * (leafLen * 0.16);
          const perpY = Math.cos(ang) * (leafLen * 0.16);

          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(
            (sx + tipX) * 0.5 + perpX,
            (sy + tipY) * 0.5 + perpY,
            tipX,
            tipY
          );
          ctx.quadraticCurveTo(
            (sx + tipX) * 0.5 - perpX,
            (sy + tipY) * 0.5 - perpY,
            sx,
            sy
          );
          ctx.fill();
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createForegroundHangingMossTexture(): THREE.Texture {
    const W = 256;
    const H = 384;
    const canvas = makeCanvas(W, H);
    if (!canvas) return fallbackTexture(10, 20, 30, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';

      const strands = [
        { x: 56, len: 290, w: 6 },
        { x: 96, len: 345, w: 8 },
        { x: 138, len: 265, w: 5 },
        { x: 176, len: 325, w: 7 },
        { x: 210, len: 220, w: 5 },
      ];

      for (const s of strands) {
        ctx.lineWidth = s.w * 0.5;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        for (let y = 0; y <= s.len; y += 18) {
          const sway = Math.sin(y * 0.045 + s.x) * 8;
          ctx.lineTo(s.x + sway, y);
        }
        ctx.stroke();

        // Organic hanging moss tufts along strand
        for (let y = 18; y < s.len - 12; y += 22) {
          const sway = Math.sin(y * 0.045 + s.x) * 8;
          const r = (1 - y / s.len) * s.w * 1.45 + 3.2;
          ctx.beginPath();
          ctx.ellipse(s.x + sway, y, r * 0.9, r * 1.65, 0.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createWaterRippleTexture(): THREE.Texture {
    const S = 256;
    const canvas = makeCanvas(S, S);
    if (!canvas) return fallbackTexture(60, 210, 230, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0e3e52';
      ctx.fillRect(0, 0, S, S);

      // Seamless painterly caustic ribbons & ripples
      for (let i = 0; i < 24; i++) {
        const yBase = (i / 24) * S;
        ctx.strokeStyle =
          i % 3 === 0 ? 'rgba(175, 252, 255, 0.58)' : 'rgba(85, 224, 240, 0.34)';
        ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.5;
        ctx.beginPath();
        for (let x = 0; x <= S; x += 8) {
          const t = (x / S) * Math.PI * 2;
          const y =
            yBase +
            Math.sin(t * 2 + i * 0.9) * 7 +
            Math.cos(t * 3 - i * 0.5) * 4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Soft specular sparkle cells
      const rng = mulberry32(5512);
      for (let c = 0; c < 34; c++) {
        const cx = rng() * S;
        const cy = rng() * S;
        const r = 8 + rng() * 18;
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        g.addColorStop(0, 'rgba(220, 255, 255, 0.42)');
        g.addColorStop(1, 'rgba(60, 180, 210, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createWaterBumpTexture(): THREE.Texture {
    const S = 256;
    const canvas = makeCanvas(S, S);
    if (!canvas) return fallbackTexture(128, 128, 128, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(S, S);
      const d = img.data;
      for (let y = 0; y < S; y++) {
        const ty = (y / S) * Math.PI * 2;
        for (let x = 0; x < S; x++) {
          const tx = (x / S) * Math.PI * 2;
          const h =
            0.5 +
            0.22 * Math.sin(tx * 3 + Math.cos(ty * 2)) +
            0.16 * Math.cos(ty * 4 + tx * 2) +
            0.12 * Math.sin(tx * 6 - ty * 3);
          const v = clamp(Math.round(h * 255), 0, 255);
          const idx = (y * S + x) * 4;
          d[idx] = v;
          d[idx + 1] = v;
          d[idx + 2] = v;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createWaterFoamTexture(): THREE.Texture {
    const W = 256;
    const H = 64;
    const canvas = makeCanvas(W, H);
    if (!canvas) return fallbackTexture(200, 255, 255, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, W, H);
      const vGrad = ctx.createLinearGradient(0, 0, 0, H);
      vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
      vGrad.addColorStop(0.35, 'rgba(220, 255, 255, 0.85)');
      vGrad.addColorStop(0.52, 'rgba(255, 255, 255, 1.0)');
      vGrad.addColorStop(0.74, 'rgba(180, 250, 255, 0.5)');
      vGrad.addColorStop(1.0, 'rgba(140, 240, 255, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, W, H);

      // Luminous foam crests modulated horizontally
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      for (let x = 0; x < W; x += 24) {
        const y = 26 + Math.sin((x / W) * Math.PI * 4) * 5;
        ctx.beginPath();
        ctx.ellipse(x + 12, y, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createWaterReflectionTexture(): THREE.Texture {
    const W = 256;
    const H = 128;
    const canvas = makeCanvas(W, H);
    if (!canvas) return fallbackTexture(100, 230, 245, 180);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, W, H);
      // Inverted bioluminescent canopy reflection fading downward into the pool depth
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0.0, 'rgba(210, 255, 255, 0.85)');
      g.addColorStop(0.28, 'rgba(115, 235, 255, 0.42)');
      g.addColorStop(0.75, 'rgba(40, 140, 190, 0.12)');
      g.addColorStop(1.0, 'rgba(10, 40, 70, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // Soft vertical light shimmer pillars reflecting overhead Spirit Tree & moonlight
      const pillars = [38, 96, 148, 204];
      for (const px of pillars) {
        const pg = ctx.createRadialGradient(px, 24, 4, px, 42, 44);
        pg.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
        pg.addColorStop(1, 'rgba(100, 225, 255, 0)');
        ctx.fillStyle = pg;
        ctx.fillRect(px - 44, 0, 88, 92);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createSoftOrbTexture(): THREE.Texture {
    const S = 128;
    const canvas = makeCanvas(S, S);
    if (!canvas) return fallbackTexture(255, 255, 255, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const half = S * 0.5;
      const g = ctx.createRadialGradient(half, half, 1, half, half, half);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.22, 'rgba(245, 252, 255, 0.82)');
      g.addColorStop(0.52, 'rgba(200, 235, 255, 0.28)');
      g.addColorStop(1.0, 'rgba(140, 210, 255, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createSparkOrbTexture(): THREE.Texture {
    const S = 128;
    const canvas = makeCanvas(S, S);
    if (!canvas) return fallbackTexture(255, 255, 255, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const half = S * 0.5;
      const g = ctx.createRadialGradient(half, half, 1, half, half, half);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.18, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.45, 'rgba(220, 245, 255, 0.36)');
      g.addColorStop(1.0, 'rgba(160, 220, 255, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);

      // Subtle starlight cross glint inside the core
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(half - 34, half);
      ctx.lineTo(half + 34, half);
      ctx.moveTo(half, half - 34);
      ctx.lineTo(half, half + 34);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private createSwapRibbonTexture(): THREE.Texture {
    const W = 256;
    const H = 64;
    const canvas = makeCanvas(W, H);
    if (!canvas) return fallbackTexture(255, 255, 255, 255);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, W, H);
      // Hot incandescent core along V = 0.5 with soft glowing edge falloff
      const vGrad = ctx.createLinearGradient(0, 0, 0, H);
      vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
      vGrad.addColorStop(0.24, 'rgba(220, 245, 255, 0.45)');
      vGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
      vGrad.addColorStop(0.76, 'rgba(220, 245, 255, 0.45)');
      vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, W, H);

      // Taper smoothly along beam ends U = 0 and U = 1
      ctx.globalCompositeOperation = 'destination-in';
      const hGrad = ctx.createLinearGradient(0, 0, W, 0);
      hGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
      hGrad.addColorStop(0.14, 'rgba(255, 255, 255, 1)');
      hGrad.addColorStop(0.86, 'rgba(255, 255, 255, 1)');
      hGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.texturesToDispose.push(tex);
    return tex;
  }

  public dispose(): void {
    this.scene.remove(this.root);
    for (const geo of this.geometriesToDispose) geo.dispose();
    for (const mat of this.materialsToDispose) mat.dispose();
    for (const tex of this.texturesToDispose) tex.dispose();
    this.ambientMesh.dispose();
    this.dynamicMesh.dispose();
  }
}
