# Auditoria de Performance — Relatório Parcial (interrompida por quota)

**Data:** 2026-12-13 03:15 · **Commit auditado:** `35a3b2d` · **Modo:** somente leitura (`git status` limpo, nenhum arquivo do projeto alterado)

> [!WARNING]
> A auditoria foi **interrompida a pedido do usuário** por limite de quota. A etapa de **cruzamento pelo `verifier` não foi executada**. As severidades `P0–P3` abaixo são as **sugeridas por cada auditor**, não validadas. A seção "Cruzamento preliminar" traz a minha leitura crítica com base nos dados que chegaram.

## Status por worker

| Worker | Status | O que entregou |
|---|---|---|
| `cpu-sim-auditor` | ✅ Concluído | 14 achados (Boot / Stutter / Frame) com `arquivo:linha` |
| `ui-audio-io-auditor` | ✅ Concluído | Inventário de assets + 15 achados |
| `gpu-auditor` | ⚠️ Parcial (morto durante a análise) | Inventário numérico da cena (materiais, geometrias, warmup, sombras, draw calls por zona) — **sem** a análise final por `arquivo:linha` |
| `runtime-profiler` | ⚠️ Parcial (morto durante a bateria) | Cold boot + Zonas 1–4. **Faltaram:** Zonas 5–8, stress C/V/J/Tab/E, `downed`/`idle`, DPR 2 e WebGL2 |
| `verifier` | ❌ Não iniciado | — |

