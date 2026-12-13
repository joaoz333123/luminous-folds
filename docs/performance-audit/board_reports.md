===== #6 cpu-sim-auditor =====
@coordinator [done] Auditoria CPU/Simulacao 120Hz/GC concluida (11 arquivos, somente leitura).

### Resumo Quantitativo (Baseline 60 FPS / 120Hz fixed step, mundo X:0..412, 60 platforms + 22 galhos + 3 destrutiveis = 78-80 solidos)
- **Pressao de GC**: ~25.000-28.000 alocacoes/s no hot path (~1.0-1.8 MB/s young-gen), sendo 12.000/s de um unico AABB literal em `Physics.ts:514` e 2.160/s de objetos de evento criados e sobrescritos imediatamente em `CoopManager.ts:1107-1116`.
- **Varreduras de colisao/entidades sem culling espacial em X**: ~66k-104k testes de plataforma/s (2 gatos) + ~15k-25k checks/s (inimigos, espinhos, bombas, fragmentos, prompts, idle).
- **Trigonometria/Math.hypot fora de tela**: ~46k-68k `Math.hypot`/s (ate 57.960/s so em Verlet de cordas travadas fora da camera).

---

### 1. BOOT
1. **[P2] Bloqueio de bootstrap aguardando manifest de narracao (`src/main.ts:268-273`)**
   - Evidencia: `await Promise.race([narration.loadManifest(), setTimeout(450)])` bloqueia antes de montar HUD, registrar input, rodar `warmup()` e agendar o 1o `requestAnimationFrame`. Em fetch lento/timeout adiciona ate **450 ms** ao tempo ate o primeiro frame.
   - Risco de gameplay: Baixo (se carregar em paralelo ao titulo, so garantir fallback de duracao se `startGame()` ocorrer antes do manifest resolver).
2. **[P2] Pipeline de inicializacao monolitico sincrono na main thread (`src/main.ts:235-255, 845-868`)**
   - Evidencia: `gameRenderer.init` -> `LightingSystem` -> `AtmosphereVFX` -> `LevelVisuals` -> `EnemyVisuals` -> 2x `CatMesh` -> primeiro `update` de todos os subsistemas -> `gameRenderer.warmup` em bloco unico sem yield. (Obs: `createPuzzleWorldState` e `createEnemyWorldState` sao leves, <1 ms).
   - Risco de gameplay: Nenhum (apenas orquestracao de boot).

---

### 2. STUTTER (p99 / GC / Layout Thrashing)
3. **[P0] Forced Synchronous Layout em todo `pointermove`/`mousedown` (`src/game/InputManager.ts:59, 119, 131, 143-160`)**
   - Evidencia: `handlePointerMove` chama `this.targetElement.getBoundingClientRect()` a **60-1000 Hz** (polling rate do mouse), mesmo fora de Spirit Bash, e sem `{ passive: true }`. Quando `HudOverlay` suja DOM/estilos no frame, cada `pointermove` dispara reflow sincrono (Layout Thrashing).
   - Risco de gameplay: Zero se o rect do canvas for cacheado e atualizado apenas no `resize`/`ResizeObserver`.
4. **[P0] Alocacao de AABB literal dentro do loop de solidos (`src/game/Physics.ts:510-519`)**
   - Evidencia: `{ x: cat.x, y: cat.y, w: cat.w, h: cat.h }` alocado para CADA plataforma nao-oneWay (50 solidas) x 2 gatos x 120 Hz = **12.000 objetos/s** (200/frame a 60fps; 600/frame em stutter 50ms). Alimenta Minor GC (Scavenge) frequente.
   - Risco de gameplay: Zero (substituir por `aabbOverlap` escalar ou hoisting antes do loop).
