import type { LevelData, ZoneDef } from '../types';

export const FOREST_LEVEL: LevelData = {
  name: 'Floresta do Luar Partido',
  spawnBeatriz: { x: 3.5, y: 1.0 },
  spawnSerena: { x: 5.4, y: 1.0 },
  worldBounds: { minX: 0, maxX: 412, minY: -5, maxY: 24 },

  zones: [
    {
      index: 0,
      name: 'Clareira do Despertar',
      subtitle: 'Onde o galho-berço descansou no musgo frio',
      startX: 0,
      endX: 50,
      ambientColor: 0x25446b,
      fogColor: 0x071424,
      moonColor: 0x8cc9ff,
      accentColor: 0x5be8ff,
    },
    {
      index: 1,
      name: 'Bosque das Teias Baixas',
      subtitle: 'Olhos silenciosos espreitam entre galhos antigos',
      startX: 50,
      endX: 102,
      ambientColor: 0x1b3c46,
      fogColor: 0x06131c,
      moonColor: 0x7ed4d8,
      accentColor: 0x8ef0c0,
    },
    {
      index: 2,
      name: 'Ravina das Cordas Luminosas',
      subtitle: 'O luar dança onde duas irmãs confiam no salto',
      startX: 102,
      endX: 156,
      ambientColor: 0x1d4b5a,
      fogColor: 0x061923,
      moonColor: 0x86f0e0,
      accentColor: 0x79f2d8,
    },
    {
      index: 3,
      name: 'Caverna dos Espelhos',
      subtitle: 'Águas quietas que ainda lembram uma voz prateada',
      startX: 156,
      endX: 208,
      ambientColor: 0x2c3670,
      fogColor: 0x090f28,
      moonColor: 0xaab4ff,
      accentColor: 0x9b9eff,
    },
    {
      index: 4,
      name: 'Brejo dos Esporos e Geada',
      subtitle: 'Onde o frio aperta e o passo da outra vira abrigo',
      startX: 208,
      endX: 262,
      ambientColor: 0x1e354d,
      fogColor: 0x08111f,
      moonColor: 0x8bb8e8,
      accentColor: 0x62f2e8,
    },
    {
      index: 5,
      name: 'Copas da Tempestade',
      subtitle: 'Acima da névoa, o vento corre rumo ao ninho',
      startX: 262,
      endX: 316,
      ambientColor: 0x2a4562,
      fogColor: 0x0a1728,
      moonColor: 0xbce4ff,
      accentColor: 0xffcf77,
    },
    {
      index: 6,
      name: 'Limiar da Tecelã',
      subtitle: 'Raízes e seda guardam o último portal da copa',
      startX: 316,
      endX: 368,
      ambientColor: 0x33244a,
      fogColor: 0x0b0818,
      moonColor: 0xd8a8ff,
      accentColor: 0xff8b5e,
    },
    {
      index: 7,
      name: 'Santuário da Árvore Ancestral',
      subtitle: 'O ninho onde o calor de Mirela enfim descansa',
      startX: 368,
      endX: 412,
      ambientColor: 0x3b4b6b,
      fogColor: 0x0d172a,
      moonColor: 0xffe4b3,
      accentColor: 0xffd57a,
    },
  ],

  platforms: [
    // =========================================================================
    // WORLD BOUNDARY WALLS
    // =========================================================================
    { id: 'bound-left', x: -0.6, y: 10.0, w: 1.2, h: 32.0, depth: 4.0, style: 'wall', climbableWall: false },
    { id: 'bound-right', x: 412.6, y: 12.0, w: 1.2, h: 34.0, depth: 4.0, style: 'wall', climbableWall: false },

    // =========================================================================
    // ZONE 1: CLAREIRA DO DESPERTAR (X: 0 -> 50)
    // =========================================================================
    // Broad mossy meadow starting ground (X: 0.0 -> 26.5, top Y = 0.0)
    { id: 'z1-ground-start', x: 13.25, y: -2.5, w: 26.5, h: 5.0, depth: 3.4, style: 'moss' },
    // Gentle mossy stepping stone (top Y = 1.35) teaching jumping
    { id: 'z1-step-1', x: 9.0, y: 0.675, w: 2.8, h: 1.35, depth: 2.8, style: 'moss' },
    // High glowing mushroom ledge (top Y = 4.2) — reachable via Cat Boost
    {
      id: 'z1-boost-ledge',
      x: 14.8,
      y: 3.85,
      w: 4.0,
      h: 0.7,
      depth: 2.6,
      style: 'wood',
      oneWay: true,
      glowColor: 0x62f2e8,
    },

    // Chasm under Light Bridge (X: 26.5 -> 33.0) with anti-softlock left climb-out
    { id: 'z1-chasm-floor', x: 29.75, y: -3.7, w: 6.5, h: 2.6, depth: 3.6, style: 'stone' },
    { id: 'z1-climbout-1', x: 27.1, y: -1.8, w: 1.2, h: 1.2, depth: 3.0, style: 'stone' },

    // Co-op Puzzle 1: Light Bridge activated by plate-z1 (crate-z1 or kitten) / locked by latch-z1
    {
      id: 'bridge-z1',
      x: 29.75,
      y: -0.25,
      w: 6.5,
      h: 0.5,
      depth: 2.6,
      style: 'bridge',
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'plate-z1',
      glowColor: 0x5ce8ff,
    },

    // Right terrace after chasm: latch-z1, bell-z1 + thorn-z1, safe Scene #1 overlook at X=45 (X: 33.0 -> 50.0, top Y = 0.0)
    { id: 'z1-ground-end', x: 41.5, y: -2.5, w: 17.0, h: 5.0, depth: 3.4, style: 'moss' },

    // =========================================================================
    // ZONE 2: BOSQUE DAS TEIAS BAIXAS (X: 50 -> 102)
    // =========================================================================
    // West woodland floor: cp-2 (53), Scene #2 (56), spider-z2-1 + tree-z2-1 (69) (X: 50.0 -> 79.0, top Y = 0.0)
    { id: 'z2-ground-west', x: 64.5, y: -2.5, w: 29.0, h: 5.0, depth: 3.4, style: 'moss' },
    // Gentle root mound framing transition between Encounter 1 and Encounter 2 (top Y = 0.9)
    { id: 'z2-mid-mound', x: 80.1, y: 0.45, w: 2.2, h: 0.9, depth: 3.0, style: 'moss' },
    // East woodland floor: tree-z2-2 + spider-z2-2 + latch-z2 + gate-z2 (X: 79.0 -> 102.0, top Y = 0.0)
    { id: 'z2-ground-east', x: 90.5, y: -2.5, w: 23.0, h: 5.0, depth: 3.4, style: 'moss' },

    // Root gate blocking Zone 2 exit until latch-z2 opens it (Y: 0.0 -> 4.4)
    {
      id: 'gate-z2',
      x: 97.6,
      y: 2.2,
      w: 1.2,
      h: 4.4,
      depth: 3.2,
      style: 'gate',
      initiallySolid: true,
      triggerBehavior: 'gate',
      linkedTriggerId: 'latch-z2',
      glowColor: 0x8ef0c0,
    },
    // Overhanging root archway above gate-z2 so players must open the gate (Y: 4.4 -> 8.4)
    {
      id: 'z2-gate-arch',
      x: 97.6,
      y: 6.4,
      w: 2.4,
      h: 4.0,
      depth: 3.5,
      style: 'wood',
      climbableWall: false,
    },

    // =========================================================================
    // ZONE 3: RAVINA DAS CORDAS LUMINOSAS (X: 102 -> 156)
    // =========================================================================
    // Ravine approach floor: cp-3 (105) + rope-1 counterweight side (X: 102.0 -> 118.5, top Y = 0.0)
    { id: 'z3-floor-low', x: 110.25, y: -2.5, w: 16.5, h: 5.0, depth: 3.4, style: 'moss' },

    // High mossy cliff: latch-rope-1 (122), Scene #3 flowering overlook (132), bells + thorns + tree-z3-refuge, rope-2 hold pad (149) (X: 118.5 -> 150.5, top Y = 6.5)
    {
      id: 'z3-cliff-main',
      x: 134.5,
      y: 0.75,
      w: 32.0,
      h: 11.5,
      depth: 3.6,
      style: 'moss',
      climbableWall: false,
    },
    // Permanent upper step beside cliff materialized when latch-rope-1 activates
    {
      id: 'bridge-rope-1',
      x: 117.3,
      y: 6.25,
      w: 2.4,
      h: 0.5,
      depth: 2.6,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-rope-1',
      glowColor: 0x79f2d8,
    },

    // Ravine floor beneath Rope Pulley #2 (X: 150.5 -> 156.0, top Y = 0.3)
    { id: 'z3-ravine-floor', x: 153.25, y: -2.35, w: 5.5, h: 5.3, depth: 3.6, style: 'stone' },
    // Permanent light span across ravine once latch-rope-2 activates
    {
      id: 'bridge-rope-2',
      x: 153.25,
      y: 6.25,
      w: 5.5,
      h: 0.5,
      depth: 2.5,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-rope-2',
      glowColor: 0x9e8cff,
    },

    // =========================================================================
    // ZONE 4: CAVERNA DOS ESPELHOS (X: 156 -> 208)
    // =========================================================================
    // Entry ridge after Rope #2: latch-rope-2 (157.4) + cp-4 (159) (X: 156.0 -> 161.2, top Y = 6.5)
    { id: 'z4-ridge-entry', x: 158.6, y: 0.75, w: 5.2, h: 11.5, depth: 3.6, style: 'stone' },
    // Smooth descent ledge (X: 161.2 -> 163.2, top Y = 3.8)
    { id: 'z4-descent-1', x: 162.2, y: -0.6, w: 2.0, h: 8.8, depth: 3.2, style: 'stone' },

    // Cavern west & central mirror floor: Wall-Jump Chimney + Scene #4 mirror shore at X=172 (X: 163.2 -> 178.5, top Y = 1.0)
    { id: 'z4-floor-west', x: 170.85, y: -2.0, w: 15.3, h: 6.0, depth: 3.5, style: 'stone' },

    // Wall-Jump Chimney pillars (open archway below Y = 2.8, clear gap 3.6u between X=165.2 and X=168.8)
    {
      id: 'z4-wall-left',
      x: 164.6,
      y: 5.3,
      w: 1.2,
      h: 5.0,
      depth: 3.0,
      style: 'wall',
      climbableWall: true,
    },
    {
      id: 'z4-wall-right',
      x: 169.4,
      y: 5.15,
      w: 1.2,
      h: 4.7,
      depth: 3.0,
      style: 'wall',
      climbableWall: true,
    },
    // Secret crystal alcove at top of wall-jump chimney (top Y = 7.5)
    {
      id: 'z4-secret-alcove',
      x: 171.2,
      y: 7.15,
      w: 4.8,
      h: 0.7,
      depth: 2.8,
      style: 'stone',
      oneWay: true,
      glowColor: 0xa69eff,
    },

    // Reflective water basin beneath Seesaw Counterweight Log (X: 178.5 -> 188.5, floor top Y = 0.0)
    { id: 'z4-pool-floor', x: 183.5, y: -2.5, w: 10.0, h: 5.0, depth: 3.6, style: 'stone' },
    // Anti-softlock climb-out step on left edge of reflective pool (top Y = 0.5)
    { id: 'z4-pool-ramp', x: 179.15, y: 0.25, w: 1.3, h: 0.5, depth: 3.2, style: 'stone' },

    // Permanent light ramp materialized by latch-z4 for effortless partner ascent
    {
      id: 'bridge-z4-low',
      x: 184.5,
      y: 2.75,
      w: 3.0,
      h: 0.5,
      depth: 2.5,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-z4',
      glowColor: 0x5be8ff,
    },
    {
      id: 'bridge-z4',
      x: 187.3,
      y: 4.35,
      w: 2.7,
      h: 0.5,
      depth: 2.5,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-z4',
      glowColor: 0x5be8ff,
    },

    // Elevated cavern bomb terrace: latch-z4, nest-z4-1, wall-z4-1 + web-z4-1 (X: 188.5 -> 208.0, top Y = 5.2)
    {
      id: 'z4-exit-terrace',
      x: 198.25,
      y: 0.1,
      w: 19.5,
      h: 10.2,
      depth: 3.6,
      style: 'stone',
      climbableWall: false,
    },
    // Optional upper volley perch before destructible tunnel (top Y = 8.5)
    {
      id: 'z4-bomb-perch',
      x: 196.8,
      y: 8.2,
      w: 3.4,
      h: 0.6,
      depth: 2.6,
      style: 'stone',
      oneWay: true,
      glowColor: 0xffb36b,
    },
    // Cavern tunnel ceiling sealing above wall-z4-1 and web-z4-1 (Y: 9.4 -> 13.4, 4.2u clear tunnel below)
    {
      id: 'z4-cave-ceiling',
      x: 202.8,
      y: 11.4,
      w: 6.4,
      h: 4.0,
      depth: 3.6,
      style: 'stone',
      climbableWall: false,
    },

    // =========================================================================
    // ZONE 5: BREJO DOS ESPOROS E GEADA (X: 208 -> 262)
    // =========================================================================
    // Frost overlook plateau: cp-5 (211) + Scene #5 (215) (X: 208.0 -> 217.5, top Y = 5.2)
    { id: 'z5-entry-plateau', x: 212.75, y: 0.1, w: 9.5, h: 10.2, depth: 3.6, style: 'moss' },
    // Gentle step down into spore marsh (X: 217.5 -> 219.5, top Y = 3.6)
    { id: 'z5-entry-step', x: 218.5, y: -0.7, w: 2.0, h: 8.6, depth: 3.4, style: 'stone' },
    // Main spore marsh floor: beetle-z5-1, tree-z5-1 + crate-z5-1, beetle-z5-2 + bell-z5-1, thorn-z5-1..2, nest-z5-1 + wall-z5-exit (X: 219.5 -> 257.5, top Y = 2.0)
    { id: 'z5-marsh-floor', x: 238.5, y: -1.5, w: 38.0, h: 7.0, depth: 3.6, style: 'moss' },
    // Flanking mossy bough over beetle-z5-1 (top Y = 4.9)
    {
      id: 'z5-flank-bough',
      x: 226.5,
      y: 4.6,
      w: 4.4,
      h: 0.6,
      depth: 2.6,
      style: 'wood',
      oneWay: true,
      glowColor: 0x62f2e8,
    },
    // Permanent high light bridge across marsh thorns materialized by latch-z5 (top Y = 4.85)
    {
      id: 'bridge-z5',
      x: 246.6,
      y: 4.6,
      w: 7.4,
      h: 0.5,
      depth: 2.5,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-z5',
      glowColor: 0x62f2e8,
    },
    // Stone lintel sealing above wall-z5-exit (Y: 6.2 -> 10.2)
    {
      id: 'z5-exit-arch',
      x: 256.2,
      y: 8.2,
      w: 2.4,
      h: 4.0,
      depth: 3.6,
      style: 'stone',
      climbableWall: false,
    },
    // Marsh exit step-up with latch-z5 leading cleanly to Zone 6 (X: 257.5 -> 260.5, top Y = 3.6)
    { id: 'z5-exit-step', x: 259.0, y: -0.7, w: 3.0, h: 8.6, depth: 3.5, style: 'stone' },

    // =========================================================================
    // ZONE 6: COPAS DA TEMPESTADE (X: 262 -> 316)
    // =========================================================================
    // Storm Canopy overlook terrace: cp-6 (265) + Scene #6 (269) (X: 260.5 -> 271.5, top Y = 5.2)
    {
      id: 'z6-entry-terrace',
      x: 266.0,
      y: 0.1,
      w: 11.0,
      h: 10.2,
      depth: 3.6,
      style: 'moss',
      climbableWall: false,
    },
    // Launching mossy bough leading smoothly to bash-1 (top Y = 6.2)
    {
      id: 'z6-launch-bough',
      x: 272.7,
      y: 5.85,
      w: 2.4,
      h: 0.7,
      depth: 2.6,
      style: 'wood',
      oneWay: true,
    },

    // Lower safe recovery & partner canopy branch path (all gaps <= 2.4u, Y = 5.0..5.5)
    { id: 'z6-low-1', x: 276.2, y: 4.5, w: 5.0, h: 1.0, depth: 2.8, style: 'moss' },
    { id: 'z6-low-2', x: 283.6, y: 4.7, w: 5.0, h: 1.0, depth: 2.8, style: 'moss' },
    { id: 'z6-low-3', x: 292.6, y: 4.8, w: 8.6, h: 1.0, depth: 2.9, style: 'moss' },
    { id: 'z6-low-4', x: 302.5, y: 5.0, w: 6.4, h: 1.0, depth: 2.9, style: 'moss' },
    { id: 'z6-low-5', x: 309.9, y: 5.0, w: 4.4, h: 1.0, depth: 2.9, style: 'moss' },

    // Deep canopy mist bed floor under thorny hazards (X: 271.5 -> 312.1, top Y = 0.0)
    { id: 'z6-abyss-floor', x: 291.8, y: -2.5, w: 40.6, h: 5.0, depth: 3.8, style: 'stone' },

    // Upper Canopy Perch where first sister holds Aerial Co-op Rope #3 (top Y = 11.2)
    {
      id: 'z6-upper-perch',
      x: 306.8,
      y: 10.75,
      w: 4.2,
      h: 0.9,
      depth: 2.8,
      style: 'wood',
      oneWay: true,
      glowColor: 0xffd16e,
    },
    // Permanent light bridge joining upper perch to canopy exit once latch-rope-3 activates
    {
      id: 'bridge-rope-3',
      x: 310.5,
      y: 10.95,
      w: 3.2,
      h: 0.5,
      depth: 2.5,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-rope-3',
      glowColor: 0xffd16e,
    },
    // Canopy exit ridge with latch-rope-3 (X: 312.1 -> 316.5, top Y = 11.2)
    {
      id: 'z6-canopy-exit',
      x: 314.3,
      y: 3.1,
      w: 4.4,
      h: 16.2,
      depth: 3.6,
      style: 'moss',
      climbableWall: false,
    },

    // =========================================================================
    // ZONE 7: LIMIAR DA TECELÃ — BOSS ARENA (X: 316 -> 368)
    // =========================================================================
    // Smooth descent steps into Boss Entry Balcony (X: 316.5 -> 318.0, top Y = 8.4)
    { id: 'z7-entry-step-high', x: 317.25, y: 1.7, w: 1.5, h: 13.4, depth: 3.6, style: 'stone' },
    // Elevated Entry Balcony: cp-7 (319) + Scene #7 (321) overlooking Tecelã-Raiz arena (X: 318.0 -> 324.0, top Y = 5.8)
    { id: 'z7-entry-plateau', x: 321.0, y: 0.4, w: 6.0, h: 10.8, depth: 3.6, style: 'stone' },
    // Step down into Arena (X: 324.0 -> 326.0, top Y = 4.4)
    { id: 'z7-entry-step-low', x: 325.0, y: -0.3, w: 2.0, h: 9.4, depth: 3.6, style: 'stone' },
    // Broad flat Boss Arena floor (X: 326.0 -> 368.0, top Y = 3.0)
    { id: 'z7-arena-floor', x: 347.0, y: -1.0, w: 42.0, h: 8.0, depth: 4.0, style: 'moss' },

    // Boss Exit Gate: sealed until Tecelã-Raiz is defeated ('boss-defeated') (Y: 3.0 -> 7.8)
    {
      id: 'gate-boss',
      x: 365.0,
      y: 5.4,
      w: 1.4,
      h: 4.8,
      depth: 3.6,
      style: 'gate',
      initiallySolid: true,
      triggerBehavior: 'gate',
      linkedTriggerId: 'boss-defeated',
      glowColor: 0xffd57a,
    },
    // Monumental root wall above gate-boss preventing early bypass (Y: 7.8 -> 17.8)
    {
      id: 'z7-gate-arch',
      x: 365.0,
      y: 12.8,
      w: 3.0,
      h: 10.0,
      depth: 3.8,
      style: 'wall',
      climbableWall: false,
    },

    // =========================================================================
    // ZONE 8: SANTUÁRIO DA ÁRVORE ANCESTRAL (X: 368 -> 412)
    // =========================================================================
    // Serene enemy-free approach with cp-8 (371) (X: 368.0 -> 375.0, top Y = 3.0)
    { id: 'z8-approach', x: 371.5, y: -1.0, w: 7.0, h: 8.0, depth: 3.8, style: 'moss' },
    // Broad moonlit temple ascent steps (Y = 4.0 -> 4.5 -> 5.0)
    { id: 'z8-step-1', x: 376.5, y: -0.5, w: 3.0, h: 9.0, depth: 3.8, style: 'stone' },
    { id: 'z8-step-2', x: 379.5, y: -0.25, w: 3.0, h: 9.5, depth: 3.8, style: 'stone' },
    // Grand Sanctuary Terrace housing the Sisters' Altar at X=394, Y=5.0 (X: 381.0 -> 412.0, top Y = 5.0)
    { id: 'z8-sanctuary-terrace', x: 396.5, y: 0.0, w: 31.0, h: 10.0, depth: 4.4, style: 'moss' },
  ],

  trees: [
    // Zone 1: First climbable tree with DropCrate directly aligned over plate-z1 (X = 23.4)
    {
      id: 'tree-z1',
      x: 20.5,
      baseY: 0.0,
      topY: 6.4,
      trunkWidth: 1.1,
      canopyRadius: 3.0,
      branches: [
        { y: 3.0, offsetX: -1.6, w: 2.2 },
        { y: 4.4, offsetX: 2.3, w: 3.2 },
      ],
      glowColor: 0x5be8ff,
    },
    // Zone 2: Signature set-piece tree above spider-z2-1 patrol (X = 69)
    {
      id: 'tree-z2-1',
      x: 69.0,
      baseY: 0.0,
      topY: 7.4,
      trunkWidth: 1.15,
      canopyRadius: 3.4,
      branches: [
        { y: 3.4, offsetX: -1.8, w: 2.4 },
        { y: 4.8, offsetX: 2.4, w: 3.4 },
        { y: 6.8, offsetX: -1.5, w: 2.4 },
      ],
      glowColor: 0x8ef0c0,
    },
    // Zone 2: Second tree overlooking spider-z2-2 guarding gate-z2
    {
      id: 'tree-z2-2',
      x: 86.0,
      baseY: 0.0,
      topY: 7.2,
      trunkWidth: 1.15,
      canopyRadius: 3.2,
      branches: [
        { y: 3.4, offsetX: -1.7, w: 2.2 },
        { y: 4.8, offsetX: 2.5, w: 3.4 },
      ],
      glowColor: 0x8ef0c0,
    },
    // Zone 3: Safe refuge tree in the middle of the rhythmic retractable thorn corridor
    {
      id: 'tree-z3-refuge',
      x: 139.6,
      baseY: 6.5,
      topY: 12.2,
      trunkWidth: 1.05,
      canopyRadius: 2.8,
      branches: [
        { y: 9.4, offsetX: -1.4, w: 2.2 },
        { y: 10.6, offsetX: 1.5, w: 2.4 },
      ],
      glowColor: 0x79f2d8,
    },
    // Zone 5: Spore marsh climbable tree kicking off the 5-step co-op chain
    {
      id: 'tree-z5-1',
      x: 234.0,
      baseY: 2.0,
      topY: 9.2,
      trunkWidth: 1.15,
      canopyRadius: 3.2,
      branches: [
        { y: 5.2, offsetX: -1.6, w: 2.2 },
        { y: 6.6, offsetX: 2.6, w: 3.4 },
        { y: 8.6, offsetX: -1.5, w: 2.2 },
      ],
      glowColor: 0x62f2e8,
    },
    // Zone 6: Giant Storm Canopy Tree #1 holding bell-z6-1 in upper bough
    {
      id: 'tree-z6-1',
      x: 283.5,
      baseY: 5.2,
      topY: 13.4,
      trunkWidth: 1.2,
      canopyRadius: 3.6,
      branches: [
        { y: 8.4, offsetX: -1.8, w: 2.6 },
        { y: 10.2, offsetX: 2.1, w: 3.0 },
      ],
      glowColor: 0xffcf77,
    },
    // Zone 6: Giant Storm Canopy Tree #2 holding crate-z6-1 over spider-z6-1
    {
      id: 'tree-z6-2',
      x: 292.6,
      baseY: 5.3,
      topY: 13.6,
      trunkWidth: 1.2,
      canopyRadius: 3.6,
      branches: [
        { y: 9.8, offsetX: -2.4, w: 3.4 },
        { y: 11.0, offsetX: 2.2, w: 3.0 },
      ],
      glowColor: 0xffcf77,
    },
    // Zone 7: Boss Arena West Tree (Phase 1 crate + high fragment)
    {
      id: 'tree-boss-west',
      x: 331.5,
      baseY: 3.0,
      topY: 11.0,
      trunkWidth: 1.2,
      canopyRadius: 3.4,
      branches: [
        { y: 6.6, offsetX: -1.7, w: 2.2 },
        { y: 8.0, offsetX: 2.6, w: 3.4 },
        { y: 10.2, offsetX: -1.6, w: 2.4 },
      ],
      glowColor: 0xff9f68,
    },
    // Zone 7: Boss Arena East Tree (Phase 3 crate + high fragment)
    {
      id: 'tree-boss-east',
      x: 356.5,
      baseY: 3.0,
      topY: 11.0,
      trunkWidth: 1.2,
      canopyRadius: 3.4,
      branches: [
        { y: 6.6, offsetX: 1.7, w: 2.2 },
        { y: 8.0, offsetX: -2.6, w: 3.4 },
        { y: 10.2, offsetX: 1.6, w: 2.4 },
      ],
      glowColor: 0xff9f68,
    },
  ],

  dropCrates: [
    // Zone 1: Drops straight down onto plate-z1 (X = 23.4) to activate bridge-z1
    {
      id: 'crate-z1',
      treeId: 'tree-z1',
      spawnX: 23.4,
      spawnY: 4.95,
      w: 1.0,
      h: 1.0,
      landingZoneX: 23.4,
      landingZoneY: 0.0,
      respawnSec: 3.2,
      color: 0xffc66d,
    },
    // Zone 2: Signature Spider #1 smash crate (landingZoneX inside spider-z2-1 patrol 66.5..76.5)
    {
      id: 'crate-z2-1',
      treeId: 'tree-z2-1',
      spawnX: 72.0,
      spawnY: 5.35,
      w: 1.1,
      h: 1.0,
      landingZoneX: 72.0,
      landingZoneY: 0.0,
      respawnSec: 3.2,
      color: 0xffb85c,
    },
    // Zone 2: Spider #2 smash crate guarding gate-z2 (landingZoneX inside spider-z2-2 patrol 85.0..95.0)
    {
      id: 'crate-z2-2',
      treeId: 'tree-z2-2',
      spawnX: 89.1,
      spawnY: 5.35,
      w: 1.1,
      h: 1.0,
      landingZoneX: 89.1,
      landingZoneY: 0.0,
      respawnSec: 3.2,
      color: 0xffb85c,
    },
    // Zone 5: Marsh tree crate aligned over beetle-z5-2 patrol (235.5..242.5)
    {
      id: 'crate-z5-1',
      treeId: 'tree-z5-1',
      spawnX: 237.2,
      spawnY: 7.15,
      w: 1.1,
      h: 1.0,
      landingZoneX: 237.2,
      landingZoneY: 2.0,
      respawnSec: 3.2,
      color: 0xffb85c,
    },
    // Zone 6: Canopy tree crate aligned over spider-z6-1 patrol (289.3..294.2)
    {
      id: 'crate-z6-1',
      treeId: 'tree-z6-2',
      spawnX: 289.8,
      spawnY: 10.35,
      w: 1.1,
      h: 1.0,
      landingZoneX: 289.8,
      landingZoneY: 5.3,
      respawnSec: 3.2,
      color: 0xffcf77,
    },
    // Zone 7: Boss Phase 1 West Crate (landingZoneX inside boss patrol 332.0..356.0)
    {
      id: 'crate-boss-west',
      treeId: 'tree-boss-west',
      spawnX: 334.6,
      spawnY: 8.55,
      w: 1.2,
      h: 1.1,
      landingZoneX: 334.6,
      landingZoneY: 3.0,
      respawnSec: 3.5,
      color: 0xffb347,
    },
    // Zone 7: Boss Phase 3 East Crate (landingZoneX inside boss patrol 332.0..356.0)
    {
      id: 'crate-boss-east',
      treeId: 'tree-boss-east',
      spawnX: 353.4,
      spawnY: 8.55,
      w: 1.2,
      h: 1.1,
      landingZoneX: 353.4,
      landingZoneY: 3.0,
      respawnSec: 3.5,
      color: 0xffb347,
    },
  ],

  acousticBells: [
    // Zone 1: Introductory acoustic bell pausing thorn-z1
    {
      id: 'bell-z1',
      x: 38.2,
      y: 2.7,
      radius: 2.0,
      linkedHazardIds: ['thorn-z1'],
      pauseDurationSec: 4.5,
      color: 0x5be8ff,
    },
    // Zone 3: Rhythmic corridor bells pausing overlapping thorn pairs
    {
      id: 'bell-z3-1',
      x: 134.8,
      y: 9.2,
      radius: 2.0,
      linkedHazardIds: ['thorn-z3-1', 'thorn-z3-2'],
      pauseDurationSec: 4.5,
      color: 0x79f2d8,
    },
    {
      id: 'bell-z3-2',
      x: 144.2,
      y: 9.2,
      radius: 2.0,
      linkedHazardIds: ['thorn-z3-2', 'thorn-z3-3'],
      pauseDurationSec: 4.5,
      color: 0x79f2d8,
    },
    // Zone 5: Marsh bell guarded by beetle-z5-2 pausing marsh thorns
    {
      id: 'bell-z5-1',
      x: 242.2,
      y: 4.8,
      radius: 2.0,
      linkedHazardIds: ['thorn-z5-1', 'thorn-z5-2'],
      pauseDurationSec: 4.5,
      color: 0x62f2e8,
    },
    // Zone 6: Canopy bell pausing thorn-z6-1..2 while the meow lures spider-z6-1 under crate-z6-1
    {
      id: 'bell-z6-1',
      x: 286.2,
      y: 11.6,
      radius: 2.4,
      linkedHazardIds: ['thorn-z6-1', 'thorn-z6-2'],
      pauseDurationSec: 4.5,
      color: 0x79f2d8,
    },
    // Zone 7: Boss arena central bell pausing thorn-boss-1..2 during Phase 2
    {
      id: 'bell-boss',
      x: 344.0,
      y: 6.0,
      radius: 2.2,
      linkedHazardIds: ['thorn-boss-1', 'thorn-boss-2'],
      pauseDurationSec: 5.0,
      color: 0x79f2d8,
    },
  ],

  retractableThorns: [
    // Zone 1: Demonstrative thorn paired with bell-z1
    {
      id: 'thorn-z1',
      x: 40.8,
      y: 0.45,
      w: 2.2,
      h: 0.9,
      retractedSec: 2.0,
      telegraphSec: 0.85,
      extendedSec: 1.3,
      phaseOffsetSec: 0.0,
    },
    // Zone 3: Rhythmic thorn corridor around tree-z3-refuge
    {
      id: 'thorn-z3-1',
      x: 136.8,
      y: 6.95,
      w: 2.2,
      h: 0.9,
      retractedSec: 1.8,
      telegraphSec: 0.75,
      extendedSec: 1.4,
      phaseOffsetSec: 0.0,
    },
    {
      id: 'thorn-z3-2',
      x: 142.2,
      y: 6.95,
      w: 2.2,
      h: 0.9,
      retractedSec: 1.8,
      telegraphSec: 0.75,
      extendedSec: 1.4,
      phaseOffsetSec: 1.3,
    },
    {
      id: 'thorn-z3-3',
      x: 145.8,
      y: 6.95,
      w: 2.0,
      h: 0.9,
      retractedSec: 1.8,
      telegraphSec: 0.75,
      extendedSec: 1.4,
      phaseOffsetSec: 2.6,
    },
    // Zone 5: Spore marsh thorn pair controlled by bell-z5-1
    {
      id: 'thorn-z5-1',
      x: 244.8,
      y: 2.45,
      w: 2.4,
      h: 0.9,
      retractedSec: 1.7,
      telegraphSec: 0.75,
      extendedSec: 1.45,
      phaseOffsetSec: 0.0,
    },
    {
      id: 'thorn-z5-2',
      x: 248.4,
      y: 2.45,
      w: 2.4,
      h: 0.9,
      retractedSec: 1.7,
      telegraphSec: 0.75,
      extendedSec: 1.45,
      phaseOffsetSec: 1.4,
    },
    // Zone 6: Lower canopy thorns paused by bell-z6-1
    {
      id: 'thorn-z6-1',
      x: 300.9,
      y: 5.95,
      w: 2.2,
      h: 0.9,
      retractedSec: 1.7,
      telegraphSec: 0.75,
      extendedSec: 1.4,
      phaseOffsetSec: 0.0,
    },
    {
      id: 'thorn-z6-2',
      x: 304.1,
      y: 5.95,
      w: 2.2,
      h: 0.9,
      retractedSec: 1.7,
      telegraphSec: 0.75,
      extendedSec: 1.4,
      phaseOffsetSec: 1.3,
    },
    // Zone 7: Boss arena thorns flanking nest-boss
    {
      id: 'thorn-boss-1',
      x: 339.5,
      y: 3.45,
      w: 2.6,
      h: 0.9,
      retractedSec: 2.0,
      telegraphSec: 0.8,
      extendedSec: 1.4,
      phaseOffsetSec: 0.0,
    },
    {
      id: 'thorn-boss-2',
      x: 348.5,
      y: 3.45,
      w: 2.6,
      h: 0.9,
      retractedSec: 2.0,
      telegraphSec: 0.8,
      extendedSec: 1.4,
      phaseOffsetSec: 1.6,
    },
  ],

  destructibles: [
    // Zone 4: Introductory cracked stone wall destroyed by Living Bomb volley/Bash
    {
      id: 'wall-z4-1',
      x: 200.5,
      y: 7.3,
      w: 1.3,
      h: 4.2,
      depth: 3.2,
      kind: 'crackedWall',
      color: 0xff9b52,
    },
    // Zone 4: Armored silk web sealing the cavern exit behind wall-z4-1
    {
      id: 'web-z4-1',
      x: 204.8,
      y: 7.3,
      w: 1.3,
      h: 4.2,
      depth: 3.2,
      kind: 'armoredWeb',
      color: 0xc299ff,
    },
    // Zone 5: Cracked stone wall concluding the 5-step co-op chain
    {
      id: 'wall-z5-exit',
      x: 256.2,
      y: 4.1,
      w: 1.4,
      h: 4.2,
      depth: 3.4,
      kind: 'crackedWall',
      color: 0xff9b52,
    },
  ],

  bombNests: [
    // Zone 4: Introductory Living Bomb nest facing wall-z4-1 & web-z4-1
    {
      id: 'nest-z4-1',
      x: 193.5,
      y: 5.65,
      respawnSec: 3.0,
      fuseSec: 4.2,
      color: 0xff8b3d,
    },
    // Zone 5: Marsh Living Bomb nest facing wall-z5-exit
    {
      id: 'nest-z5-1',
      x: 251.2,
      y: 2.45,
      respawnSec: 3.0,
      fuseSec: 4.2,
      color: 0xff8b3d,
    },
    // Zone 7: Central Boss Arena Living Bomb nest (Phase 2 volley/Bash)
    {
      id: 'nest-boss',
      x: 344.0,
      y: 3.45,
      respawnSec: 3.2,
      fuseSec: 4.5,
      color: 0xff8b3d,
    },
  ],

  enemies: [
    // Zone 2: Signature Weaver Spider #1 patrolling under tree-z2-1 / crate-z2-1
    {
      id: 'spider-z2-1',
      kind: 'spider',
      x: 73.2,
      y: 0.55,
      patrolMinX: 66.5,
      patrolMaxX: 76.5,
      maxHp: 1,
      facing: -1,
    },
    // Zone 2: Weaver Spider #2 guarding latch-z2 and gate-z2 under tree-z2-2 / crate-z2-2
    {
      id: 'spider-z2-2',
      kind: 'spider',
      x: 91.0,
      y: 0.55,
      patrolMinX: 85.0,
      patrolMaxX: 95.0,
      maxHp: 1,
      facing: -1,
      guardGateId: 'gate-z2',
    },
    // Zone 5: Introductory Shield Beetle (Growl locks shield -> Flank + Attack)
    {
      id: 'beetle-z5-1',
      kind: 'shieldBeetle',
      x: 227.0,
      y: 2.55,
      patrolMinX: 222.5,
      patrolMaxX: 230.5,
      maxHp: 2,
      facing: -1,
    },
    // Zone 5: Second Shield Beetle protecting bell-z5-1 under crate-z5-1
    {
      id: 'beetle-z5-2',
      kind: 'shieldBeetle',
      x: 239.2,
      y: 2.55,
      patrolMinX: 235.5,
      patrolMaxX: 242.5,
      maxHp: 2,
      facing: -1,
    },
    // Zone 6: Canopy Weaver Spider lured by bell-z6-1 meow directly under crate-z6-1
    {
      id: 'spider-z6-1',
      kind: 'spider',
      x: 292.0,
      y: 5.85,
      patrolMinX: 289.3,
      patrolMaxX: 294.2,
      maxHp: 1,
      facing: -1,
    },
    // Zone 7: Cooperative 3-Phase Boss "Tecelã-Raiz" guarding gate-boss
    {
      id: 'boss-tecela',
      kind: 'boss',
      x: 346.0,
      y: 4.2,
      patrolMinX: 332.0,
      patrolMaxX: 356.0,
      maxHp: 3,
      facing: -1,
      guardGateId: 'gate-boss',
    },
  ],

  ropes: [
    // Zone 3: Rope Pulley #1 — Signature vertical climb onto Zone 3 cliff
    {
      id: 'rope-1',
      holdWheelX: 109.5,
      holdWheelY: 11.5,
      holdPadX: 109.5,
      holdPadY: 0.4,
      climbWheelX: 115.5,
      climbWheelY: 11.5,
      slackBottomY: 6.2,
      tautBottomY: 1.5,
      targetLedgeY: 6.5,
      latchId: 'latch-rope-1',
      color: 0x79f2d8,
    },
    // Zone 3: Rope Pulley #2 — Joyful swing-rope across the bioluminescent ravine into Zone 4
    {
      id: 'rope-2',
      holdWheelX: 149.0,
      holdWheelY: 12.0,
      holdPadX: 149.0,
      holdPadY: 6.9,
      climbWheelX: 153.25,
      climbWheelY: 12.0,
      slackBottomY: 9.8,
      tautBottomY: 6.6,
      targetLedgeY: 6.5,
      latchId: 'latch-rope-2',
      color: 0x9e8cff,
    },
    // Zone 6: Rope Pulley #3 — Aerial canopy vine lowered from Y=11.2 down to lower branch Y=5.5
    {
      id: 'rope-3',
      holdWheelX: 306.8,
      holdWheelY: 16.5,
      holdPadX: 306.8,
      holdPadY: 11.6,
      climbWheelX: 310.5,
      climbWheelY: 16.5,
      slackBottomY: 12.2,
      tautBottomY: 6.4,
      targetLedgeY: 11.2,
      latchId: 'latch-rope-3',
      color: 0xffd16e,
    },
  ],

  plates: [
    {
      id: 'plate-z1',
      x: 23.4,
      y: 0.1,
      w: 2.4,
      targetId: 'bridge-z1',
      latchId: 'latch-z1',
      color: 0x5ce8ff,
      label: 'Ponte de Luz',
    },
  ],

  latches: [
    {
      id: 'latch-z1',
      x: 34.8,
      y: 0.7,
      targetId: 'plate-z1',
      color: 0x5ce8ff,
      label: 'Travar Ponte de Luz',
    },
    {
      id: 'latch-z2',
      x: 95.6,
      y: 0.7,
      targetId: 'gate-z2',
      color: 0x8ef0c0,
      label: 'Abrir Portão de Raízes',
    },
    {
      id: 'latch-rope-1',
      x: 122.0,
      y: 7.2,
      targetId: 'rope-1',
      color: 0x79f2d8,
      label: 'Travar Roldana Luminosa',
    },
    {
      id: 'latch-rope-2',
      x: 157.4,
      y: 7.2,
      targetId: 'rope-2',
      color: 0x9e8cff,
      label: 'Travar Corda da Ravina',
    },
    {
      id: 'latch-z4',
      x: 190.2,
      y: 5.9,
      targetId: 'bridge-z4',
      color: 0x5be8ff,
      label: 'Invocar Rampa de Luz',
    },
    {
      id: 'latch-z5',
      x: 258.5,
      y: 4.3,
      targetId: 'bridge-z5',
      color: 0x62f2e8,
      label: 'Invocar Ponte do Brejo',
    },
    {
      id: 'latch-rope-3',
      x: 313.8,
      y: 11.8,
      targetId: 'rope-3',
      color: 0xffd16e,
      label: 'Travar Cipó das Copas',
    },
  ],

  seesaws: [
    {
      id: 'seesaw-1',
      pivotX: 182.6,
      pivotY: 2.4,
      length: 8.5,
      thickness: 0.45,
      maxAngle: 0.42,
    },
  ],

  bashOrbs: [
    { id: 'bash-1', x: 275.8, y: 8.2, radius: 0.72, color: 0x6ff5ff },
    { id: 'bash-2', x: 281.8, y: 10.4, radius: 0.72, color: 0x90e8ff },
    { id: 'bash-3', x: 298.8, y: 11.8, radius: 0.72, color: 0xb799ff },
    { id: 'bash-4', x: 304.2, y: 12.2, radius: 0.72, color: 0xffcf77 },
  ],

  // 36 Spirit Fragments — "Centelhas do ronronar de Mirela" (5+5+5+5+5+5+2+4)
  fragments: [
    // Zone 1: Clareira do Despertar (5)
    { id: 'frag-1', x: 9.0, y: 2.55, value: 1 },
    { id: 'frag-2', x: 14.2, y: 5.15, value: 1 },
    { id: 'frag-3', x: 15.6, y: 5.15, value: 1 },
    { id: 'frag-4', x: 18.9, y: 4.1, value: 1 },
    { id: 'frag-5', x: 29.75, y: 1.35, value: 1 },

    // Zone 2: Bosque das Teias Baixas (5)
    { id: 'frag-6', x: 67.5, y: 7.9, value: 1 },
    { id: 'frag-7', x: 74.5, y: 1.4, value: 1 },
    { id: 'frag-8', x: 80.1, y: 2.35, value: 1 },
    { id: 'frag-9', x: 84.3, y: 4.5, value: 1 },
    { id: 'frag-10', x: 99.8, y: 1.4, value: 1 },

    // Zone 3: Ravina das Cordas Luminosas (5)
    { id: 'frag-11', x: 108.5, y: 2.0, value: 1 },
    { id: 'frag-12', x: 115.5, y: 4.4, value: 1 },
    { id: 'frag-13', x: 128.5, y: 7.8, value: 1 },
    { id: 'frag-14', x: 141.1, y: 11.7, value: 1 },
    { id: 'frag-15', x: 153.25, y: 8.8, value: 1 },

    // Zone 4: Caverna dos Espelhos (5)
    { id: 'frag-16', x: 169.8, y: 8.6, value: 1 },
    { id: 'frag-17', x: 171.4, y: 9.0, value: 1 },
    { id: 'frag-18', x: 173.0, y: 8.6, value: 1 },
    { id: 'frag-19', x: 185.4, y: 5.2, value: 1 },
    { id: 'frag-20', x: 202.6, y: 6.6, value: 1 },

    // Zone 5: Brejo dos Esporos e Geada (5)
    { id: 'frag-21', x: 226.5, y: 6.1, value: 1 },
    { id: 'frag-22', x: 232.5, y: 9.8, value: 1 },
    { id: 'frag-23', x: 239.2, y: 4.1, value: 1 },
    { id: 'frag-24', x: 246.6, y: 5.7, value: 1 },
    { id: 'frag-25', x: 259.0, y: 5.0, value: 1 },

    // Zone 6: Copas da Tempestade (5)
    { id: 'frag-26', x: 275.8, y: 9.7, value: 1 },
    { id: 'frag-27', x: 281.8, y: 12.0, value: 1 },
    { id: 'frag-28', x: 294.8, y: 12.2, value: 1 },
    { id: 'frag-29', x: 301.5, y: 13.0, value: 1 },
    { id: 'frag-30', x: 310.5, y: 9.0, value: 1 },

    // Zone 7: Limiar da Tecelã (2 — high branches of Boss arena trees)
    { id: 'frag-31', x: 329.9, y: 11.4, value: 1 },
    { id: 'frag-32', x: 358.1, y: 11.4, value: 1 },

    // Zone 8: Santuário da Árvore Ancestral (4 — serene steps & twin pools)
    { id: 'frag-33', x: 376.5, y: 5.2, value: 1 },
    { id: 'frag-34', x: 379.5, y: 5.7, value: 1 },
    { id: 'frag-35', x: 386.8, y: 6.3, value: 1 },
    { id: 'frag-36', x: 401.2, y: 6.3, value: 1 },
  ],

  checkpoints: [
    { id: 'cp-1', zoneIndex: 0, x: 4.5, y: 0.5, name: 'Clareira do Despertar' },
    { id: 'cp-2', zoneIndex: 1, x: 53.0, y: 0.5, name: 'Bosque das Teias Baixas' },
    { id: 'cp-3', zoneIndex: 2, x: 105.0, y: 0.5, name: 'Ravina das Cordas Luminosas' },
    { id: 'cp-4', zoneIndex: 3, x: 159.0, y: 7.0, name: 'Caverna dos Espelhos' },
    { id: 'cp-5', zoneIndex: 4, x: 211.0, y: 5.7, name: 'Brejo dos Esporos e Geada' },
    { id: 'cp-6', zoneIndex: 5, x: 265.0, y: 5.7, name: 'Copas da Tempestade' },
    { id: 'cp-7', zoneIndex: 6, x: 319.0, y: 6.3, name: 'Limiar da Tecelã' },
    { id: 'cp-8', zoneIndex: 7, x: 371.0, y: 3.5, name: 'Santuário da Árvore Ancestral' },
  ],

  hazards: [
    // Deep thorny briar bed at bottom of Zone 3 ravine (clean damage + safe recovery if slipping off rope-2)
    { id: 'hazard-z3-ravine', x: 153.25, y: 0.75, w: 4.8, h: 0.9, kind: 'thorns' },
    // Deep thorny beds beneath Zone 6 treetops
    { id: 'hazard-z6-west', x: 281.7, y: 0.45, w: 19.0, h: 0.9, kind: 'thorns' },
    { id: 'hazard-z6-east', x: 301.9, y: 0.45, w: 19.0, h: 0.9, kind: 'thorns' },
  ],

  waterPools: [
    // Zone 1 glowing chasm pool (harmless + left climb-out stairs)
    { id: 'water-z1', x: 30.0, y: -1.85, w: 5.8, h: 1.1, harmful: false, tint: 0x26b8cc },
    // Zone 4 central mirror pool for Scene #4 (Mirela's reflection)
    { id: 'water-z4-mirror', x: 173.5, y: 0.96, w: 6.4, h: 0.24, harmful: false, tint: 0x4ae0fa },
    // Zone 4 reflective basin under counterweight seesaw
    { id: 'water-z4-seesaw', x: 183.8, y: 0.45, w: 8.8, h: 0.9, harmful: false, tint: 0x30c9eb },
    // Zone 5 shallow glowing frost-bog puddles (harmless reflective accents)
    { id: 'water-z5-bog1', x: 226.5, y: 1.96, w: 5.0, h: 0.18, harmful: false, tint: 0x3ba8c4 },
    { id: 'water-z5-bog2', x: 247.5, y: 1.96, w: 4.8, h: 0.18, harmful: false, tint: 0x489eb8 },
    // Zone 8 symmetric sanctuary reflection pools flanking Beatriz & Serena's twin altar runes
    { id: 'water-z8-left', x: 386.8, y: 4.96, w: 4.4, h: 0.16, harmful: false, tint: 0x62e2f5 },
    { id: 'water-z8-right', x: 401.2, y: 4.96, w: 4.4, h: 0.16, harmful: false, tint: 0xffd584 },
  ],

  hints: [
    {
      id: 'hint-move',
      x: 5.0,
      y: 1.0,
      title: 'Despertar na Clareira',
      keys: '[A/D] Mover · [Espaço] Pular · [Tab/Q] Trocar entre Beatriz e Serena · [F] Seguir',
      radius: 3.8,
    },
    {
      id: 'hint-boost',
      x: 14.8,
      y: 1.0,
      title: 'Impulso Cooperativo (Cat Boost)',
      keys: 'Agache Beatriz ou Serena com [E] · troque [Tab/Q] e pule sobre a irmã até os cogumelos',
      radius: 3.4,
    },
    {
      id: 'hint-tree-crate',
      x: 21.4,
      y: 1.0,
      title: 'Escalar Árvore & Caixa na Placa',
      keys: 'Escale o tronco com [W/S] · no galho, use [Clique/J/X] ou [E] para soltar a caixa sobre a placa',
      radius: 3.6,
    },
    {
      id: 'hint-bell',
      x: 37.8,
      y: 1.0,
      title: 'Sino Acústico & Espinhos',
      keys: 'Pressione [C/K] para Miar perto do sino e pausar os espinhos retráteis',
      radius: 3.4,
    },
    {
      id: 'hint-spider-lure',
      x: 67.5,
      y: 1.0,
      title: 'Isca Sonora & Galho Pesado',
      keys: 'Suba a árvore [W/S] · troque [Tab/Q], Mie [C/K] na sombra para atrair a aranha e derrube a caixa [Clique/J/X]',
      radius: 4.4,
    },
    {
      id: 'hint-rope-1',
      x: 109.5,
      y: 1.0,
      title: 'Segurar & Escalar Corda',
      keys: 'Segure a corda com [E] · troque [Tab/Q], suba com [W/S] e salte no topo com [Espaço]',
      radius: 4.5,
    },
    {
      id: 'hint-walljump',
      x: 167.0,
      y: 1.8,
      title: 'Chaminé de Cristal',
      keys: 'Pule contra os pilares musgosos e pressione [Espaço] para escalar até as centelhas',
      radius: 3.6,
    },
    {
      id: 'hint-seesaw',
      x: 178.8,
      y: 1.8,
      title: 'Tronco Contrapeso',
      keys: 'Pise na ponta esquerda com uma irmã · troque [Tab/Q] e salte da ponta elevada',
      radius: 3.8,
    },
    {
      id: 'hint-bomb-volley',
      x: 193.5,
      y: 6.2,
      title: 'Vôlei de Bomba Viva',
      keys: 'Rosne [V/L] ou Ataque [Clique/J/X] para passar o esporo · use Spirit Bash [Shift/Botão Dir.] contra a parede e a teia',
      radius: 4.4,
    },
    {
      id: 'hint-revive',
      x: 215.0,
      y: 6.2,
      title: 'Calor que Revive',
      keys: 'Se Beatriz ou Serena cair, corra até ela e segure [E] para lamber e reerguer sua irmã',
      radius: 3.6,
    },
    {
      id: 'hint-beetle-growl',
      x: 223.8,
      y: 2.8,
      title: 'Besouro Sentinela de Carapaça',
      keys: 'Rosne [V/L] de frente para travar o escudo · troque [Tab/Q], flanqueie e Ataque [Clique/J/X] pelas costas',
      radius: 4.0,
    },
    {
      id: 'hint-bash',
      x: 272.2,
      y: 6.2,
      title: 'Impulso Espiritual (Spirit Bash)',
      keys: 'Perto de um orbe ou bomba, segure [Shift/Botão Dir.], mire e solte para voar entre as copas',
      radius: 4.2,
    },
    {
      id: 'hint-rope-3',
      x: 306.8,
      y: 12.0,
      title: 'Cipó das Copas',
      keys: 'Segure [E] no galho superior para baixar o cipó até sua irmã abaixo',
      radius: 4.2,
    },
    {
      id: 'hint-boss',
      x: 327.0,
      y: 4.0,
      title: 'Guardiã Tecelã-Raiz',
      keys: 'Fase 1: Árvore + Miar [C/K] + Caixa · Fase 2: Sino + Bomba Viva [Shift/Clique] · Fase 3: Rosnar [V/L] + Flanco ou Caixa Leste',
      radius: 4.8,
    },
    {
      id: 'hint-sanctuary',
      x: 391.0,
      y: 6.0,
      title: 'Santuário da Árvore Ancestral',
      keys: 'Posicione Beatriz na runa âmbar e Serena na runa lilás juntas para despertar o ninho de Mirela',
      radius: 5.5,
    },
  ],

  sanctuary: {
    x: 394.0,
    y: 5.0,
    beatrizPadX: 391.5,
    serenaPadX: 396.5,
    padY: 5.2,
    radius: 5.5,
  },
};

export function getZoneAtX(level: LevelData, x: number): ZoneDef {
  const { zones } = level;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (x >= z.startX && x < z.endX) {
      return z;
    }
  }
  if (x < zones[0].startX) {
    return zones[0];
  }
  return zones[zones.length - 1];
}
