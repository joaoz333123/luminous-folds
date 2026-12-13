import * as THREE from 'three/webgpu';
import {
  abs,
  clamp,
  cos,
  float,
  instanceColor,
  length,
  max,
  mix,
  positionLocal,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { AcousticPulse, LevelData, Vec2 } from '../types';

const MAX_GRASS_TUFTS = 2800;
const MAX_FLOWERS = 700;
const MAX_MUSHROOMS = 520;
const MAX_FERNS = 380;
const MAX_MOSS_CUSHIONS = 460;

interface SurfaceStrip {
  xMin: number;
  xMax: number;
  topY: number;
  depth: number;
  isWood: boolean;
  isTreeBranch: boolean;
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

/**
 * 3-blade crossed curved grass tuft geometry (15 triangles, root strictly at y=0, tip at y=1).
 * `uv.y` encodes normalized root-to-tip height (0..1) so roots remain locked on elevated platforms.
 */
function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const bladeAngles = [0.0, 1.08, 2.15];
  const bladeLeans = [0.16, -0.14, 0.13];
  const bladeHeights = [1.0, 0.88, 0.94];
  const bladeWidths = [0.095, 0.082, 0.088];

  let vertOffset = 0;

  for (let b = 0; b < bladeAngles.length; b++) {
    const ang = bladeAngles[b];
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const lean = bladeLeans[b];
    const hScale = bladeHeights[b];
    const halfW0 = bladeWidths[b] * 0.5;
    const ox = (b - 1) * 0.045;
    const oz = ((b % 2) * 2 - 1) * 0.03;

    // 3 horizontal pairs (y=0, 0.38, 0.72) + 1 sharp tip (y=1.0) = 7 verts, 5 triangles per blade
    const levels = [
      { t: 0.0, w: halfW0, arch: 0.0 },
      { t: 0.38, w: halfW0 * 0.76, arch: lean * 0.25 },
      { t: 0.72, w: halfW0 * 0.42, arch: lean * 0.65 },
    ];

    for (let l = 0; l < levels.length; l++) {
      const lv = levels[l];
      const y = lv.t * hScale;
      const dxArch = lv.arch * cosA;
      const dzArch = lv.arch * sinA;

      // Left & right edges perpendicular to arch direction
      const px = -sinA * lv.w;
      const pz = cosA * lv.w;

      positions.push(ox + dxArch - px, y, oz + dzArch - pz);
      normals.push(0, 0.82, 0.57);
      uvs.push(0, lv.t);

      positions.push(ox + dxArch + px, y, oz + dzArch + pz);
      normals.push(0, 0.82, 0.57);
      uvs.push(1, lv.t);
    }

    // Pointed blade tip
    positions.push(ox + lean * cosA, hScale, oz + lean * sinA);
    normals.push(0, 0.95, 0.31);
    uvs.push(0.5, 1.0);

    // Lower quad (0,1,2,3)
    indices.push(vertOffset + 0, vertOffset + 1, vertOffset + 2);
    indices.push(vertOffset + 1, vertOffset + 3, vertOffset + 2);
    // Mid quad (2,3,4,5)
    indices.push(vertOffset + 2, vertOffset + 3, vertOffset + 4);
    indices.push(vertOffset + 3, vertOffset + 5, vertOffset + 4);
    // Tip triangle (4,5,6)
    indices.push(vertOffset + 4, vertOffset + 5, vertOffset + 6);

    vertOffset += 7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Slender arched flower stalk from y=0 to y=0.92 with uv.y=0..0.92.
 */
function createFlowerStemGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.016, 0.03, 0.92, 5, 3, false);
  geo.translate(0, 0.46, 0);

  const pos = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / 0.92));
    // Gentle organic arch
    pos.setX(i, pos.getX(i) + t * t * 0.08);
    uvAttr.setY(i, t * 0.92);
  }
  pos.needsUpdate = true;
  uvAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Glowing 5-petal star blossom seated at stem tip (0.08, 0.93, 0) with uv.y locked near 0.94..1.0
 * so TSL wind & cat bending keeps blossoms 100% glued to flower stems.
 */
function createFlowerCrownGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cx = 0.08;
  const cy = 0.93;
  const cz = 0.0;

  // Center luminous pistil vertex
  positions.push(cx, cy + 0.04, cz);
  normals.push(0, 1, 0.25);
  uvs.push(0.5, 0.95);

  const petals = 5;
  const petalLen = 0.17;
  const petalHalfW = 0.068;

  for (let p = 0; p < petals; p++) {
    const ang = (p / petals) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const px = -sa * petalHalfW;
    const pz = ca * petalHalfW;

    const baseIdx = positions.length / 3;
    // Left flank
    positions.push(cx + ca * 0.07 - px, cy + 0.03, cz + sa * 0.07 - pz);
    normals.push(0, 0.92, 0.38);
    uvs.push(0.25, 0.96);

    // Right flank
    positions.push(cx + ca * 0.07 + px, cy + 0.03, cz + sa * 0.07 + pz);
    normals.push(0, 0.92, 0.38);
    uvs.push(0.75, 0.96);

    // Outer petal tip (slightly cupped upward)
    positions.push(cx + ca * petalLen, cy + 0.085, cz + sa * petalLen);
    normals.push(ca * 0.25, 0.95, sa * 0.25);
    uvs.push(0.5, 1.0);

    // Inner + outer triangle for diamond petal
    indices.push(0, baseIdx, baseIdx + 1);
    indices.push(baseIdx, baseIdx + 2, baseIdx + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Single merged mushroom geometry (stem uv.y=0.1, glowing dome cap uv.y=0.9) -> 1 draw call total!
 */
function createMergedMushroomGeometry(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.065, 0.105, 0.56, 6, 1);
  stem.translate(0, 0.28, 0);
  const stemUv = stem.attributes.uv;
  for (let i = 0; i < stemUv.count; i++) {
    stemUv.setY(i, 0.1);
  }

  const cap = new THREE.SphereGeometry(0.32, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
  cap.scale(1.12, 0.68, 1.12);
  cap.translate(0, 0.52, 0);
  const capUv = cap.attributes.uv;
  for (let i = 0; i < capUv.count; i++) {
    capUv.setY(i, 0.92);
  }

  const sPos = stem.attributes.position.array as Float32Array;
  const sNorm = stem.attributes.normal.array as Float32Array;
  const sUv = stem.attributes.uv.array as Float32Array;
  const sIdx = stem.index ? Array.from(stem.index.array) : [];

  const cPos = cap.attributes.position.array as Float32Array;
  const cNorm = cap.attributes.normal.array as Float32Array;
  const cUv = cap.attributes.uv.array as Float32Array;
  const cIdx = cap.index ? Array.from(cap.index.array) : [];

  const sVertCount = stem.attributes.position.count;
  const mergedPos = new Float32Array(sPos.length + cPos.length);
  mergedPos.set(sPos, 0);
  mergedPos.set(cPos, sPos.length);

  const mergedNorm = new Float32Array(sNorm.length + cNorm.length);
  mergedNorm.set(sNorm, 0);
  mergedNorm.set(cNorm, sNorm.length);

  const mergedUv = new Float32Array(sUv.length + cUv.length);
  mergedUv.set(sUv, 0);
  mergedUv.set(cUv, sUv.length);

  const mergedIdx: number[] = [...sIdx];
  for (let i = 0; i < cIdx.length; i++) {
    mergedIdx.push(cIdx[i] + sVertCount);
  }

  stem.dispose();
  cap.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
  geo.setIndex(mergedIdx);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 3-frond fanning forest fern cluster (18 triangles, root at y=0, uv.y=0..1).
 */
function createFernClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const fronds = [
    { rotY: -0.45, spreadX: -0.42, h: 0.72, w: 0.16 },
    { rotY: 0.12, spreadX: 0.04, h: 0.86, w: 0.19 },
    { rotY: 0.52, spreadX: 0.44, h: 0.74, w: 0.16 },
  ];

  let vOff = 0;
  for (const f of fronds) {
    const cy = Math.cos(f.rotY);
    const sy = Math.sin(f.rotY);

    const pts = [
      { t: 0.0, x: 0.0, y: 0.0, hw: f.w * 0.25 },
      { t: 0.35, x: f.spreadX * 0.32, y: f.h * 0.45, hw: f.w * 0.72 },
      { t: 0.72, x: f.spreadX * 0.74, y: f.h * 0.86, hw: f.w * 0.48 },
    ];

    for (const p of pts) {
      const rx = p.x * cy;
      const rz = p.x * sy;
      const px = -sy * p.hw;
      const pz = cy * p.hw;

      positions.push(rx - px, p.y, rz - pz);
      normals.push(0, 0.8, 0.6);
      uvs.push(0, p.t);

      positions.push(rx + px, p.y, rz + pz);
      normals.push(0, 0.8, 0.6);
      uvs.push(1, p.t);
    }

    // Arching drooping tip
    positions.push(f.spreadX * cy, f.h * 0.94, f.spreadX * sy);
    normals.push(0, 0.92, 0.38);
    uvs.push(0.5, 1.0);

    indices.push(vOff + 0, vOff + 1, vOff + 2);
    indices.push(vOff + 1, vOff + 3, vOff + 2);
    indices.push(vOff + 2, vOff + 3, vOff + 4);
    indices.push(vOff + 3, vOff + 5, vOff + 4);
    indices.push(vOff + 4, vOff + 5, vOff + 6);
    vOff += 7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * GPU-animated TSL living vegetation for Luminous Folds (Three.js 0.187.0 WebGPU/TSL).
 * Renders ~2,600 reactive grass tufts, ~650 glowing wildflowers, ~480 mushrooms,
 * ~360 ferns, and organic mossy overhang cushions across 412 units in just 6 draw calls.
 */
export class LivingFoliage {
  public readonly root = new THREE.Group();

  // Shared per-frame TSL uniforms (updated in <0.005 ms CPU)
  private readonly uBeatrizPos = uniform(new THREE.Vector3(-999, -999, 0));
  private readonly uSerenaPos = uniform(new THREE.Vector3(-999, -999, 0));
  private readonly uPulseOrigin = uniform(new THREE.Vector3(-999, -999, 0));
  private readonly uPulseRadius = uniform(0.0);
  private readonly uPulseStrength = uniform(0.0);
  private readonly uPulseColor = uniform(new THREE.Color(0x9ec5ff));

  // Active expanding acoustic wave state (triggered by Beatriz/Serena Meow or Growl)
  private lastPulseTime = -1;
  private waveActive = false;
  private waveAge = 0;
  private waveDuration = 1.6;
  private waveMaxRadius = 12.5;
  private lastUpdateTimeSec = 0;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly meshes: THREE.InstancedMesh[] = [];

  constructor(level: LevelData) {
    this.root.name = 'LivingFoliageRoot';
    this.buildAll(level);
  }

  /**
   * Builds a shared TSL displacement vector using `positionLocal` (already in world-space
   * for identity-positioned InstancedMesh in Three.js 0.187.0) and `uv().y` (0 root -> 1 tip).
   */
  private createReactiveDisplacement(windAmp: number, pushAmp: number) {
    const h = uv().y;
    const bend = h.mul(h);

    // Spatially coherent wind waves sweeping along the forest
    const gustA = sin(
      time.mul(1.95).add(positionLocal.x.mul(0.42)).add(positionLocal.z.mul(0.55)),
    );
    const gustB = cos(
      time.mul(3.35).add(positionLocal.x.mul(0.92)).sub(positionLocal.z.mul(0.35)),
    );
    const windX = gustA.mul(windAmp).add(gustB.mul(windAmp * 0.3));
    const windZ = gustB.mul(windAmp * 0.25);

    // Beatriz proximity push
    const bDx = positionLocal.x.sub(this.uBeatrizPos.x);
    const bDy = positionLocal.y.sub(this.uBeatrizPos.y);
    const bDist = length(vec2(bDx, bDy.mul(1.3)));
    const bPush = smoothstep(float(1.65), float(0.22), bDist);
    const bDirX = clamp(bDx.div(max(abs(bDx), float(0.2))), float(-1.0), float(1.0));

    // Serena proximity push
    const sDx = positionLocal.x.sub(this.uSerenaPos.x);
    const sDy = positionLocal.y.sub(this.uSerenaPos.y);
    const sDist = length(vec2(sDx, sDy.mul(1.3)));
    const sPush = smoothstep(float(1.65), float(0.22), sDist);
    const sDirX = clamp(sDx.div(max(abs(sDx), float(0.2))), float(-1.0), float(1.0));

    // Expanding acoustic wave ripple (Meow / Growl)
    const pDx = positionLocal.x.sub(this.uPulseOrigin.x);
    const pDy = positionLocal.y.sub(this.uPulseOrigin.y);
    const pDist = length(vec2(pDx, pDy));
    const ringShell = float(1.0).sub(
      clamp(abs(pDist.sub(this.uPulseRadius)).div(float(2.1)), float(0.0), float(1.0)),
    );
    const ringWave = ringShell.mul(ringShell).mul(this.uPulseStrength);
    const pDirX = clamp(pDx.div(max(abs(pDx), float(0.25))), float(-1.0), float(1.0));

    const totalX = windX
      .add(bDirX.mul(bPush).mul(pushAmp))
      .add(sDirX.mul(sPush).mul(pushAmp))
      .add(pDirX.mul(ringWave).mul(0.28));

    const totalY = bPush.add(sPush).mul(-0.15).add(ringWave.mul(0.06));
    const totalZ = windZ.add(bPush.add(sPush).mul(0.08));

    return {
      offset: vec3(totalX.mul(bend), totalY.mul(bend), totalZ.mul(bend)),
      ringGlow: ringWave,
      catProximity: clamp(bPush.add(sPush), float(0.0), float(1.0)),
    };
  }

  private buildAll(level: LevelData): void {
    const rng = mulberry32(84217);

    // Collect eligible walkable moss & wood surfaces (platforms + climbable tree branches)
    const surfaces: SurfaceStrip[] = [];
    for (const p of level.platforms) {
      if (p.style !== 'moss' && p.style !== 'wood') continue;
      if (p.triggerBehavior === 'bridge' || p.triggerBehavior === 'gate') continue;
      if (p.w < 1.5) continue;
      surfaces.push({
        xMin: p.x - p.w * 0.5,
        xMax: p.x + p.w * 0.5,
        topY: p.y + p.h * 0.5,
        depth: p.depth ?? 3.2,
        isWood: p.style === 'wood',
        isTreeBranch: false,
      });
    }

    for (const tree of level.trees) {
      for (const branch of tree.branches) {
        if (branch.w < 1.2) continue;
        const bx = tree.x + branch.offsetX;
        surfaces.push({
          xMin: bx - branch.w * 0.5,
          xMax: bx + branch.w * 0.5,
          topY: branch.y,
          depth: 2.2,
          isWood: true,
          isTreeBranch: true,
        });
      }
    }

    const totalWidth = surfaces.reduce((acc, s) => acc + Math.max(0, s.xMax - s.xMin), 0);

    const isGameplayBlocked = (x: number, y: number, allowGrass: boolean): boolean => {
      for (const pl of level.plates) {
        if (Math.abs(x - pl.x) < pl.w * 0.65 + (allowGrass ? 0.15 : 0.65) && Math.abs(y - pl.y) < 1.1) {
          return true;
        }
      }
      for (const la of level.latches) {
        if (Math.abs(x - la.x) < (allowGrass ? 0.5 : 1.05) && Math.abs(y - la.y) < 1.4) return true;
      }
      for (const cp of level.checkpoints) {
        if (Math.abs(x - cp.x) < (allowGrass ? 0.65 : 1.35) && Math.abs(y - cp.y) < 1.5) return true;
      }
      for (const hz of level.hazards) {
        if (Math.abs(x - hz.x) < hz.w * 0.55 + 0.35 && Math.abs(y - hz.y) < 1.2) return true;
      }
      for (const rt of level.retractableThorns) {
        if (Math.abs(x - rt.x) < rt.w * 0.6 + 0.35 && Math.abs(y - rt.y) < 1.1) return true;
      }
      for (const r of level.ropes) {
        if (Math.abs(x - r.holdPadX) < (allowGrass ? 0.65 : 1.25) && Math.abs(y - r.holdPadY) < 1.25) {
          return true;
        }
      }
      for (const bn of level.bombNests) {
        if (Math.abs(x - bn.x) < 1.05 && Math.abs(y - bn.y) < 1.1) return true;
      }
      for (const cr of level.dropCrates) {
        if (!allowGrass && Math.abs(x - cr.landingZoneX) < 1.25 && Math.abs(y - cr.landingZoneY) < 1.1) {
          return true;
        }
      }
      // Keep the twin Sanctuary altar pads clean so Beatriz & Serena runes gleam unobstructed
      const s = level.sanctuary;
      if (
        Math.abs(y - s.padY) < 1.2 &&
        (Math.abs(x - s.beatrizPadX) < 1.35 || Math.abs(x - s.serenaPadX) < 1.35)
      ) {
        return true;
      }
      return false;
    };

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // =========================================================================
    // 1. LIVING REACTIVE GRASS (1 Draw Call, ~2,400-2,750 tufts)
    // =========================================================================
    const grassMatrices: THREE.Matrix4[] = [];
    const grassColors: THREE.Color[] = [];
    const grassPalette = [
      new THREE.Color(0x289978),
      new THREE.Color(0x34b88a),
      new THREE.Color(0x238273),
      new THREE.Color(0x42cca2),
      new THREE.Color(0x2d9f8c),
    ];
    const sanctuaryGrassColor = new THREE.Color(0x52d8b4);

    // Adaptive density so 412u lands cleanly around ~2,550 tufts (and 166u around ~1,400)
    const targetGrass = Math.min(MAX_GRASS_TUFTS, Math.max(1200, Math.round(totalWidth * 7.2)));
    const avgStep = Math.max(0.24, totalWidth / Math.max(1, targetGrass / 2.2));

    for (const s of surfaces) {
      const span = s.xMax - s.xMin;
      if (span < 1.0) continue;
      const step = s.isTreeBranch ? avgStep * 1.45 : s.isWood ? avgStep * 1.35 : avgStep;
      const margin = 0.25;

      for (let x = s.xMin + margin; x <= s.xMax - margin; x += step * (0.72 + rng() * 0.56)) {
        if (grassMatrices.length >= MAX_GRASS_TUFTS) break;
        if (isGameplayBlocked(x, s.topY, true)) continue;

        const isNearSanctuary = Math.abs(x - level.sanctuary.x) < 16;
        const rows = s.isTreeBranch ? 1 : rng() > 0.25 ? 2 : 3;

        for (let r = 0; r < rows; r++) {
          if (grassMatrices.length >= MAX_GRASS_TUFTS) break;
          const zBand =
            r === 0
              ? (rng() - 0.5) * 0.72 // Center playable lane (shorter so paws brush visibly!)
              : r === 1
                ? -0.48 - rng() * (s.depth * 0.34) // Lush back rim
                : 0.48 + rng() * (s.depth * 0.32); // Soft front rim

          const isCenterLane = Math.abs(zBand) < 0.42;
          const heightScale = isCenterLane
            ? 0.28 + rng() * 0.24
            : 0.42 + rng() * 0.44;
          const widthScale = 0.75 + rng() * 0.55;

          dummy.position.set(x + (rng() - 0.5) * 0.22, s.topY - 0.02, zBand);
          dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
          dummy.scale.set(widthScale, heightScale, widthScale);
          dummy.updateMatrix();
          grassMatrices.push(dummy.matrix.clone());

          const baseCol = isNearSanctuary
            ? sanctuaryGrassColor
            : grassPalette[Math.floor(rng() * grassPalette.length)];
          color.copy(baseCol).offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.07);
          grassColors.push(color.clone());
        }
      }
    }

    if (grassMatrices.length > 0) {
      const grassGeo = createGrassTuftGeometry();
      const grassMat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });

      const disp = this.createReactiveDisplacement(0.14, 0.46);
      grassMat.positionNode = positionLocal.add(disp.offset);

      // Root-to-tip luminous gradient + acoustic wave shimmer on grass tips
      const tipGrad = smoothstep(float(0.1), float(1.0), uv().y);
      grassMat.colorNode = mix(instanceColor.mul(0.52), instanceColor.mul(1.12), tipGrad);
      grassMat.emissiveNode = instanceColor
        .mul(tipGrad.mul(tipGrad))
        .mul(0.28)
        .add(this.uPulseColor.mul(disp.ringGlow).mul(tipGrad).mul(1.35))
        .add(instanceColor.mul(disp.catProximity).mul(tipGrad).mul(0.45));

      const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassMatrices.length);
      grassMesh.name = 'LivingGrassInstanced';
      grassMesh.castShadow = false;
      grassMesh.receiveShadow = true;
      grassMesh.frustumCulled = false;

      for (let i = 0; i < grassMatrices.length; i++) {
        grassMesh.setMatrixAt(i, grassMatrices[i]);
        grassMesh.setColorAt(i, grassColors[i]);
      }
      grassMesh.instanceMatrix.needsUpdate = true;
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;

      this.geometries.push(grassGeo);
      this.materials.push(grassMat);
      this.meshes.push(grassMesh);
      this.root.add(grassMesh);
    }

    // =========================================================================
    // 2. BIOLUMINESCENT REACTIVE WILDFLOWERS (2 Draw Calls: Stems + Glowing Petals)
    // =========================================================================
    const flowerMatrices: THREE.Matrix4[] = [];
    const flowerStemColors: THREE.Color[] = [];
    const flowerPetalColors: THREE.Color[] = [];
    const petalPalette = [
      new THREE.Color(0x6bf6ff), // Spirit cyan
      new THREE.Color(0xc59eff), // Serena lilac
      new THREE.Color(0xffc86e), // Beatriz amber
      new THREE.Color(0x75ffd0), // Emerald dew
      new THREE.Color(0xffa4d8), // Soft twilight rose
    ];

    const flowerStepBase = Math.max(0.55, totalWidth / Math.max(1, MAX_FLOWERS * 0.88));
    for (const s of surfaces) {
      if (s.isTreeBranch) continue;
      const span = s.xMax - s.xMin;
      if (span < 1.6) continue;

      const isSanctuaryZone = s.xMax > level.sanctuary.x - 18;
      const step = isSanctuaryZone ? flowerStepBase * 0.62 : flowerStepBase;

      for (let x = s.xMin + 0.45; x <= s.xMax - 0.45; x += step * (0.65 + rng() * 0.7)) {
        if (flowerMatrices.length >= MAX_FLOWERS) break;
        if (isGameplayBlocked(x, s.topY, false)) continue;

        const z = rng() > 0.32 ? -0.58 - rng() * (s.depth * 0.32) : 0.62 + rng() * (s.depth * 0.28);
        const hScale = 0.55 + rng() * 0.52;
        const wScale = 0.8 + rng() * 0.45;

        dummy.position.set(x + (rng() - 0.5) * 0.25, s.topY - 0.02, z);
        dummy.rotation.set((rng() - 0.5) * 0.12, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
        dummy.scale.set(wScale, hScale, wScale);
        dummy.updateMatrix();
        flowerMatrices.push(dummy.matrix.clone());

        flowerStemColors.push(new THREE.Color(0x248269));
        const pCol = isSanctuaryZone
          ? rng() > 0.5
            ? new THREE.Color(0xffcf77)
            : new THREE.Color(0xc4a8ff)
          : petalPalette[Math.floor(rng() * petalPalette.length)];
        flowerPetalColors.push(pCol.clone());
      }
    }

    if (flowerMatrices.length > 0) {
      const stemGeo = createFlowerStemGeometry();
      const petalGeo = createFlowerCrownGeometry();

      const flowerDisp = this.createReactiveDisplacement(0.18, 0.55);

      const stemMat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.76,
        metalness: 0.02,
      });
      stemMat.positionNode = positionLocal.add(flowerDisp.offset);
      stemMat.colorNode = instanceColor;
      stemMat.emissiveNode = vec3(0.05, 0.22, 0.18);

      const petalMat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.24,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
      petalMat.positionNode = positionLocal.add(flowerDisp.offset);
      petalMat.colorNode = instanceColor;

      // Ambient breathing + dramatic luminous bloom when Meow pulse wave sweeps over flowers!
      const breath = sin(time.mul(2.15).add(positionLocal.x.mul(0.68))).mul(0.28).add(0.82);
      const proximityBloom = flowerDisp.catProximity.mul(0.95);
      const pulseBloom = flowerDisp.ringGlow.mul(2.65);
      petalMat.emissiveNode = instanceColor
        .mul(breath.add(proximityBloom))
        .add(mix(instanceColor, this.uPulseColor, float(0.65)).mul(pulseBloom));

      const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, flowerMatrices.length);
      stemMesh.name = 'LivingFlowerStems';
      stemMesh.castShadow = false;
      stemMesh.receiveShadow = true;
      stemMesh.frustumCulled = false;

      const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, flowerMatrices.length);
      petalMesh.name = 'LivingFlowerPetals';
      petalMesh.castShadow = false;
      petalMesh.receiveShadow = false;
      petalMesh.frustumCulled = false;

      for (let i = 0; i < flowerMatrices.length; i++) {
        stemMesh.setMatrixAt(i, flowerMatrices[i]);
        stemMesh.setColorAt(i, flowerStemColors[i]);
        petalMesh.setMatrixAt(i, flowerMatrices[i]);
        petalMesh.setColorAt(i, flowerPetalColors[i]);
      }
      stemMesh.instanceMatrix.needsUpdate = true;
      petalMesh.instanceMatrix.needsUpdate = true;
      if (stemMesh.instanceColor) stemMesh.instanceColor.needsUpdate = true;
      if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;

      this.geometries.push(stemGeo, petalGeo);
      this.materials.push(stemMat, petalMat);
      this.meshes.push(stemMesh, petalMesh);
      this.root.add(stemMesh, petalMesh);
    }

    // =========================================================================
    // 3. INSTANCED BIOLUMINESCENT MUSHROOMS (1 Draw Call, stem + glowing cap merged)
    // =========================================================================
    const mushMatrices: THREE.Matrix4[] = [];
    const mushColors: THREE.Color[] = [];
    const mushPalette = [
      new THREE.Color(0x4cf4e8),
      new THREE.Color(0xa87eff),
      new THREE.Color(0xffbe66),
      new THREE.Color(0x56d9ff),
    ];

    for (const s of surfaces) {
      if (s.isTreeBranch) continue;
      if (s.xMax - s.xMin < 2.2) continue;

      for (let x = s.xMin + 0.8; x <= s.xMax - 0.8; x += 2.6 + rng() * 2.2) {
        if (mushMatrices.length >= MAX_MUSHROOMS) break;
        if (isGameplayBlocked(x, s.topY, false)) continue;
        if (rng() > 0.62) continue;

        const baseZ = rng() > 0.32 ? -0.78 - rng() * (s.depth * 0.3) : 0.82 + rng() * (s.depth * 0.22);
        const clusterCol = mushPalette[Math.floor(rng() * mushPalette.length)];
        const count = 2 + Math.floor(rng() * 3);

        for (let m = 0; m < count; m++) {
          if (mushMatrices.length >= MAX_MUSHROOMS) break;
          const sc = 0.45 + rng() * 0.62;
          dummy.position.set(
            x + (m - (count - 1) * 0.5) * 0.24 + (rng() - 0.5) * 0.08,
            s.topY - 0.02,
            baseZ + (rng() - 0.5) * 0.22,
          );
          dummy.rotation.set(0, rng() * Math.PI * 2, (rng() - 0.5) * 0.24);
          dummy.scale.set(sc, sc * (0.85 + rng() * 0.45), sc);
          dummy.updateMatrix();
          mushMatrices.push(dummy.matrix.clone());
          mushColors.push(clusterCol.clone());
        }
      }
    }

    if (mushMatrices.length > 0) {
      const mushGeo = createMergedMushroomGeometry();
      const mushMat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.38,
        metalness: 0.04,
      });

      const capMask = smoothstep(float(0.4), float(0.65), uv().y);
      const pulse = sin(time.mul(1.9).add(positionLocal.x.mul(0.85))).mul(0.32).add(1.18);
      mushMat.colorNode = mix(vec3(0.76, 0.88, 0.85), instanceColor, capMask);
      mushMat.emissiveNode = instanceColor.mul(capMask).mul(pulse);

      const mushMesh = new THREE.InstancedMesh(mushGeo, mushMat, mushMatrices.length);
      mushMesh.name = 'InstancedMushrooms';
      mushMesh.castShadow = false;
      mushMesh.receiveShadow = true;
      mushMesh.frustumCulled = false;

      for (let i = 0; i < mushMatrices.length; i++) {
        mushMesh.setMatrixAt(i, mushMatrices[i]);
        mushMesh.setColorAt(i, mushColors[i]);
      }
      mushMesh.instanceMatrix.needsUpdate = true;
      if (mushMesh.instanceColor) mushMesh.instanceColor.needsUpdate = true;

      this.geometries.push(mushGeo);
      this.materials.push(mushMat);
      this.meshes.push(mushMesh);
      this.root.add(mushMesh);
    }

    // =========================================================================
    // 4. INSTANCED SWAYING FOREST FERNS (1 Draw Call)
    // =========================================================================
    const fernMatrices: THREE.Matrix4[] = [];
    const fernColors: THREE.Color[] = [];
    const fernBase = new THREE.Color(0x1f7f60);

    for (const s of surfaces) {
      if (s.isTreeBranch) continue;
      if (s.xMax - s.xMin < 2.2) continue;

      for (let x = s.xMin + 0.7; x <= s.xMax - 0.7; x += 2.2 + rng() * 2.1) {
        if (fernMatrices.length >= MAX_FERNS) break;
        if (isGameplayBlocked(x, s.topY, false)) continue;
        if (rng() > 0.58) continue;

        const z = rng() > 0.35 ? -0.72 - rng() * (s.depth * 0.32) : 0.84 + rng() * (s.depth * 0.2);
        const sc = 0.72 + rng() * 0.62;
        dummy.position.set(x, s.topY - 0.02, z);
        dummy.rotation.set(0, (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.14);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        fernMatrices.push(dummy.matrix.clone());

        color.copy(fernBase).offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.08);
        fernColors.push(color.clone());
      }
    }

    if (fernMatrices.length > 0) {
      const fernGeo = createFernClusterGeometry();
      const fernMat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.74,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });

      const fernDisp = this.createReactiveDisplacement(0.11, 0.25);
      fernMat.positionNode = positionLocal.add(fernDisp.offset);
      fernMat.colorNode = instanceColor;
      fernMat.emissiveNode = instanceColor.mul(0.24);

      const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernMatrices.length);
      fernMesh.name = 'InstancedFerns';
      fernMesh.castShadow = false;
      fernMesh.receiveShadow = true;
      fernMesh.frustumCulled = false;

      for (let i = 0; i < fernMatrices.length; i++) {
        fernMesh.setMatrixAt(i, fernMatrices[i]);
        fernMesh.setColorAt(i, fernColors[i]);
      }
      fernMesh.instanceMatrix.needsUpdate = true;
      if (fernMesh.instanceColor) fernMesh.instanceColor.needsUpdate = true;

      this.geometries.push(fernGeo);
      this.materials.push(fernMat);
      this.meshes.push(fernMesh);
      this.root.add(fernMesh);
    }

    // =========================================================================
    // 5. INSTANCED MOSS OVERHANG CUSHIONS ALONG PLATFORM EDGES (1 Draw Call)
    // =========================================================================
    const cushionMatrices: THREE.Matrix4[] = [];
    const cushionColors: THREE.Color[] = [];
    const cushionBase = new THREE.Color(0x248262);

    for (const p of level.platforms) {
      if (p.style !== 'moss' && p.style !== 'wood') continue;
      if (p.triggerBehavior === 'bridge' || p.triggerBehavior === 'gate') continue;
      if (p.w < 1.4) continue;

      const depth = p.depth ?? 3.2;
      const topY = p.y + p.h * 0.5;
      const count = Math.max(2, Math.floor(p.w / 1.7));

      for (let i = 0; i < count; i++) {
        if (cushionMatrices.length >= MAX_MOSS_CUSHIONS) break;
        const t = (i + 0.5) / count;
        const cx = p.x - p.w * 0.46 + t * p.w * 0.92 + (rng() - 0.5) * 0.26;
        dummy.position.set(cx, topY - 0.18 - rng() * 0.05, depth * 0.5 + 0.04);
        dummy.rotation.set(0, 0, (rng() - 0.5) * 0.08);
        dummy.scale.set(1.55 + rng() * 0.9, 0.48 + rng() * 0.24, 0.72);
        dummy.updateMatrix();
        cushionMatrices.push(dummy.matrix.clone());

        color.copy(cushionBase).offsetHSL((rng() - 0.5) * 0.025, 0, (rng() - 0.5) * 0.06);
        cushionColors.push(color.clone());
      }
    }

    if (cushionMatrices.length > 0) {
      const cushionGeo = new THREE.SphereGeometry(0.24, 7, 5);
      const cushionMat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.88,
        metalness: 0.02,
      });
      cushionMat.colorNode = instanceColor;
      cushionMat.emissiveNode = vec3(0.04, 0.16, 0.13);

      const cushionMesh = new THREE.InstancedMesh(cushionGeo, cushionMat, cushionMatrices.length);
      cushionMesh.name = 'InstancedMossCushions';
      cushionMesh.castShadow = false;
      cushionMesh.receiveShadow = true;
      cushionMesh.frustumCulled = false;

      for (let i = 0; i < cushionMatrices.length; i++) {
        cushionMesh.setMatrixAt(i, cushionMatrices[i]);
        cushionMesh.setColorAt(i, cushionColors[i]);
      }
      cushionMesh.instanceMatrix.needsUpdate = true;
      if (cushionMesh.instanceColor) cushionMesh.instanceColor.needsUpdate = true;

      this.geometries.push(cushionGeo);
      this.materials.push(cushionMat);
      this.meshes.push(cushionMesh);
      this.root.add(cushionMesh);
    }
  }

  /**
   * Manually triggers a bioluminescent ripple wave across grass & flowers (e.g., cutscenes / unison meow).
   */
  public triggerWave(x: number, y: number, colorHex: number, maxRadius = 13.5): void {
    const isUnisonBlend = this.waveActive && this.waveAge < 0.22;
    this.uPulseOrigin.value.set(x, y, 0);
    if (isUnisonBlend) {
      this.uPulseColor.value.setHex(0xffe6ba);
      this.waveMaxRadius = Math.max(this.waveMaxRadius, maxRadius * 1.35);
    } else {
      this.uPulseColor.value.setHex(colorHex);
      this.waveMaxRadius = maxRadius;
    }
    this.waveActive = true;
    this.waveAge = 0;
    this.waveDuration = maxRadius > 15 ? 2.1 : 1.55;
  }

  public update(
    timeSec: number,
    beatrizPos: Vec2,
    serenaPos: Vec2,
    lastPulse: AcousticPulse | null,
  ): void {
    const dt =
      this.lastUpdateTimeSec > 0
        ? Math.min(0.1, Math.max(0.0001, timeSec - this.lastUpdateTimeSec))
        : 1 / 60;
    this.lastUpdateTimeSec = timeSec;

    this.uBeatrizPos.value.set(beatrizPos.x, beatrizPos.y, 0);
    this.uSerenaPos.value.set(serenaPos.x, serenaPos.y, 0);

    // Automatically respond to any new Beatriz/Serena Meow or Growl acoustic pulse
    if (lastPulse && lastPulse.time !== this.lastPulseTime) {
      this.lastPulseTime = lastPulse.time;
      const pulseColor = lastPulse.catId === 'beatriz' ? 0xffbe55 : 0xb59eff;
      const maxR =
        lastPulse.kind === 'meow'
          ? Math.max(11.5, lastPulse.radius * 1.45)
          : Math.max(6.5, lastPulse.radius * 1.6);
      this.triggerWave(lastPulse.x, lastPulse.y, pulseColor, maxR);
    }

    if (this.waveActive) {
      this.waveAge += dt;
      const t = this.waveAge / this.waveDuration;
      if (t >= 1) {
        this.waveActive = false;
        this.uPulseStrength.value = 0;
      } else {
        // Ease-out expansion with graceful fade
        const eased = 1 - (1 - t) * (1 - t);
        this.uPulseRadius.value = eased * this.waveMaxRadius;
        const fadeIn = Math.min(1, t * 7.5);
        const fadeOut = (1 - t) * (1 - t);
        this.uPulseStrength.value = fadeIn * fadeOut;
      }
    } else {
      this.uPulseStrength.value = 0;
    }
  }

  public dispose(): void {
    for (const m of this.meshes) m.dispose();
    for (const g of this.geometries) g.dispose();
    for (const mat of this.materials) mat.dispose();
    this.meshes.length = 0;
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
