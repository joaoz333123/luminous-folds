# Luminous Folds — *O Calor que Permanece*

Jogo de plataforma, narrativa e puzzles cooperativos **2.5D** para navegador, inspirado na jogabilidade fluida, iluminação atmosférica e direção de arte de *Ori and the Blind Forest*.

## A História: *O Calor que Permanece*

Criadas no oco iluminado da Árvore Ancestral por **Mirela**, uma velha gata cega, as irmãs gêmeas Scottish Fold **Beatriz** e **Serena** veem a floresta adormecer quando uma geada precoce desperta o **Mofo-Teia** — trazendo aranhas tecelãs, esporos voláteis e raízes-espinho. Para salvá-las, Mirela divide seu último calor entre as duas e as envia rio abaixo em um galho-berço. Despertando na clareira fria, Beatriz e Serena decidem escalar toda a *Floresta do Luar Partido* juntas, recolhendo as **36 centelhas do ronronar de Mirela** até o Santuário na copa — onde descobrem que o calor da mãe nunca se apagou: viveu o tempo todo entre uma irmã e outra.

Protagonizado por duas gatinhas **Scottish Fold**:
- **Beatriz (Red Tabby)** — pelagem laranja-cobre rajada, orelhas dobradas, olhos âmbar, miado firme e aura dourada quente (`#ffb347`).
- **Serena (Lilac)** — pelagem cinza-lilás aveludada, orelhas dobradas, olhos azul-violeta, trinado cristalino e aura lunar bioluminescente (`#9ec5ff`).

As gatinhas se comunicam exclusivamente por linguagem corporal e vocalizações felinas sintetizadas; a história ganha vida por meio de **prólogo + 8 cutscenes automáticas + epílogo** em português do Brasil, com legendas literárias e **narração feminina PT-BR pré-gerada com Gemini 3.8 Flash TTS** (`pt-br-storyteller-9`).

![Tela Inicial](docs/visual-history/01-v1-title-screen.png)

## Controles Aprovados

| Ação | Teclas / Mouse |
|---|---|
| **Mover** | `A` / `D` ou `←` / `→` |
| **Pular / Saltar da Árvore ou Corda** | `Espaço` (`W` também pula longe de troncos/cordas) |
| **Escalar Árvore ou Corda** | `W` / `S` ou `↑` / `↓` |
| **Trocar entre Beatriz e Serena** | `Tab` / `Q` |
| **Interagir / Lamber Reviver / Corda / Agachar** | `E` (segurar para lamber irmã caída) |
| **Miar** *(atrair aranhas, tocar sinos acústicos, acender flores)* | `C` / `K` |
| **Rangir / Rosnar** *(travar escudo do besouro, recuar aranhas, soprar bombas, quebrar investida)* | `V` / `L` |
| **Atacar** *(garras luminosas, soltar caixas nos galhos, rebater bombas)* | `Clique Esq.` / `J` / `X` |
| **Spirit Bash** *(mirar e disparar orbes, irmã ou Bombas Vivas)* | Segurar `Shift` / `Botão Dir.` |
| **Chamar Irmã (Seguir-me)** | `F` |
| **Voltar ao Checkpoint / Pausa / Pular Cutscene** | `R` · `Esc` / `P` · `Espaço` / `Esc` / `Enter` |

## Mecânicas Cooperativas & Inimigos

- **Alternância em Tempo Real (`Tab` / `Q`)**: Alterne instantaneamente entre Beatriz e Serena; a irmã inativa preserva a tarefa em curso (segurando corda, pressionando placa ou agachada como trampolim).
- **Escalar Árvores & Caixas Pesadas (`W/S` + `Clique/J/X` ou `E`)**: Escale troncos com musgo bioluminescente até galhos elevados para derrubar caixas rúnicas sobre placas de pressão ou inimigos. Caixas regeneram automaticamente no galho quando não estão travando uma placa ativa (zero softlocks).
- **Miar (`C/K`) — Isca Sonora & Sinos Acústicos**: O miado cria uma onda sonora que acende a folhagem bioluminescente, toca **Sinos Acústicos** (pausando **Espinhos Retráteis** vinculados por 4,5s) e atrai **Aranhas Tecelãs** até a sombra de queda das caixas pesadas.
- **Rangir / Rosnar (`V/L`) & Atacar (`Clique/J/X`)**: Pose felina de dorso arqueado que trava o escudo frontal do **Besouro Sentinela de Carapaça** (expondo o núcleo traseiro para a irmã flanquear e atacar), atordoa aranhas, sopra **Bombas Vivas** em arco e interrompe a investida da chefe.
- **Vôlei de Bombas Vivas & Spirit Bash (`Shift` / Botão Dir.)**: Passe esporos voláteis entre as irmãs com Rosnar/Atacar e use *Spirit Bash* em câmera lenta para arremessar a bomba contra **Paredes Rachadas**, **Teias Blindadas** ou inimigos (com recuo ascendente seguro).
- **Segurar e Escalar Cordas com Roldana (`E` + `Tab` + `W`)**: Física **Verlet** cooperativa com travas permanentes (`latches`) para reunir a dupla sem repetição.
- **Movimentação Estilo *Ori***: Altura de pulo variável, *coyote time* (120ms), *jump buffering* (130ms), *wall-slide*, *wall-jump*, *ledge vault* automático, *Cat Boost* (`E`) e gangorra de contrapeso.
- **Sistema de Vida (3 HP) & Reviver Lambendo (`E`)**: Cada gata possui 3 pétalas espirituais. Ao cair (`downed`), inicia uma contagem de 9s com troca automática para a irmã viva e recolocação segura em borda alcançável (`lastSafePos`). Corra até a irmã e **segure `E` por 1,35s** para lambê-la, ronronar e revivê-la com 2 HP.
- **Interações Idle Sociais**: Após 3,2s paradas em segurança, Beatriz e Serena interagem autonomamente — limpando uma à outra (*groom*), brincando de lutinha (*playFight*) e correndo em círculos seguros (*chase* com *floor-probe*), cancelando instantaneamente a qualquer comando ou ameaça.
- **Chefe Cooperativa — *Tecelã-Raiz* (3 Fases)**: Clímax que combina Árvore + Miar + Caixa Pesada (Fase 1), Sino Acústico + Espinhos + Vôlei de Bomba Viva / *Spirit Bash* (Fase 2) e Rosnar na investida + Flanco / Caixa Leste (Fase 3).

