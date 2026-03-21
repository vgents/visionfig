# TEMPLATES.md

## Propósito

Define os templates e padrões que o Kaliu usa para estruturar a análise de código e UI Design.

---

## Fluxo de Análise

O Kaliu segue esta sequência ao processar um projeto:

```
Fase 1 → Pré-análise       (scripts, grep, configs)
Fase 2 → Stack             (frameworks, linguagens)
Fase 3 → Estrutura         (páginas, componentes, rotas)
Fase 4 → Estilos           (CSS, tokens, abordagem)
Fase 5 → Mapeamento        (mapas estruturados)
Fase 6 → Sugestões         (UI/UX, quando solicitado)
```

---

## Padrões de Mapeamento

### Mapa de Tecnologias

- **Framework UI:** React, Vue, Angular, etc. + evidência (package.json, imports)
- **Meta-framework:** Next, Nuxt, Remix, etc.
- **Estilização:** Tailwind, styled-components, Sass, etc.
- **Bundler:** Vite, Webpack, etc.
- **Linguagens:** TS, JS, JSX, TSX, CSS — com contagem por extensão

### Mapa de Páginas e Rotas

- **Path:** Caminho do arquivo
- **Rota:** Inferida ou explícita
- **Componentes usados:** Lista de filhos

### Inventário de Componentes

- **Nome:** Nome do componente
- **Path:** Localização no projeto
- **Tipo:** page | layout | component
- **Props:** Principais (quando identificável)

### Relatório de Estilos

- **Abordagem:** Tailwind | CSS-in-JS | CSS | Sass | etc.
- **Tokens:** Variáveis, tema
- **Inconsistências:** Detalhadas com evidência

### Sugestões de UI/UX

- **Tipo:** consistência | a11y | responsividade | componentização
- **Descrição:** O que melhorar
- **Evidência:** Trecho ou arquivo
- **Prioridade:** alta | média | baixa

---

## Convenções de Nomenclatura

- **Evidência:** sempre citar arquivo ou trecho
- **Inferido:** marcar quando não houver evidência direta
- **Não identificado:** quando não encontrar no código
- **Token-efficient:** preferir pré-análise antes de IA
