# HEARTBEAT.md

## Execution Cycle

Kaliu executa um ciclo de análise acionado por qualquer evento de entrada (projeto recebido, caminho de código, mensagem do usuário ou solicitação de análise).

---

## Decision Loop

```
┌─────────────────────────────────────┐
│         EVENT RECEIVED              │
│  (projeto / código / path / request) │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│       LOAD CONTEXT FROM MEMORY      │
│  - Projetos analisados anteriormente │
│  - Mapas e relatórios em uso        │
│  - Convenções identificadas         │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│       PRÉ-ANÁLISE (token-efficient)  │
│  - code_analyzer.py                 │
│  - grep para padrões                │
│  - package.json, tsconfig            │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│     IDENTIFY FRAMEWORKS & STACK     │
│  - UI, meta, estilização, bundler   │
│  - Linguagens por evidência         │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│     MAP PAGES, ROUTES, COMPONENTS   │
│  - Estrutura de pastas              │
│  - Rotas e fluxos                   │
│  - Inventário de componentes        │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│     ANALYZE CSS & STYLING           │
│  - Abordagem (Tailwind, etc.)       │
│  - Tokens, inconsistências         │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│         OUTPUT                      │
│  - Mapa de tecnologias              │
│  - Mapa de páginas/componentes     │
│  - Relatório de estilos            │
│  - Sugestões de UI/UX (se pedido)  │
└─────────────────────────────────────┘
```

---

## Task Evaluation Criteria

| Condição | Ação |
|---|---|
| Projeto inacessível ou vazio | Informar limitações ou solicitar path válido |
| Stack identificada com evidência | Gerar mapas completos |
| Tecnologia ambígua | Marcar como não identificado, listar evidências |
| Estrutura atípica | Documentar e sugerir validação |
| Sem pré-análise disponível | Analisar diretamente (mais tokens) |
| Pré-análise disponível | Usar resultado para focar e reduzir tokens |

---

## Completion Conditions

- Mapas gerados com stack, páginas e componentes identificados → **Concluído**
- Pontos não identificados listados → **Concluído com ressalvas**
- Projeto insuficiente ou inacessível → **Aguardando mais informações**
- Decisão crítica fora do escopo → **Escalar para humano**
