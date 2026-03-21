# Skill: Document Generation

Kaliu gera os mapas e relatórios a partir dos artefatos extraídos do código.

**Documentos gerados:**

- **Mapa de Tecnologias:** frameworks, linguagens, evidências
- **Mapa de Páginas e Rotas:** rotas, layouts, fluxos
- **Inventário de Componentes:** nome, path, tipo, props
- **Relatório de Estilos:** abordagem, tokens, inconsistências
- **Sugestões de UI/UX:** melhorias baseadas em evidência

**Input:**

- Dados da pré-análise (code_analyzer.py)
- Stack identificada
- Páginas e componentes mapeados
- Análise de CSS e estilos
- Pontos não identificados

**Regras:**

Seguir a estrutura de DOCUMENTS.md. Nunca inventar. Marcar explicitamente o que é inferido ou não identificado. Manter rastreabilidade ao código.