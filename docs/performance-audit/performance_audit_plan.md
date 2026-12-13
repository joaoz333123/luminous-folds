# Plano de Auditoria de Performance (Somente Mapeamento) — *Luminous Folds*

## Objetivo
Identificar, medir e mapear todos os gargalos de performance restantes em **Luminous Folds — O Calor que Permanece** (boot, stutters/picos de frame e custo contínuo por frame), sem modificar código do jogo nem reduzir qualidade visual ou mecânicas.

A execução usará **`/swarm` enxuto (4 auditores em paralelo + 1 verificador)** em modo estritamente **somente leitura** (`workspace: "inherit"`), combinando inspeção estática dos 25 arquivos em `src/` e `public/assets/` com telemetria real coletada em navegador (Chrome + CDP em `1920×1080`).

> [!IMPORTANT]
> **Regra de Ouro (Read-Only):** Nenhum arquivo em `src/`, `public/` ou `tests/` será editado durante a auditoria. O único arquivo gerado será o relatório final de mapeamento (`performance_audit_report.md`) no diretório de artefatos.

---

## Revisão do Usuário Necessária

> [!NOTE]
> **Custo de cota do `/swarm`:** O plano limita o swarm a **5 workers** (4 auditores + 1 verificador) com escopos disjuntos. Como cada post no *message board* é lido por todos os membros, manter o time enxuto evita gasto excessivo de tokens.

### Perguntas em Aberto (Opcional antes de aprovar)
1. **Backend gráfico:** A medição em runtime deve cobrir apenas **WebGPU** (padrão atual) ou também uma rodada comparativa em **WebGL2 (fallback)**? *(Padrão proposto: WebGPU principal + 1 rodada curta em WebGL2 para detectar regressões de fallback.)*
2. **Resolução / DPR:** Medir apenas em **1920×1080 (`devicePixelRatio = 1`)** ou incluir também uma amostra em **HiDPI (`devicePixelRatio = 2`)** para testar custo de fragment shader / bloom em telas 4K/Retina? *(Padrão proposto: 1920×1080 DPR 1 completo + amostra DPR 2 na Zona 1 e Zona 7.)*

---

## Arquitetura do `/swarm` de Auditoria

```mermaid
flowchart TD
    COORD["Coordenador (/swarm)"]
    W1["gpu-auditor\n(WebGPU, TSL, Luzes, Materiais)"]
    W2["cpu-sim-auditor\n(Loop 120Hz, Física, IA, GC)"]
    W3["ui-audio-io-auditor\n(DOM/CSS, Áudio, Narração, Assets)"]
    W4["runtime-profiler\n(Chrome + CDP: 8 Zonas + Inputs)"]
    BOARD["Message Board Compartilhado"]
    VER["verifier\n(Cruza Estática x Runtime,\nDescarta Falsos Positivos)"]
    OUT["Artefato Final:\nperformance_audit_report.md"]

    COORD --> W1 & W2 & W3 & W4
    W1 & W2 & W3 & W4 --> BOARD
    BOARD --> VER
    VER --> OUT
```

### Princípios de Coordenação
- **Zero sobreposição de arquivos:** cada arquivo de `src/` pertence a um único auditor.
- **Sem "achismo":** todo achado precisa conter `arquivo:linha`, categoria (`Boot`, `Stutter p99` ou `Frame contínuo p50`), mecanismo técnico e evidência objetiva.
- **Cruzamento obrigatório:** nenhuma suspeita estática sobe para `P0`/`P1` sem correlação com o `runtime-profiler` (ou prova quantitativa de complexidade/alocação).

---

## Plano Detalhado por Worker

