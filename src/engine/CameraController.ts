import * as THREE from 'three/webgpu';
import type { CatId, CatRuntime, CutsceneCameraOverride, LevelData } from '../types.ts';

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
  private currentLookX = 0;
  private currentLookY = 2;

  private shakeIntensity = 0;
  private shakeTime = 0;
  private initialized = false;
  private cutsceneOverride: CutsceneCameraOverride | null = null;

  constructor(camera: THREE.PerspectiveCamera, bounds: LevelData['worldBounds']) {
    this.camera = camera;
    this.bounds = bounds;
    this.currentX = clamp(bounds.minX + 8, bounds.minX, bounds.maxX);
    this.currentY = clamp(bounds.minY + 6, bounds.minY, bounds.maxY);
    this.currentZ = BASE_ZOOM_Z;
    this.currentLookX = this.currentX;
    this.currentLookY = this.currentY;
  }

  public triggerShake(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity <= 0) return;
    this.shakeIntensity = Math.min(1.6, Math.max(this.shakeIntensity, intensity));
  }

  public setCutsceneOverride(override: CutsceneCameraOverride | null): void {
    this.cutsceneOverride = override;
  }

  public snapTo(x: number, y: number): void {
    if (this.cutsceneOverride) return;
    this.currentZ = BASE_ZOOM_Z;
    const clamped = this.clampToBounds(x, y, this.currentZ);
    this.currentX = clamped.x;
    this.currentY = clamped.y;
    this.currentLookX = clamped.x;
    this.currentLookY = clamped.y;
    this.applyToCamera(0);
    this.initialized = true;
  }

  public update(
    dt: number,
    time: number,
    beatriz: CatRuntime,
    serena: CatRuntime,
    activeCatId?: CatId,
    isTitle = false
  ): void {
    const safeDt = clamp(dt, 0.0001, 0.1);

    if (this.cutsceneOverride) {
      const spd = this.cutsceneOverride.lerpSpeed ?? 1.8;
      const lp = 1 - Math.exp(-spd * safeDt);
      this.currentX = lerp(this.currentX, this.cutsceneOverride.x, lp);
      this.currentY = lerp(this.currentY, this.cutsceneOverride.y, lp);
      this.currentZ = lerp(this.currentZ, this.cutsceneOverride.z, lp);
      this.currentLookX = lerp(this.currentLookX, this.cutsceneOverride.lookX, lp);
      this.currentLookY = lerp(this.currentLookY, this.cutsceneOverride.lookY, lp);
    } else {
      const activeCat =
        activeCatId === 'serena'
          ? serena
          : activeCatId === 'beatriz'
            ? beatriz
            : beatriz.idleTimer <= serena.idleTimer
              ? beatriz
              : serena;
      const partnerCat = activeCat.id === 'beatriz' ? serena : beatriz;

      let targetX = activeCat.x;
      let targetY = activeCat.y + 1.2;
      let targetZ = BASE_ZOOM_Z;

      const dx = Math.abs(activeCat.x - partnerCat.x);
      const dy = Math.abs(activeCat.y - partnerCat.y);
      const dist = Math.hypot(dx, dy);

      if (isTitle) {
        targetX = (beatriz.x + serena.x) * 0.5 + Math.sin(time * 0.45) * 0.6;
        targetY = (beatriz.y + serena.y) * 0.5 + 1.6 + Math.cos(time * 0.35) * 0.18;
        targetZ = BASE_ZOOM_Z - 1.2;
      } else if (dist <= COOP_FRAME_DIST) {
        const blend = 1 - smoothstep(COOP_FRAME_DIST * 0.65, COOP_FRAME_DIST, dist);
        targetX = lerp(activeCat.x, (beatriz.x + serena.x) * 0.5, blend * 0.55);
        targetY = lerp(activeCat.y, (beatriz.y + serena.y) * 0.5, blend * 0.45) + 1.2;
        if (dist > COOP_FRAME_DIST * 0.45) {
          const extra = (dist - COOP_FRAME_DIST * 0.45) * 0.58;
          targetZ = clamp(BASE_ZOOM_Z + extra, BASE_ZOOM_Z, MAX_COOP_ZOOM_Z);
        }
      }

      if (!isTitle) {
        const speed = Math.abs(activeCat.vx);
        if (speed > 2.2) {
          targetX += activeCat.facing * clamp((speed - 2.2) * 0.35, 0, 3.2);
        }
      }

      const clamped = this.clampToBounds(targetX, targetY, targetZ);

      const fastLerp = 1 - Math.exp(-6.5 * safeDt);
      const slowLerp = 1 - Math.exp(-3.6 * safeDt);

      this.currentX = lerp(this.currentX, clamped.x, this.initialized ? slowLerp : 1);
      this.currentY = lerp(this.currentY, clamped.y, this.initialized ? slowLerp : 1);
      this.currentZ = lerp(this.currentZ, clamped.z, this.initialized ? fastLerp : 1);
      this.currentLookX = lerp(this.currentLookX, this.currentX, this.initialized ? fastLerp : 1);
      this.currentLookY = lerp(this.currentLookY, this.currentY, this.initialized ? fastLerp : 1);
    }

    if (this.shakeIntensity > 0) {
      this.shakeTime += safeDt * 38;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - safeDt * 2.2);
    }

    this.applyToCamera(time);
    this.initialized = true;
  }

  private clampToBounds(x: number, y: number, z: number): { x: number, y: number, z: number } {
    const halfFovRad = (this.camera.fov * 0.5 * Math.PI) / 180;
    const halfHeight = Math.tan(halfFovRad) * z;
    const halfWidth = halfHeight * this.camera.aspect;

    const minX = this.bounds.minX + halfWidth;
    const maxX = this.bounds.maxX - halfWidth;
    const cx = minX < maxX ? clamp(x, minX, maxX) : (this.bounds.minX + this.bounds.maxX) * 0.5;

    const minY = this.bounds.minY + halfHeight - 1.5;
    const maxY = this.bounds.maxY - halfHeight;
    const cy = minY < maxY ? clamp(y, minY, maxY) : (this.bounds.minY + this.bounds.maxY) * 0.5;

    return { x: cx, y: cy, z };
  }

  private applyToCamera(time: number): void {
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0) {
      const amt = this.shakeIntensity * this.shakeIntensity * 0.14;
      sx = (Math.sin(this.shakeTime) + Math.cos(this.shakeTime * 1.3)) * amt;
      sy = (Math.cos(this.shakeTime * 1.1) + Math.sin(this.shakeTime * 1.5)) * amt;
    }

    this.camera.position.set(this.currentX + sx, this.currentY + sy, this.currentZ);
    this.camera.lookAt(this.currentLookX + sx, this.currentLookY + sy, 0);
  }

  public getPos(): { x: number, y: number } {
    return { x: this.currentX, y: this.currentY };
  }
}
