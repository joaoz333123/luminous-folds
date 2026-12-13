import * as THREE from 'three/webgpu';
import {
  PI,
  PI2,
  atan,
  clamp,
  color,
  float,
  max,
  mix,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
} from 'three/tsl';
import type { ActionAnim, CatId, CatRuntime } from '../types';

const BLEEDOUT_MAX_SEC = 9.0;
const BLEEDOUT_URGENT_SEC = 3.0;
const MEOW_VFX_DURATION = 0.55;
const GROWL_VFX_DURATION = 0.42;
const ATTACK_VFX_DURATION = 0.22;

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createFurBodyTexture(id: CatId): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (id === 'beatriz') {
    // Beatriz: Rich Red Tabby Scottish Fold coat with lighter cream belly
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#c8551d');
    grad.addColorStop(0.28, '#df6928');
    grad.addColorStop(0.62, '#eb7f38');
    grad.addColorStop(0.84, '#f5c799');
    grad.addColorStop(1, '#fce9d2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle dark dorsal spine stripe
    ctx.fillStyle = 'rgba(116, 38, 12, 0.72)';
    ctx.fillRect(0, 0, 256, 26);

    // Crisp russet mackerel tabby stripes along flanks & back
    const stripePositions = [18, 46, 76, 108, 138, 168, 198, 228];
    for (let idx = 0; idx < stripePositions.length; idx++) {
      const sx = stripePositions[idx];
      const w = idx % 2 === 0 ? 11 : 8;
      ctx.strokeStyle =
        idx % 2 === 0 ? 'rgba(122, 40, 13, 0.78)' : 'rgba(154, 56, 18, 0.65)';
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, 14);
      ctx.bezierCurveTo(
        sx + (idx % 2 === 0 ? 7 : -7),
        68,
        sx - (idx % 2 === 0 ? 6 : -6),
        125,
        sx + 2,
        178,
      );
      ctx.stroke();
    }

    // Soft warm cream belly center patch at bottom
    const bellyGrad = ctx.createRadialGradient(128, 232, 10, 128, 232, 95);
    bellyGrad.addColorStop(0, 'rgba(255, 241, 222, 0.95)');
    bellyGrad.addColorStop(1, 'rgba(255, 241, 222, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.fillRect(0, 145, 256, 111);

    // Fine directional fur brush strokes for velvety richness
    for (let i = 0; i < 480; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 245;
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(255, 210, 155, 0.18)' : 'rgba(115, 36, 10, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2, y + 8);
      ctx.stroke();
    }
  } else {
    // Serena: Velvety silver-lilac Scottish Fold coat with pearlescent shading
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#a698be');
    grad.addColorStop(0.25, '#bcb0cf');
    grad.addColorStop(0.62, '#cdc3df');
    grad.addColorStop(0.84, '#e1dbf0');
    grad.addColorStop(1, '#f0ecfa');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle pearlescent plush glow bands
    const sheen = ctx.createRadialGradient(128, 72, 12, 128, 92, 110);
    sheen.addColorStop(0, 'rgba(235, 228, 252, 0.45)');
    sheen.addColorStop(1, 'rgba(235, 228, 252, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 200);

    // Very soft dove-lilac plush shading ripples
    for (let i = 0; i < 6; i++) {
      const y = 30 + i * 26;
      ctx.strokeStyle = 'rgba(145, 130, 174, 0.16)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(128, y + (i % 2 === 0 ? 12 : -10), 256, y);
      ctx.stroke();
    }

    // Silky fine lilac fur micro-strokes
    for (let i = 0; i < 460; i++) {
      const x = (i * 61) % 256;
      const y = (i * 89) % 245;
      ctx.strokeStyle =
        i % 2 === 0 ? 'rgba(246, 242, 255, 0.24)' : 'rgba(138, 124, 166, 0.16)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1.5, y + 7);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, true);
}

function createFurHeadTexture(id: CatId): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // On Three.js SphereGeometry, +Z (face front) is centered at u = 0.25 -> x = 64
  const faceX = 64;

  if (id === 'beatriz') {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#c7541c');
    grad.addColorStop(0.45, '#df6928');
    grad.addColorStop(0.78, '#ed853e');
    grad.addColorStop(1, '#fbe6cc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Cream muzzle/chin glow around face front lower half
    const muzzle = ctx.createRadialGradient(faceX, 168, 6, faceX, 168, 52);
    muzzle.addColorStop(0, 'rgba(253, 238, 214, 0.96)');
    muzzle.addColorStop(0.65, 'rgba(250, 222, 186, 0.6)');
    muzzle.addColorStop(1, 'rgba(250, 222, 186, 0)');
    ctx.fillStyle = muzzle;
    ctx.fillRect(0, 108, 160, 128);

    // Classic Red Tabby "M" marking right on the forehead
    ctx.strokeStyle = '#6f240c';
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(faceX - 24, 100);
    ctx.lineTo(faceX - 15, 70);
    ctx.lineTo(faceX, 89);
    ctx.lineTo(faceX + 15, 70);
    ctx.lineTo(faceX + 24, 100);
    ctx.stroke();

    // Crown stripes sweeping back over the head
    ctx.strokeStyle = 'rgba(118, 38, 12, 0.72)';
    ctx.lineWidth = 4.5;
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(faceX + dx, 62);
      ctx.lineTo(faceX + dx * 0.8, 16);
      ctx.stroke();
    }

    // Cheek tabby accent stripes radiating out from eye corners
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(130, 44, 14, 0.72)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(faceX + side * 24, 128);
      ctx.lineTo(faceX + side * 48, 122);
      ctx.moveTo(faceX + side * 25, 142);
      ctx.lineTo(faceX + side * 50, 144);
      ctx.stroke();
    }

    // Back-of-head tabby stripes (centered around u = 0.75 -> x = 192)
    ctx.strokeStyle = 'rgba(122, 40, 13, 0.65)';
    ctx.lineWidth = 7;
    for (const sx of [152, 174, 196, 218, 238]) {
      ctx.beginPath();
      ctx.moveTo(sx, 26);
      ctx.quadraticCurveTo(sx + 5, 95, sx - 2, 168);
      ctx.stroke();
    }
  } else {
    // Serena: velvety lilac head with soft pearlescent brow & blush cheeks
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#a89ac0');
    grad.addColorStop(0.45, '#bcb0cf');
    grad.addColorStop(0.8, '#d4cce4');
    grad.addColorStop(1, '#ede8f8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Pearlescent forehead sheen
    const brow = ctx.createRadialGradient(faceX, 82, 4, faceX, 86, 44);
    brow.addColorStop(0, 'rgba(242, 237, 255, 0.58)');
    brow.addColorStop(1, 'rgba(242, 237, 255, 0)');
    ctx.fillStyle = brow;
    ctx.fillRect(0, 32, 140, 110);

    // Soft rose-blush cheeks
    for (const side of [-1, 1]) {
      const blush = ctx.createRadialGradient(
        faceX + side * 26,
        142,
        2,
        faceX + side * 26,
        142,
        20,
      );
      blush.addColorStop(0, 'rgba(238, 178, 206, 0.42)');
      blush.addColorStop(1, 'rgba(238, 178, 206, 0)');
      ctx.fillStyle = blush;
      ctx.fillRect(0, 110, 140, 70);
    }

    // Pale silver-cream chin & muzzle
    const muzzle = ctx.createRadialGradient(faceX, 166, 5, faceX, 166, 44);
    muzzle.addColorStop(0, 'rgba(246, 242, 255, 0.85)');
    muzzle.addColorStop(1, 'rgba(246, 242, 255, 0)');
    ctx.fillStyle = muzzle;
    ctx.fillRect(0, 118, 140, 100);
  }

  return finalizeTexture(canvas, true);
}

function createTailTexture(id: CatId): THREE.CanvasTexture | null {
  const canvas = makeCanvas(128, 128);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (id === 'beatriz') {
    ctx.fillStyle = '#df6928';
    ctx.fillRect(0, 0, 128, 128);
    // Ringed tabby bands
    ctx.fillStyle = '#842d10';
    for (let y = 12; y < 105; y += 26) {
      ctx.fillRect(0, y, 128, 11);
    }
    // Warm cream fluffy tail tip
    const tipGrad = ctx.createLinearGradient(0, 96, 0, 128);
    tipGrad.addColorStop(0, 'rgba(253, 232, 200, 0)');
    tipGrad.addColorStop(1, 'rgba(253, 232, 200, 0.92)');
    ctx.fillStyle = tipGrad;
    ctx.fillRect(0, 96, 128, 32);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#b3a5c8');
    grad.addColorStop(0.65, '#c6badb');
    grad.addColorStop(1, '#ebe6f8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }

  return finalizeTexture(canvas, true);
}

function createEyeTexture(id: CatId): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 128);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Sclera / dark rim background
  ctx.fillStyle = '#18131d';
  ctx.fillRect(0, 0, 256, 128);

  // Center of +Z on SphereGeometry is u = 0.25 -> x = 64, y = 64
  const cx = 64;
  const cy = 64;

  // Outer iris glow (2:1 equirectangular compensation on X)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.6, 1.0);

  const irisGrad = ctx.createRadialGradient(0, 4, 5, 0, 0, 36);
  if (id === 'beatriz') {
    irisGrad.addColorStop(0, '#fff4b8');
    irisGrad.addColorStop(0.45, '#ffbe4d');
    irisGrad.addColorStop(0.82, '#e27b1e');
    irisGrad.addColorStop(1, '#481a06');
  } else {
    irisGrad.addColorStop(0, '#e3f4ff');
    irisGrad.addColorStop(0.42, '#9ec5ff');
    irisGrad.addColorStop(0.78, '#8d7ae6');
    irisGrad.addColorStop(1, '#261d4a');
  }
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.fill();

  // Expressive wide kitten pupil
  ctx.fillStyle = '#120c18';
  ctx.beginPath();
  ctx.ellipse(0, 1, 15, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lower luminous crescent reflection inside iris
  ctx.fillStyle =
    id === 'beatriz' ? 'rgba(255, 240, 175, 0.52)' : 'rgba(195, 232, 255, 0.56)';
  ctx.beginPath();
  ctx.ellipse(0, 18, 17, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Primary bright white specular catchlight
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-11, -12, 8.5, 0, Math.PI * 2);
  ctx.fill();

  // Secondary tiny star sparkle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(11, 10, 3.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  return finalizeTexture(canvas, true);
}

function createRadialGlowTexture(
  innerHex: string,
  midHex: string,
  outerRgba: string,
): THREE.CanvasTexture | null {
  const canvas = makeCanvas(128, 128);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.38, midHex);
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  return finalizeTexture(canvas, true);
}

/**
 * Single-draw-call jagged starburst ring BufferGeometry for Growl / Snarl pulse.
 */
function createJaggedPulseGeometry(
  innerRadius: number,
  outerRadius: number,
  teeth = 12,
): THREE.BufferGeometry {
  const segments = teeth * 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 2;
    const isPeak = i % 2 === 1;
    const rIn = innerRadius * (isPeak ? 1.06 : 0.92);
    const rOut = isPeak ? outerRadius : innerRadius + (outerRadius - innerRadius) * 0.28;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    positions.push(c * rIn, s * rIn, 0);
    uvs.push(t, 0);

    positions.push(c * rOut, s * rOut, 0);
    uvs.push(t, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tapered crescent ribbon BufferGeometry for luminous 3-claw slash VFX.
 * uv.x runs 0 -> 1 along the sweep arc; uv.y runs 0 -> 1 across ribbon width.
 */
function createClawCrescentGeometry(
  radius: number,
  maxWidth: number,
  arcAngle: number,
  segments = 20,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const startAngle = -arcAngle * 0.5;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = startAngle + t * arcAngle;
    // Taper to razor points at both ends, fullest at mid-slash
    const taper = Math.sin(t * Math.PI);
    const halfW = maxWidth * 0.5 * Math.pow(taper, 0.72);
    const rInner = radius - halfW;
    const rOuter = radius + halfW;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    positions.push(c * rInner, s * rInner, 0);
    uvs.push(t, 0);

    positions.push(c * rOuter, s * rOuter, 0);
    uvs.push(t, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class CatMesh {
  public readonly root: THREE.Group;

  private readonly id: CatId;
  private readonly pivotGroup: THREE.Group;
  private readonly facingGroup: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly torsoMesh: THREE.Mesh;
  private readonly headGroup: THREE.Group;

  private readonly earLeft: THREE.Group;
  private readonly earRight: THREE.Group;
  private readonly eyeLeft: THREE.Mesh;
  private readonly eyeRight: THREE.Mesh;

  // Expressive mouth, tongue & kitten fangs on muzzle
  private readonly mouthGroup: THREE.Group;
  private readonly mouthCavity: THREE.Mesh;
  private readonly tongueMesh: THREE.Mesh;
  private readonly fangLeft: THREE.Mesh;
  private readonly fangRight: THREE.Mesh;

  private readonly legFL: THREE.Group;
  private readonly legFR: THREE.Group;
  private readonly legBL: THREE.Group;
  private readonly legBR: THREE.Group;

  private readonly tailSegments: THREE.Group[] = [];
  private readonly tailSegmentMeshes: THREE.Mesh[] = [];
  private tailPitch = 0.25;
  private tailPitchVel = 0;
  private tailYaw = 0;
  private tailYawVel = 0;
  private tailBristle = 1.0;

  private readonly wispGroup: THREE.Group;
  private readonly wispMoteA: THREE.Mesh;
  private readonly wispMoteB: THREE.Mesh;
  private readonly auraHalo: THREE.Mesh;
  private readonly auraMat: THREE.MeshBasicNodeMaterial;
  private readonly collarMat: THREE.MeshStandardNodeMaterial;

  private readonly boostRingGroup: THREE.Group;
  private readonly boostRingLower: THREE.Mesh;
  private readonly boostRingUpper: THREE.Mesh;

  private readonly bashAimGroup: THREE.Group;
  private readonly bashArrowPivot: THREE.Group;

  // --- Pooled Action & Status VFX (0 allocations per frame!) ---
  private readonly meowRingGroup: THREE.Group;
  private readonly meowRings: THREE.Mesh[] = [];
  private readonly meowRingMats: THREE.MeshBasicNodeMaterial[] = [];

  private readonly growlPulseMesh: THREE.Mesh;
  private readonly growlPulseMat: THREE.MeshBasicNodeMaterial;

  private readonly attackClawGroup: THREE.Group;
  private readonly attackClawMeshes: THREE.Mesh[] = [];
  private readonly uAttackProgress = uniform(0.0);
  private readonly uAttackOpacity = uniform(0.0);

  // World-space TSL Radial Downed Bleedout / Revive Ring (uses atan(y, x), NEVER atan2!)
  private readonly downedRingMesh: THREE.Mesh;
  private readonly uBleedoutRatio = uniform(1.0);
  private readonly uReviveRatio = uniform(0.0);
  private readonly uDownedUrgency = uniform(0.0);
  private readonly uDownedPulse = uniform(1.0);

  // Subtle distress wave ring when downed
  private readonly distressRingMesh: THREE.Mesh;
  private readonly distressRingMat: THREE.MeshBasicNodeMaterial;

  private currentYaw = 1.18;
  private currentZOffset = 0;
  private blinkTimer = 2.6;
  private wispScale = 0;

  // Local action VFX phase trackers (resilient to any Gameplay actionAnimTimer duration)
  private lastActionAnim: ActionAnim = 'none';
  private lastActionTimer = 0;
  private meowVfxTimer = 0;
  private growlVfxTimer = 0;
  private attackVfxTimer = 0;
  private attackFacing: 1 | -1 = 1;
  private unisonMeowAccum = 0;

  private lastHp: number | null = null;
  private hurtFlashTimer = 0;
  private readonly hurtFlashMats: { mat: THREE.MeshStandardNodeMaterial; baseEmissive: number }[] = [];

  private readonly disposables: { dispose: () => void }[] = [];

  constructor(id: CatId) {
    this.id = id;
    const isBeatriz = id === 'beatriz';

    this.root = new THREE.Group();
    this.root.name = `cat_${id}`;

    // Pivot anchored at bottom of physics AABB (y = -0.39) so paws stick to ground on squash/stretch
    this.pivotGroup = new THREE.Group();
    this.pivotGroup.position.set(0, -0.39, 0);
    this.root.add(this.pivotGroup);

    this.facingGroup = new THREE.Group();
    this.facingGroup.rotation.y = this.currentYaw;
    this.pivotGroup.add(this.facingGroup);

    // --- Procedural Textures & WebGPU NodeMaterials ---
    const bodyTex = createFurBodyTexture(id);
    const headTex = createFurHeadTexture(id);
    const tailTex = createTailTexture(id);
    const eyeTex = createEyeTexture(id);
    const haloTex = createRadialGlowTexture(
      isBeatriz ? 'rgba(255, 224, 150, 0.95)' : 'rgba(210, 232, 255, 0.95)',
      isBeatriz ? 'rgba(255, 162, 62, 0.42)' : 'rgba(155, 165, 255, 0.42)',
      isBeatriz ? 'rgba(255, 120, 30, 0)' : 'rgba(110, 140, 255, 0)',
    );
    const wispHaloTex = createRadialGlowTexture(
      '#ffffff',
      isBeatriz ? 'rgba(255, 196, 86, 0.65)' : 'rgba(158, 197, 255, 0.68)',
      'rgba(255, 255, 255, 0)',
    );
    for (const tex of [bodyTex, headTex, tailTex, eyeTex, haloTex, wispHaloTex]) {
      if (tex) this.disposables.push(tex);
    }

    const baseColor = 0xffffff;
    const fallbackFurColor = isBeatriz ? 0xdf6928 : 0xbcb0cf;
    const accentCreamColor = isBeatriz ? 0xfbe8cf : 0xece7f7;
    const pawColor = isBeatriz ? 0xfbe5c8 : 0xe4def2;
    const noseColor = isBeatriz ? 0xd9735d : 0xe8a4b8;
    const innerEarColor = isBeatriz ? 0xe7a28b : 0xdfbccd;
    const spiritColor = isBeatriz ? 0xffb347 : 0x9ec5ff;
    const spiritSecondary = isBeatriz ? 0xff8b35 : 0xb79cff;

    const furBodyMat = new THREE.MeshStandardNodeMaterial({
      color: bodyTex ? baseColor : fallbackFurColor,
      ...(bodyTex ? { map: bodyTex } : {}),
      roughness: 0.86,
      metalness: 0.02,
      emissive: isBeatriz ? 0x3b1504 : 0x1e1934,
      emissiveIntensity: 0.22,
    });

    const furHeadMat = new THREE.MeshStandardNodeMaterial({
      color: headTex ? baseColor : fallbackFurColor,
      ...(headTex ? { map: headTex } : {}),
      roughness: 0.84,
      metalness: 0.02,
      emissive: isBeatriz ? 0x3b1504 : 0x1e1934,
      emissiveIntensity: 0.22,
    });

    const furEarMat = new THREE.MeshStandardNodeMaterial({
      color: isBeatriz ? 0xcf5920 : 0xb3a6c8,
      roughness: 0.88,
      metalness: 0.02,
      emissive: isBeatriz ? 0x2f1003 : 0x19152b,
      emissiveIntensity: 0.18,
    });

    const innerEarMat = new THREE.MeshStandardNodeMaterial({
      color: innerEarColor,
      roughness: 0.78,
      metalness: 0.0,
    });

    const furTailMat = new THREE.MeshStandardNodeMaterial({
      color: tailTex ? baseColor : fallbackFurColor,
      ...(tailTex ? { map: tailTex } : {}),
      roughness: 0.88,
      metalness: 0.02,
      emissive: isBeatriz ? 0x341204 : 0x1c1830,
      emissiveIntensity: 0.22,
    });

    const creamMat = new THREE.MeshStandardNodeMaterial({
      color: accentCreamColor,
      roughness: 0.86,
      metalness: 0.0,
      emissive: isBeatriz ? 0x2e1a0c : 0x1d1c2e,
      emissiveIntensity: 0.18,
    });

    this.hurtFlashMats.push(
      { mat: furBodyMat, baseEmissive: 0.22 },
      { mat: furHeadMat, baseEmissive: 0.22 },
      { mat: furEarMat, baseEmissive: 0.18 },
      { mat: furTailMat, baseEmissive: 0.22 },
      { mat: creamMat, baseEmissive: 0.18 },
    );

    const pawMat = new THREE.MeshStandardNodeMaterial({
      color: pawColor,
      roughness: 0.85,
      metalness: 0.0,
    });

    const noseMat = new THREE.MeshStandardNodeMaterial({
      color: noseColor,
      roughness: 0.42,
      metalness: 0.05,
    });

    const mouthCavityMat = new THREE.MeshStandardNodeMaterial({
      color: 0x4a1624,
      roughness: 0.7,
      metalness: 0.0,
    });

    const tongueMat = new THREE.MeshStandardNodeMaterial({
      color: 0xf48da6,
      roughness: 0.45,
      metalness: 0.0,
      emissive: 0x521828,
      emissiveIntensity: 0.16,
    });

    const fangMat = new THREE.MeshStandardNodeMaterial({
      color: 0xfffaf2,
      roughness: 0.22,
      metalness: 0.05,
      emissive: 0xffe4c4,
      emissiveIntensity: 0.35,
    });

    const eyeMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      ...(eyeTex ? { map: eyeTex } : {}),
      roughness: 0.14,
      metalness: 0.08,
      emissive: spiritColor,
      emissiveIntensity: 0.42,
    });

    const whiskerMat = new THREE.MeshBasicNodeMaterial({
      color: isBeatriz ? 0xfff3de : 0xf4f0ff,
      transparent: true,
      opacity: 0.72,
    });

    this.collarMat = new THREE.MeshStandardNodeMaterial({
      color: spiritColor,
      roughness: 0.25,
      metalness: 0.15,
      emissive: spiritColor,
      emissiveIntensity: 1.85,
    });

    const gemMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.1,
      emissive: spiritSecondary,
      emissiveIntensity: 2.4,
    });

    this.disposables.push(
      furBodyMat,
      furHeadMat,
      furEarMat,
      innerEarMat,
      furTailMat,
      creamMat,
      pawMat,
      noseMat,
      mouthCavityMat,
      tongueMat,
      fangMat,
      eyeMat,
      whiskerMat,
      this.collarMat,
      gemMat,
    );

    // --- Body Group ---
    this.bodyGroup = new THREE.Group();
    this.bodyGroup.position.set(0, 0.34, 0);
    this.facingGroup.add(this.bodyGroup);

    // Plump cozy kitten torso
    const torsoGeo = new THREE.SphereGeometry(0.21, 22, 18);
    this.disposables.push(torsoGeo);
    this.torsoMesh = new THREE.Mesh(torsoGeo, furBodyMat);
    this.torsoMesh.scale.set(0.98, 0.92, 1.36);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.bodyGroup.add(this.torsoMesh);

    // Fluffy chest tuft
    const tuftGeo = new THREE.SphereGeometry(0.135, 16, 14);
    this.disposables.push(tuftGeo);
    const chestTuft = new THREE.Mesh(tuftGeo, creamMat);
    chestTuft.position.set(0, 0.01, 0.22);
    chestTuft.scale.set(0.96, 1.05, 0.78);
    chestTuft.castShadow = true;
    this.bodyGroup.add(chestTuft);

    // Glowing Spirit Collar + Pendant Gem
    const collarGeo = new THREE.TorusGeometry(0.155, 0.025, 10, 26);
    this.disposables.push(collarGeo);
    const collarMesh = new THREE.Mesh(collarGeo, this.collarMat);
    collarMesh.position.set(0, 0.11, 0.145);
    collarMesh.rotation.x = Math.PI * 0.42;
    this.bodyGroup.add(collarMesh);

    const gemGeo = new THREE.OctahedronGeometry(0.044, 0);
    this.disposables.push(gemGeo);
    const gemMesh = new THREE.Mesh(gemGeo, gemMat);
    gemMesh.position.set(0, 0.06, 0.295);
    gemMesh.scale.set(0.85, 1.25, 0.7);
    this.bodyGroup.add(gemMesh);

    // --- Head Group (Adorable Rounded Owl-like Scottish Fold Kitten Head) ---
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.29, 0.175);
    this.bodyGroup.add(this.headGroup);

    const headGeo = new THREE.SphereGeometry(0.255, 24, 20);
    this.disposables.push(headGeo);
    const headMesh = new THREE.Mesh(headGeo, furHeadMat);
    headMesh.scale.set(1.09, 0.98, 1.02);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headGroup.add(headMesh);

    // Soft fluffy cheek puffs for iconic round Scottish Fold face
    const cheekGeo = new THREE.SphereGeometry(0.11, 14, 12);
    this.disposables.push(cheekGeo);
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, furHeadMat);
      cheek.position.set(side * 0.155, -0.055, 0.125);
      cheek.scale.set(1.0, 0.84, 0.85);
      this.headGroup.add(cheek);
    }

    // Short cute snout & twin whisker pads
    const muzzleGeo = new THREE.SphereGeometry(0.088, 14, 12);
    this.disposables.push(muzzleGeo);
    const muzzle = new THREE.Mesh(muzzleGeo, creamMat);
    muzzle.position.set(0, -0.055, 0.22);
    muzzle.scale.set(1.22, 0.84, 0.82);
    this.headGroup.add(muzzle);

    // Button nose
    const noseGeo = new THREE.SphereGeometry(0.032, 12, 10);
    this.disposables.push(noseGeo);
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0, -0.022, 0.285);
    nose.scale.set(1.2, 0.85, 0.75);
    this.headGroup.add(nose);

    // --- Subtle Expressive Mouth, Pink Tongue & Kitten Fangs ---
    this.mouthGroup = new THREE.Group();
    this.mouthGroup.position.set(0, -0.072, 0.268);
    this.headGroup.add(this.mouthGroup);

    const mouthCavityGeo = new THREE.SphereGeometry(0.036, 10, 8);
    const tongueGeo = new THREE.CapsuleGeometry(0.015, 0.032, 4, 8);
    const fangGeo = new THREE.ConeGeometry(0.008, 0.024, 6);
    this.disposables.push(mouthCavityGeo, tongueGeo, fangGeo);

    this.mouthCavity = new THREE.Mesh(mouthCavityGeo, mouthCavityMat);
    this.mouthCavity.scale.set(1.0, 0.9, 0.52);
    this.mouthCavity.visible = false;
    this.mouthGroup.add(this.mouthCavity);

    this.tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
    this.tongueMesh.position.set(0, -0.015, 0.026);
    this.tongueMesh.rotation.x = Math.PI * 0.36;
    this.tongueMesh.scale.set(1.05, 1.0, 0.55);
    this.tongueMesh.visible = false;
    this.mouthGroup.add(this.tongueMesh);

    this.fangLeft = new THREE.Mesh(fangGeo, fangMat);
    this.fangLeft.position.set(0.02, 0.012, 0.022);
    this.fangLeft.rotation.z = Math.PI;
    this.fangLeft.visible = false;
    this.mouthGroup.add(this.fangLeft);

    this.fangRight = new THREE.Mesh(fangGeo, fangMat);
    this.fangRight.position.set(-0.02, 0.012, 0.022);
    this.fangRight.rotation.z = Math.PI;
    this.fangRight.visible = false;
    this.mouthGroup.add(this.fangRight);

    // Fine expressive whiskers (3 per side)
    const whiskerGeo = new THREE.CylinderGeometry(0.004, 0.002, 0.16, 4);
    this.disposables.push(whiskerGeo);
    for (const side of [-1, 1]) {
      for (let w = 0; w < 3; w++) {
        const whisk = new THREE.Mesh(whiskerGeo, whiskerMat);
        whisk.position.set(side * 0.14, -0.05 + (w - 1) * 0.024, 0.22);
        whisk.rotation.z = side * (Math.PI * 0.48 + (w - 1) * 0.14);
        whisk.rotation.y = side * -0.22;
        this.headGroup.add(whisk);
      }
    }

    // Large Glossy Expressive Eyes
    const eyeGeo = new THREE.SphereGeometry(0.074, 18, 16);
    this.disposables.push(eyeGeo);

    this.eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeLeft.position.set(0.105, 0.025, 0.21);
    this.eyeLeft.rotation.y = 0.22;
    this.eyeLeft.scale.set(1.0, 1.04, 0.88);
    this.headGroup.add(this.eyeLeft);

    this.eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeRight.position.set(-0.105, 0.025, 0.21);
    this.eyeRight.rotation.y = -0.22;
    this.eyeRight.scale.set(1.0, 1.04, 0.88);
    this.headGroup.add(this.eyeRight);

    // --- Iconic Wide-Set Folded-Forward Scottish Fold Ears ---
    const outerEarGeo = new THREE.ConeGeometry(0.112, 0.195, 14);
    const earTipGeo = new THREE.SphereGeometry(0.068, 12, 10);
    const innerEarGeo = new THREE.SphereGeometry(0.056, 10, 8);
    this.disposables.push(outerEarGeo, earTipGeo, innerEarGeo);

    const buildFoldedEar = (side: -1 | 1): THREE.Group => {
      const earPivot = new THREE.Group();
      // Wide-set on upper-side crown so the round skull stays adorable
      earPivot.position.set(side * 0.19, 0.165, 0.025);

      // Folded snugly FORWARD (+X rot) and DOWNWARD toward cheek
      const foldHolder = new THREE.Group();
      foldHolder.rotation.set(0.95, side * 0.28, -side * 0.62);
      earPivot.add(foldHolder);

      // Outer rounded ear flap hugging down toward cheek
      const flap = new THREE.Mesh(outerEarGeo, furEarMat);
      flap.position.set(0, 0.05, 0.02);
      flap.scale.set(1.12, 0.92, 0.56);
      flap.castShadow = true;
      foldHolder.add(flap);

      // Rounded soft Scottish Fold ear cap/tip (removes sharp cone point)
      const cap = new THREE.Mesh(earTipGeo, furEarMat);
      cap.position.set(0, 0.09, 0.022);
      cap.scale.set(1.1, 0.72, 0.68);
      foldHolder.add(cap);

      // Subtle pink inner crease tucked underneath the forward fold
      const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
      inner.position.set(0, 0.04, 0.055);
      inner.scale.set(0.95, 0.8, 0.35);
      foldHolder.add(inner);

      return earPivot;
    };

    this.earLeft = buildFoldedEar(1);
    this.earRight = buildFoldedEar(-1);
    this.headGroup.add(this.earLeft, this.earRight);

    // --- 4 Articulated Legs & Cute Mitten Paws ---
    const upperLegGeo = new THREE.CapsuleGeometry(0.058, 0.13, 6, 12);
    const pawGeo = new THREE.SphereGeometry(0.068, 12, 10);
    this.disposables.push(upperLegGeo, pawGeo);

    const buildLeg = (x: number, y: number, z: number): THREE.Group => {
      const hip = new THREE.Group();
      hip.position.set(x, y, z);

      const limb = new THREE.Mesh(upperLegGeo, furBodyMat);
      limb.position.set(0, -0.095, 0);
      limb.castShadow = true;
      hip.add(limb);

      const paw = new THREE.Mesh(pawGeo, pawMat);
      paw.position.set(0, -0.185, 0.026);
      paw.scale.set(0.96, 0.68, 1.18);
      paw.castShadow = true;
      hip.add(paw);

      this.facingGroup.add(hip);
      return hip;
    };

    this.legFL = buildLeg(0.112, 0.23, 0.155);
    this.legFR = buildLeg(-0.112, 0.23, 0.155);
    this.legBL = buildLeg(0.122, 0.23, -0.165);
    this.legBR = buildLeg(-0.122, 0.23, -0.165);

    // --- 5-Segment Fluffy Spring-Physics Tail ---
    const segRadii = [0.072, 0.068, 0.064, 0.062, 0.072];
    const segLen = 0.125;
    let parentObj: THREE.Object3D = this.bodyGroup;

    for (let i = 0; i < 5; i++) {
      const segGroup = new THREE.Group();
      if (i === 0) {
        segGroup.position.set(0, 0.02, -0.245);
      } else {
        segGroup.position.set(0, 0, -segLen);
      }

      const segGeo = new THREE.SphereGeometry(segRadii[i], 12, 10);
      this.disposables.push(segGeo);
      const segMesh = new THREE.Mesh(
        segGeo,
        i === 4 && !isBeatriz ? creamMat : furTailMat,
      );
      segMesh.position.set(0, 0, -segLen * 0.5);
      segMesh.scale.set(0.92, 0.94, 1.38);
      segMesh.castShadow = true;
      segGroup.add(segMesh);

      parentObj.add(segGroup);
      this.tailSegments.push(segGroup);
      this.tailSegmentMeshes.push(segMesh);
      parentObj = segGroup;
    }

    // --- Soft Aura Halo Behind Kitten ---
    const auraGeo = new THREE.PlaneGeometry(1.45, 1.45);
    this.disposables.push(auraGeo);
    this.auraMat = new THREE.MeshBasicNodeMaterial({
      ...(haloTex ? { map: haloTex } : {}),
      color: spiritColor,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(this.auraMat);
    this.auraHalo = new THREE.Mesh(auraGeo, this.auraMat);
    this.auraHalo.position.set(0, 0.46, -0.26);
    this.pivotGroup.add(this.auraHalo);

    // --- Floating Ori-Style Spirit Wisp (Orbits Active Cat) ---
    this.wispGroup = new THREE.Group();
    this.wispGroup.position.set(0, 0.85, 0.15);
    this.root.add(this.wispGroup);

    const wispCoreGeo = new THREE.SphereGeometry(0.068, 14, 12);
    const wispCoreMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      emissive: spiritColor,
      emissiveIntensity: 2.8,
      roughness: 0.1,
    });
    const wispGlowGeo = new THREE.PlaneGeometry(0.46, 0.46);
    const wispGlowMat = new THREE.MeshBasicNodeMaterial({
      ...(wispHaloTex ? { map: wispHaloTex } : {}),
      color: spiritColor,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const moteGeo = new THREE.SphereGeometry(0.028, 8, 8);
    const moteMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      emissive: spiritSecondary,
      emissiveIntensity: 2.4,
    });
    this.disposables.push(
      wispCoreGeo,
      wispCoreMat,
      wispGlowGeo,
      wispGlowMat,
      moteGeo,
      moteMat,
    );

    this.wispGroup.add(new THREE.Mesh(wispCoreGeo, wispCoreMat));
    this.wispGroup.add(new THREE.Mesh(wispGlowGeo, wispGlowMat));
    this.wispMoteA = new THREE.Mesh(moteGeo, moteMat);
    this.wispMoteB = new THREE.Mesh(moteGeo, moteMat);
    this.wispGroup.add(this.wispMoteA, this.wispMoteB);

    // --- Crouch Boost Pulsing Upward Spring Rings ---
    this.boostRingGroup = new THREE.Group();
    this.boostRingGroup.visible = false;
    this.pivotGroup.add(this.boostRingGroup);

    const boostRingGeo = new THREE.TorusGeometry(0.5, 0.026, 8, 28);
    const boostRingMat = new THREE.MeshBasicNodeMaterial({
      color: spiritColor,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(boostRingGeo, boostRingMat);

    this.boostRingLower = new THREE.Mesh(boostRingGeo, boostRingMat);
    this.boostRingLower.rotation.x = Math.PI * 0.5;
    this.boostRingUpper = new THREE.Mesh(boostRingGeo, boostRingMat);
    this.boostRingUpper.rotation.x = Math.PI * 0.5;
    this.boostRingGroup.add(this.boostRingLower, this.boostRingUpper);

    // --- Spirit Bash 3D Directional Aim Arrow ---
    this.bashAimGroup = new THREE.Group();
    this.bashAimGroup.visible = false;
    this.root.add(this.bashAimGroup);

    const bashRingGeo = new THREE.TorusGeometry(0.68, 0.032, 8, 32);
    const bashArrowMat = new THREE.MeshStandardNodeMaterial({
      color: 0xffffff,
      emissive: spiritColor,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.85, 8);
    const coneGeo = new THREE.ConeGeometry(0.14, 0.34, 10);
    this.disposables.push(bashRingGeo, bashArrowMat, shaftGeo, coneGeo);

    const bashCircle = new THREE.Mesh(bashRingGeo, bashArrowMat);
    this.bashAimGroup.add(bashCircle);

    this.bashArrowPivot = new THREE.Group();
    this.bashAimGroup.add(this.bashArrowPivot);

    const shaft = new THREE.Mesh(shaftGeo, bashArrowMat);
    shaft.rotation.z = -Math.PI * 0.5;
    shaft.position.set(1.05, 0, 0.15);
    const tip = new THREE.Mesh(coneGeo, bashArrowMat);
    tip.rotation.z = -Math.PI * 0.5;
    tip.position.set(1.56, 0, 0.15);
    this.bashArrowPivot.add(shaft, tip);

    // --- Pooled Meow Acoustic Concentric Rings (2 rings, 0 allocations/frame) ---
    this.meowRingGroup = new THREE.Group();
    this.meowRingGroup.visible = false;
    this.root.add(this.meowRingGroup);

    const meowRingGeo = new THREE.TorusGeometry(0.42, 0.022, 8, 36);
    this.disposables.push(meowRingGeo);
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      // HDR luminance above bloom threshold (0.78)
      const ringCol = i === 0 ? spiritColor : spiritSecondary;
      mat.colorNode = color(ringCol).mul(float(isBeatriz ? 2.1 : 2.3));
      this.disposables.push(mat);

      const mesh = new THREE.Mesh(meowRingGeo, mat);
      mesh.position.set(0, 0.24, 0.16);
      this.meowRingGroup.add(mesh);
      this.meowRings.push(mesh);
      this.meowRingMats.push(mat);
    }

    // --- Pooled Growl / Snarl Jagged Pulse Ring (1 draw call) ---
    const growlGeo = createJaggedPulseGeometry(0.32, 0.62, 12);
    this.growlPulseMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.growlPulseMat.colorNode = color(isBeatriz ? 0xff7636 : 0xb394ff).mul(
      float(2.4),
    );
    this.disposables.push(growlGeo, this.growlPulseMat);

    this.growlPulseMesh = new THREE.Mesh(growlGeo, this.growlPulseMat);
    this.growlPulseMesh.position.set(0, 0.16, 0.18);
    this.growlPulseMesh.visible = false;
    this.root.add(this.growlPulseMesh);

    // --- Pooled 3-Claw Luminous Crescent Arc VFX (Additive HDR, 0.22s) ---
    this.attackClawGroup = new THREE.Group();
    this.attackClawGroup.visible = false;
    this.root.add(this.attackClawGroup);

    const clawOuterGeo = createClawCrescentGeometry(0.88, 0.082, Math.PI * 0.72, 20);
    const clawMidGeo = createClawCrescentGeometry(0.75, 0.105, Math.PI * 0.78, 20);
    const clawInnerGeo = createClawCrescentGeometry(0.62, 0.078, Math.PI * 0.68, 20);
    this.disposables.push(clawOuterGeo, clawMidGeo, clawInnerGeo);

    const clawMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // TSL slash reveal along uv.x driven by uAttackProgress (0 -> 1)
    const clawUv = uv();
    const headEdge = this.uAttackProgress.mul(1.35);
    const tailEdge = this.uAttackProgress.mul(1.35).sub(0.68);
    const leadMask = float(1.0).sub(
      smoothstep(headEdge.sub(0.1), headEdge.add(0.05), clawUv.x),
    );
    const trailMask = smoothstep(tailEdge.sub(0.12), tailEdge.add(0.18), clawUv.x);
    const widthCore = float(1.0).sub(clawUv.y.sub(0.5).abs().mul(2.0));
    const clawAlpha = clamp(
      leadMask.mul(trailMask).mul(smoothstep(0.0, 0.55, widthCore)).mul(this.uAttackOpacity),
      0.0,
      1.0,
    );
    const clawCoreCol = mix(
      color(isBeatriz ? 0xff7b29 : 0x87b8ff),
      color(isBeatriz ? 0xfff0c2 : 0xf0e4ff),
      smoothstep(0.2, 0.9, widthCore),
    );
    clawMat.colorNode = clawCoreCol.mul(float(2.65));
    clawMat.opacityNode = clawAlpha;
    this.disposables.push(clawMat);

    const clawGeos = [clawOuterGeo, clawMidGeo, clawInnerGeo];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(clawGeos[i], clawMat);
      m.position.z = 0.22 + (i - 1) * 0.03;
      this.attackClawGroup.add(m);
      this.attackClawMeshes.push(m);
    }

    // --- World-Space Downed Bleedout / Revive Radial Ring (TSL atan(y, x)) ---
    const downedRingGeo = new THREE.RingGeometry(0.56, 0.72, 48);
    const downedRingMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // RingGeometry UVs are centered at (0.5, 0.5). Using atan(-p.x, -p.y) places the
    // branch cut cleanly at 12 o'clock and sweeps 0 -> 1 clockwise!
    const ringCentered = uv().sub(vec2(0.5, 0.5));
    const angleNorm = atan(ringCentered.x.negate(), ringCentered.y.negate())
      .add(PI)
      .div(PI2);

    const bleedArc = float(1.0)
      .sub(
        smoothstep(
          this.uBleedoutRatio.sub(0.016),
          this.uBleedoutRatio.add(0.016),
          angleNorm,
        ),
      )
      .mul(step(0.004, this.uBleedoutRatio));

    const reviveArc = float(1.0)
      .sub(
        smoothstep(
          this.uReviveRatio.sub(0.016),
          this.uReviveRatio.add(0.016),
          angleNorm,
        ),
      )
      .mul(step(0.01, this.uReviveRatio));

    const catRingColor = color(spiritColor);
    const urgentRedColor = color(0xff263b);
    const reviveGoldColor = color(0x9effdb);
    const bleedColor = mix(catRingColor, urgentRedColor, this.uDownedUrgency);
    const finalRingColor = mix(bleedColor, reviveGoldColor, reviveArc);

    const hdrBoost = mix(
      float(1.45),
      float(2.45),
      max(this.uDownedUrgency, reviveArc),
    ).mul(this.uDownedPulse);

    const trackAlpha = float(0.2);
    const fillAlpha = max(bleedArc.mul(0.92), reviveArc.mul(0.98));

    downedRingMat.colorNode = finalRingColor.mul(hdrBoost);
    downedRingMat.opacityNode = clamp(max(trackAlpha, fillAlpha), 0.0, 1.0);
    this.disposables.push(downedRingGeo, downedRingMat);

    this.downedRingMesh = new THREE.Mesh(downedRingGeo, downedRingMat);
    this.downedRingMesh.position.set(0, 0.18, 0.34);
    this.downedRingMesh.visible = false;
    this.root.add(this.downedRingMesh);

    // Faint distress SOS halo wave when downed
    const distressGeo = new THREE.TorusGeometry(0.66, 0.016, 8, 36);
    this.distressRingMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.distressRingMat.colorNode = color(spiritColor).mul(float(1.6));
    this.disposables.push(distressGeo, this.distressRingMat);

    this.distressRingMesh = new THREE.Mesh(distressGeo, this.distressRingMat);
    this.distressRingMesh.position.set(0, 0.18, 0.3);
    this.distressRingMesh.visible = false;
    this.root.add(this.distressRingMesh);
  }

  public update(
    cat: CatRuntime,
    isActive: boolean,
    dt: number,
    time: number,
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.0001), 0.05);
    const isBeatriz = this.id === 'beatriz';

    // Detect fresh action VFX triggers cleanly regardless of Gameplay timer constants
    const actionChanged = cat.actionAnim !== this.lastActionAnim;
    const actionRetriggered =
      cat.actionAnim !== 'none' && cat.actionAnimTimer > this.lastActionTimer + 0.05;
    if (actionChanged || actionRetriggered) {
      if (cat.actionAnim === 'meow') {
        this.meowVfxTimer = MEOW_VFX_DURATION;
      } else if (cat.actionAnim === 'growl') {
        this.growlVfxTimer = GROWL_VFX_DURATION;
      } else if (cat.actionAnim === 'attack') {
        this.attackVfxTimer = ATTACK_VFX_DURATION;
        this.attackFacing = cat.facing;
      }
    }
    this.lastActionAnim = cat.actionAnim;
    this.lastActionTimer = cat.actionAnimTimer;

    if (this.meowVfxTimer > 0) this.meowVfxTimer = Math.max(0, this.meowVfxTimer - safeDt);
    if (this.growlVfxTimer > 0) this.growlVfxTimer = Math.max(0, this.growlVfxTimer - safeDt);
    if (this.attackVfxTimer > 0) this.attackVfxTimer = Math.max(0, this.attackVfxTimer - safeDt);

    // Smooth anti-clipping Z offset during social chase idle
    const targetZOffset =
      cat.idleSocialState === 'chase' ? (isBeatriz ? 0.42 : -0.42) : 0;
    this.currentZOffset +=
      (targetZOffset - this.currentZOffset) * (1 - Math.exp(-10 * safeDt));

    // Sync world root position
    this.root.position.set(cat.x, cat.y, this.currentZOffset);

    // Track actual damage taken for a readable emissive shimmer (never hide pivotGroup!)
    if (this.lastHp !== null && cat.hp < this.lastHp && cat.state !== 'downed') {
      this.hurtFlashTimer = 0.85;
    }
    this.lastHp = cat.hp;
    if (cat.state === 'cutscene' || cat.state === 'downed') {
      this.hurtFlashTimer = 0;
    } else if (this.hurtFlashTimer > 0) {
      this.hurtFlashTimer = Math.max(0, this.hurtFlashTimer - safeDt);
    }

    this.pivotGroup.visible = true;
    const hurtBoost =
      this.hurtFlashTimer > 0
        ? (0.5 + 0.5 * Math.sin(time * 28)) * 0.95 * (this.hurtFlashTimer / 0.85)
        : 0;
    for (let i = 0; i < this.hurtFlashMats.length; i++) {
      const entry = this.hurtFlashMats[i];
      entry.mat.emissiveIntensity = entry.baseEmissive + hurtBoost;
    }

    // Apply squash & stretch cleanly pivoted at the paws
    this.pivotGroup.scale.set(cat.scaleX, cat.scaleY, cat.scaleX);

    // Smooth 3/4 2.5D yaw so BOTH big eyes & folded ears shine toward the camera
    let targetYaw = cat.facing === 1 ? 1.18 : -1.18;
    if (cat.state === 'victory') {
      targetYaw = Math.sin(time * 3.2) * 0.45;
    } else if (cat.state === 'climbRope') {
      targetYaw = cat.facing === 1 ? 0.85 : -0.85;
    } else if (cat.state === 'climbTree') {
      targetYaw = cat.facing === 1 ? 0.62 : -0.62;
    } else if (cat.state === 'wallSlide') {
      targetYaw = cat.onWall === 1 ? 1.38 : -1.38;
    } else if (cat.state === 'downed') {
      targetYaw = cat.facing === 1 ? 0.65 : -0.65;
    } else if (cat.cutscenePose === 'lookAtHorizon') {
      targetYaw = 1.28;
    } else if (cat.cutscenePose === 'sleep') {
      targetYaw = isBeatriz ? 0.55 : -0.55;
    } else if (cat.cutscenePose === 'unisonMeow') {
      targetYaw = isBeatriz ? 0.72 : -0.72;
    }

    const yawLerp = 1 - Math.exp(-16 * safeDt);
    this.currentYaw += (targetYaw - this.currentYaw) * yawLerp;
    this.facingGroup.rotation.y = this.currentYaw;

    // Reset base pose offsets before applying state animation
    let bodyY = 0.34;
    let bodyZ = 0;
    let bodyPitch = 0;
    let bodyRoll = 0;
    let torsoScaleX = 0.98;
    let torsoScaleY = 0.92;
    let torsoScaleZ = 1.36;
    let headPitch = 0;
    let headRoll = 0;
    let flRotX = 0;
    let frRotX = 0;
    let blRotX = 0;
    let brRotX = 0;
    let earBounce = 0;
    let earFlatten = 0;
    let forcedEyeScaleY: number | null = null;
    let mouthOpen = 0;
    let showTongue = false;
    let tonguePhase = 0;
    let showFangs = false;
    let targetTailBristle = 1.0;

    const speedRatio = Math.min(1, Math.abs(cat.vx) / 8.4);

    switch (cat.state) {
      case 'idle': {
        const breath = Math.sin(time * 2.8 + (isBeatriz ? 0 : 1.7));
        bodyY = 0.34 + breath * 0.014;
        headPitch = breath * 0.04;
        headRoll = Math.sin(time * 1.4) * 0.05;
        earBounce = breath * 0.04;
        break;
      }

      case 'run': {
        // Snappy feline bounding gallop: front pair and back pair out of phase
        const phase = cat.animTime * 15.5;
        const frontSwing = Math.sin(phase);
        const backSwing = Math.sin(phase + Math.PI * 0.82);

        bodyY = 0.355 + Math.abs(Math.sin(phase)) * 0.055 * speedRatio;
        bodyPitch = 0.16 * speedRatio + Math.cos(phase) * 0.09 * speedRatio;
        headPitch = -0.1 * speedRatio + Math.sin(phase) * 0.06;

        flRotX = frontSwing * 0.85 * speedRatio;
        frRotX = Math.sin(phase + 0.32) * 0.85 * speedRatio;
        blRotX = backSwing * 0.9 * speedRatio;
        brRotX = Math.sin(phase + Math.PI * 0.82 + 0.32) * 0.9 * speedRatio;
        earBounce = Math.abs(Math.sin(phase)) * 0.14;
        break;
      }

      case 'jump':
      case 'bashLaunch': {
        const rise = Math.min(1, Math.max(0, cat.vy / 15));
        bodyY = 0.38;
        bodyPitch = -0.34 * rise;
        headPitch = 0.16 * rise;
        flRotX = -0.82;
        frRotX = -0.68;
        blRotX = 0.85;
        brRotX = 0.72;
        earBounce = -0.14;
        break;
      }

      case 'fall': {
        const fallRatio = Math.min(1, Math.max(0, -cat.vy / 16));
        bodyY = 0.36;
        bodyPitch = 0.28 * fallRatio;
        headPitch = -0.16 * fallRatio;
        flRotX = 0.55;
        frRotX = 0.45;
        blRotX = -0.5;
        brRotX = -0.4;
        earBounce = 0.16;
        break;
      }

      case 'wallSlide': {
        bodyY = 0.36;
        bodyPitch = -0.42;
        headPitch = 0.24;
        flRotX = -1.1;
        frRotX = -0.95;
        blRotX = -0.35;
        brRotX = -0.25;
        earBounce = 0.1;
        break;
      }

      case 'holdRope': {
        // Heroic braced counterweight pull
        const strain = Math.sin(time * 9.5) * 0.015;
        bodyY = 0.31;
        bodyPitch = -0.3 + strain;
        headPitch = 0.22;
        flRotX = -1.25;
        frRotX = -1.18;
        blRotX = 0.48;
        brRotX = 0.42;
        earBounce = -0.08;
        break;
      }

      case 'climbRope': {
        const climbPhase = cat.ropeClimbT * 38;
        bodyY = 0.38;
        bodyPitch = -0.58;
        headPitch = 0.42;
        flRotX = -1.05 + Math.sin(climbPhase) * 0.48;
        frRotX = -1.05 - Math.sin(climbPhase) * 0.48;
        blRotX = -0.35 - Math.sin(climbPhase) * 0.42;
        brRotX = -0.35 + Math.sin(climbPhase) * 0.42;
        bodyRoll = Math.sin(climbPhase) * 0.08;
        break;
      }

      case 'climbTree': {
        // Vertical body gripping the tree trunk, paws alternating with vertical climb
        const movingVert = Math.abs(cat.vy) > 0.15;
        const treePhase = movingVert
          ? cat.y * 6.5
          : cat.y * 6.5 + Math.sin(time * 3.2) * 0.08;
        const stepSwing = Math.sin(treePhase);
        bodyY = 0.42;
        bodyPitch = -1.18;
        headPitch = 0.68;
        headRoll = stepSwing * 0.08;
        bodyRoll = stepSwing * 0.1;
        flRotX = -1.18 + stepSwing * 0.52;
        frRotX = -1.18 - stepSwing * 0.52;
        blRotX = -0.52 - stepSwing * 0.46;
        brRotX = -0.52 + stepSwing * 0.46;
        earBounce = Math.abs(stepSwing) * 0.08;
        break;
      }

      case 'crouchBoost': {
        const pulse = Math.sin(time * 6.5) * 0.016;
        bodyY = 0.23 + pulse;
        bodyPitch = 0.08;
        headPitch = -0.14;
        flRotX = -0.62;
        frRotX = -0.62;
        blRotX = 0.68;
        brRotX = 0.68;
        earBounce = -0.18;
        break;
      }

      case 'bashAim': {
        const hover = Math.sin(time * 14) * 0.03;
        bodyY = 0.39 + hover;
        bodyPitch = -0.15;
        flRotX = -0.55;
        frRotX = -0.55;
        blRotX = 0.55;
        brRotX = 0.55;
        break;
      }

      case 'downed': {
        // Lying on side panting softly, weary half-closed eyes
        const urgentFactor = cat.bleedoutTimer <= BLEEDOUT_URGENT_SEC ? 1 : 0;
        const pantFreq = urgentFactor > 0 ? 7.8 : 4.6;
        const pant = Math.sin(time * pantFreq);
        bodyY = 0.18 + pant * 0.012;
        bodyPitch = 0.08;
        bodyRoll = cat.facing === 1 ? 1.15 : -1.15;
        torsoScaleY = 0.92 + pant * 0.055;
        torsoScaleX = 0.98 - pant * 0.03;
        headPitch = 0.2 + pant * 0.04;
        headRoll = (cat.facing === 1 ? -0.32 : 0.32);
        flRotX = -0.45;
        frRotX = -0.25;
        blRotX = 0.42;
        brRotX = 0.28;
        earFlatten = 0.34;
        forcedEyeScaleY = 0.18;
        mouthOpen = 0.28 + Math.max(0, pant) * 0.2;
        break;
      }

      case 'lickRevive': {
        // Affectionate lean down over sister with 4Hz tongue lapping
        const lickWave = Math.sin(time * Math.PI * 2 * 4.0);
        bodyY = 0.28;
        bodyPitch = 0.42;
        headPitch = 0.24 + lickWave * 0.16;
        headRoll = Math.sin(time * 3.1) * 0.08;
        flRotX = -0.32;
        frRotX = -0.24;
        blRotX = 0.36;
        brRotX = 0.36;
        earBounce = 0.06;
        forcedEyeScaleY = 0.42;
        mouthOpen = 0.45;
        showTongue = true;
        tonguePhase = lickWave;
        break;
      }

      case 'victory': {
        const hop = Math.abs(Math.sin(time * 6.4 + (isBeatriz ? 0 : 1.1)));
        bodyY = 0.34 + hop * 0.16;
        bodyPitch = -0.18 * hop;
        headRoll = Math.sin(time * 4.5) * 0.16;
        flRotX = -0.55 * hop;
        frRotX = -0.45 * hop;
        blRotX = 0.45 * hop;
        brRotX = 0.45 * hop;
        earBounce = hop * 0.18;
        break;
      }

      case 'cutscene': {
        const breath = Math.sin(time * 2.5 + (isBeatriz ? 0 : 1.4));
        bodyY = 0.34 + breath * 0.012;
        headPitch = breath * 0.03;
        break;
      }
    }

    // --- Autonomous Social Idle States (groom, playFight, chase) ---
    if (
      cat.idleSocialState !== 'none' &&
      cat.state !== 'downed' &&
      cat.state !== 'cutscene' &&
      cat.state !== 'lickRevive'
    ) {
      if (cat.idleSocialState === 'groom') {
        const isActor =
          cat.idleSocialRole === 'actor' ||
          (cat.idleSocialRole === 'none' && isBeatriz);
        if (isActor) {
          const lick = Math.sin(time * Math.PI * 2 * 3.8);
          bodyY = 0.3;
          bodyPitch = 0.32;
          headPitch = 0.22 + lick * 0.15;
          headRoll = Math.sin(time * 2.4) * 0.08;
          flRotX = -0.28;
          frRotX = -0.18;
          forcedEyeScaleY = 0.38;
          mouthOpen = 0.38;
          showTongue = true;
          tonguePhase = lick;
        } else {
          // Receiver loafing happily while being groomed
          const purr = Math.sin(time * 3.8);
          bodyY = 0.26 + purr * 0.01;
          bodyPitch = 0.06;
          headPitch = -0.08;
          headRoll = (isBeatriz ? -0.24 : 0.24) + purr * 0.08;
          flRotX = -0.42;
          frRotX = -0.42;
          blRotX = 0.5;
          brRotX = 0.5;
          forcedEyeScaleY = 0.2;
        }
      } else if (cat.idleSocialState === 'playFight') {
        const isPouncer =
          cat.idleSocialRole === 'actor' ||
          (cat.idleSocialRole === 'none' && isBeatriz);
        if (isPouncer) {
          // Beatriz leaps and bats playfully with front paws
          const hop = Math.abs(Math.sin(time * 5.2));
          const bat = Math.sin(time * 13.5);
          bodyY = 0.33 + hop * 0.14;
          bodyPitch = -0.16 + hop * 0.24;
          headPitch = 0.12 - hop * 0.15;
          headRoll = bat * 0.14;
          flRotX = -0.95 + bat * 0.5;
          frRotX = -0.82 - bat * 0.5;
          blRotX = 0.45 * hop;
          brRotX = 0.45 * hop;
          earBounce = hop * 0.16;
        } else {
          // Serena rolls joyfully belly-up batting paws in the air
          const wiggle = Math.sin(time * 4.4);
          const pawKick = Math.sin(time * 11.5);
          bodyY = 0.24;
          bodyRoll = (cat.facing === 1 ? 1 : -1) * (2.52 + wiggle * 0.2);
          bodyPitch = -0.08;
          headPitch = 0.14;
          headRoll = wiggle * 0.22;
          flRotX = -0.85 + pawKick * 0.42;
          frRotX = -0.85 - pawKick * 0.42;
          blRotX = 0.65 - pawKick * 0.36;
          brRotX = 0.65 + pawKick * 0.36;
          earBounce = 0.12;
        }
      } else if (cat.idleSocialState === 'chase') {
        // Animated joyful chase bounce even if momentarily slowed
        const chasePhase = time * 16.5 + (isBeatriz ? 0 : 1.3);
        if (cat.state === 'idle') {
          // Playful crouched play-bow ready to dart
          bodyY = 0.28 + Math.abs(Math.sin(chasePhase * 0.5)) * 0.05;
          bodyPitch = 0.28;
          headPitch = -0.24;
          flRotX = -0.7;
          frRotX = -0.7;
        } else {
          bodyY += 0.025;
          earBounce += 0.08;
        }
      }
    }

    // --- Expressive Cutscene Poses (9 official poses) ---
    let isUnisonMeowing = false;
    if (cat.cutscenePose !== 'none') {
      switch (cat.cutscenePose) {
        case 'sleep': {
          const sleepBreath = Math.sin(time * 1.65 + (isBeatriz ? 0 : 0.9));
          bodyY = 0.21 + sleepBreath * 0.012;
          bodyPitch = 0.12;
          bodyRoll = isBeatriz ? 0.36 : -0.36;
          torsoScaleY = 0.9 + sleepBreath * 0.04;
          headPitch = 0.36;
          headRoll = isBeatriz ? 0.28 : -0.28;
          flRotX = -0.58;
          frRotX = -0.52;
          blRotX = 0.68;
          brRotX = 0.62;
          earFlatten = 0.14;
          forcedEyeScaleY = 0.08;
          break;
        }

        case 'nuzzle': {
          const sway = Math.sin(time * 2.2);
          bodyY = 0.31;
          bodyPitch = 0.14;
          headPitch = 0.1 + sway * 0.06;
          headRoll = (isBeatriz ? 0.26 : -0.26) + sway * 0.14;
          flRotX = -0.18;
          frRotX = -0.14;
          forcedEyeScaleY = 0.22;
          break;
        }

        case 'cower': {
          const shiver = Math.sin(time * 28 + (isBeatriz ? 0 : 1.9)) * 0.035;
          bodyY = 0.21;
          bodyPitch = 0.16;
          bodyRoll = shiver;
          headPitch = -0.06;
          headRoll = shiver * 1.6;
          flRotX = -0.64;
          frRotX = -0.64;
          blRotX = 0.72;
          brRotX = 0.72;
          earFlatten = 0.54;
          forcedEyeScaleY = 1.12;
          break;
        }

        case 'headBunt': {
          const bunt = Math.sin(time * 2.8);
          bodyY = 0.32;
          bodyPitch = 0.22 + Math.max(0, bunt) * 0.12;
          headPitch = 0.34 + Math.max(0, bunt) * 0.1;
          headRoll = (isBeatriz ? 0.12 : -0.12);
          flRotX = -0.24;
          frRotX = -0.24;
          forcedEyeScaleY = 0.18;
          break;
        }

        case 'alertStance': {
          const ready = Math.sin(time * 4.5) * 0.012;
          bodyY = 0.32 + ready;
          bodyPitch = 0.14;
          headPitch = -0.15;
          flRotX = -0.35;
          frRotX = -0.2;
          blRotX = 0.32;
          brRotX = 0.22;
          earBounce = -0.12;
          forcedEyeScaleY = 1.08;
          break;
        }

        case 'lookAtHorizon': {
          const breeze = Math.sin(time * 2.1);
          bodyY = 0.35 + breeze * 0.01;
          bodyPitch = -0.08;
          headPitch = -0.22 + breeze * 0.04;
          headRoll = Math.sin(time * 1.2) * 0.04;
          earBounce = breeze * 0.07;
          break;
        }

        case 'unisonMeow': {
          isUnisonMeowing = true;
          const sing = Math.sin(time * 5.2) * 0.04;
          bodyY = 0.35 + Math.abs(sing) * 0.35;
          bodyPitch = -0.14;
          headPitch = -0.36 + sing;
          earBounce = -0.1;
          mouthOpen = 0.85 + sing * 1.4;
          break;
        }

        case 'snarl': {
          const shake = Math.sin(time * 32) * 0.03;
          bodyY = 0.42;
          bodyPitch = 0.14;
          bodyRoll = shake;
          torsoScaleY = 1.18;
          torsoScaleZ = 1.24;
          headPitch = 0.24;
          flRotX = -0.36;
          frRotX = -0.3;
          blRotX = 0.36;
          brRotX = 0.32;
          earFlatten = 0.6;
          forcedEyeScaleY = 0.62;
          mouthOpen = 0.72;
          showFangs = true;
          targetTailBristle = 1.45;
          break;
        }

        case 'lick': {
          const lickWave = Math.sin(time * Math.PI * 2 * 4.0);
          bodyY = 0.28;
          bodyPitch = 0.4;
          headPitch = 0.22 + lickWave * 0.16;
          headRoll = Math.sin(time * 2.8) * 0.08;
          flRotX = -0.28;
          frRotX = -0.22;
          forcedEyeScaleY = 0.36;
          mouthOpen = 0.44;
          showTongue = true;
          tonguePhase = lickWave;
          break;
        }
      }
    }

    // --- Expressive Action Animation Overlays (meow, growl, attack, lickRevive) ---
    if (cat.actionAnim === 'meow') {
      headPitch = -0.35;
      bodyPitch -= 0.08;
      earBounce -= 0.12;
      mouthOpen = Math.max(mouthOpen, 0.88);
    } else if (cat.actionAnim === 'growl') {
      // Iconic Halloween-cat arched back, flattened ears & bristled 5-segment tail!
      const shiver = Math.sin(time * 34) * 0.03;
      bodyY += 0.08;
      bodyPitch = 0.14;
      bodyRoll += shiver;
      torsoScaleY = 1.18;
      torsoScaleZ = 1.24;
      headPitch = 0.24;
      earFlatten = Math.max(earFlatten, 0.62);
      forcedEyeScaleY = 0.62;
      mouthOpen = Math.max(mouthOpen, 0.74);
      showFangs = true;
      targetTailBristle = 1.45;
    } else if (cat.actionAnim === 'attack') {
      const atkProgress =
        1 - Math.min(1, Math.max(0, this.attackVfxTimer / ATTACK_VFX_DURATION));
      const lunge = Math.sin(atkProgress * Math.PI);
      bodyZ = lunge * 0.14;
      bodyPitch += 0.22 * lunge;
      headPitch -= 0.08 * lunge;
      if (isBeatriz) {
        // Beatriz: bold forward ember slash
        flRotX = -1.42 * lunge + flRotX * (1 - lunge);
        frRotX = -0.65 * lunge + frRotX * (1 - lunge);
      } else {
        // Serena: graceful lunar spin-slash
        bodyRoll += (cat.facing === 1 ? -0.35 : 0.35) * lunge;
        flRotX = -1.25 * lunge + flRotX * (1 - lunge);
        frRotX = -1.25 * lunge + frRotX * (1 - lunge);
      }
      earFlatten = Math.max(earFlatten, 0.28 * lunge);
    } else if (cat.actionAnim === 'lickRevive' && cat.state !== 'lickRevive') {
      const lickWave = Math.sin(time * Math.PI * 2 * 4.0);
      bodyY = 0.28;
      bodyPitch = 0.42;
      headPitch = 0.24 + lickWave * 0.16;
      forcedEyeScaleY = 0.42;
      mouthOpen = 0.45;
      showTongue = true;
      tonguePhase = lickWave;
    }

    // Apply body, torso & head transforms
    this.bodyGroup.position.set(0, bodyY, bodyZ);
    this.bodyGroup.rotation.set(bodyPitch, 0, bodyRoll);
    this.torsoMesh.scale.set(torsoScaleX, torsoScaleY, torsoScaleZ);
    this.headGroup.rotation.set(headPitch, 0, headRoll);

    this.legFL.rotation.x = flRotX;
    this.legFR.rotation.x = frRotX;
    this.legBL.rotation.x = blRotX;
    this.legBR.rotation.x = brRotX;

    // Expressive Scottish Fold ear bounce & flattening (for growl / cower / downed)
    this.earLeft.rotation.set(earFlatten * 0.65, 0, earBounce - earFlatten * 0.55);
    this.earRight.rotation.set(earFlatten * 0.65, 0, -earBounce + earFlatten * 0.55);

    // Expressive mouth, animated 4Hz tongue & kitten fangs
    if (mouthOpen > 0.04) {
      this.mouthCavity.visible = true;
      this.mouthCavity.scale.set(
        0.82 + mouthOpen * 0.52,
        0.55 + mouthOpen * 0.85,
        0.52,
      );
    } else {
      this.mouthCavity.visible = false;
    }

    this.tongueMesh.visible = showTongue;
    if (showTongue) {
      const ext = 0.5 + 0.5 * tonguePhase; // 0..1 at 4Hz
      this.tongueMesh.position.set(0, -0.016 - ext * 0.018, 0.02 + ext * 0.032);
      this.tongueMesh.rotation.x = Math.PI * (0.28 + ext * 0.24);
      this.tongueMesh.scale.set(1.05, 0.85 + ext * 0.45, 0.55);
    }

    this.fangLeft.visible = showFangs;
    this.fangRight.visible = showFangs;

    // Natural occasional kitten eye blinks (overridden by downed/sleep/lick/growl expressions)
    this.blinkTimer -= safeDt;
    if (this.blinkTimer <= -0.13) {
      this.blinkTimer = 2.8 + (Math.sin(time * 7.3) + 1) * 1.4;
    }
    const isBlinking =
      forcedEyeScaleY === null &&
      this.blinkTimer <= 0 &&
      cat.state !== 'bashAim' &&
      cat.state !== 'holdRope';
    const eyeScaleY = forcedEyeScaleY !== null ? forcedEyeScaleY : isBlinking ? 0.1 : 1.04;
    this.eyeLeft.scale.y = eyeScaleY;
    this.eyeRight.scale.y = eyeScaleY;

    // --- 5-Segment Fluffy Spring-Physics Tail (with bristling for Growl/Snarl) ---
    const isGrowling = cat.actionAnim === 'growl' || cat.cutscenePose === 'snarl';
    const targetTailPitch = isGrowling
      ? 0.92
      : cat.state === 'downed'
        ? -0.25
        : cat.state === 'climbTree'
          ? -0.75
          : cat.cutscenePose === 'sleep'
            ? -0.18
            : cat.cutscenePose === 'cower'
              ? -0.68
              : cat.state === 'victory'
                ? 0.55
                : cat.state === 'crouchBoost'
                  ? 0.45
                  : cat.state === 'fall'
                    ? 0.65
                    : cat.state === 'jump' || cat.state === 'bashLaunch'
                      ? -0.35
                      : 0.28 - speedRatio * 0.32;

    const targetTailYaw =
      cat.cutscenePose === 'sleep'
        ? (isBeatriz ? 0.55 : -0.55)
        : Math.sin(
            time * (cat.state === 'victory' || isGrowling ? 8.5 : 3.2) +
              (isBeatriz ? 0 : 2),
          ) *
          (cat.state === 'idle' || cat.state === 'victory' ? 0.24 : 0.12);

    const springK = 52;
    const damp = 8.5;
    this.tailPitchVel +=
      ((targetTailPitch - this.tailPitch) * springK - this.tailPitchVel * damp) * safeDt;
    this.tailPitch += this.tailPitchVel * safeDt;

    this.tailYawVel +=
      ((targetTailYaw - this.tailYaw) * springK - this.tailYawVel * damp) * safeDt;
    this.tailYaw += this.tailYawVel * safeDt;

    this.tailBristle +=
      (targetTailBristle - this.tailBristle) * (1 - Math.exp(-16 * safeDt));

    for (let i = 0; i < this.tailSegments.length; i++) {
      const seg = this.tailSegments[i];
      const wave = Math.sin(time * 5.2 - i * 0.65) * 0.065;
      seg.rotation.x = this.tailPitch * (i === 0 ? 0.9 : 0.45) + wave * 0.4;
      seg.rotation.y = this.tailYaw * (0.45 + i * 0.14) + wave;

      // Bristle all 5 tail segments smoothly up to 1.45x when growling/snarling
      const segMesh = this.tailSegmentMeshes[i];
      segMesh.scale.set(
        0.92 * this.tailBristle,
        0.94 * this.tailBristle,
        1.38 * (1 + (this.tailBristle - 1) * 0.22),
      );
    }

    // --- Pooled Meow Acoustic Concentric Rings (2 rings) ---
    if (isUnisonMeowing) {
      this.unisonMeowAccum += safeDt;
      if (this.unisonMeowAccum >= 1.05) {
        this.unisonMeowAccum = 0;
        this.meowVfxTimer = MEOW_VFX_DURATION;
      }
    } else {
      this.unisonMeowAccum = 0;
    }

    if (this.meowVfxTimer > 0) {
      this.meowRingGroup.visible = true;
      const elapsedMeow = MEOW_VFX_DURATION - this.meowVfxTimer;
      const baseT = Math.min(1, Math.max(0, elapsedMeow / MEOW_VFX_DURATION));
      // Beatriz: amber short & firm; Serena: lilac wide & shimmering
      const maxRadiusScale = isBeatriz ? 2.45 : 3.35;
      const mouthOffsetX = cat.facing * 0.26;

      for (let i = 0; i < this.meowRings.length; i++) {
        const ringT = Math.min(1, Math.max(0, (baseT - i * 0.18) / (1 - i * 0.18)));
        const ring = this.meowRings[i];
        const mat = this.meowRingMats[i];
        if (ringT <= 0.001 || ringT >= 0.999) {
          ring.visible = false;
        } else {
          ring.visible = true;
          const easeOut = 1 - Math.pow(1 - ringT, 2.3);
          const shimmer = isBeatriz ? 1.0 : 1.0 + Math.sin(time * 28 + i * 2) * 0.05;
          const sc = (0.35 + easeOut * maxRadiusScale) * shimmer;
          ring.position.set(mouthOffsetX, 0.28, 0.18 + i * 0.02);
          ring.scale.set(sc, sc * (isBeatriz ? 0.92 : 1.02), 1);
          mat.opacity = Math.pow(1 - ringT, 1.55) * (i === 0 ? 0.92 : 0.72);
        }
      }
    } else {
      this.meowRingGroup.visible = false;
    }

    // --- Pooled Growl / Snarl Jagged Pulse ---
    if (this.growlVfxTimer > 0) {
      this.growlPulseMesh.visible = true;
      const t = 1 - Math.min(1, Math.max(0, this.growlVfxTimer / GROWL_VFX_DURATION));
      const ease = 1 - Math.pow(1 - t, 2.8);
      const sc = 0.55 + ease * 2.1;
      this.growlPulseMesh.position.set(cat.facing * 0.18, 0.16, 0.2);
      this.growlPulseMesh.scale.set(sc, sc * 0.88, 1);
      this.growlPulseMesh.rotation.z = t * 0.45 + Math.sin(time * 48) * 0.08;
      this.growlPulseMat.opacity = Math.pow(1 - t, 1.45) * 0.95;
    } else {
      this.growlPulseMesh.visible = false;
    }

    // --- Pooled 3-Claw Luminous Crescent Arc VFX (0.22s) ---
    if (this.attackVfxTimer > 0) {
      this.attackClawGroup.visible = true;
      const t = 1 - Math.min(1, Math.max(0, this.attackVfxTimer / ATTACK_VFX_DURATION));
      this.uAttackProgress.value = t;
      this.uAttackOpacity.value = Math.sin(t * Math.PI) * 1.0;

      const dir = this.attackFacing;
      if (isBeatriz) {
        // Beatriz: fierce horizontal/diagonal ember front claw slash
        this.attackClawGroup.position.set(dir * 0.48, 0.08, 0.22);
        this.attackClawGroup.scale.set(dir * 1.08, 1.0, 1.0);
        this.attackClawGroup.rotation.set(0.18, 0, -0.35 + t * 0.65);
      } else {
        // Serena: graceful sweeping lunar spin crescent
        this.attackClawGroup.position.set(dir * 0.22, 0.1, 0.24);
        this.attackClawGroup.scale.set(dir * 1.15, 1.12, 1.0);
        this.attackClawGroup.rotation.set(-0.22, 0, -1.1 + t * 2.6);
      }
    } else {
      this.attackClawGroup.visible = false;
      this.uAttackOpacity.value = 0;
    }

    // --- World-Space Downed Bleedout / Revive TSL Ring (atan(y, x)) ---
    const isDowned = cat.state === 'downed';
    this.downedRingMesh.visible = isDowned;
    this.distressRingMesh.visible = isDowned;
    if (isDowned) {
      const bleedRatio = Math.min(
        1,
        Math.max(0, cat.bleedoutTimer / BLEEDOUT_MAX_SEC),
      );
      const reviveRatio = Math.min(1, Math.max(0, cat.reviveProgress));
      const isUrgent =
        cat.bleedoutTimer <= BLEEDOUT_URGENT_SEC && reviveRatio < 0.02;
      const urgentPulse = isUrgent ? 0.55 + 0.45 * Math.sin(time * 16) : 0;

      this.uBleedoutRatio.value = bleedRatio;
      this.uReviveRatio.value = reviveRatio;
      this.uDownedUrgency.value = isUrgent ? 0.5 + 0.5 * urgentPulse : 0;
      this.uDownedPulse.value = isUrgent
        ? 0.95 + 0.45 * urgentPulse
        : reviveRatio > 0.01
          ? 1.15 + Math.sin(time * 10) * 0.15
          : 0.92 + Math.sin(time * 3.8) * 0.08;

      const ringScale = isUrgent ? 1.0 + urgentPulse * 0.09 : 1.0;
      this.downedRingMesh.scale.setScalar(ringScale);

      // Gentle distress SOS ripple expanding outward
      const sosT = (time * (isUrgent ? 1.35 : 0.72)) % 1;
      const sosScale = 0.85 + sosT * 1.35;
      this.distressRingMesh.scale.setScalar(sosScale);
      this.distressRingMat.opacity = (1 - sosT) * (isUrgent ? 0.62 : 0.32);
    }

    // --- Floating Ori-Style Spirit Wisp Above Active Cat ---
    const targetWispScale =
      isActive && cat.state !== 'downed' && cat.state !== 'cutscene' ? 1.0 : 0.0;
    this.wispScale += (targetWispScale - this.wispScale) * (1 - Math.exp(-10 * safeDt));
    this.wispGroup.visible = this.wispScale > 0.02;
    if (this.wispGroup.visible) {
      const orbitAngle = time * 2.4;
      const wispX = -cat.facing * 0.34 + Math.cos(orbitAngle) * 0.18;
      const wispY = 0.86 + Math.sin(time * 3.6) * 0.08;
      const wispZ = 0.12 + Math.sin(orbitAngle) * 0.22;
      this.wispGroup.position.set(wispX, wispY, wispZ);
      this.wispGroup.scale.setScalar(this.wispScale);

      this.wispMoteA.position.set(
        Math.cos(time * 5.4) * 0.14,
        Math.sin(time * 5.4) * 0.11,
        Math.sin(time * 3.8) * 0.1,
      );
      this.wispMoteB.position.set(
        Math.cos(time * 4.6 + Math.PI) * 0.16,
        Math.sin(time * 6.2 + 1.2) * 0.1,
        Math.cos(time * 4.2) * 0.1,
      );
    }

    // --- Spirit Aura & Collar Glow Intensity ---
    const auraPulse = 0.85 + Math.sin(time * 3.8) * 0.15;
    const isSpecialGlow =
      isActive ||
      cat.state === 'bashAim' ||
      cat.state === 'bashLaunch' ||
      cat.state === 'crouchBoost' ||
      cat.state === 'lickRevive' ||
      cat.state === 'victory' ||
      isUnisonMeowing;

    if (isDowned) {
      this.auraMat.opacity = 0.14 * auraPulse;
      this.auraHalo.scale.setScalar(0.72 * auraPulse);
      this.collarMat.emissiveIntensity = 0.45;
    } else {
      this.auraMat.opacity = (isSpecialGlow ? 0.56 : 0.24) * auraPulse;
      const haloScale = isSpecialGlow ? 1.12 : 0.85;
      this.auraHalo.scale.setScalar(haloScale * auraPulse);
      this.collarMat.emissiveIntensity =
        isUnisonMeowing || cat.state === 'lickRevive'
          ? 2.8
          : isActive
            ? 2.1
            : 1.15;
    }

    // --- Crouch Boost Pulsing Spring Rings ---
    const showBoost = cat.state === 'crouchBoost';
    this.boostRingGroup.visible = showBoost;
    if (showBoost) {
      const cycleA = (time * 1.65) % 1;
      const cycleB = (time * 1.65 + 0.5) % 1;
      this.boostRingLower.position.y = 0.16 + cycleA * 0.65;
      this.boostRingLower.scale.setScalar(0.82 + cycleA * 0.32);
      this.boostRingUpper.position.y = 0.16 + cycleB * 0.65;
      this.boostRingUpper.scale.setScalar(0.82 + cycleB * 0.32);
    }

    // --- Spirit Bash 3D Aim Arrow (rendered around target by LevelVisuals) ---
    this.bashAimGroup.visible = false;
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