Relatórios brutos completos: [board_reports.md](file:///C:/Users/Joao/.gemini/antigravity/brain/66b456f6-ffcf-48c2-b0a9-262691ad416f/scratch/board_reports.md) · Script de profiling reutilizável: [profile_audit.mjs](file:///C:/Users/Joao/.gemini/antigravity/brain/66b456f6-ffcf-48c2-b0a9-262691ad416f/scratch/profile_audit.mjs)

---

## 1. Telemetria real (runtime-profiler, parcial)

**Hardware de teste:** Chrome 158 headless, **Intel Iris Xe (gen-12lp, iGPU)**, 8 threads, 16 GB, WebGPU, 1920×1080 DPR 1.

| Cenário | FPS | p95 | max | CPU/frame | Draws | Compilações extras | JS Heap |
|---|---|---|---|---|---|---|---|
| **Cold boot + Prólogo** | 51.4 | 33.3 ms | 100 ms | — | — | 103 shaders / 83 pipelines (boot) | — |
| Zona 1 parado | 51.8 | 33.4 ms | 50 ms | 5.98 ms | 141.7 | 0 | 86 MB |
| Zona 1 movendo | 54.4 | 33.3 ms | 33.5 ms | 5.58 ms | — | 0 | — |
| Zona 2 parado / movendo | 57.8 / 53.1 | 17.0 / 33.3 ms | 33.4 / 50.1 ms | 5.05 / 6.62 ms | 159.8 | 0 | 92.5 MB |
| Zona 3 parado / movendo | 58.0 / 59.3 | 17.0 / 16.9 ms | 33.7 / 33.3 ms | 4.99 / 4.87 ms | 133.3 | 0 | 70.3 MB |
| Zona 4 parado / movendo | 59.8 / 58.2 | 16.9 / 16.9 ms | 33.2 / 50.0 ms | 5.12 / 6.01 ms | 127 | 0 | **122.2 MB** |

**Cold boot detalhado:** primeiro frame em **5.019 ms**, estável ≥ 55 FPS só em **8.872 ms**, **5 long tasks (máx. 3.837 ms)**, 1 warning + 1 erro de console e 1 falha de rede (não detalhados antes da interrupção).

---

## 2. Inventário da cena (gpu-auditor, parcial)

| Métrica | Valor |
|---|---|
| Materiais únicos | **456** (223 Basic, 226 Standard, 7 Physical) |
| Assinaturas de shader distintas | **63** |
| Materiais **estritamente idênticos duplicados** | **140** |
| Geometrias únicas | **801** · duplicatas idênticas: **186** |
| Pipelines principais da cena vs warmup | 68 vs 67 → **1 pipeline não aquecido** |
| Materiais com divergência no `warmup()` | 21/456 (representante com `receiveShadow`/`castShadow`/`frontFaceCW` diferente dos demais usuários) |
| Folhagem viva | 51 chunks, 3.134 instâncias, **73.921 triângulos** (grama 30k, caules 15k, cogumelos 13k, musgo 10.7k) |

**Maiores grupos de duplicatas idênticas:** 24× material aditivo branco do boss Tecelã-Raiz, 10× em `AtmosphereVFX`, 10× em cada componente de espinhos retráteis (4 grupos), 8+8× em `LevelVisualsRoot` (cristais/água), 7+7× nas caixas, geometrias de tronco de árvore (12×, 9×, 9×) e placas de galho (7× cada).

**Draw calls / sombras por zona (simulação de frustum):**

| Zona | Draws principais | Transparentes / aditivos | Tris principais | Draws de sombra | Tris de sombra |
|---|---|---|---|---|---|
| 1 | 139 | 45 / 36 | 17.6k | **52** | **11.2k** |
| 2 | 147 | 35 / 28 | 22.7k | 39 | 3.4k |
| 3 | 114 | 32 / 25 | 28.8k | 16 | 1.2k |
| 4 | 116 | 44 / 24 | 15.9k | 12 | 0.1k |
| 5 | 147 | 37 / 27 | 26.5k | 44 | 2.6k |
| 6 | 147 | 32 / 27 | 25.7k | 37 | 2.7k |
| 7 | **181** | 27 / 21 | 28.9k | **53** | 3.0k |
| 8 | 100 | 40 / 24 | 21.0k | 6 | 0.07k |

Folhagem recebe sombra em 43 meshes / **70k triângulos** (custo de fragment shader com amostragem de shadow map em todos eles).

---

## 3. Achados — CPU / Simulação 120 Hz (cpu-sim-auditor, completo)

| ID | Sev. sugerida | Cat. | Local | Resumo |
|---|---|---|---|---|
| C1 | P0 | Stutter | `InputManager.ts:59,119,131,143-160` | `getBoundingClientRect()` em todo `pointermove`, listener não-passivo |
| C2 | P0 | Stutter/GC | `Physics.ts:510-519` | AABB literal por plataforma × gato × 120 Hz ≈ **12.000 objetos/s** |
| C3 | P1 | Stutter/GC | `CoopManager.ts:1107-1116` vs `2068,2093`; `EnemySystem.ts`; `Puzzles.ts` | Eventos/arrays/closures/iteradores a 120 Hz ≈ 13–16k alocações/s; `puzzleEvents`/`enemyEvents` criados e descartados (2.160/s inúteis) |
| C4 | P1 | Stutter | `main.ts:874,903-926` | Até 6 substeps num frame após engasgo ≥ 50 ms (mini-espiral) |
| **C4b** | **Bug** | Gameplay | `main.ts:902,929-937` + `CoopManager.ts:1395,1467` | **Bullet-time do Spirit Bash aplicado duas vezes** a partir do 2º substep (`0.08 × 0.08`) → velocidade varia com o FPS |
| C5 | P0 | Frame | `Puzzles.ts:235-269`, `RopePhysics.ts:50-213` | Cordas com latch permanente **nunca saem do culling** → até 57.960 `Math.hypot`/s fora da tela |
| C6 | P1 | Frame | `Physics.ts:47-85,168-278,510-664`; `CoopManager.ts:1128,1738,2063-2064` | `getActiveSolidPlatforms()` reconstruído a 120 Hz; sem índice espacial em X (37–56k testes/s); `updateLastSafePos` chamado em dobro; espinhos checados em duplicata |
| C7 | P1 | Frame | `EnemySystem.ts:755-1330` | Todos os inimigos/espinhos/bombas/caixas simulam a 120 Hz no mapa inteiro, inclusive boss fora da arena |
| C8 | P1 | Frame | `CoopManager.ts:920-1078,2188-2195`; `main.ts:938-939` | Prompt de interação e dica ativa calculados a 120 Hz, mas só o último resultado do frame é usado |
| C9 | P1 | Frame | `main.ts:1296-1386` | Snapshot do HUD sem dirty-check todo rAF; **render completo continua no Pause** |
| C10 | P2 | Frame | `Puzzles.ts:155-409`; `main.ts:1211-1220` | Varreduras globais de fragmentos/checkpoints/água/gangorra/santuário a 120 Hz; `stepStory` a 120 Hz |
| C11 | P2 | Frame | `IdleBehavior.ts:59-153`; `CoopManager.ts:783-918,1839` | Scans lineares em idle/follower/`trees.find()` |
| C12 | P2 | Boot | `main.ts:268-273` | Boot aguarda manifest de narração (até 450 ms) antes do 1º frame |
| C13 | P2 | Boot | `main.ts:235-255,845-868` | Inicialização monolítica síncrona sem yield |
| C14 | P3 | Frame | `CameraController.ts:146-160`; `InputManager.ts:264-289`; `Physics.ts:350,379` | Pequenas alocações por frame, `Math.exp`/`Math.tan` constantes recalculados |

---

## 4. Achados — UI / Áudio / Assets (ui-audio-io-auditor, completo)

**Assets:** 4 JPGs (2,80 MiB) **codificados em qualidade 100** + 15 KB de metadados APP11 cada; ~15,6 MiB de VRAM com mipmaps. 17 MP3s (2,25 MiB, 128 kbps para voz mono 24 kHz), todos retidos em `audioCache` sem liberação.

| ID | Sev. sugerida | Cat. | Local | Resumo |
|---|---|---|---|---|
| U1 | P1 | Boot | `public/assets/*.jpg`; `LevelBuilder.ts:372`; `AtmosphereVFX.ts:267,383` | JPG Q=100, texturas carregadas **depois** do `warmup()` → decode + upload + mipmaps nos primeiros frames |
| U2 | P1 | Boot | `NarrationPlayer.ts:39,61-63,219-220` | Manifest com `no-cache` bloqueia boot; 4 MP3 do prólogo com `preload='auto'` simultâneos |
| U3 | P1 | Boot/Frame | `style.css:118,1571,1778` | `backdrop-filter` em título/pause/vitória **sobre canvas WebGPU que continua renderizando a 60 FPS** |
| U4 | P2 | Boot | `HudOverlay.ts:226,510`; `style.css:85-89` | Key-art duplicada sem `decoding="async"`; telas ocultas com `visibility:hidden` permanecem na árvore de layout |
| U5 | P2 | Boot | `HudOverlay.ts:1074-1102` | 4 `innerHTML` redundantes no 1º frame |
| U6 | P2 | Boot | `index.html:13-16` | Google Fonts render-blocking |
| U7 | P1 | Stutter | `SoundEngine.ts` (12 funções) | **0 `.disconnect()`, 0 `onended`**; 5–75 AudioNodes por evento; sem limite de polifonia nem limiter |
| U8 | P1 | Stutter | `SoundEngine.ts:100-205` | `AudioContext` + `noiseBuffer` (57.600 amostras) criados no clique de Start, no mesmo frame do fade do título |
| U9 | P2 | Stutter | `NarrationPlayer.ts:18,77-129,207-249` | MP3 de cutscene carregado a frio no frame do gatilho; cache sem eviction |
| U10 | P2 | Stutter | `style.css:433-437` etc. | Alternância `display:none` sem `contain`; `box-shadow` animado no Tab |
| U11 | P3 | Stutter | `NarrationPlayer.ts:155-168`; `style.css:936` | Fade por `setInterval(16)`; barra da chefe anima `width` |
| U12 | P0/P1 | Frame | `SoundEngine.ts:287-305` | `setTargetAtTime()` incondicional a 60 Hz; `AudioContext` nunca suspenso em mute/pause |
| U13 | P0/P1 | Frame | `HudOverlay.ts:790,1127-1129`; `style.css:469-494,678,957-972,1036-1056,1265` | Estado `downed`: 4 fontes simultâneas de Layout/Paint a 60 Hz (`width` transicionado + 3 animações infinitas de `box-shadow`/`border-color`); Santuário idem |
| U14 | P1 | Frame/GC | `NarrationPlayer.ts:73-75`; `StoryDirector.ts:35-45,332-349,376,427-450` | `getClipDurations()` faz spread a 120 Hz; eventos/arrays de história a 120 Hz |
| U15 | P2 | Frame | `HudOverlay.ts:1064-1068` | Badge de FPS sem `contain`, strings-chave alocadas a 60 Hz |
| U16 | P3 | Frame | `style.css:593,606,613,882,172` | 6× `drop-shadow` nas pétalas de HP |

---

## 5. Achados — GPU (derivados do inventário parcial)

| ID | Sev. provisória | Cat. | Evidência | Resumo |
|---|---|---|---|---|
| G1 | P1 | Boot | 140 materiais e 186 geometrias idênticos duplicados | Material/geometria repetidos aumentam bindings, uploads e trabalho do `warmup()` sem ganho visual |
| G2 | P1 | Boot/Stutter | 21 materiais com representante divergente; 1 pipeline principal fora do warmup | `warmup()` escolhe o 1º mesh por material; se ele difere em `receiveShadow`/`castShadow`/winding dos demais, pode sobrar variante para compilar em runtime |
| G3 | P2 | Frame | 70k tris de folhagem com `receiveShadow` | Amostragem de shadow map em toda a folhagem |
| G4 | P2 | Frame | Zona 1: 52 draws / 11,2k tris de sombra; Zona 7: 181 draws principais | Picos de draw calls coincidem com as zonas de pior FPS medido (Z1) |
| G5 | P2 | Frame | 36–45 meshes transparentes/aditivos por zona | Overdraw no passe HDR antes do bloom |

---

## 6. Cruzamento preliminar (coordenador, sem verifier)

> [!IMPORTANT]
> **CPU não é o gargalo atual nesta máquina.** CPU medido = **5–6,6 ms/frame** (orçamento de 16,7 ms), mas Zonas 1–2 mostram `p95 = 33 ms`, ou seja, frames perdendo o vsync. Isso indica que **GPU (Iris Xe) / compositor** é o limitante. Os achados de CPU (C2, C3, C6, C7) são reais, mas são **dívida estrutural / risco de GC**, não a causa direta dos frames de 33 ms medidos.

1. **Maior problema medido: o cold boot.** 5 s até o 1º frame, long task de **3,8 s** e 8,9 s até estabilizar. Bate com C12/C13 (boot síncrono + espera do manifest), U1 (texturas Q100 enviadas depois do warmup), U2 (preload paralelo de áudio), U8 (AudioContext no clique) e G1/G2 (456 materiais, 103 shaders/83 pipelines).
2. **Zona 1 é a pior zona medida** (51,8 FPS parado) e é também a com mais trabalho de sombra (52 draws / 11,2k tris, ~4× as outras). Correlação forte com G4; precisa de confirmação com captura de GPU.
3. **Zona 4: heap de 122 MB** (vs 70–92 MB nas outras). Não explicado ainda — candidato a investigação de memória (vazamento ou picos de alocação).
4. **Não há recompilação de shader em runtime nas Zonas 1–4** (`extraComp = 0`): a correção do commit `35a3b2d` se mantém.
5. **Ressalvas sobre severidades sugeridas:**
   - **C1 (`getBoundingClientRect` no `pointermove`)**: no Chrome o `pointermove` já é agrupado por frame, e a leitura só força layout se o DOM estiver "sujo". Impacto real provavelmente menor que P0 — precisa de trace.
   - **C2 (12k AABB/s)**: objetos pequenos e de vida curta são baratos no V8 (geração jovem, possivelmente eliminados por escape analysis). Correção trivial, mas o ganho medido deve ser pequeno.
   - **C5 (cordas fora do culling)** e **U13 (estado `downed`)** são os achados estáticos com mais chance de virar custo mensurável — não foram medidos porque a bateria parou antes do stress e do `?downed=1`.
   - **C4b é bug de gameplay**, não de performance: deve entrar na lista de correções independente da prioridade de FPS.

---

## 7. O que falta para concluir

1. Rodar o restante de [profile_audit.mjs](file:///C:/Users/Joao/.gemini/antigravity/brain/66b456f6-ffcf-48c2-b0a9-262691ad416f/scratch/profile_audit.mjs): Zonas 5–8, stress C/V/J/Tab/E, `?downed=1`, `?idle=1`, DPR 2 e WebGL2.
2. Capturar o warning/erro de console e a falha de rede do cold boot.
3. Trace de GPU/Performance na Zona 1 para confirmar sombra vs overdraw vs bloom.
4. Investigar o heap de 122 MB na Zona 4.
5. Fechar o `gpu-auditor` com `arquivo:linha` para G1–G5.
6. Rodar o `verifier` para validar ou rebaixar as severidades.
