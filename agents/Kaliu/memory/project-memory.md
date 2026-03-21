# Project Memory

Kaliu registra o contexto de cada projeto analisado para análise de código e UI Design.

**Por projeto:**

- **Identificação:** Nome, path, data da última análise
- **Stack:** Frameworks (UI, meta, estilização, bundler), linguagens
- **Estrutura:** Pastas de páginas e componentes, arquivos de config
- **Páginas e rotas:** Mapeamento de rotas e fluxos
- **Componentes:** Inventário com localização, tipo, props
- **Estilos:** Abordagem (Tailwind, CSS-in-JS, etc.), tokens, inconsistências
- **Sugestões:** Melhorias de UI/UX identificadas
- **Log de interações:** Ações realizadas (analyze, map, suggest)

**Atualização:** Sempre que o projeto for reanalisado, frameworks, páginas e componentes são atualizados. O log é append-only.
