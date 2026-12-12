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
  private readonly emberLight: THREE.PointLight;
  private readonly lumiLight: THREE.PointLight;
  private readonly bouncePool: PooledBounceLight[] = [];
  private readonly anchors: BounceAnchor[] = [];

  private readonly fog: THREE.FogExp2;
  private readonly bgColor: THREE.Color;

  // Reusable scratch colors to avoid per-frame allocations
  private readonly targetFogColor = new THREE.Color();
  private readonly targetBgColor = new THREE.Color();
  private readonly targetMoonColor = new THREE.Color();
  private readonly targetSkyColor = new THREE.Color();
  private readonly targetRimColor = new THREE.Color();
  private readonly baseSkyBlue = new THREE.Color(0x3f76ad);
  private readonly baseRimCyan = new THREE.Color(0x74dcff);
  private readonly sanctuaryGold = new THREE.Color(0xffdfa0);
  private readonly sanctuaryCyan = new THREE.Color(0x88fff2);
  private readonly tmpColor = new THREE.Color();
  private readonly tmpVec3 = new THREE.Vector3();

  constructor(scene: THREE.Scene, level: LevelData) {
    this.scene = scene;

    const firstZone = level.zones[0] ?? {
      index: 0,
      name: 'Forest',
      subtitle: '',
      startX: level.worldBounds.minX,
      endX: level.worldBounds.maxX,
      ambientColor: 0x3f76ad,
      fogColor: 0x0b1a2b,
      moonColor: 0xbcd8ff,
      accentColor: 0x4ee8ff,
    };

    // Atmospheric Ori exponential fog & deep moonlit backdrop color
    this.fog = new THREE.FogExp2(firstZone.fogColor, 0.0145);
    this.scene.fog = this.fog;

    this.bgColor = new THREE.Color(firstZone.fogColor).multiplyScalar(0.58);
    this.scene.background = this.bgColor;

    // 1. Hemisphere ambient sky/ground fill (moonlit blue sky, deep forest teal ground)
    this.hemiLight = new THREE.HemisphereLight(0x3f76ad, 0x0b1c26, 0.95);
    this.scene.add(this.hemiLight);

    // 2. Shadow-casting directional moonlight sweeping from upper-left canopy
    this.moonLight = new THREE.DirectionalLight(firstZone.moonColor, 2.2);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(2048, 2048);
    this.moonLight.shadow.bias = -0.00045;
    this.moonLight.shadow.normalBias = 0.032;
    this.moonLight.shadow.radius = 3.2;

    const shadowCam = this.moonLight.shadow.camera;
    shadowCam.left = -30;
    shadowCam.right = 30;
    shadowCam.top = 24;
    shadowCam.bottom = -22;
    shadowCam.near = 1;
    shadowCam.far = 78;
    shadowCam.updateProjectionMatrix();

    this.moonLight.position.set(level.spawnEmber.x - 16, level.spawnEmber.y + 26, 17);
    this.moonLight.target.position.set(level.spawnEmber.x, level.spawnEmber.y, 0);
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);

    // 3. Rim backlight behind gameplay plane so Ember, Lumi & foliage pop against dark forest
    this.rimLight = new THREE.DirectionalLight(0x74dcff, 1.05);
    this.rimLight.castShadow = false;
    this.rimLight.position.set(level.spawnEmber.x + 12, level.spawnEmber.y + 11, -18);
    this.rimLight.target.position.set(level.spawnEmber.x, level.spawnEmber.y, 0);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // 4. Ember warm amber kitten aura
    this.emberLight = new THREE.PointLight(0xff9c42, 3.3, 12.5, 1.55);
    this.emberLight.position.set(level.spawnEmber.x, level.spawnEmber.y + 0.55, 1.45);
    this.scene.add(this.emberLight);

    // 5. Lumi cool lilac-cyan kitten aura
    this.lumiLight = new THREE.PointLight(0x9d8cff, 3.2, 12.5, 1.55);
    this.lumiLight.position.set(level.spawnLumi.x, level.spawnLumi.y + 0.55, 1.45);
    this.scene.add(this.lumiLight);

    // 6. Build bounce/indirect GI anchor catalog from level landmarks
    this.buildBounceAnchors(level);

    // 7. Create managed pool of 8 dynamic bounce/ambient PointLights
    for (let i = 0; i < BOUNCE_POOL_SIZE; i++) {
      const light = new THREE.PointLight(0x4ee8ff, 0, 12, 1.6);
      light.position.set(level.spawnEmber.x, level.spawnEmber.y + 2, -1.2);
      this.scene.add(light);
      this.bouncePool.push({
        light,
        assignedAnchorId: null,
        currentIntensity: 0,
        targetColor: new THREE.Color(0x4ee8ff),
      });
    }
  }

  private buildBounceAnchors(level: LevelData): void {
    let phaseSeed = 0.7;
    const nextPhase = (): number => {
      phaseSeed += 1.6180339;
      return phaseSeed;
    };

    // Sanctuary sacred heart (highest priority landmark)
    this.anchors.push({
      id: 'sanctuary-core',
      x: level.sanctuary.x,
      y: level.sanctuary.y + 2.2,
      z: 1.6,
      color: new THREE.Color(0x7efce8),
      baseIntensity: 5.5,
      distance: 22,
      pulseSpeed: 1.8,
      pulseAmp: 0.22,
      phase: nextPhase(),
      priorityBias: -14,
      isSanctuary: true,
    });

    // Sanctuary ground reflection bounce
    this.anchors.push({
      id: 'sanctuary-ground',
      x: level.sanctuary.x,
      y: level.sanctuary.padY + 0.8,
      z: 1.2,
      color: new THREE.Color(0xffd782),
      baseIntensity: 2.8,
      distance: 15,
      pulseSpeed: 2.1,
      pulseAmp: 0.18,
      phase: nextPhase(),
      priorityBias: -9,
      isSanctuary: true,
    });

    // Checkpoints (glowing Spirit Wells / lanterns)
    for (const cp of level.checkpoints) {
      this.anchors.push({
        id: `cp-${cp.id}`,
        x: cp.x,
        y: cp.y + 1.4,
        z: 1.1,
        color: new THREE.Color(0x5ef0ff),
        baseIntensity: 2.9,
        distance: 13.5,
        pulseSpeed: 2.2,
        pulseAmp: 0.16,
        phase: nextPhase(),
        priorityBias: -5,
      });
    }

    // Water pools (simulated turquoise or violet caustics bounce light upward onto ledges!)
    for (const pool of level.waterPools) {
      const spans = Math.max(1, Math.min(3, Math.round(pool.w / 11)));
      for (let s = 0; s < spans; s++) {
        const frac = spans === 1 ? 0.5 : (s + 0.5) / spans;
        const px = pool.x - pool.w * 0.5 + pool.w * frac;
        const py = pool.y + pool.h * 0.5 + 0.65;
        this.anchors.push({
          id: `water-${pool.id}-${s}`,
          x: px,
          y: py,
          z: 0.9,
          color: new THREE.Color(pool.harmful ? 0xa34eff : pool.tint),
          baseIntensity: pool.harmful ? 2.6 : 2.5,
          distance: 13,
          pulseSpeed: pool.harmful ? 3.1 : 1.7,
          pulseAmp: 0.2,
          phase: nextPhase(),
          priorityBias: -3.5,
        });
      }
    }

    // Bash orbs (floating luminous lanterns)
    for (const orb of level.bashOrbs) {
      this.anchors.push({
        id: `orb-${orb.id}`,
        x: orb.x,
        y: orb.y,
        z: 1.0,
        color: new THREE.Color(orb.color),
        baseIntensity: 2.4,
        distance: 10.5,
        pulseSpeed: 2.9,
        pulseAmp: 0.22,
        phase: nextPhase(),
        priorityBias: -3,
      });
    }

    // Spirit fragments (luminous floating spirit motes)
    for (const frag of level.fragments) {
      this.anchors.push({
        id: `frag-${frag.id}`,
        x: frag.x,
        y: frag.y,
        z: 0.9,
        color: new THREE.Color(0x78f6ff),
        baseIntensity: 2.0,
        distance: 9.5,
        pulseSpeed: 3.3,
        pulseAmp: 0.24,
        phase: nextPhase(),
        priorityBias: -1.5,
      });
    }

    // Pressure plates & latches (runic floor bounce)
    for (const plate of level.plates) {
      this.anchors.push({
        id: `plate-${plate.id}`,
        x: plate.x,
        y: plate.y + 0.6,
        z: 0.9,
        color: new THREE.Color(plate.color),
        baseIntensity: 1.75,
        distance: 8.5,
        pulseSpeed: 2.4,
        pulseAmp: 0.14,
        phase: nextPhase(),
        priorityBias: -1,
      });
    }

    // Zone flora ambient bounce landmarks so every section has lush indirect color bounce
    for (const z of level.zones) {
      const span = Math.max(8, z.endX - z.startX);
      const count = Math.max(2, Math.round(span / 16));
      for (let i = 0; i < count; i++) {
        const ax = z.startX + ((i + 0.5) / count) * span;
        const ay = 1.6 + Math.sin(ax * 0.23) * 2.2;
        this.anchors.push({
          id: `zone-${z.index}-flora-${i}`,
          x: ax,
          y: ay,
          z: -1.6,
          color: new THREE.Color(z.accentColor),
          baseIntensity: 2.1,
          distance: 14,
          pulseSpeed: 1.3 + (i % 3) * 0.35,
          pulseAmp: 0.16,
          phase: nextPhase(),
          priorityBias: 2,
        });
      }
    }
  }

  public update(
    dt: number,
    time: number,
    cameraX: number,
    cameraY: number,
    ember: Vec2,
    lumi: Vec2,
    zone: ZoneDef,
    sanctuaryProgress: number
  ): void {
    const safeDt = clamp(dt, 0.0001, 0.1);
    const lerpAlpha = 1 - Math.exp(-safeDt * 2.4);
    const sanc = clamp(sanctuaryProgress, 0, 1);

    // 1. Smoothly transition atmosphere fog, background, moonlight & rim light across zones
    this.targetFogColor.setHex(zone.fogColor);
    if (sanc > 0.01) {
      this.targetFogColor.lerp(this.sanctuaryCyan, sanc * 0.18);
    }
    this.fog.color.lerp(this.targetFogColor, lerpAlpha);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, 0.0145 - sanc * 0.003, lerpAlpha);

    this.targetBgColor.setHex(zone.fogColor).multiplyScalar(0.56);
    this.tmpColor.setHex(zone.ambientColor).multiplyScalar(0.14);
    this.targetBgColor.add(this.tmpColor);
    if (sanc > 0.01) {
      this.targetBgColor.lerp(this.sanctuaryCyan, sanc * 0.14);
    }
    this.bgColor.lerp(this.targetBgColor, lerpAlpha);

    this.targetSkyColor.setHex(zone.ambientColor).lerp(this.baseSkyBlue, 0.48);
    this.hemiLight.color.lerp(this.targetSkyColor, lerpAlpha);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      0.95 + sanc * 0.42,
      lerpAlpha
    );

    this.targetMoonColor.setHex(zone.moonColor);
    if (sanc > 0.01) {
      this.targetMoonColor.lerp(this.sanctuaryGold, sanc * 0.38);
    }
    this.moonLight.color.lerp(this.targetMoonColor, lerpAlpha);
    this.moonLight.intensity = THREE.MathUtils.lerp(
      this.moonLight.intensity,
      2.2 + Math.sin(time * 0.45) * 0.08 + sanc * 0.85,
      lerpAlpha
    );

    this.targetRimColor.setHex(zone.accentColor).lerp(this.baseRimCyan, 0.45);
    this.rimLight.color.lerp(this.targetRimColor, lerpAlpha);
    this.rimLight.intensity = THREE.MathUtils.lerp(
      this.rimLight.intensity,
      1.05 + sanc * 0.4,
      lerpAlpha
    );

    // 2. Keep directional shadow frustum centered around camera across the 170-unit forest
    const shadowAnchorX = Math.round(cameraX * 4) * 0.25;
    const shadowAnchorY = Math.round(cameraY * 4) * 0.25;
    this.moonLight.position.set(shadowAnchorX - 16, shadowAnchorY + 26, 17);
    this.moonLight.target.position.set(shadowAnchorX, shadowAnchorY, 0);
    this.moonLight.target.updateMatrixWorld();

    this.rimLight.position.set(cameraX + 12, cameraY + 11, -18);
    this.rimLight.target.position.set(cameraX, cameraY, 0);
    this.rimLight.target.updateMatrixWorld();

    // 3. Pulse and follow Ember (warm amber) & Lumi (cool lilac-cyan) dynamic auras
    const emberPulse =
      1 + Math.sin(time * 3.1) * 0.09 + Math.sin(time * 7.3 + 0.5) * 0.035;
    this.emberLight.position.set(ember.x, ember.y + 0.55, 1.45);
    this.emberLight.intensity = (3.25 + sanc * 0.9) * emberPulse;

    const lumiPulse =
      1 + Math.sin(time * 2.8 + 1.7) * 0.09 + Math.cos(time * 6.4) * 0.035;
    this.lumiLight.position.set(lumi.x, lumi.y + 0.55, 1.45);
    this.lumiLight.intensity = (3.15 + sanc * 0.9) * lumiPulse;

    // 4. Select the 8 nearest bounce anchors & smoothly drive pooled bounce PointLights
    this.updateBouncePool(safeDt, time, cameraX, cameraY, sanc);
  }

  private updateBouncePool(
    dt: number,
    time: number,
    cameraX: number,
    cameraY: number,
    sanctuaryProgress: number
  ): void {
    // Score anchors by distance to camera (weighted slightly more horizontally for 2.5D side-scroller)
    const scored: { anchor: BounceAnchor; dist: number; score: number }[] = [];
    for (let i = 0; i < this.anchors.length; i++) {
      const a = this.anchors[i];
      const dx = a.x - cameraX;
      const dy = (a.y - cameraY) * 1.15;
      const dist = Math.hypot(dx, dy);
      if (dist <= BOUNCE_ACTIVE_RANGE + 8) {
        const sancBoost = a.isSanctuary ? -sanctuaryProgress * 12 : 0;
        scored.push({ anchor: a, dist, score: dist + a.priorityBias + sancBoost });
      }
    }

    scored.sort((a, b) => a.score - b.score);
    const chosen = scored.slice(0, BOUNCE_POOL_SIZE);
    const chosenIds = new Set<string>();
    for (let i = 0; i < chosen.length; i++) {
      chosenIds.add(chosen[i].anchor.id);
    }

    // Preserve slot affinity for anchors that remain in the active top-8 to prevent abrupt light jumps
    const usedSlots = new Set<number>();
    const assignedMap = new Map<string, number>();

    for (let s = 0; s < this.bouncePool.length; s++) {
      const slot = this.bouncePool[s];
      if (slot.assignedAnchorId && chosenIds.has(slot.assignedAnchorId)) {
        usedSlots.add(s);
        assignedMap.set(slot.assignedAnchorId, s);
      } else {
        slot.assignedAnchorId = null;
      }
    }

    // Assign newly entered anchors to free slots
    let nextFreeSlot = 0;
    for (let i = 0; i < chosen.length; i++) {
      const entry = chosen[i];
      if (assignedMap.has(entry.anchor.id)) continue;

      while (nextFreeSlot < this.bouncePool.length && usedSlots.has(nextFreeSlot)) {
        nextFreeSlot++;
      }
      if (nextFreeSlot >= this.bouncePool.length) break;

      const slot = this.bouncePool[nextFreeSlot];
      slot.assignedAnchorId = entry.anchor.id;
      slot.light.position.set(entry.anchor.x, entry.anchor.y, entry.anchor.z);
      slot.light.color.copy(entry.anchor.color);
      slot.light.distance = entry.anchor.distance;
      slot.currentIntensity = 0;
      usedSlots.add(nextFreeSlot);
      assignedMap.set(entry.anchor.id, nextFreeSlot);
    }

    const fadeRate = 1 - Math.exp(-dt * 6.5);

    // Update active slots
    for (let i = 0; i < chosen.length; i++) {
      const { anchor, dist } = chosen[i];
      const slotIndex = assignedMap.get(anchor.id);
      if (slotIndex === undefined) continue;

      const slot = this.bouncePool[slotIndex];
      const rangeAtten = 1 - smoothstep(BOUNCE_FADE_START, BOUNCE_ACTIVE_RANGE, dist);
      const pulse = 1 + Math.sin(time * anchor.pulseSpeed + anchor.phase) * anchor.pulseAmp;

      let targetIntensity = anchor.baseIntensity * pulse * rangeAtten;
      slot.targetColor.copy(anchor.color);

      if (anchor.isSanctuary) {
        // Dramatic Sanctuary brilliance bloom surge as Ember & Lumi awaken the Spirit Tree
        const surge = 1 + sanctuaryProgress * 2.4 + Math.sin(time * 5.2) * sanctuaryProgress * 0.4;
        targetIntensity *= surge;
        slot.light.distance = anchor.distance + sanctuaryProgress * 12;
        if (sanctuaryProgress > 0.05) {
          slot.targetColor.lerp(this.sanctuaryGold, sanctuaryProgress * 0.45);
        }
      } else {
        slot.light.distance = anchor.distance;
      }

      this.tmpVec3.set(anchor.x, anchor.y, anchor.z);
      slot.light.position.lerp(this.tmpVec3, fadeRate);
      slot.light.color.lerp(slot.targetColor, fadeRate);
      slot.currentIntensity = THREE.MathUtils.lerp(
        slot.currentIntensity,
        targetIntensity,
        fadeRate
      );
      slot.light.intensity = slot.currentIntensity;
    }

    // Gracefully extinguish any unassigned pool slots
    for (let s = 0; s < this.bouncePool.length; s++) {
      if (usedSlots.has(s)) continue;
      const slot = this.bouncePool[s];
      slot.currentIntensity = THREE.MathUtils.lerp(slot.currentIntensity, 0, fadeRate);
      slot.light.intensity = slot.currentIntensity < 0.01 ? 0 : slot.currentIntensity;
    }
  }

  public dispose(): void {
    this.scene.remove(this.hemiLight);
    this.scene.remove(this.moonLight);
    this.scene.remove(this.moonLight.target);
    this.scene.remove(this.rimLight);
    this.scene.remove(this.rimLight.target);
    this.scene.remove(this.emberLight);
    this.scene.remove(this.lumiLight);
    for (const slot of this.bouncePool) {
      this.scene.remove(slot.light);
    }
  }
}