5. **[P1] Alocacoes massivas de objetos/arrays de eventos e iteradores no loop 120Hz (`CoopManager.ts`, `EnemySystem.ts`, `Puzzles.ts`, `Physics.ts`)**
   - Evidencia (~13.000-16.000 alocacoes/s adicionais):
     - `CoopManager.ts:1107-1116` vs `2068, 2093`: aloca `puzzleEvents` (1 obj + 6 arrays) e `enemyEvents` (1 obj + 10 arrays) e **descarta ambos imediatamente** ao sobrescrever = **2.160 alocacoes/s 100% desperdicadas**.
     - `EnemySystem.ts:490, 504-506, 896-898, 1094-1107, 1226-1228, 1303-1316`: `createEmptyEnemyEvents` (1.320/s), `[b,s].filter` (360/s), `bombs.some` (360 closures/s), `liveCats.some` (120 closures/s), `thornBox`+2x`hurtbox` em espinhos estendidos (~1.260-3.600/s), `contactBox`+2x`catBox` em todos 6 inimigos (**2.160/s**).
     - `Puzzles.ts:133-141, 164, 343-348, 381`: `PuzzleEvents` (840/s), `cats` array (120/s), `hurtbox` x2 (240/s), `level.enemies.some` closure (120/s).
     - `CoopManager.ts:1090-1105, 1146, 1169-1170, 2127` + `Physics.ts:254, 737`: `CoopEvents` (360/s), `['beatriz','serena']` x2 (240/s), `createEmptyCatActions` (600/s), `latchesActivatedThisStep` (120/s), `safeProbe` x4 (480/s), retorno de `stepCatPhysics` x2 (240/s).
     - Map iterators (`.values()`/`.entries()` a 120Hz em `CoopManager`, `Puzzles`, `EnemySystem`, `Physics`): **~2.400+ iteradores/s**.
     - Extras condicionais: `CoopManager.ts:783-918` (`buildFollowerInput`: ate 1.080 objs/s quando seguindo), `IdleBehavior.ts:74-104, 271-274` (~840 aloc/s em `chase`).
   - Risco de gameplay: Baixo se buffers/eventos forem reutilizados e limpos por step (`length = 0`) com cuidado para `main.ts` consumir antes do proximo substep (como ja faz hoje dentro do `while`).
6. **[P1] Amplificacao de pico p99 / mini-espiral de substeps (`src/main.ts:874, 903-926`)**
   - Evidencia: `FIXED_DT = 1/120` com clamp `rawDt <= 0.05` dispara ate **6 substeps completos** em um unico frame apos qualquer engasgo >=50ms (3x o custo de CPU de 60fps), clonando `{ ...sampled }` em cada substep extra (60-100 objs/s). Se 6 substeps + render passarem de 50ms em hardware modesto, o jogo fica preso em rajadas de 6 substeps.
   - Risco de gameplay: Moderado se reduzir demais o teto de substeps (causa slow-motion abaixo de ~30fps); seguro limitar a 4 substeps (~30fps) ou reduzir custo por substep primeiro.
   - *Bug de timing encontrado no mesmo bloco (`src/main.ts:902, 929-937` + `src/game/CoopManager.ts:1395, 1467`)*: `currentTimeScale` e resetado para `1` no topo de cada frame, mas no 2o+ substep do frame durante Spirit Bash `main.ts` passa `FIXED_DT * 0.08` e `CoopManager.ts:1467` multiplica por `0.08` de novo (`worldDt = FIXED_DT * 0.0064`), deixando bullet-time inconsistente conforme o FPS.

---

### 3. FRAME CONTINUO (p50 / Complexidade / Culling Espacial)
7. **[P0] Falha de culling Verlet em cordas travadas + `Math.hypot` intensivo (`src/game/Puzzles.ts:235-269`, `src/game/RopePhysics.ts:50-213`)**
   - Evidencia: Cada `stepRope` executa **161 `Math.hypot` + 20 `Math.sin`** (14+8 nos, 8 iteracoes) = **19.320 `Math.hypot`/s + 2.400 `Math.sin`/s por corda**. Em `Puzzles.ts:257-266`, o culling exige `!rope.permanentlyLatched && rope.tension === 0` e raio `> 55u` (~4x a meia-largura visivel da camera de 11-15u). Apos ativar latches de `rope-1..3`, o culling **desliga para sempre**, rodando ate **57.960 `Math.hypot`/s + 7.200 `Math.sin`/s + 360 alocacoes `anchorBottom`/s** em cordas a centenas de unidades fora da tela!
   - Risco de gameplay: Baixo. Cordas travadas fora da tela (`|x - catX| > 24u`) nao interagem com nada; congelar Verlet quando fora da janela e dar 1 snap/settle ao reentrar preserva 100% da fisica. Trocar `Math.hypot(dx,dy)` por `Math.sqrt(dx*dx+dy*dy)` tem risco zero.
