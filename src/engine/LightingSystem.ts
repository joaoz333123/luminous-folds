import * as THREE from 'three/webgpu';
import type { LevelData, Vec2, ZoneDef } from '../types.ts';

interface BounceAnchor {
  id: string;
  x: number;
  y: number;
  z: number;
  color: THREE.Color;
  baseIntensity: number;
  distance: number;
  pulseSpeed: number;
  pulseAmp: number;
  phase: number;
  priorityBias: number;
  isSanctuary?: boolean;
}

interface PooledBounceLight {
  light: THREE.PointLight;
  assignedAnchorId: string | null;
  currentIntensity: number;
  targetColor: THREE.Color;
}

interface FlashLight {
  id: string;
  active: boolean;
  x: number;
  y: number;
  color: THREE.Color;
  intensity: number;
  durationSec: number;
  timer: number;
}

interface ScoredAnchor {
  id: string;
  x: number;
  y: number;
  z: number;
  col: THREE.Color;
  dist: number;
  instIntensity: number;
  score: number;
}

const BOUNCE_POOL_SIZE = 8;
const BOUNCE_ACTIVE_RANGE = 30;
const BOUNCE_FADE_START = 19;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export class LightingSystem {
  private readonly scene: THREE.Scene;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly beatrizLight: THREE.PointLight;
  private readonly serenaLight: THREE.PointLight;
  private readonly bouncePool: PooledBounceLight[] = [];
  private readonly anchors: BounceAnchor[] = [];
  private readonly tempFlashes: FlashLight[] = [];
  private readonly candidates: ScoredAnchor[] = [];
  private readonly assignedIds = new Set<string>();
  private nextFlashId = 1;

  private readonly fog: THREE.FogExp2;
  private readonly bgColor: THREE.Color;

  private currentZoneIndex = 0;
  private readonly targetHemiSky = new THREE.Color();
  private readonly targetHemiGround = new THREE.Color();
  private readonly targetMoon = new THREE.Color();
  private readonly targetRim = new THREE.Color();
  private readonly targetFog = new THREE.Color();
  private readonly targetBg = new THREE.Color();

  constructor(scene: THREE.Scene, level: LevelData) {
    this.scene = scene;
    this.bgColor = new THREE.Color();
    if (scene.background && scene.background instanceof THREE.Color) {
      this.bgColor.copy(scene.background);
    } else {
      scene.background = this.bgColor;
    }

    if (scene.fog && scene.fog instanceof THREE.FogExp2) {
      this.fog = scene.fog;
    } else {
      this.fog = new THREE.FogExp2(0x071324, 0.0145);
      scene.fog = this.fog;
    }

    this.hemiLight = new THREE.HemisphereLight(0x182442, 0x080f1a, 0.42);
    this.hemiLight.position.set(0, 10, 0);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xa6c2ff, 1.4);
    this.moonLight.position.set(-6, 12, -4);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.width = 2048;
    this.moonLight.shadow.mapSize.height = 2048;
    this.moonLight.shadow.camera.near = 0.5;
    this.moonLight.shadow.camera.far = 40;
    this.moonLight.shadow.camera.left = -16;
    this.moonLight.shadow.camera.right = 16;
    this.moonLight.shadow.camera.top = 16;
    this.moonLight.shadow.camera.bottom = -16;
    this.moonLight.shadow.bias = -0.0004;
    this.moonLight.shadow.normalBias = 0.02;
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7da4ff, 0.85);
    this.rimLight.position.set(4, 3, -8);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    this.beatrizLight = new THREE.PointLight(0xffb347, 1.85, 9.5);
    this.beatrizLight.position.set(level.spawnBeatriz.x, level.spawnBeatriz.y + 0.65, 0.55);
    this.beatrizLight.castShadow = false;
    this.scene.add(this.beatrizLight);

    this.serenaLight = new THREE.PointLight(0x9ec5ff, 1.65, 8.5);
    this.serenaLight.position.set(level.spawnSerena.x, level.spawnSerena.y + 0.65, 0.55);
    this.serenaLight.castShadow = false;
    this.scene.add(this.serenaLight);

    for (let i = 0; i < BOUNCE_POOL_SIZE; i++) {
      const pl = new THREE.PointLight(0xffffff, 0, 1);
      pl.castShadow = false;
      this.scene.add(pl);
      this.bouncePool.push({
        light: pl,
        assignedAnchorId: null,
        currentIntensity: 0,
        targetColor: new THREE.Color(),
      });
    }

    this.parseLevelAnchors(level);
    this.setZoneTargets(level.zones[0]);
  }

  private parseLevelAnchors(level: LevelData): void {
    this.anchors.length = 0;
    for (const tree of level.trees) {
      this.anchors.push({
        id: 'tree_' + tree.id,
        x: tree.x,
        y: tree.baseY + (tree.topY - tree.baseY) * 0.4,
        z: -0.8,
        color: new THREE.Color(tree.glowColor ?? 0x38d9a9),
        baseIntensity: 1.15,
        distance: 14,
        pulseSpeed: 1.4,
        pulseAmp: 0.15,
        phase: tree.x * 0.1,
        priorityBias: 0.5,
      });
    }

    for (const bell of level.acousticBells) {
      this.anchors.push({
        id: 'bell_' + bell.id,
        x: bell.x,
        y: bell.y,
        z: 0.5,
        color: new THREE.Color(bell.color),
        baseIntensity: 1.4,
        distance: 8.5,
        pulseSpeed: 2.2,
        pulseAmp: 0.25,
        phase: bell.x,
        priorityBias: 1.0,
      });
    }

    for (const nest of level.bombNests) {
      this.anchors.push({
        id: 'nest_' + nest.id,
        x: nest.x,
        y: nest.y,
        z: 0.8,
        color: new THREE.Color(nest.color ?? 0xff9244),
        baseIntensity: 1.25,
        distance: 7.5,
        pulseSpeed: 3.5,
        pulseAmp: 0.35,
        phase: nest.x,
        priorityBias: 0.8,
      });
    }

    for (const frag of level.fragments) {
      this.anchors.push({
        id: 'frag_' + frag.id,
        x: frag.x,
        y: frag.y,
        z: 0.2,
        color: new THREE.Color(0xaae8ff),
        baseIntensity: 0.7,
        distance: 5.0,
        pulseSpeed: 4.2,
        pulseAmp: 0.2,
        phase: frag.x,
        priorityBias: 0.2,
      });
    }

    if (level.sanctuary) {
      this.anchors.push({
        id: 'sanctuary_core',
        x: level.sanctuary.x,
        y: level.sanctuary.y + 1.5,
        z: -0.5,
        color: new THREE.Color(0xffe8a6),
        baseIntensity: 2.4,
        distance: 18,
        pulseSpeed: 1.2,
        pulseAmp: 0.2,
        phase: 0,
        priorityBias: 2.5,
        isSanctuary: true,
      });
    }
  }

  public flashLight(x: number, y: number, color: number, intensity: number, durationSec: number): void {
    let slot: FlashLight | undefined;
    for (let i = 0; i < this.tempFlashes.length; i++) {
      if (!this.tempFlashes[i].active) {
        slot = this.tempFlashes[i];
        break;
      }
    }
    if (!slot) {
      if (this.tempFlashes.length >= 16) {
        slot = this.tempFlashes[0];
        for (let i = 1; i < this.tempFlashes.length; i++) {
          if (this.tempFlashes[i].timer < slot.timer) {
            slot = this.tempFlashes[i];
          }
        }
      } else {
        slot = {
          id: '',
          active: true,
          x: 0,
          y: 0,
          color: new THREE.Color(),
          intensity: 0,
          durationSec: 1,
          timer: 0,
        };
        this.tempFlashes.push(slot);
      }
    }
    slot.id = 'flash_' + (this.nextFlashId++);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.color.setHex(color);
    slot.intensity = intensity;
    slot.durationSec = Math.max(0.01, durationSec);
    slot.timer = slot.durationSec;
  }

  private setZoneTargets(z: ZoneDef): void {
    this.targetHemiSky.setHex(z.ambientColor).multiplyScalar(0.7);
    this.targetHemiGround.setHex(z.ambientColor).multiplyScalar(0.12);
    this.targetMoon.setHex(z.moonColor);
    this.targetRim.setHex(z.accentColor);
    this.targetFog.setHex(z.fogColor);
    this.targetBg.setHex(z.fogColor).multiplyScalar(0.65);
  }

  public update(
    dt: number,
    time: number,
    beatriz: Vec2,
    serena: Vec2,
    camX: number,
    camY: number,
    level: LevelData,
    puzzleState: { bossDefeated: boolean }
  ): void {
    const safeDt = clamp(dt, 0.0001, 0.1);

    // Zone blending (handles continuous traversal & instant teleports across all 8 zones)
    let matchedZoneIdx = this.currentZoneIndex;
    for (let i = 0; i < level.zones.length; i++) {
      const z = level.zones[i];
      if (camX >= z.startX && camX <= z.endX) {
        matchedZoneIdx = i;
        break;
      }
    }
    if (camX < level.zones[0].startX) matchedZoneIdx = 0;
    else if (camX > level.zones[level.zones.length - 1].endX) matchedZoneIdx = level.zones.length - 1;
    if (matchedZoneIdx !== this.currentZoneIndex) {
      this.currentZoneIndex = matchedZoneIdx;
      this.setZoneTargets(level.zones[this.currentZoneIndex]);
    }

    const t = 1 - Math.exp(-2.5 * safeDt);
    this.hemiLight.color.lerp(this.targetHemiSky, t);
    this.hemiLight.groundColor.lerp(this.targetHemiGround, t);
    this.moonLight.color.lerp(this.targetMoon, t);
    this.rimLight.color.lerp(this.targetRim, t);
    this.fog.color.lerp(this.targetFog, t);
    this.bgColor.lerp(this.targetBg, t);

    // Directional shadow caster tracks camera X & Y cleanly
    this.moonLight.position.x = camX - 6;
    this.moonLight.position.y = camY + 11;
    this.moonLight.target.position.set(camX, camY - 2, 0);
    this.moonLight.target.updateMatrixWorld();

    this.rimLight.position.x = camX + 4;
    this.rimLight.target.position.x = camX;
    this.rimLight.target.position.y = camY;
    this.rimLight.target.updateMatrixWorld();

    this.beatrizLight.position.set(beatriz.x, beatriz.y + 0.65, 0.55);
    this.beatrizLight.intensity = 1.85 + Math.sin(time * 4.2) * 0.15;

    this.serenaLight.position.set(serena.x, serena.y + 0.65, 0.55);
    this.serenaLight.intensity = 1.65 + Math.sin(time * 3.8 + 2.1) * 0.15;

    // Temporary Flashes
    for (let i = 0; i < this.tempFlashes.length; i++) {
      const flash = this.tempFlashes[i];
      if (!flash.active) continue;
      flash.timer -= safeDt;
      if (flash.timer <= 0) {
        flash.active = false;
      }
    }

    // Dynamic Bounce Lights (max 8, all permanently visible=true to prevent WebGPU LightsNode shader recompiles)
    const candidates = this.candidates;
    candidates.length = 0;

    // Score level anchors
    for (let i = 0; i < this.anchors.length; i++) {
      const anc = this.anchors[i];
      if (anc.isSanctuary && !puzzleState.bossDefeated) continue;
      const distToCam = Math.abs(anc.x - camX);
      if (distToCam > BOUNCE_ACTIVE_RANGE) continue;
      const atten = 1 - smoothstep(BOUNCE_FADE_START, BOUNCE_ACTIVE_RANGE, distToCam);
      const pulse = 1 + Math.sin(time * anc.pulseSpeed + anc.phase) * anc.pulseAmp;
      const instIntensity = anc.baseIntensity * pulse * atten;
      if (instIntensity <= 0.01) continue;
      const score = (100 - distToCam) * atten * anc.priorityBias;
      candidates.push({ id: anc.id, x: anc.x, y: anc.y, z: anc.z, col: anc.color, dist: anc.distance, instIntensity, score });
    }

    // Score temporary flashes (highest priority)
    for (let i = 0; i < this.tempFlashes.length; i++) {
      const flash = this.tempFlashes[i];
      if (!flash.active) continue;
      const distToCam = Math.abs(flash.x - camX);
      if (distToCam > BOUNCE_ACTIVE_RANGE) continue;
      const ratio = flash.timer / flash.durationSec;
      const ease = ratio * ratio * (3 - 2 * ratio);
      const instIntensity = flash.intensity * ease;
      if (instIntensity <= 0.01) continue;
      candidates.push({
        id: flash.id,
        x: flash.x,
        y: flash.y,
        z: 0.8,
        col: flash.color,
        dist: 12,
        instIntensity,
        score: 9999 + instIntensity
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    const topCount = Math.min(BOUNCE_POOL_SIZE, candidates.length);
    const assignedIds = this.assignedIds;
    assignedIds.clear();
    for (let i = 0; i < topCount; i++) {
      assignedIds.add(candidates[i].id);
    }

    // Free unused
    for (let i = 0; i < this.bouncePool.length; i++) {
      const poolItem = this.bouncePool[i];
      if (poolItem.assignedAnchorId && !assignedIds.has(poolItem.assignedAnchorId)) {
        poolItem.assignedAnchorId = null;
      }
    }

    // Assign and update
    for (let i = 0; i < topCount; i++) {
      const cand = candidates[i];
      let poolItem: PooledBounceLight | undefined;
      for (let j = 0; j < this.bouncePool.length; j++) {
        if (this.bouncePool[j].assignedAnchorId === cand.id) {
          poolItem = this.bouncePool[j];
          break;
        }
      }
      if (!poolItem) {
        for (let j = 0; j < this.bouncePool.length; j++) {
          if (this.bouncePool[j].assignedAnchorId === null) {
            poolItem = this.bouncePool[j];
            poolItem.assignedAnchorId = cand.id;
            poolItem.currentIntensity = 0;
            poolItem.light.position.set(cand.x, cand.y, cand.z);
            poolItem.light.distance = cand.dist;
            poolItem.targetColor.copy(cand.col);
            poolItem.light.color.copy(cand.col);
            break;
          }
        }
      }
      if (poolItem) {
        const lp = 1 - Math.exp(-8 * safeDt);
        poolItem.currentIntensity += (cand.instIntensity - poolItem.currentIntensity) * lp;
        poolItem.targetColor.copy(cand.col);
        poolItem.light.color.lerp(poolItem.targetColor, lp);
        poolItem.light.position.x += (cand.x - poolItem.light.position.x) * lp;
        poolItem.light.position.y += (cand.y - poolItem.light.position.y) * lp;
        poolItem.light.position.z += (cand.z - poolItem.light.position.z) * lp;
        poolItem.light.distance = cand.dist;
      }
    }

    for (let i = 0; i < this.bouncePool.length; i++) {
      const poolItem = this.bouncePool[i];
      if (!poolItem.assignedAnchorId) {
        poolItem.currentIntensity += (0 - poolItem.currentIntensity) * (1 - Math.exp(-12 * safeDt));
      }
      poolItem.light.intensity = poolItem.currentIntensity < 0.005 ? 0 : poolItem.currentIntensity;
    }
  }
}