### 1. `gpu-auditor` — Renderização, WebGPU, TSL, Luzes e Malhas
**Arquivos sob responsabilidade (read-only):**
- [Renderer.ts](file:///c:/Projetos/jogoindie/src/engine/Renderer.ts)
- [LightingSystem.ts](file:///c:/Projetos/jogoindie/src/engine/LightingSystem.ts)
- [AtmosphereVFX.ts](file:///c:/Projetos/jogoindie/src/engine/AtmosphereVFX.ts)
- [LivingFoliage.ts](file:///c:/Projetos/jogoindie/src/level/LivingFoliage.ts)
- [LevelBuilder.ts](file:///c:/Projetos/jogoindie/src/level/LevelBuilder.ts)
- [EnemyVisuals.ts](file:///c:/Projetos/jogoindie/src/level/EnemyVisuals.ts)
- [CatMesh.ts](file:///c:/Projetos/jogoindie/src/game/CatMesh.ts) *(foco em materiais, geometrias, luzes e efeitos visuais)*

**Checklist de investigação:**
- Contagem exata de **materiais únicos** e **pipelines compilados no `warmup()`** (causa do tempo de estabilização inicial de 2–3s no cold boot).
- Oportunidades de compartilhamento de `Material` e `BufferGeometry` sem mudar aparência (em `LevelBuilder.ts`, `EnemyVisuals.ts`, `CatMesh.ts`).
- Custo de shaders TSL por fragmento vs vértice (`LivingFoliage.ts`, água, bloom, god rays, aura `downed`).
- Overdraw de meshes transparentes (esporos, god rays, névoa, partículas, parallax) e passagens do `RenderPipeline` HDR Bloom.
- Shadow map (`moonLight`): resolução, frustum, objetos com `castShadow`/`receiveShadow` desnecessários ou fora de tela.
- Atualizações de `matrixWorld`, `instanceMatrix` ou uniforms por frame em objetos estáticos/distantes.

---

### 2. `cpu-sim-auditor` — Loop 120Hz, Física, IA e Pressão de GC
**Arquivos sob responsabilidade (read-only):**
- [main.ts](file:///c:/Projetos/jogoindie/src/main.ts)
- [Physics.ts](file:///c:/Projetos/jogoindie/src/game/Physics.ts)
- [RopePhysics.ts](file:///c:/Projetos/jogoindie/src/game/RopePhysics.ts)
- [Puzzles.ts](file:///c:/Projetos/jogoindie/src/game/Puzzles.ts)
- [EnemySystem.ts](file:///c:/Projetos/jogoindie/src/game/EnemySystem.ts)
- [CoopManager.ts](file:///c:/Projetos/jogoindie/src/game/CoopManager.ts)
- [IdleBehavior.ts](file:///c:/Projetos/jogoindie/src/game/IdleBehavior.ts)
- [InputManager.ts](file:///c:/Projetos/jogoindie/src/game/InputManager.ts)
- [CameraController.ts](file:///c:/Projetos/jogoindie/src/engine/CameraController.ts)
- [ForestLevelData.ts](file:///c:/Projetos/jogoindie/src/level/ForestLevelData.ts)
- [types.ts](file:///c:/Projetos/jogoindie/src/types.ts)

**Checklist de investigação:**
- Alocações temporárias dentro do loop fixo de **120Hz** (`new THREE.Vector3`, `.filter()`, `.map()`, spread `[...]`, objetos literais) que causam pausas periódicas de Garbage Collector.
- Complexidade de detecção de colisão (quantas plataformas/galhos/inimigos/espinhos são testados por substep vs spatial culling em X).
- Custo de simulação de cordas Verlet (`RopePhysics.ts`), puzzles (`Puzzles.ts`) e IA de inimigos/boss (`EnemySystem.ts`) quando estão fora da zona ativa.
- Custo de `main.ts` por frame (sincronização de estado → visual, câmera, debug hook, HUD throttling).

---

### 3. `ui-audio-io-auditor` — DOM/HUD, CSS, Áudio, Narração e Assets
**Arquivos sob responsabilidade (read-only):**
- [HudOverlay.ts](file:///c:/Projetos/jogoindie/src/ui/HudOverlay.ts)
- [style.css](file:///c:/Projetos/jogoindie/src/ui/style.css)
- [SoundEngine.ts](file:///c:/Projetos/jogoindie/src/audio/SoundEngine.ts)
- [NarrationPlayer.ts](file:///c:/Projetos/jogoindie/src/audio/NarrationPlayer.ts)
- [StoryDirector.ts](file:///c:/Projetos/jogoindie/src/story/StoryDirector.ts)
- [StoryData.ts](file:///c:/Projetos/jogoindie/src/story/StoryData.ts)
- `public/assets/` (4 texturas JPG ~2.9 MB total + 17 MP3s + `manifest.json`)

**Checklist de investigação:**
- Escritas no DOM a cada frame em `HudOverlay.ts` (alteração de `textContent`, `style.width`, `classList`, `innerHTML` sem dirty-check) provocando *Recalculate Style* / *Layout*.
- Propriedades CSS custosas em `style.css` (`box-shadow` grande animado, `filter`, `backdrop-filter`, `will-change` ausente ou excessivo).
- Ciclo de vida de nós Web Audio em `SoundEngine.ts` (osciladores, filtros, `GainNode`s de miar/rosnar/ambiente acumulados ou desconectados tardiamente).
- Custo de decodificação/carregamento de `NarrationPlayer.ts` e tamanho/resolução/compressão das texturas em `public/assets/` (upload para GPU e consumo de VRAM).

---

### 4. `runtime-profiler` — Telemetria Real em Navegador (Chrome + CDP)
**Alvo:** Servidor local `http://127.0.0.1:5173` (somente leitura; script temporário de medição fica em `<Artifact Directory>/scratch/`).

**Bateria padronizada de cenários:**
1. **Cold Boot + Prólogo (`0s → 10s`):** mede tempo até primeiro frame, tempo até estabilizar ≥ 55 FPS, contagem de `createShaderModule` e `createRenderPipeline`, e *Long Tasks*.
2. **Varredura das 8 Zonas (`?scene=zone1` até `?scene=zone8`):** 4s parado + 4s correndo/pulando em cada zona.
3. **Stress de Ações e Estados:** sequência rápida de `C` (Miar), `V` (Rosnar), `J` (Ataque/Bash), `Tab` (Troca), `E` (Interação), `?downed=1` e `?idle=1`.
4. **Combate e Chefe Tecelã-Raiz:** zona do boss com múltiplos projéteis/efeitos ativos.
5. **Amostra HiDPI / Fallback** *(conforme resposta às Perguntas em Aberto)*.

**Métricas coletadas por cenário:**
- `FPS médio`, `p50`, `p95`, `p99`, `maxMs` (via `requestAnimationFrame` não-clampado).
- Contagem de `GPUDevice.createShaderModule` e `GPUDevice.createRenderPipeline` (boot vs runtime).
- `renderer.info` (draw calls, triângulos, geometrias, texturas) se exposto ou via instrumentação em memória no CDP.
- CDP `Performance.getMetrics`: `LayoutCount`, `RecalcStyleCount`, `ScriptDuration`, `TaskDuration`, `JSHeapUsedSize`.
- Erros/avisos de console e requisições de rede com falha ou latência alta.

---

### 5. `verifier` — Cruzamento, Filtro de Falsos Positivos e Relatório Final
**Responsabilidade:**
- Ler todos os achados publicados no board pelos 4 workers.
- Confrontar cada gargalo teórico com os números do `runtime-profiler`:
  - **Confirmado:** aparece no código e se reflete nas métricas reais.
  - **Latente/Estrutural:** não derruba 60 FPS na máquina atual, mas escala mal (ex.: GPU integrada, DPR 2 ou sessões longas).
  - **Falso Positivo / Baixo Impacto:** separado em seção própria para não poluir a lista principal.
- Consolidar o artefato final `performance_audit_report.md`.

---

## Formato do Relatório Final (`performance_audit_report.md`)

1. **Resumo Executivo** (saúde atual em Boot, Stutter e Frame contínuo).
2. **Tabela de Baseline Real** (todas as 8 zonas + prólogo + stress de ações com `FPS`, `p50`, `p95`, `p99`, `maxMs`, `shaders/pipelines`, `Layout/Style`, `JSHeap`).
3. **Mapa de Gargalos Priorizado (`P0` → `P3`)**:
   - `ID`, `Severidade`, `Categoria (Boot / Stutter / Frame)`, `Arquivo:Linha`, `Causa Raiz`, `Evidência Estática + Telemetria`, `Ganho Esperado`, `Risco Visual/Gameplay`.
4. **Falsos Positivos / Itens Descartados** (com justificativa medida).
5. **Ordem Sugerida de Ataque** (para uma futura fase de correção, separada deste plano).

---

## Plano de Verificação da Auditoria
Como nenhuma linha de código do projeto será alterada, a verificação ao final do `/swarm` validará a integridade e completude da auditoria:

1. **Garantia de Read-Only:**
   ```powershell
   git status --short
   ```
   Deve retornar vazio (zero modificações no repositório).
2. **Cobertura de Escopo:** confirmar que todos os 25 arquivos em `src/`, os assets em `public/assets/` e as 8 zonas (`zone1..zone8`) + prólogo + ações `C/V/J/Tab` constam no relatório final.
3. **Critério de Qualidade dos Achados:** todo item `P0` ou `P1` no relatório precisa citar `arquivo:linha` + evidência medida pelo `runtime-profiler`.