8. **[P1] Reconstrucao 120Hz de `getActiveSolidPlatforms()` + falta de indice espacial 1D em X (`src/game/Physics.ts:47-85, 168-204, 210-278, 510-664`, `src/game/CoopManager.ts:1128, 1738, 2063-2064`, `src/level/ForestLevelData.ts:100-524`)**
   - Evidencia:
     - `getActiveSolidPlatforms` recria array de 78-80 itens a 120Hz (120 arrays/s + 9.360 pushes/s + 8.640 checagens de `plates`/`latches` em `isPlatformTriggered`), embora o conjunto so mude quando uma placa/trava/destrutivel/boss muda. Tambem roda a 120Hz durante cutscenes (`CoopManager.ts:1128`) onde `stepEnemySystem(..., true)` nem le `solids`!
     - `stepCatPhysics` faz 2 a 3 varreduras lineares completas sobre todas as 78 plataformas do mundo (X:0..412) para cada gato = **37k-56k testes/s**, quando apenas 2-5 plataformas existem perto de cada gato.
     - **Duplicacao dupla em `updateLastSafePos`**: chamado em `Physics.ts:724` **E novamente** em `CoopManager.ts:2063-2064` (4x/substep = 480x/s, ~19k-35k checks/s), e ainda checa `level.retractableThorns` (10) E `enemyState.thorns.values()` (os MESMOS 10 espinhos) em `Physics.ts:267-274` (mesma duplicacao em `IdleBehavior.ts:112-119`).
   - Risco de gameplay: Baixo. Cachear `solids` por versao/dirty-flag de `puzzleState` e indexar em buckets 1D de X (ex: celulas de 16u, mantendo `isBoxBlocked` e `oneWay` exatos) produz resultados bit-a-bit identicos. Remover chamada duplicada de `updateLastSafePos` requer apenas garantir atualizacao para gatos que nao passaram por `stepCatPhysics` (mas `updateLastSafePos` ja da early-return para `climbTree`/`climbingRopeId`/`downed`/`cutscene`).
9. **[P1] `EnemySystem` sem culling espacial em X para inimigos, espinhos, bombas e caixas (`src/game/EnemySystem.ts:755-1330`)**
   - Evidencia: Desde X=4 na Zona 1, todos os 5 inimigos padrao (Zonas 2, 5, 6), 10 espinhos retrateis, 6 sinos, 7 caixas e 3 bombas ativas simulam a 120Hz (1.440 `Math.hypot`/s em inimigos + 1.080 `Math.hypot`/s em bombas + 1.200 `id.includes('boss')`/s + busca linear `bossRef` 120/s + testes AABB de contato/espinhos para o mapa inteiro). Mesmo o Boss fora de `arenaEngaged` ainda executa o bloco `contactBox` (`1302-1329`) a 120Hz.
   - Risco de gameplay: Baixo/Moderado. Culling de IA/colisao de contato/bombas/espinhos para distancia `> 28u` de ambos os gatos (mantendo bombas ja arremessadas e caixas `falling` ativas) preserva comportamento; para espinhos, basta manter `cycleTime` sincronizado com `elapsedSeconds` ao acordar para nao quebrar ritmos/testes.
10. **[P1] `computeInteractionPrompt` e `computeActiveHint` rodando a 120Hz na fisica (`src/game/CoopManager.ts:920-1078, 2188-2195`, `src/main.ts:938-939`)**
    - Evidencia: Varrem ~59 entidades (7 latches, 7 crates, 6 rope checks, 3 bombs, 4 bashOrbs, 6 bells, 9 trees, 15 hints) com ~40 `Math.hypot`/substep = **~7.080 checks/s (~4.800 `Math.hypot`/s)** + alocacoes de `bestHint`/`{x,y}`, mas `main.ts` sobrescreve o resultado a cada substep e so envia o ultimo para a HUD a 60Hz (50% a 83% do trabalho descartado!).
    - Risco de gameplay: Zero (mover para fora do loop 120Hz, 1x por frame ou 20-30Hz, e usar distancia ao quadrado `dx*dx+dy*dy`).
11. **[P1] Envio de `GameHudSnapshot` sem throttling/dirty-check e loop de render ativo em `paused` (`src/main.ts:1296-1386`)**
    - Evidencia: Todo rAF (60-144Hz) cria `snapshot` (26 campos) + `bossHud` + `cutscene` + 2x `describeCatStatus` + 2x `{x,y}` para `lighting.update` (`1324-1325`) e chama `hud.update(snapshot)`. Em `screen === 'paused'`, `cameraController`, `beatrizMesh`, `serenaMesh`, `levelVisuals`, `enemyVisuals`, `lighting`, `atmosphere` e `gameRenderer.render` continuam executando a 100%.
    - Risco de gameplay: Zero (throttling/dirty-check no envio de HUD e pausa/reducao no loop visual em `paused` nao alteram simulacao).
