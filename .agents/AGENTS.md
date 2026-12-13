# AGENTS.md — Arquitetura e Regras do Projeto *Luminous Folds*

## Visão Geral
**Luminous Folds — O Calor que Permanece** é um jogo de plataforma, narrativa e puzzles cooperativos 2.5D para navegador, inspirado em *Ori and the Blind Forest*, protagonizado por duas irmãs gêmeas Scottish Fold:
- **Beatriz** (`'beatriz'` — Red Tabby Scottish Fold, aura âmbar/dourada `0xffb347`)
- **Serena** (`'serena'` — Lilac Scottish Fold, aura azul-violeta/lilás `0x9ec5ff`)

O jogador alterna entre as duas em tempo real (`Tab`/`Q`) para atravessar uma fase contínua ampliada de **8 zonas (`X: 0 → 412`, 8 checkpoints, 36 centelhas)** na *Floresta do Luar Partido*, combinando escalada de árvores, caixas pesadas, sinos acústicos contra espinhos retráteis, cordas Verlet com roldana, *Cat Boost*, contrapeso de tronco, vôlei cooperativo de Bombas Vivas com *Spirit Bash*, combate cooperativo contra Aranhas Tecelãs, Besouros Sentinela e a chefe **Tecelã-Raiz** (3 fases), sistema de 3 HP com reviver lambendo (`E`), interações idle sociais e cutscenes PT-BR narradas.

## Stack Tecnológica
- **Linguagem**: TypeScript 7.0.2 (strict)
- **Bundler/Dev**: Vite 8.4.2 (`http://127.0.0.1:5173`)
- **Gráficos 2.5D & Iluminação**: Three.js `0.187.0` (`WebGPURenderer` com fallback automático WebGL2 + TSL `RenderPipeline` com HDR Selective Emissive Bloom, folhagem viva em `InstancedMesh` TSL, sombras dinâmicas, god rays volumétricos, água refletiva, teto de 10 `PointLight`s com pool dinâmico e parallax em 6 camadas)
- **Áudio & Narração PT-BR**: Web Audio API procedural (`src/audio/SoundEngine.ts` — 8 harmonias, leitmotifs, formantes felinos e ronronar 26Hz) + narração feminina PT-BR pré-gerada via `@google/genai` (`gemini-3.8-flash-tts`, voz `pt-br-storyteller-9`) reproduzida por `src/audio/NarrationPlayer.ts` com *audio ducking* automático
- **Testes**: Vitest 5.1.2 (`tests/game.test.ts`, 100% headless) + QA visual e funcional automatizado via `/browser`

## Estrutura de Pastas
- `src/types.ts`: Contratos compartilhados congelados (entidades `beatriz`/`serena`, física, puzzles, árvores, inimigos, boss, história/cutscenes, narração e HUD).
- `src/engine/`:
  - `Renderer.ts` (`WebGPURenderer` + TSL Bloom)
  - `LightingSystem.ts` (8 zonas, teto de 10 `PointLight`s + `flashLight`)
  - `AtmosphereVFX.ts` (esporos em janela deslizante, god rays, parallax `0..412`, silhueta espiritual de Mirela e VFX acústicos/explosão/cura)
  - `CameraController.ts` (enquadramento dinâmico + `setCutsceneOverride`)
- `src/game/`:
  - `InputManager.ts` (teclas ergonômicas sem conflito, `spacePressed` separado de `up`, `interactHeld`, `meowPressed`, `growlPressed`, `attackPressed`, `skipPressed`)
  - `Physics.ts` (física estilo *Ori*, galhos `oneWay`, destrutíveis e `lastSafePos` anti-softlock)
  - `RopePhysics.ts` (cordas Verlet com roldana)
  - `Puzzles.ts` (placas com suporte a caixas pesadas, travas permanentes, gangorra, checkpoints com cura 3/3 HP e Santuário)
  - `EnemySystem.ts` (headless: Aranhas Tecelãs, Caixas Pesadas, Sinos Acústicos, Espinhos Retráteis, Bombas Vivas, Besouros Sentinela e chefe Tecelã-Raiz 3 fases)
  - `IdleBehavior.ts` (headless: interações sociais `groom`, `playFight`, `chase` com *floor-probe* e cancelamento 0ms)
  - `CoopManager.ts` (alternância, ações felinas, escalada de árvores, prioridade rígida de `[E]` com reviver lambendo, *Spirit Bash* em orbes/irmã/bombas e HP/`downed`)
  - `CatMesh.ts` (rigs 3D expressivos de Beatriz e Serena com VFX pooled e anel TSL `downed`)