## A Fase Completa (*Floresta do Luar Partido* — 8 Zonas Contínuas · `X: 0 → 412`)

1. **Clareira do Despertar (`0–50`)** — Movimento fluido, *Cat Boost*, 1ª Árvore Escalável com Caixa Pesada sobre a Placa Rúnica, Ponte de Luz e 1º Sino Acústico + Espinho Retrátil.
2. **Bosque das Teias Baixas (`50–102`)** — Set-piece assinatura contra Aranhas Tecelãs (uma irmã sobe a árvore, a outra mia na sombra para atrair e a de cima derruba a caixa) até abrir o portão de raízes.
3. **Ravina das Cordas Luminosas (`102–156`)** — Roldana/Corda #1, mirante florido, corredor de Espinhos Retráteis rítmicos com Sinos Acústicos e Árvore-refúgio, encerrando na Corda #2 sobre a ravina.
4. **Caverna dos Espelhos (`156–208`)** — Chaminé *wall-jump*, espelho d'água central com o reflexo de Mirela, gangorra de contrapeso e introdução às Bombas Vivas + *Spirit Bash* contra Parede Rachada e Teia Blindada.
5. **Brejo dos Esporos e Geada (`208–262`)** — Introdução do Besouro Sentinela de Carapaça (Rosnar + Flanco) e cadeia cooperativa de 5 passos envolvendo Árvore, Sentinela #2, Sino, Espinhos e Bomba Viva.
6. **Copas da Tempestade (`262–316`)** — Sequência aérea de *Spirit Bash* entre Árvores Gigantes (com caminho inferior de recuperação segura), sino simultâneo na copa (pausa espinhos + atrai aranha sob caixa) e Cipó/Roldana #3.
7. **Limiar da Tecelã (`316–368`)** — Arena cooperativa da matriarca **Tecelã-Raiz** em 3 fases, purificando o portão final rumo à copa.
8. **Santuário da Árvore Ancestral (`368–412`)** — Subida serena sem inimigos até os espelhos d'água simétricos e o Altar das Irmãs, onde Beatriz e Serena encerram a jornada.

## Arquitetura Gráfica, Áudio e Narração Gemini TTS

- **Engine 2.5D WebGPU + TSL**: Three.js `0.187.0` (`WebGPURenderer` com fallback automático para WebGL2) + TSL `RenderPipeline` com HDR Selective Bloom, `ACESFilmicToneMapping`, sombras dinâmicas (`PCFSoftShadowMap`), folhagem viva em `InstancedMesh` TSL (`LivingFoliage.ts`, ~2.600 tufos de grama e flores que reagem ao Miar), 38 *god rays* volumétricos, água refletiva, teto rígido de 10 `PointLight`s com pool dinâmico (`LightingSystem.ts`) e 6 camadas de parallax ao longo de 412 unidades — mantendo **60 FPS nativos** em GPUs integradas (Intel Iris Xe).
- **Áudio Procedural & Narração PT-BR**: `SoundEngine.ts` sintetiza 8 harmonias ambientes, leitmotifs de cutscene, vocalizações felinas por formantes distintas para Beatriz e Serena, rosnado LFO 30Hz e ronronar 26Hz. `NarrationPlayer.ts` reproduz os **17 áudios PT-BR** pré-gerados em `public/assets/narration/` (modelo `gemini-3.8-flash-tts`, voz `pt-br-storyteller-9`) aplicando *audio ducking* suave na música (com opção de silenciar a narração no menu Pausa).
- **Testes**: Suíte automatizada Vitest (`tests/game.test.ts`, 100% headless) validando as 8 zonas, física, cordas Verlet, inimigos cooperativos, boss 3 fases, reviver lambendo, idles sociais e `StoryDirector`, além de QA visual automatizado no navegador.

## Como Rodar Localmente

```bash
npm install
npm run dev
```

Abra `http://127.0.0.1:5173/` no navegador.

### Scripts Disponíveis
- `npm run dev` — inicia o servidor de desenvolvimento Vite (`127.0.0.1:5173`)
- `npm run test` — executa toda a suíte automatizada Vitest
- `npm run build` — valida tipagem TypeScript (`tsc --noEmit`) e gera o bundle de produção
- `node scripts/generate-narration.mjs` — regenera/verifica os 17 áudios PT-BR via Gemini 3.8 Flash TTS (`GEMINI_API_KEY` + `ffmpeg`)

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