12. **[P2] Varreduras globais a 120Hz em `Puzzles.ts` e `stepStory` no loop 120Hz (`src/game/Puzzles.ts:155-409`, `src/main.ts:1211-1220`)**
    - Evidencia: `Puzzles.ts` varre 36 fragmentos (8.640 checks/s), 8 checkpoints (1.920/s), 3 hazards + 7 `waterPools` (todos `harmful: false`! 2.400/s), `seesaw-1` (trig `cos`/`tan` a 120Hz mesmo fora da Zona 4) e Santuario (`level.enemies.some` + 4 `Math.hypot` = 480/s mesmo em X=4). `main.ts:1211` roda `stepStory` + `narration.getClipDurations()` a 120Hz (ate 6x/frame em stutter).
    - Risco de gameplay: Baixo (culling espacial em X para fragmentos/checkpoints/seesaw/santuario e flag `hasBoss` pre-computada; `stepStory` deve manter triggers deterministicos nos testes headless).
13. **[P2] Scans lineares em `IdleBehavior.ts`, `buildFollowerInput` e `climbTree` (`src/game/IdleBehavior.ts:59-153`, `src/game/CoopManager.ts:783-918, 1839`)**
    - Evidencia: `isDangerNearby` roda a 120Hz sempre que gatos estao parados perto (ate ~3.600 `Math.hypot`/s); `isSafeIdleGround` varre 78 solidos + 20 thorns duplicados (240x/s em `chase`); `buildFollowerInput` varre 105 entidades/substep sem culling quando `following === true`; `CoopManager.ts:1839` faz `level.trees.find()` a 120Hz escalando arvore.
    - Risco de gameplay: Baixo (beneficia-se automaticamente do indice espacial 1D em X e de `Map<id, Tree>` + distSq).
14. **[P3] Alocacoes menores por frame (60Hz) e `Math.exp` constante (`CameraController.ts:146-160`, `InputManager.ts:264-289`, `Physics.ts:350,379`)**
    - Evidencia: `CameraController.clampToBounds` recalcula `Math.tan(fov/2)` e aloca `{x,y,z}` (60/s); `InputManager.sample()` aloca `InputState` de 24 campos (60/s); `Math.exp(-14 * dt)` recalculado 240x/s com `dt` constante; `debugApi` (`main.ts:622-835`) tem custo **0/frame** em runtime normal (so aloca quando invocado externamente).
    - Risco de gameplay: Zero.
===== #7 ui-audio-io-auditor =====
@coordinator [done] Auditoria read-only concluida (UI/DOM, CSS, Web Audio, Narracao, StoryDirector/StoryData e `public/assets/`). Nenhum arquivo foi modificado.

## Inventario Quantitativo de Assets (`public/assets/`, Total: 5,298,138 B / 5.05 MiB)
| Asset | Dimensoes / Stream | Peso em Disco | Codificacao Real | VRAM / RAM Estimada |
|---|---|---|---|---|
| `bark-moss-albedo.jpg` | 1024x1024 (1.05 MP, POT) | 756,954 B (739.2 KiB) | Baseline `yuvj420p`, **DQT 1/1 (Q=100)** + 15.0 KB APP11 | 4.00 MiB base / **5.33 MiB** c/ mipmaps (`LevelBuilder.ts:372`) |
| `bg-canopy-far.jpg` | 1344x756 (1.02 MP, NPOT) | 677,053 B (661.2 KiB) | Baseline `yuvj420p`, **DQT 1/1 (Q=100)** + 15.0 KB APP11 | 3.88 MiB base / **5.17 MiB** c/ mipmaps (`AtmosphereVFX.ts:267`) |
| `bg-forest-mid.jpg` | 1344x756 (1.02 MP, NPOT) | 746,629 B (729.1 KiB) | Baseline `yuvj420p`, **DQT 1/1 (Q=100)** + 15.0 KB APP11 | 3.88 MiB base / **5.17 MiB** c/ mipmaps (`AtmosphereVFX.ts:383`) |
| `kittens-key-art.jpg` | 1344x756 (1.02 MP, NPOT) | 752,264 B (734.6 KiB) | Baseline `yuvj420p`, **DQT 1/1 (Q=100)** + 15.0 KB APP11 | **3.88 MiB** DOM RGBA bitmap (`HudOverlay.ts:226,510`) |
| **Subtotal 4 JPGs** | **4.10 MP** | **2,932,900 B (2.80 MiB)** | **5.72 bpp** (60.1 KB metadados APP11) | **15.63 MiB base / ~19.55 MiB total** (3D mipped + DOM) |
| `narration/manifest.json` | JSON (17 clips) | 3,658 B | `cache: 'no-cache'` no fetch | Negligivel |
| `narration/prologue_1..4.mp3` (4) | 24 kHz mono, 128 kbps CBR | 543,920 B (531.2 KiB) | 33.65s, `preload='auto'` simultaneo no boot | ~1.62 MB (24kHz 16-bit) a ~12.9 MB (48kHz f32 stereo pipeline) |
| `narration/scene1..8_2,toast_*,victory.mp3` (13) | 24 kHz mono, 128 kbps CBR | 1,817,660 B (1.73 MiB) | 112.46s, on-demand (`preload='metadata'`), nunca liberados | ~5.40 MB (16-bit) a ~43.2 MB (pipeline) acumulados em `audioCache` |
| **Subtotal 17 MP3s** | **24 kHz mono 128 kbps** | **2,361,580 B (2.25 MiB)** | **146.11s** (bitrate ~2-3x acima do necessario p/ voz 24 kHz mono) | 17 `HTMLAudioElement` residentes sem eviction |

