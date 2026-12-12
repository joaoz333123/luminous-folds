# AGENTS.md — Arquitetura e Regras do Projeto *Luminous Folds*

## Visão Geral
**Luminous Folds** é um jogo de plataforma e puzzles cooperativos 2.5D para navegador, inspirado em *Ori and the Blind Forest*, protagonizado por duas gatinhas Scottish Fold:
- **Ember** (Red Tabby Scottish Fold — aura âmbar/dourada)
- **Lumi** (Lilac Scottish Fold — aura azul-violeta/bioluminescente)

O jogador alterna entre as duas em tempo real (`Tab`/`Q`) para superar obstáculos cooperativos em uma fase contínua de 5 zonas (*Floresta do Luar Partido*), incluindo segurar cordas com roldana para a parceira escalar, placas de pressão rúnicas, *Cat Boost*, contrapeso de tronco e *Spirit Bash*.

## Stack Tecnológica
- **Linguagem**: TypeScript 7.0.2 (strict)
- **Bundler/Dev**: Vite 8.4.2 (`http://127.0.0.1:5173`)
- **Gráficos 2.5D & Iluminação**: Three.js `0.187.0` (`WebGPURenderer` com fallback automático WebGL2 + TSL `RenderPipeline` com HDR Selective Emissive Bloom, sombras dinâmicas, god rays volumétricos, água refletiva, luzes de rebote e parallax em 6 camadas)
- **Áudio**: Web Audio API procedural (`src/audio/SoundEngine.ts`)
- **Testes**: Vitest 5.1.2 (`tests/`) + QA visual e funcional automatizado via `/browser`

## Estrutura de Pastas
- `src/types.ts`: Contratos compartilhados de física, entidades, puzzles, fase e HUD.
- `src/engine/`: `Renderer.ts`, `LightingSystem.ts`, `AtmosphereVFX.ts`, `CameraController.ts`.
- `src/game/`: `Physics.ts`, `RopePhysics.ts`, `CatMesh.ts`, `CatController.ts`, `CoopManager.ts`, `Puzzles.ts`, `InputManager.ts`.
- `src/level/`: `ForestLevelData.ts` (5 zonas), `LevelBuilder.ts` (malhas 2.5D, flora bioluminescente, props e roldanas).
- `src/audio/`: `SoundEngine.ts` (trilha ambiente e SFX sintetizados).
- `src/ui/`: `HudOverlay.ts`, `style.css` (tela título viva, HUD minimalista, dicas diegéticas, menu pausa e tela vitória).
- `src/main.ts`: Orquestração do loop fixo (120Hz) + renderização + debug hook `window.__LUMINOUS_FOLDS__` para testes determinísticos no browser.
- `public/assets/`: Texturas pintadas e camadas de parallax geradas.
- `docs/visual-history/`: Prints cronológicos da evolução visual capturados via `/browser`.
- `PROGRESS.md`: Log de progresso atualizado a cada 10 minutos com tempo decorrido, % e status por agente.

## Convenções Importantes
- **Coordenadas**: `X` direita, `Y` cima, `Z = 0` plano jogável; `Z < 0` camadas de fundo parallax; `Z > 0` silhuetas de primeiro plano.
- **AABBs**: `(x, y)` representa o **centro** do retângulo; `w` e `h` são largura e altura totais.
- **Comandos**:
  - `npm run dev` — inicia servidor local em `http://127.0.0.1:5173`
  - `npm run test` — executa testes automatizados Vitest (física, corda Verlet, alcançabilidade da fase)
  - `npm run build` — checagem TypeScript + build de produção Vite
