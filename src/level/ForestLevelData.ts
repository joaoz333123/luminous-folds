import type { LevelData, ZoneDef } from '../types';

export const FOREST_LEVEL: LevelData = {
  name: 'Floresta do Luar Partido',
  spawnEmber: { x: 3.5, y: 1.0 },
  spawnLumi: { x: 5.4, y: 1.0 },
  worldBounds: { minX: 0, maxX: 166, minY: -5, maxY: 22 },

  zones: [
    {
      index: 0,
      name: 'Clareira do Despertar',
      subtitle: 'Onde o luar toca o musgo antigo',
      startX: 0,
      endX: 34,
      ambientColor: 0x25446b,
      fogColor: 0x071424,
      moonColor: 0x8cc9ff,
      accentColor: 0x5be8ff,
    },
    {
      index: 1,
      name: 'Ravina das Cordas Luminosas',
      subtitle: 'Confiança tecida entre galhos ancestrais',
      startX: 34,
      endX: 68,
      ambientColor: 0x1d4b5a,
      fogColor: 0x061923,
      moonColor: 0x86f0e0,
      accentColor: 0x79f2d8,
    },
    {
      index: 2,
      name: 'Caverna dos Espelhos',
      subtitle: 'Águas quietas que guardam ecos de cristal',
      startX: 68,
      endX: 104,
      ambientColor: 0x2c3670,
      fogColor: 0x090f28,
      moonColor: 0xaab4ff,
      accentColor: 0x9b9eff,
    },
    {
      index: 3,
      name: 'Copas da Luz',
      subtitle: 'Lanternas suspensas sobre o nevoeiro',
      startX: 104,
      endX: 138,
      ambientColor: 0x2a4562,
      fogColor: 0x0a1728,
      moonColor: 0xbce4ff,
      accentColor: 0xffcf77,
    },
    {
      index: 4,
      name: 'Santuário da Árvore Ancestral',
      subtitle: 'O coração desperto da floresta',
      startX: 138,
      endX: 166,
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
    { id: 'bound-left', x: -0.6, y: 8.0, w: 1.2, h: 28.0, depth: 4.0, style: 'wall', climbableWall: false },
    { id: 'bound-right', x: 166.6, y: 12.0, w: 1.2, h: 30.0, depth: 4.0, style: 'wall', climbableWall: false },

    // =========================================================================
    // ZONE 1: CLAREIRA DO DESPERTAR (X: 0 -> 34)
    // =========================================================================
    // Main mossy starting ground (top surface Y = 0.0)
    { id: 'z1-ground-start', x: 11.5, y: -2.5, w: 23.0, h: 5.0, depth: 3.4, style: 'moss' },
    // Gentle mossy stepping stone (top Y = 1.35) teaching jumping
    { id: 'z1-step-1', x: 8.5, y: 0.675, w: 2.6, h: 1.35, depth: 2.8, style: 'moss' },
    // Optional high glowing mushroom ledge (top Y = 4.2) — reachable via Cat Boost!
    {
      id: 'z1-boost-ledge',
      x: 15.5,
      y: 3.85,
      w: 3.8,
      h: 0.7,
      depth: 2.6,
      style: 'wood',
      oneWay: true,
      glowColor: 0x62f2e8,
    },

    // Chasm under Light Bridge (X: 23.0 -> 29.5) with zero-softlock left climb-out
    { id: 'z1-chasm-floor', x: 26.25, y: -3.7, w: 6.5, h: 2.6, depth: 3.6, style: 'stone' },
    { id: 'z1-climbout-1', x: 23.55, y: -1.8, w: 1.1, h: 1.2, depth: 3.0, style: 'stone' },

    // Co-op Puzzle 1: Light Bridge activated by plate-z1 / locked by latch-z1
    {
      id: 'bridge-z1',
      x: 26.25,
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

    // Right terrace after chasm (X: 29.5 -> 35.0, top Y = 0.0)
    { id: 'z1-ground-end', x: 32.25, y: -2.5, w: 5.5, h: 5.0, depth: 3.4, style: 'moss' },

    // =========================================================================
    // ZONE 2: RAVINA DAS CORDAS LUMINOSAS (X: 34 -> 68)
    // =========================================================================
    // Ravine approach floor (X: 35.0 -> 52.0, top Y = 0.0)
    { id: 'z2-floor', x: 43.5, y: -2.5, w: 17.0, h: 5.0, depth: 3.4, style: 'moss' },

    // High mossy cliff (X: 52.0 -> 62.0, top Y = 6.5) — requires Rope Pulley #1
    {
      id: 'z2-cliff-main',
      x: 57.0,
      y: 0.75,
      w: 10.0,
      h: 11.5,
      depth: 3.6,
      style: 'moss',
      climbableWall: false,
    },
    // Permanent upper step beside cliff materialized when latch-rope-1 is activated
    {
      id: 'bridge-rope-1',
      x: 50.8,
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

    // Ravine floor beneath Rope Pulley #2 (X: 62.0 -> 67.8)
    { id: 'z2-ravine-floor', x: 64.9, y: -2.35, w: 5.8, h: 5.3, depth: 3.6, style: 'stone' },
    // Permanent light span across ravine once latch-rope-2 is activated
    {
      id: 'bridge-rope-2',
      x: 64.9,
      y: 6.25,
      w: 5.8,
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
    // ZONE 3: CAVERNA DOS ESPELHOS (X: 68 -> 104)
    // =========================================================================
    // Entry ridge after Rope #2 (X: 67.8 -> 72.8, top Y = 6.5)
    { id: 'z3-ridge-entry', x: 70.3, y: 0.75, w: 5.0, h: 11.5, depth: 3.6, style: 'stone' },
    // Smooth descent ledge (X: 72.8 -> 74.6, top Y = 3.8)
    { id: 'z3-descent-1', x: 73.7, y: -0.6, w: 1.8, h: 8.8, depth: 3.2, style: 'stone' },

    // Cavern west floor (X: 74.6 -> 87.2, top Y = 1.0)
    { id: 'z3-floor-west', x: 80.9, y: -2.0, w: 12.6, h: 6.0, depth: 3.5, style: 'stone' },

    // Wall-Jump Chimney pillars (open archway below Y = 2.8, clear gap 3.8u between X=77.4 and X=81.2)
    {
      id: 'z3-wall-left',
      x: 76.8,
      y: 5.3,
      w: 1.2,
      h: 5.0,
      depth: 3.0,
      style: 'wall',
      climbableWall: true,
    },
    {
      id: 'z3-wall-right',
      x: 81.8,
      y: 5.15,
      w: 1.2,
      h: 4.7,
      depth: 3.0,
      style: 'wall',
      climbableWall: true,
    },
    // Secret crystal alcove at top of wall-jump chimney (top Y = 7.5)
    {
      id: 'z3-secret-alcove',
      x: 83.8,
      y: 7.15,
      w: 5.2,
      h: 0.7,
      depth: 2.8,
      style: 'stone',
      oneWay: true,
      glowColor: 0xa69eff,
    },

    // Reflective water basin beneath Seesaw Counterweight Log (X: 87.2 -> 97.0, floor top Y = 0.0)
    { id: 'z3-pool-floor', x: 92.1, y: -2.5, w: 9.8, h: 5.0, depth: 3.6, style: 'stone' },
    // Zero-softlock climb-out step on left edge of reflective pool (top Y = 0.5)
    { id: 'z3-pool-ramp', x: 87.85, y: 0.25, w: 1.3, h: 0.5, depth: 3.2, style: 'stone' },

    // Permanent light ramp materialized by latch-z3 for effortless partner ascent
    {
      id: 'bridge-z3-low',
      x: 93.0,
      y: 2.75,
      w: 3.0,
      h: 0.5,
      depth: 2.5,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-z3',
      glowColor: 0x5be8ff,
    },
    {
      id: 'bridge-z3',
      x: 95.85,
      y: 4.35,
      w: 2.7,
      h: 0.5,
      depth: 2.5,
      style: 'bridge',
      oneWay: true,
      initiallySolid: false,
      triggerBehavior: 'bridge',
      linkedTriggerId: 'latch-z3',
      glowColor: 0x5be8ff,
    },

    // Elevated cavern exit terrace entering Zone 4 (X: 97.0 -> 108.0, top Y = 5.2)
    {
      id: 'z3-exit-terrace',
      x: 102.5,
      y: 0.1,
      w: 11.0,
      h: 10.2,
      depth: 3.6,
      style: 'moss',
      climbableWall: false,
    },

    // =========================================================================
    // ZONE 4: COPAS DA LUZ (X: 104 -> 138)
    // =========================================================================
    // Launching mossy bough leading smoothly to bash-1 (top Y = 6.2)
    {
      id: 'z4-launch-bough',
      x: 109.2,
      y: 5.85,
      w: 2.4,
      h: 0.7,
      depth: 2.6,
      style: 'wood',
      oneWay: true,
    },

    // Lower recovery & partner mossy branch path (all gaps <= 2.8u, Y = 5.0..5.5)
    { id: 'z4-low-1', x: 112.5, y: 4.5, w: 4.6, h: 1.0, depth: 2.8, style: 'moss' },
    { id: 'z4-low-2', x: 119.7, y: 4.7, w: 4.6, h: 1.0, depth: 2.8, style: 'moss' },
    { id: 'z4-low-3', x: 126.9, y: 4.7, w: 4.2, h: 1.0, depth: 2.8, style: 'moss' },
    { id: 'z4-low-4', x: 134.2, y: 5.0, w: 5.2, h: 1.0, depth: 2.9, style: 'moss' },

    // Deep canopy mist bed floor under thorny hazards (top Y = 0.0)
    { id: 'z4-abyss-floor', x: 121.7, y: -2.5, w: 27.4, h: 5.0, depth: 3.8, style: 'stone' },

    // Upper Canopy Perch where first kitten holds Aerial Co-op Rope #3 (top Y = 11.2)
    {
      id: 'z4-upper-perch',
      x: 130.1,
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
      x: 133.8,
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

    // Canopy exit ridge entering Zone 5 (X: 135.4 -> 142.2, top Y = 11.2)
    {
      id: 'z4-canopy-exit',
      x: 138.8,
      y: 3.1,
      w: 6.8,
      h: 16.2,
      depth: 3.6,
      style: 'moss',
      climbableWall: false,
    },

    // =========================================================================
    // ZONE 5: SANTUÁRIO DA ÁRVORE ANCESTRAL (X: 138 -> 166)
    // =========================================================================
    // Broad moonlit temple descent steps
    { id: 'z5-step-1', x: 143.2, y: 2.0, w: 2.0, h: 14.0, depth: 3.6, style: 'stone' },
    { id: 'z5-step-2', x: 145.2, y: 1.0, w: 2.0, h: 12.0, depth: 3.6, style: 'stone' },
    // Grand Sanctuary Terrace (X: 146.2 -> 166.0, top Y = 5.0)
    { id: 'z5-sanctuary-terrace', x: 156.1, y: 0.0, w: 19.8, h: 10.0, depth: 4.4, style: 'moss' },
  ],

  ropes: [
    // Rope Pulley #1 — Signature vertical climb onto Zone 2 cliff
    {
      id: 'rope-1',
      holdWheelX: 43,
      holdWheelY: 11.5,
      holdPadX: 43,
      holdPadY: 0.4,
      climbWheelX: 49,
      climbWheelY: 11.5,
      slackBottomY: 6.2,
      tautBottomY: 1.5,
      targetLedgeY: 6.5,
      latchId: 'latch-rope-1',
      color: 0x79f2d8,
    },
    // Rope Pulley #2 — Joyful swing-rope across the bioluminescent ravine
    {
      id: 'rope-2',
      holdWheelX: 60.5,
      holdWheelY: 12.0,
      holdPadX: 60.5,
      holdPadY: 6.9,
      climbWheelX: 64.5,
      climbWheelY: 12.0,
      slackBottomY: 9.8,
      tautBottomY: 6.6,
      targetLedgeY: 6.5,
      latchId: 'latch-rope-2',
      color: 0x9e8cff,
    },
    // Rope Pulley #3 — Aerial canopy vine lowered from Y=11.2 down to lower branch Y=5.5
    {
      id: 'rope-3',
      holdWheelX: 130,
      holdWheelY: 16.5,
      holdPadX: 130,
      holdPadY: 11.6,
      climbWheelX: 134,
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
      x: 20.5,
      y: 0.1,
      w: 2.2,
      targetId: 'bridge-z1',
      latchId: 'latch-z1',
      color: 0x5ce8ff,
      label: 'Ponte de Luz',
    },
  ],

  latches: [
    {
      id: 'latch-z1',
      x: 31.2,
      y: 0.7,
      targetId: 'plate-z1',
      color: 0x5ce8ff,
      label: 'Travar Ponte de Luz',
    },
    {
      id: 'latch-rope-1',
      x: 55.5,
      y: 7.2,
      targetId: 'rope-1',
      color: 0x79f2d8,
      label: 'Travar Roldana Luminosa',
    },
    {
      id: 'latch-rope-2',
      x: 69.5,
      y: 7.2,
      targetId: 'rope-2',
      color: 0x9e8cff,
      label: 'Travar Corda da Ravina',
    },
    {
      id: 'latch-z3',
      x: 99.0,
      y: 5.9,
      targetId: 'bridge-z3',
      color: 0x5be8ff,
      label: 'Invocar Rampa de Luz',
    },
    {
      id: 'latch-rope-3',
      x: 136.5,
      y: 11.8,
      targetId: 'rope-3',
      color: 0xffd16e,
      label: 'Travar Cipó das Copas',
    },
  ],

  seesaws: [
    {
      id: 'seesaw-1',
      pivotX: 91.0,
      pivotY: 2.4,
      length: 8.5,
      thickness: 0.45,
      maxAngle: 0.42,
    },
  ],

  bashOrbs: [
    { id: 'bash-1', x: 112.5, y: 8.2, radius: 0.72, color: 0x6ff5ff },
    { id: 'bash-2', x: 118.5, y: 10.0, radius: 0.72, color: 0x90e8ff },
    { id: 'bash-3', x: 125.0, y: 9.2, radius: 0.72, color: 0xb799ff },
    { id: 'bash-4', x: 131.5, y: 10.5, radius: 0.72, color: 0xffcf77 },
  ],

  fragments: [
    // Zone 1 (4 fragments)
    { id: 'frag-1', x: 8.5, y: 2.5, value: 1 },
    { id: 'frag-2', x: 14.6, y: 5.1, value: 1 },
    { id: 'frag-3', x: 16.4, y: 5.1, value: 1 },
    { id: 'frag-4', x: 26.25, y: 1.4, value: 1 },

    // Zone 2 (4 fragments)
    { id: 'frag-5', x: 39.8, y: 2.1, value: 1 },
    { id: 'frag-6', x: 49.0, y: 4.5, value: 1 },
    { id: 'frag-7', x: 53.5, y: 7.7, value: 1 },
    { id: 'frag-8', x: 64.5, y: 8.7, value: 1 },

    // Zone 3 (6 fragments)
    { id: 'frag-9', x: 82.4, y: 8.4, value: 1 },
    { id: 'frag-10', x: 83.9, y: 8.85, value: 1 },
    { id: 'frag-11', x: 85.4, y: 8.4, value: 1 },
    { id: 'frag-12', x: 84.9, y: 2.95, value: 1 },
    { id: 'frag-13', x: 94.0, y: 5.15, value: 1 },
    { id: 'frag-14', x: 101.8, y: 6.3, value: 1 },

    // Zone 4 (6 fragments)
    { id: 'frag-15', x: 112.5, y: 9.75, value: 1 },
    { id: 'frag-16', x: 115.6, y: 11.1, value: 1 },
    { id: 'frag-17', x: 119.7, y: 6.25, value: 1 },
    { id: 'frag-18', x: 121.8, y: 11.3, value: 1 },
    { id: 'frag-19', x: 126.9, y: 6.25, value: 1 },
    { id: 'frag-20', x: 134.0, y: 9.2, value: 1 },

    // Zone 5 (4 fragments)
    { id: 'frag-21', x: 143.2, y: 10.2, value: 1 },
    { id: 'frag-22', x: 145.2, y: 8.2, value: 1 },
    { id: 'frag-23', x: 150.0, y: 6.4, value: 1 },
    { id: 'frag-24', x: 160.2, y: 6.4, value: 1 },
  ],

  checkpoints: [
    { id: 'cp-1', zoneIndex: 0, x: 4.5, y: 0.5, name: 'Clareira do Despertar' },
    { id: 'cp-2', zoneIndex: 1, x: 36.5, y: 0.5, name: 'Ravina das Cordas' },
    { id: 'cp-3', zoneIndex: 2, x: 70.5, y: 7.0, name: 'Caverna dos Espelhos' },
    { id: 'cp-4', zoneIndex: 3, x: 106.0, y: 5.7, name: 'Copas da Luz' },
    { id: 'cp-5', zoneIndex: 4, x: 140.0, y: 11.7, name: 'Santuário Ancestral' },
  ],

  hazards: [
    // Deep thorny briar bed at bottom of Zone 2 ravine (clean respawn if player slips off rope-2)
    { id: 'hazard-z2-ravine', x: 64.9, y: 0.75, w: 5.2, h: 0.9, kind: 'thorns' },
    // Small clearable briar patch in Zone 3 cavern
    { id: 'hazard-z3-thorns', x: 84.9, y: 1.35, w: 2.0, h: 0.7, kind: 'thorns' },
    // Deep thorny beds beneath Zone 4 treetops
    { id: 'hazard-z4-west', x: 115.6, y: 0.45, w: 14.4, h: 0.9, kind: 'thorns' },
    { id: 'hazard-z4-east', x: 129.1, y: 0.45, w: 12.2, h: 0.9, kind: 'thorns' },
  ],

  waterPools: [
    // Zone 1 glowing chasm pool (harmless + left stairs)
    { id: 'water-z1', x: 26.5, y: -1.85, w: 5.8, h: 1.1, harmful: false, tint: 0x26b8cc },
    // Zone 3 shallow mirror pool beneath wall-jump chimney
    { id: 'water-z3-mirror', x: 79.3, y: 0.96, w: 4.6, h: 0.24, harmful: false, tint: 0x3adcf7 },
    // Zone 3 reflective basin under counterweight seesaw
    { id: 'water-z3-seesaw', x: 92.4, y: 0.45, w: 8.8, h: 0.9, harmful: false, tint: 0x30c9eb },
    // Zone 5 tranquil sanctuary reflection pools flanking the twin altar runes
    { id: 'water-z5-left', x: 148.9, y: 4.96, w: 3.4, h: 0.16, harmful: false, tint: 0x62e2f5 },
    { id: 'water-z5-right', x: 161.3, y: 4.96, w: 3.8, h: 0.16, harmful: false, tint: 0xffd584 },
  ],

  hints: [
    {
      id: 'hint-move',
      x: 5.0,
      y: 1.0,
      title: 'Despertar na Clareira',
      keys: '[A/D] Mover · [Espaço] Pular · [Tab] Trocar entre Ember e Lumi',
      radius: 3.8,
    },
    {
      id: 'hint-boost',
      x: 15.2,
      y: 1.0,
      title: 'Impulso Cooperativo (Cat Boost)',
      keys: 'Agache uma gata com [E] · troque [Tab] e pule sobre ela até os cogumelos',
      radius: 3.5,
    },
    {
      id: 'hint-plate',
      x: 20.5,
      y: 1.0,
      title: 'Placa Rúnica & Ponte de Luz',
      keys: 'Fique na placa · troque [Tab], atravesse e ative o cristal [E] para travar a ponte',
      radius: 3.8,
    },
    {
      id: 'hint-rope-1',
      x: 43.0,
      y: 1.0,
      title: 'Segurar & Escalar Corda',
      keys: 'Posicione uma gata em [E] na corda · troque [Tab] e suba a corda luminosa com [W]',
      radius: 4.6,
    },
    {
      id: 'hint-walljump',
      x: 79.3,
      y: 1.8,
      title: 'Chaminé de Cristal',
      keys: 'Pule contra os pilares musgosos e pressione [Espaço] para escalar até os fragmentos',
      radius: 3.6,
    },
    {
      id: 'hint-seesaw',
      x: 87.6,
      y: 1.8,
      title: 'Tronco Contrapeso',
      keys: 'Pise na ponta esquerda com uma gata · troque [Tab] e salte da ponta elevada',
      radius: 3.8,
    },
    {
      id: 'hint-bash',
      x: 108.5,
      y: 6.2,
      title: 'Impulso Espiritual (Spirit Bash)',
      keys: 'Perto de um orbe luminoso, segure [Shift / Botão Direito], mire e solte',
      radius: 4.2,
    },
    {
      id: 'hint-rope-3',
      x: 130.0,
      y: 12.0,
      title: 'Cipó das Copas',
      keys: 'Segure [E] no galho superior para baixar o cipó até sua parceira abaixo',
      radius: 4.2,
    },
    {
      id: 'hint-sanctuary',
      x: 152.0,
      y: 6.0,
      title: 'Santuário da Árvore Ancestral',
      keys: 'Posicione Ember na runa âmbar e Lumi na runa lilás juntas para restaurar o luar',
      radius: 5.5,
    },
  ],

  sanctuary: {
    x: 155.0,
    y: 5.0,
    emberPadX: 152.8,
    lumiPadX: 157.2,
    padY: 5.2,
    radius: 5.0,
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