---

## 1. BOOT (Cold Start, I/O Inicial, First Frame, Title Screen)

1. **[P1] 4 Texturas JPG em Qualidade 100 (sem quantizacao) + APP11 + upload pos-warmup**
   - **Locais:** `public/assets/*.jpg` (carregadas em `LevelBuilder.ts:372`, `AtmosphereVFX.ts:267,383`, `HudOverlay.ts:226,510`)
   - **Evidencia:** Todos os 4 JPGs tem tabelas DQT `min=1,max=1` (Q=100, 5.72 bpp = **2.80 MiB** no boot + 60.1 KB APP11). Os 3 `TextureLoader.load()` sao assincronos apos `warmup()` (`main.ts:868`), gerando 3 picos de decode + upload GPU + geracao de mipmaps (~15.67 MiB VRAM) durante os primeiros frames.
   - **Risco visual:** Baixo (re-encode WebP q88-90 ou JPEG q86 + strip APP11 reduz ~2.80 MiB -> ~400-550 KiB sem perda perceptivel; KTX2/BC7 reduz VRAM 4-8x com minima cautela em gradientes de ceu).

2. **[P1] `manifest.json` bloqueante (`cache: 'no-cache'`) + Preload simultaneo dos 4 MP3s do prologo**
   - **Locais:** `src/audio/NarrationPlayer.ts:39,61-63,219-220` (aguardado em `src/main.ts:268-273`)
   - **Evidencia:** `loadManifest()` forca revalidacao HTTP (`no-cache`) e trava o boot (ate 450ms) antes de montar o HUD e iniciar `rAF`. Na sequencia, dispara 4 `new Audio(url)` com `preload='auto'` simultaneos (**531.2 KiB / 33.65s**), competindo com o download dos 2.80 MiB de JPGs e compilacao WebGPU — sendo que `prologue_2..4` so tocam a partir de +8s/+19s/+29s.
   - **Risco sonoro:** Nenhum se precarregar apenas `prologue_1` no clique/idle e precarregar o proximo card `i+1` ao iniciar o card `i` (e nao bloquear o boot no `loadManifest`).

3. **[P1] `backdrop-filter: blur(14px)` na Tela Titulo + `blur(6px)`/`blur(8px)` full-screen sobre canvas 3D ativo a 60 FPS**
   - **Locais:** `src/ui/style.css:118` (`.title-folio`), `src/ui/style.css:1571` (`dialog.pause-dialog::backdrop`), `src/ui/style.css:1778` (`.victory-screen`)
   - **Evidencia:** Canvas WebGPU continua renderizando a 60 FPS atras de `.title-folio` (~525k px em 1080p DPR1 / ~2.1M px DPR2 com blur 14px, inclusive nos ~27 frames do fade de 450ms em `style.css:107`), atras de `pause-dialog::backdrop` (**2.07M px DPR1 / 8.29M px DPR2** full-screen porque `main.ts:1335` nao pausa o render no Pause) e atras de `.victory-screen` (full-screen 8px blur + fade 500ms em `style.css:1779`).
   - **Risco visual:** Medio-baixo (reduzir raio de blur, remover `backdrop-filter` durante transicao de opacidade, ou congelar/baixar taxa do canvas em Pause preserva aparencia fosca).

4. **[P2] `<img src="/assets/kittens-key-art.jpg">` duplicada sem `decoding="async"` / `loading="lazy"` + `.hud-hidden` via `visibility: hidden`**
   - **Locais:** `src/ui/HudOverlay.ts:226,510`; `src/ui/style.css:85-89`
   - **Evidencia:** A segunda `<img>` em `#victory-screen.hud-hidden` nao usa `loading="lazy"` nem `decoding="async"`. Como `.hud-hidden` usa `visibility: hidden; opacity: 0` (e nao `display: none` / `content-visibility: hidden`), o navegador decodifica a imagem da tela de vitoria no boot e mantem toda a arvore de `#title-screen` e `#victory-screen` no layout tree durante toda a partida.
   - **Risco visual:** Nenhum (manter transicao e aplicar `display: none` / `content-visibility: hidden` apos `transitionend`, mais `loading="lazy" decoding="async"` na vitoria).

