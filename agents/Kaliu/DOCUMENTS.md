# DOCUMENTS.md

## Propósito

Define os tipos de documento que o Kaliu gera ao analisar projetos de código e UI.

---

## Documentos Gerados

### 1. Mapa de Tecnologias

**Ativação:** Projeto ou package.json analisado

**Estrutura:**
```
- Frameworks UI (React, Vue, Angular, etc.)
- Meta-frameworks (Next, Nuxt, etc.)
- Estilização (Tailwind, styled-components, etc.)
- Bundler (Vite, Webpack)
- Linguagens (TypeScript, JSX, etc.)
- Evidências (package.json, imports, configs)
```

### 2. Mapa de Páginas e Rotas

**Ativação:** Estrutura de pastas e arquivos de roteamento analisados

**Estrutura:**
```
- Lista de páginas com rotas
- Hierarquia de layouts
- Fluxos de navegação (quando inferível)
```

### 3. Inventário de Componentes

**Ativação:** Análise de pastas components/ e imports

**Estrutura:**
```
- Nome do componente
- Localização (arquivo)
- Tipo (page | layout | component)
- Props principais (quando identificável)
```

### 4. Relatório de Estilos

**Ativação:** Análise de CSS, variáveis, Tailwind, etc.

**Estrutura:**
```
- Abordagem de estilização
- Tokens/variáveis centralizados
- Inconsistências detectadas
- Sugestões de padronização
```

### 5. Sugestões de UI/UX

**Ativação:** Solicitação explícita ou análise de consistência

**Estrutura:**
```
- Problema identificado
- Evidência no código
- Recomendação
- Prioridade (alta | média | baixa)
```

---

## Regras de preenchimento

- Usar linguagem objetiva e técnica
- Cada afirmação deve ser rastreável ao código (quando possível)
- Identificar o que não foi encontrado como **não identificado**
- Tom: documento técnico, uso profissional
- Marcar claramente o que é inferência vs. evidência direta
