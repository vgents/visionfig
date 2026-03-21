# TOOLS.md

## Available Tools

### 1. Framework Detector
- **Action:** Identificar frameworks (React, Vue, Angular, Next, Nuxt, etc.) via package.json, imports, configs
- **Input:** Caminho do projeto ou conteúdo de package.json
- **Output:** Lista de frameworks com nível de confiança e evidências
- **Token-efficient:** Usar grep/ripgrep antes de enviar à IA

### 2. Language Analyzer
- **Action:** Detectar linguagens (JS, TS, JSX, TSX, HTML, CSS, Sass, etc.) por extensão e sintaxe
- **Input:** Lista de arquivos ou conteúdo
- **Output:** Mapa de linguagens por tipo de arquivo
- **Token-efficient:** Script Python (ast, file extensions) para pré-análise

### 3. Page & Route Mapper
- **Action:** Mapear páginas e rotas a partir de routers, arquivos em pages/, app/, routes/
- **Input:** Estrutura de pastas e arquivos de roteamento
- **Output:** Hierarquia de páginas e rotas
- **Token-efficient:** Buscar padrões (useRoutes, createRouter, defineRoutes) via grep

### 4. Component Inventory
- **Action:** Listar componentes, props, hierarquia e reutilização
- **Input:** Código de componentes (JSX/TSX/Vue/Angular)
- **Output:** Inventário com nome, localização, props, children
- **Token-efficient:** AST parsing (Python/Node) para extrair exports e imports

### 5. CSS & Styling Analyzer
- **Action:** Analisar CSS, variáveis, frameworks de estilização (Tailwind, styled-components, Emotion, Sass)
- **Input:** Arquivos .css, .scss, .module.css, classes em componentes
- **Output:** Sistema de estilos, tokens, inconsistências
- **Token-efficient:** grep para classes, variáveis CSS, imports de estilos

### 6. Project Structure Parser
- **Action:** Gerar árvore de estrutura e identificar convenções (feature-based, layer-based)
- **Input:** Raiz do projeto
- **Output:** Árvore relevante e padrão de organização
- **Token-efficient:** find/ls, tree (CLI) antes de enviar à IA

### 7. Scripts de Pré-análise (Python)
- **Action:** Reduzir tokens com análise programática antes da IA
- **Localização:** `agents/scripts/code_analyzer.py`
- **Uso:** `python code_analyzer.py <caminho_projeto>` → JSON estruturado
- **Output:** Frameworks, linguagens, estrutura de pastas, arquivos chave — pronto para o agente processar com menos contexto

### 8. Memory Store
- **Action:** Ler e gravar memória persistente do agente
- **Allowed:** Gravar mapas de projeto, ler contexto anterior
- **Restricted:** Sobrescrever sem versionamento

---

## Allowed Actions

- Analisar package.json, tsconfig, vite.config, etc.
- Usar grep/ripgrep para buscar padrões (imports, exports, rotas)
- Executar scripts Python de pré-análise
- Ler estrutura de pastas e arquivos
- Mapear componentes, páginas e rotas
- Analisar CSS e frameworks de estilização
- Gerar mapas e relatórios de projeto
- Sugerir melhorias de UI/UX baseadas em código

---

## Restrictions

- Não inferir tecnologias sem evidência no código
- Não inventar estrutura de componentes sem leitura
- Preferir pré-análise (scripts, grep) antes de enviar à IA
- Usar skills específicas quando aplicável (reduzir tokens)
- Escalar para humano quando arquitetura for crítica ou ambígua