5. **[P2] Rajada de DOM + 4x `innerHTML` redundante no Frame 1**
   - **Locais:** `src/ui/HudOverlay.ts:179-200,802-1106` (em especial `1074,1082,1092,1102`)
   - **Evidencia:** `lastMuted`/`lastNarrationMuted` iniciam como `null`, forcando 4 re-parses de SVG via `innerHTML` + toggles/atributos no primeiro frame mesmo quando o HTML inicial ja coincide.
   - **Risco visual:** Zero.

6. **[P2] Google Fonts render-blocking em `index.html`**
   - **Locais:** `index.html:13-16`, `src/ui/style.css:32-33`
   - **Evidencia:** `<link rel="stylesheet">` bloqueante para `Cinzel` e `Plus Jakarta Sans` atrasa First Paint em rede lenta/offline e provoca reflow global no font-swap apos montar `#hud-root`.
   - **Risco visual:** Baixo (auto-hospedar WOFF2 em `public/` + `preload` elimina rede externa e FOUT).

---

## 2. STUTTER (Picos p99, Cutscenes, Combate, Acoes C/V/J/Tab, First-Gesture)

1. **[P1] Rajadas massivas de Web Audio Nodes sem `.disconnect()`, sem limite de polifonia e com `GainNode` descartavel por nota**
   - **Locais:** `src/audio/SoundEngine.ts:236-285` (`playBellNote`, `send` em `274`), `453-536` (`playMeow`, `revSend` em `522`), `541-609` (`playGrowl`, `send` em `578`), `614-659` (`playAttack`), `664-735` (`playPurr`), `741-756` (`playBellRing`), `898-911` (`playShieldClang`), `942-948` (`playReviveChime`), `950-967` (`playBossDefeat`), `1040-1051` (`playSwap`), `1187-1202` (`playVictory`), `330-442` (`playCutsceneCue`).
   - **Evidencia quantitativa:** **0 chamadas a `.disconnect()`** e **0 handlers `onended`** em 1.203 linhas; todos os `GainNode` efemeros (`env`, `send`, `revSend`, `hGain`, `nGain`) ficam pendentes nos fan-ins de `dryBus`/`reverbSend`/`musicBus` ate GC + sweep da audio thread. Contagem exata por evento:
     - `playMeow`: **12 nodes** (Beatriz) / **14 nodes** (Serena; cooldown 0.65s); pulso duplo de cutscene = **26 nodes/frame**
     - `playGrowl`: **9 nodes** (cooldown 0.85s); `playAttack`: **5 nodes** (cooldown 0.42s); `playPurr`: **10 nodes**
     - `playSwap`: **10-15 nodes**; `playShieldClang`: **15 nodes**; `playBellRing`: **20 nodes** (Meow+Sino = **34 nodes/tick**)
     - `playReviveChime`: **35 nodes**; `playCutsceneCue('scene8')` + pulso duplo: **60 nodes/frame**; `playVictory`: **70 nodes/frame**; `playBossDefeat`: **75 nodes/frame** (29 osc + 1 bufSrc + 1 biquad + 44 gain sobrepostos por 4.2s)
     - Stress C+V+J+Tab+Sino+Hit+Harpa em 1s: **~97-113 AudioNodes/s**, sem voice cap nem `DynamicsCompressorNode` (`127-129`, risco de clipping >1.0).
   - **Risco sonoro:** Baixo (adicionar `onended -> disconnect()`, reutilizar 2-3 buses de reverb fixos em vez de `createGain()` por nota, limiter suave no master e cap de polifonia mantem timbre 100% identico).

2. **[P1] Inicializacao sincrona de `AudioContext` + geracao de `noiseBuffer` no clique de Start**
   - **Locais:** `src/audio/SoundEngine.ts:100-205` (especialmente `110,199-204`, acionado em `main.ts:457,528`)
   - **Evidencia:** No primeiro gesto (clique em "Iniciar Jornada"), cria `AudioContext` (init WASAPI sincrono no Windows, tipicamente 10-40ms), 17 nos permanentes e preenche sincronicamente 57.600 amostras float32 (~230 KiB) via loop `Math.random()` no exato frame em que o Prologo inicia e `.title-folio` faz fade-out com `backdrop-filter`.
   - **Risco sonoro:** Zero (criar `AudioContext` em estado suspenso ou construir `noiseBuffer` fora do frame critico de transicao).

