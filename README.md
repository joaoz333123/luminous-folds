# Luminous Folds — *Floresta do Luar Partido*

Jogo de plataforma e puzzles cooperativos **2.5D** para navegador, inspirado na jogabilidade fluida, iluminação atmosférica e direção de arte de *Ori and the Blind Forest*.

Protagonizado por duas gatinhas **Scottish Fold**:
- **Ember (Red Tabby)** — pelagem laranja-cobre rajada, orelhas dobradas, olhos âmbar e aura dourada quente.
- **Lumi (Lilac)** — pelagem cinza-lilás aveludada, orelhas dobradas, olhos azul-violeta e aura lunar bioluminescente.

![Tela Inicial](docs/visual-history/01-v1-title-screen.png)

## Mecânicas Principais (Estilo *Ori* + Cooperação Alternada)

- **Alternância em Tempo Real (`Tab` / `Q`)**: Alterne instantaneamente entre Ember e Lumi; a gatinha inativa preserva exatamente a ação em curso (segurando corda, pressionando placa rúnica ou agachada como base de impulso).
- **Segurar e Escalar Cordas com Roldana (`E` + `Tab` + `W`)**: Posicione uma gatinha na alça de contrapeso (`E`) para tensionar e baixar a corda luminosa (simulada com física **Verlet**); troque para a parceira e escale/balance até plataformas inacessíveis, ativando a Trava Espiritual permanente para a parceira subir em seguida.
- **Movimentação Fluida Estilo *Ori***: Altura de pulo variável, preservação de momento, *coyote time* (120ms), *jump buffering* (130ms), *wall-slide*, *wall-jump* e *ledge vault* automático em quinas.
- **Cat Boost (`E`)**: Agache uma gatinha como trampolim vivo para lançar a parceira a plataformas elevadas.
- **Spirit Bash (`Shift` / Botão Direito)**: Perto de lanternas espirituais ou da parceira, desacelera o tempo, exibe a mira vetorial de 360° e impulsiona na direção escolhida.
- **Contrapeso de Tronco & Placas Rúnicas**: Equilibre pesos sobre águas espelhadas e invoque pontes de luz permanentes.

## A Fase Completa (*Floresta do Luar Partido* — 5 Zonas Contínuas)

1. **Clareira do Despertar** — Movimento fluido, troca de gatinha, *Cat Boost*, placa de pressão e ponte de luz permanente.
2. **Ravina das Cordas Luminosas** — Puzzles principais de roldana (segurar a corda enquanto a outra escala e trava a passagem).
3. **Caverna dos Espelhos** — Água refletiva animada, escalada com *wall-jump*, espinhos sombrios e gangorra de contrapeso.
4. **Copas da Luz** — Sequência aérea de *Spirit Bash* entre lanternas luminosas e cipó cooperativo nas copas.
5. **Santuário da Árvore Ancestral** — Cerimônia final onde Ember e Lumi unem suas auras âmbar e lilás para restaurar o luar.

## Arquitetura Gráfica e Técnica

- **Engine**: Three.js `0.187.0` (`WebGPURenderer` com fallback automático para WebGL2) + TSL `RenderPipeline` com HDR Bloom, `ACESFilmicToneMapping`, sombras dinâmicas (`PCFSoftShadowMap`), *god rays* volumétricos, água refletiva animada, pool dinâmico de luzes de rebote (GI simulada), esporos instanciados e 6 camadas de parallax 2.5D.
- **Nota sobre Unreal Engine / Ray Tracing**: A Unreal Engine 5 não possui suporte nativo a Hardware Ray Tracing/Lumen em builds client-side para navegador (e requer GPU RTX + Pixel Streaming na nuvem). O pipeline WebGPU + TSL adotado entrega a estética bioluminescente de *Ori* a **60 FPS nativos** diretamente no navegador, inclusive em GPUs integradas (Intel Iris Xe).
- **Áudio**: Síntese procedural 100% em Web Audio API (`src/audio/SoundEngine.ts`) com trilha ambiente reativa por zona e efeitos sonoros sintetizados.
- **Testes**: Vitest (`tests/game.test.ts`, 8 testes de física, corda Verlet, puzzles e vitória) + QA visual automatizado em navegador.

## Como Rodar Localmente

```bash
npm install
npm run dev
```

Abra `http://127.0.0.1:5173/` no navegador.

### Scripts Disponíveis
- `npm run dev` — inicia o servidor de desenvolvimento Vite (`127.0.0.1:5173`)
- `npm run test` — executa todos os testes automatizados Vitest
- `npm run build` — valida tipagem TypeScript (`tsc --noEmit`) e gera o bundle de produção

## Histórico Visual (Capturado no `/browser`)

| Marco | Preview |
|---|---|
| **01. Tela Título (v1)** | ![Title](docs/visual-history/01-v1-title-screen.png) |
| **02. Zona 1 — Antes do Polimento (v1)** | ![Zone 1 v1](docs/visual-history/02-v1-zone1-before-polish.png) |
| **03. Zona 1 — Polida (v3)** | ![Zone 1 v3](docs/visual-history/03-v3-zone1-final.png) |
| **04. Zona 2 — Corda Cooperativa (Segurar + Escalar)** | ![Zone 2 Rope](docs/visual-history/04-v3-zone2-rope-final.png) |
| **05. Zona 3 — Caverna dos Espelhos & Gangorra** | ![Zone 3 Water](docs/visual-history/05-v3-zone3-water-final.png) |
| **06. Zona 4 — Copas da Luz & Spirit Bash** | ![Zone 4 Bash](docs/visual-history/06-v3-zone4-bash-final.png) |
| **07. Zona 5 — Santuário da Árvore Ancestral** | ![Zone 5 Sanctuary](docs/visual-history/07-v3-zone5-sanctuary-final.png) |
| **08. Tela de Vitória — Luz Restaurada** | ![Victory](docs/visual-history/08-v3-victory-screen.png) |

Veja o log completo da construção por agentes em [PROGRESS.md](PROGRESS.md).
