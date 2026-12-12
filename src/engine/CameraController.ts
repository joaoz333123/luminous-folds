import * as THREE from 'three/webgpu';
import type { CatRuntime, LevelData } from '../types.ts';

const BASE_ZOOM_Z = 14.5;
const MAX_COOP_ZOOM_Z = 19.5;
const COOP_FRAME_DIST = 14.0;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export class CameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bounds: LevelData['worldBounds'];

  private currentX = 0;
  private currentY = 2;
  private currentZ = BASE_ZOOM_Z;

  private lookAheadX = 0;
  private lookAheadY = 0;
  private shakeIntensity = 0;
  private shakeTime = 0;
  private initialized = false;

  constructor(camera: THREE.PerspectiveCamera, bounds: LevelData['worldBounds']) {
    this.camera = camera;
    this.bounds = bounds;
    this.currentX = clamp(bounds.minX + 8, bounds.minX, bounds.maxX);
    this.currentY = clamp(bounds.minY + 6, bounds.minY, bounds.maxY);
    this.currentZ = BASE_ZOOM_Z;
  }

  public triggerShake(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity <= 0) return;
    this.shakeIntensity = Math.min(1.6, Math.max(this.shakeIntensity, intensity));
  }

  public snapTo(x: number, y: number): void {
    this.currentZ = BASE_ZOOM_Z;
    const clamped = this.clampToBounds(x, y, this.currentZ);
    this.currentX = clamped.x;
    this.currentY = clamped.y;
    this.lookAheadX = 0;
    this.lookAheadY = 0;
    this.shakeIntensity = 0;
    this.initialized = true;

    this.camera.position.set(this.currentX, this.currentY, this.currentZ);
    this.camera.rotation.z = 0;
    this.camera.lookAt(this.currentX, this.currentY - 0.18, 0);
  }

  public update(
    dt: number,
    activeCat: CatRuntime,
    partnerCat: CatRuntime,
    isTitleScreen: boolean,
    time: number
  ): void {
    const safeDt = clamp(dt, 0.0001, 0.1);

    if (!this.initialized) {
      this.snapTo(activeCat.x, activeCat.y + 1.3);
    }

    let targetX: number;
    let targetY: number;
    let targetZ: number;

    if (isTitleScreen) {
      // Gentle scenic Ori title framing drifting serenely around the starting glade
      const midX = (activeCat.x + partnerCat.x) * 0.5 + 2.4;
      const midY = (activeCat.y + partnerCat.y) * 0.5 + 2.4;
      const driftX = Math.sin(time * 0.24) * 2.2 + Math.cos(time * 0.13) * 0.7;
      const driftY = Math.sin(time * 0.31 + 0.8) * 0.65;
      targetX = midX + driftX;
      targetY = midY + driftY;
      targetZ = 16.0 + Math.sin(time * 0.19) * 0.9;
    } else {
      const dx = partnerCat.x - activeCat.x;
      const dy = partnerCat.y - activeCat.y;
      const dist = Math.hypot(dx, dy);

      const ropeCoopActive =
        activeCat.holdingRopeId !== null ||
        partnerCat.holdingRopeId !== null ||
        activeCat.climbingRopeId !== null ||
        partnerCat.climbingRopeId !== null;

      const boostOrBashActive =
        activeCat.isBoostPad ||
        partnerCat.isBoostPad ||
        activeCat.state === 'bashAim' ||
        activeCat.state === 'bashLaunch';

      // Smooth velocity & facing look-ahead
      const desiredLookAheadX =
        activeCat.facing * 1.9 + clamp(activeCat.vx * 0.26, -2.4, 2.4);
      const desiredLookAheadY =
        1.35 +
        clamp(activeCat.vy * 0.12, -1.6, 1.35) +
        (ropeCoopActive ? 0.9 : 0);

      const lookDamp = 1 - Math.exp(-safeDt * 4.2);
      this.lookAheadX = lerp(this.lookAheadX, desiredLookAheadX, lookDamp);
      this.lookAheadY = lerp(this.lookAheadY, desiredLookAheadY, lookDamp);

      // Co-op intelligent framing when both kittens are within ~14 units (or slightly wider during rope co-op)
      const effectiveCoopDist = ropeCoopActive ? COOP_FRAME_DIST + 2.5 : COOP_FRAME_DIST;
      const withinCoopRange = dist <= effectiveCoopDist;

      if (withinCoopRange) {
        // Fade out co-op blend cleanly near outer edge so transition never snaps
        const coopInfluence = 1 - smoothstep(effectiveCoopDist - 2.6, effectiveCoopDist, dist);
        const partnerWeight = (ropeCoopActive ? 0.46 : 0.34) * coopInfluence;

        const focusX = lerp(activeCat.x + this.lookAheadX, (activeCat.x + partnerCat.x) * 0.5 + this.lookAheadX * 0.45, partnerWeight * 1.6);
        const focusY = lerp(activeCat.y + this.lookAheadY, (activeCat.y + partnerCat.y) * 0.5 + this.lookAheadY * 0.85, partnerWeight * 1.5);

        // Compute zoom based on separation and active co-op mechanics
        const horizSpan = Math.abs(dx);
        const vertSpan = Math.abs(dy);
        const separationFactor = clamp(Math.max(horizSpan / 11.5, vertSpan / 6.2), 0, 1);

        let desiredZoom = lerp(BASE_ZOOM_Z, MAX_COOP_ZOOM_Z, separationFactor * coopInfluence);
        if (ropeCoopActive) {
          desiredZoom = Math.max(desiredZoom, lerp(16.6, MAX_COOP_ZOOM_Z, separationFactor));
        } else if (boostOrBashActive) {
          desiredZoom = Math.max(desiredZoom, 15.8);
        }

        targetX = focusX;
        targetY = focusY;
        targetZ = clamp(desiredZoom, BASE_ZOOM_Z, MAX_COOP_ZOOM_Z);
      } else {
        // Solo framing on active kitten with subtle speed zoom-out
        const speed = Math.hypot(activeCat.vx, activeCat.vy);
        const speedZoom = smoothstep(5.5, 16.0, speed) * 1.15;
        targetX = activeCat.x + this.lookAheadX;
        targetY = activeCat.y + this.lookAheadY;
        targetZ = clamp(
          BASE_ZOOM_Z + speedZoom + (boostOrBashActive ? 1.0 : 0),
          BASE_ZOOM_Z,
          MAX_COOP_ZOOM_Z
        );
      }
    }

    // Clamp target within world bounds using the anticipated zoom depth
    const clampedTarget = this.clampToBounds(targetX, targetY, targetZ);

    // Smooth exponential damping
    const posRate = isTitleScreen ? 1.6 : 5.4;
    const zoomRate = isTitleScreen ? 1.4 : 3.1;
    const posAlpha = 1 - Math.exp(-safeDt * posRate);
    const zoomAlpha = 1 - Math.exp(-safeDt * zoomRate);

    this.currentX = lerp(this.currentX, clampedTarget.x, posAlpha);
    this.currentY = lerp(this.currentY, clampedTarget.y, posAlpha);
    this.currentZ = lerp(this.currentZ, targetZ, zoomAlpha);

    // Ensure post-damped coordinates respect bounds smoothly
    const clampedNow = this.clampToBounds(this.currentX, this.currentY, this.currentZ);
    this.currentX = clampedNow.x;
    this.currentY = clampedNow.y;

    // Camera shake trauma decay
    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (this.shakeIntensity > 0.001) {
      this.shakeTime += safeDt * 42;
      const amp = this.shakeIntensity * this.shakeIntensity * 0.72;
      shakeX = (Math.sin(this.shakeTime * 1.17) + Math.cos(this.shakeTime * 2.31) * 0.5) * amp;
      shakeY = (Math.cos(this.shakeTime * 1.43) + Math.sin(this.shakeTime * 2.71) * 0.5) * amp * 0.85;
      shakeRoll = Math.sin(this.shakeTime * 1.9) * amp * 0.025;
      this.shakeIntensity *= Math.exp(-safeDt * 9.2);
      if (this.shakeIntensity < 0.002) {
        this.shakeIntensity = 0;
      }
    }

    // Apply subtle 2.5D parallax angle via lookAt target offset
    const subtleLeadX = isTitleScreen ? Math.sin(time * 0.18) * 0.45 : clamp(this.lookAheadX * 0.09, -0.32, 0.32);

    this.camera.position.set(
      this.currentX + shakeX,
      this.currentY + shakeY,
      this.currentZ
    );
    this.camera.lookAt(
      this.currentX + subtleLeadX + shakeX * 0.35,
      this.currentY - 0.18 + shakeY * 0.35,
      0
    );
    if (shakeRoll !== 0) {
      this.camera.rotateZ(shakeRoll);
    }
  }

  private clampToBounds(x: number, y: number, z: number): { x: number; y: number } {
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const visibleHalfH = Math.tan(vFovRad * 0.5) * z;
    const aspect = Number.isFinite(this.camera.aspect) && this.camera.aspect > 0 ? this.camera.aspect : 16 / 9;
    const visibleHalfW = visibleHalfH * aspect;

    // Keep soft playable margins inside world bounds while allowing graceful framing
    const marginX = Math.min(visibleHalfW * 0.58, (this.bounds.maxX - this.bounds.minX) * 0.45);
    const marginBottom = Math.min(visibleHalfH * 0.46, (this.bounds.maxY - this.bounds.minY) * 0.38);
    const marginTop = Math.min(visibleHalfH * 0.48, (this.bounds.maxY - this.bounds.minY) * 0.38);

    const minX = this.bounds.minX + marginX;
    const maxX = this.bounds.maxX - marginX;
    const minY = this.bounds.minY + marginBottom;
    const maxY = this.bounds.maxY - marginTop;

    return {
      x: minX <= maxX ? clamp(x, minX, maxX) : (this.bounds.minX + this.bounds.maxX) * 0.5,
      y: minY <= maxY ? clamp(y, minY, maxY) : (this.bounds.minY + this.bounds.maxY) * 0.5,
    };
  }
}