3. **[P2] Carregamento frio (cold fetch + decode) dos 13 MP3s nao-prologo no frame exato de trigger + `audioCache` sem eviction**
   - **Locais:** `src/audio/NarrationPlayer.ts:18,77-129,207-249`
   - **Evidencia:** `scene1..8_2`, `toast_*` e `victory` (1.73 MiB / 112.46s) nao tem pre-aquecimento por proximidade de zona: `new Audio(url)` + fetch HTTP + demux/decode MP3 disparam no frame exato da cutscene/toast (stutter + atraso de voz frente ao `cardElapsed`), e todos os 17 `HTMLAudioElement` ficam retidos em `audioCache` com listeners sem limpeza.
   - **Risco sonoro:** Nenhum (precarregar 1 clip adiante por zona/X e liberar clips ja concluidos com `src=''` apos encerrar reduz memoria e latencia).

4. **[P2] Alternancia frequente `display: none <-> flex/block` sem CSS `contain` + transicoes de `box-shadow` no `Tab`**
   - **Locais:** `src/ui/style.css:433-437` (`.cat-card`), `849,946,1105,1166,1222,1269,1309` (`display: none`), `70-78,381,412,707,824,1156` (ausencia de `contain`)
   - **Evidencia:** Caminhar perto de objetos interativos/dicas alterna `display: none` em `.interaction-prompt` e `.diegetic-hint` dentro de `.hud-bottom-stack` sem `contain: layout style`, causando reflow do flex stack; cada troca de gata (`Tab`) anima 3 camadas de `box-shadow` em ambos os `.cat-card` por 220ms (~13 frames de repaint).
   - **Risco visual:** Baixo (trocar `display: none` por `visibility/opacity/transform` ou isolar com `contain: layout style`, e animar glow via `opacity` em pseudo-elemento).

5. **[P3] `fade-out` de narracao por `setInterval(..., 16)` + `boss-seg-fill` animando `width`**
   - **Locais:** `src/audio/NarrationPlayer.ts:5,155-168`; `src/ui/HudOverlay.ts:1020` + `src/ui/style.css:936`
   - **Evidencia:** `stop(140)` dispara ~9 ticks de `setInterval(16ms)` fora de `rAF`; dano na chefe anima `width` por 250ms (~15 frames de Layout+Paint, evento raro: 3x na luta).
   - **Risco visual/sonoro:** Zero.

---

## 3. FRAME CONTINUO (p50, 60 Hz Render & 120 Hz Sim Loop)

1. **[P0/P1] `SoundEngine.updateAmbience()` chama `padGain.gain.setTargetAtTime()` incondicionalmente a 60 Hz**
   - **Locais:** `src/audio/SoundEngine.ts:287-305` (linha **305**, chamado todo frame em `src/main.ts:1333`)
   - **Evidencia quantitativa:** Sem dirty-check de `playing`/`clampedZone`, agenda **60 eventos `AudioParam` por segundo (3.600/min, 108.000 em 30 min)** na timeline C++ do Blink, gerando contencao continua com a audio thread mesmo com ganho alvo constante. Alem disso, em `muted=true` (`207-214`) ou Pause, `ctx.suspend()` nunca e chamado — os 3 osciladores do pad + rede de feedback delay (`139-196`) seguem processando DSP continuamente.
   - **Risco sonoro:** Zero (dirty-check do target gain + `ctx.suspend()` opcional apos fade de mute/pause).

2. **[P0/P1] Tempestade de Layout + RecalcStyle + Paint a 60 Hz durante estado `downed` (`?downed=1`) e carga do Santuario (Zona 8)**
   - **Locais:**
     - `src/ui/HudOverlay.ts:790` + `src/ui/style.css:678` (`.cat-bleedout-fill`: `style.width` mutado ~11 Hz + `transition: width 0.1s linear` -> **Layout+Paint continuo a 60 Hz** por 9s)
     - `src/ui/style.css:469-478,480-494` (`downedCardPulse`: animacao infinita de `box-shadow` 3 camadas a 60 Hz; nota: `box-shadow: ... !important` na linha 472 conflita na cascata com `@keyframes`, mas a animacao infinita segue tickando na main thread; e se `.hud-layer` for ocultado com `visibility: hidden` em `393-397`, nao pausa)
     - `src/ui/style.css:957,964-972` (`downedAlertPulse`: animacao infinita de `border-color` -> **RecalcStyle+Paint a 60 Hz**)
     - `src/ui/style.css:1036,1047-1056` (`edgeBeacon`: animacao infinita de `box-shadow` com `translateX(0)` no-op -> **RecalcStyle+Paint a 60 Hz** quando irma fora de tela)
     - `src/ui/HudOverlay.ts:1127-1129` + `src/ui/style.css:1265` (`.sanctuary-fill`: `style.width` + `transition: width 0.08s linear` -> **Layout+Paint continuo a 60 Hz** na Zona 8)
   - **Evidencia quantitativa:** 4 fontes simultaneas de main-thread Layout/RecalcStyle/Paint a **60 Hz** no estado `downed` (e 1 continua no Santuario). Nota: `HudOverlay.ts` **nao** possui leituras sincronas de layout (`getBoundingClientRect`/`offsetWidth`/`getComputedStyle` = 0 ocorrencias).
   - **Risco visual:** Zero (substituir `width` por `transform: scaleX()` c/ `transform-origin: left` e os 3 pulsos por `opacity` em pseudo-elemento `::after` promove 100% para compositor thread com visual identico).