- `src/story/`:
  - `StoryData.ts` (prólogo + 8 cutscenes `scene1..scene8`, 3 micro-legendas reativas e epílogo de vitória)
  - `StoryDirector.ts` (máquina de estados headless com `skipGuardSec`, `requireLatchId`, invulnerabilidade pós-cena e sincronização com duração dos áudios)
- `src/level/`:
  - `ForestLevelData.ts` (fase contínua de 8 zonas `X: 0 → 412`, 8 checkpoints, 36 fragmentos, árvores, caixas, sinos, espinhos, destrutíveis, ninhos de bombas, inimigos, boss e Santuário)
  - `LivingFoliage.ts` (~2.600 tufos de grama e flores bioluminescentes em `InstancedMesh` TSL reagindo ao Miar)
  - `LevelBuilder.ts` (malhas 2.5D, árvores escaláveis, obstáculos destrutíveis, roldanas e Santuário)
  - `EnemyVisuals.ts` (rigs 3D pooled para inimigos, Tecelã-Raiz, caixas, bombas, sinos e espinhos retráteis)
- `src/audio/`:
  - `SoundEngine.ts` (trilha ambiente 8 zonas, *audio ducking* e SFX/vocalizações felinas sintetizadas)
  - `NarrationPlayer.ts` (carrega `/assets/narration/manifest.json` e reproduz os 17 clipes PT-BR sem sobreposição)
- `src/ui/`: `HudOverlay.ts`, `style.css` (tela título viva, cards de HP com pétalas, alerta/seta de resgate `downed`, barra da chefe, *letterbox* de cutscenes PT-BR, menu pausa com controle de narração e tela vitória).
- `src/main.ts`: Orquestração do loop fixo (120Hz) + renderização + presets de URL (`?scene=zone1..8`, `?cutscene=...`, `?idle=1`, `?downed=1`) + debug hook `window.__LUMINOUS_FOLDS__`.
- `scripts/generate-narration.mjs`: Script idempotente para gerar/atualizar os 17 áudios PT-BR via `gemini-3.8-flash-tts` (`@google/genai`) e `ffmpeg`.
- `public/assets/`: Texturas pintadas, camadas de parallax e `public/assets/narration/` (17 `.mp3` + `manifest.json`).
- `docs/visual-history/`: Prints cronológicos da evolução visual capturados via `/browser`.
- `PROGRESS.md`: Log de progresso com tempo decorrido, % e status por agente.

## Convenções Importantes
- **Identidade das Protagonistas**: Sempre usar **`Beatriz`** (`'beatriz'`) e **`Serena`** (`'serena'`) — nunca nomes legados.
- **Coordenadas**: `X` direita (`0 → 412`), `Y` cima (`-5 → 24`), `Z = 0` plano jogável; `Z < 0` camadas de fundo parallax; `Z > 0` silhuetas de primeiro plano.
- **AABBs**: `(x, y)` representa o **centro** do retângulo; `w` e `h` são largura e altura totais.
- **Comandos**:
  - `npm run dev` — inicia servidor local em `http://127.0.0.1:5173`
  - `npm run test` — executa testes automatizados Vitest (8 zonas, física, corda Verlet, inimigos cooperativos, boss, reviver lambendo, idles e `StoryDirector`)
  - `npm run build` — checagem TypeScript (`tsc --noEmit`) + build de produção Vite
  - `node scripts/generate-narration.mjs` — gera/reutiliza os 17 áudios PT-BR em `public/assets/narration/` (requer `GEMINI_API_KEY` e `ffmpeg`; use `--force` para regenerar)
