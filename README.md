# Luminous Folds — Vitrine Pública (Plataforma 2.5D em Three.js WebGPU)

> Versão open-source de vitrine do jogo cooperativo 2.5D **Luminous Folds**, demonstrando renderização WebGPU/TSL no navegador, física de precisão e testes automatizados de gameplay desacoplados da placa de vídeo.

**Status:** `Funcional Local` *(base pública; versão mais recente em produção disponível em **[luminousfold.vercel.app](https://luminousfold.vercel.app)**)*

---

## O que você consegue fazer com esta ferramenta (Onde aplicar)

Esta base de código aberta mostra como estruturar **experiências interativas 2.5D leves no navegador** com lógica separada da camada gráfica. A mesma arquitetura pode ser adaptada para:

- **Treinamentos interativos de segurança e operações:** transformar normas e procedimentos repetitivos em cenários visuais guiados passo a passo no navegador sem exigir instalação.
- **Simulações educacionais e gamificação corporativa:** criar módulos interativos de integração de equipes com física leve e feedback imediato.
- **Protótipos de jogos e experiências web:** base organizada em TypeScript + Three.js pronta para evoluir com novas fases, áudio e testes unitários.

---

## Principais Funcionalidades

- **8 zonas jogáveis cooperativas:** movimentação responsiva, escalada, cordas físicas, puzzles de troca de personagem e progressão narrativa.
- **Renderização moderna no navegador:** iluminação atmosférica e efeitos visuais construídos sobre Three.js com WebGPU e TSL.
- **Suíte de testes automatizados:** 15 testes no Vitest verificando colisões, integridade de fases e mecânicas sem precisar abrir o navegador.

---

## Arquitetura e Destaques Técnicos

- **Separação entre simulação e renderização:** o motor lógico (`src/game/`, `src/level/`) roda independentemente da camada gráfica (`src/engine/`), facilitando depuração, performance e testes automatizados rápidos.
- **Build estrito em TypeScript:** validação de tipos e empacotamento rápido via Vite.

---

## Como Executar (Resumo)

```bash
npm install
npm run dev      # abre o projeto em http://localhost:5173
npm test         # executa os testes automatizados (Vitest)
npm run build    # typecheck + build de produção
```

---

## Limitações Conhecidas e Próximos Passos

- Este repositório público guarda a base estrutural da v1/v2; melhorias mais recentes em produção (controles táteis mobile, salvamento de progresso, recuperação de perda de GPU e ampliação para 32 testes) estão na versão publicada em `luminousfold.vercel.app`.