3. **[P1] Alocacoes no loop fixo 120 Hz em `NarrationPlayer.getClipDurations()` e `StoryDirector.stepStory()`**
   - **Locais:**
     - `src/audio/NarrationPlayer.ts:73-75` (`return { ...this.clipDurations }`, chamado a **120 Hz** em `src/main.ts:1218`)
     - `src/story/StoryDirector.ts:35-45,411,421,460` (`createEmptyEvents()` alocado a **120 Hz**)
     - `src/story/StoryDirector.ts:376` (`for (const cat of [beatriz, serena])` aloca Array a **120 Hz** em cutscenes)
     - `src/story/StoryDirector.ts:427-450` (varre `STORY_CUTSCENES` [9 itens] **2x por tick** = 2.160 iter/s + ~960 `Set.has()`/s)
     - `src/story/StoryDirector.ts:332-349` (`getHudCutsceneSnapshot` aloca objeto 6 campos + `Map.get` a **60 Hz** em cutscenes)
   - **Evidencia quantitativa:** **120 objetos/s (2.040 copias de propriedade/s)** apenas no spread de `getClipDurations()` + **120 objetos/s** de `StoryEvents` + **120 arrays/s + 60 snapshots/s** durante cutscenes = **240 a 420 alocacoes/s** constantes de GC. (`StoryData.ts` esta limpo: dados estaticos + `Map` criado 1x.)
   - **Risco visual/sonoro:** Zero (retornar referencia `Readonly` em `getClipDurations()` e reutilizar objeto mutavel `StoryEvents` / iterar sem array literal / filtrar cutscenes pendentes).

4. **[P2] Badge de FPS atualizando `textContent` ate 2.5 Hz sem `contain` + alocacoes de strings-chave em `HudOverlay.update()` a 60 Hz**
   - **Locais:** `src/ui/HudOverlay.ts:1064-1068` (atualizado a cada 400ms em `main.ts:880`), `970,1064,1123` (sempre a 60 Hz), `781,838-843,864,999,1147` (condicionais a 60 Hz); `src/ui/style.css:707-713,798-811`
   - **Evidencia quantitativa:** Qualquer oscilacao `59 <-> 60` FPS muta `backendTextEl.textContent` ate **2.5x/s** dentro de `.backend-badge` (`inline-flex` sem largura fixa/containment) sob `.hud-telemetry`, disparando Layout+Paint periodicos durante toda a partida. Alem disso, `HudOverlay.update()` aloca **180 a 360 strings descartaveis/s** para chaves compostas (`edgeKey`, `backendLabel`, `sanctuaryKey`, `hintKey`, `bossKey`, `csKey`) e faz **180 leituras/s** de `.textContent` na tela de vitoria (`841-843`).
   - **Risco visual:** Zero (usar `contain: layout style paint` + largura fixa/minima no badge e comparar campos escalares em JS em vez de concatenar chaves string).

5. **[P3] 6x SVG `filter: drop-shadow` nas petalas de HP + `.boss-crest` + `.title-art-frame img`**
   - **Locais:** `src/ui/style.css:593,606,613,882,172`
   - **Evidencia:** 6 filtros `drop-shadow` permanentes no HUD de jogo (e `transition: filter 0.22s` ao perder/ganhar HP) + `drop-shadow` no brasao da chefe + `filter: contrast/saturate` na key-art `1344x756`. Impacto baixo em idle quando cached, moderado em repaints de `.cat-card` (Tab swap / downed) ou DPR 2.
   - **Risco visual:** Muito baixo (glow SVG ou gradiente/sombra leve equivalente).
