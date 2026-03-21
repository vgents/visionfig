# Skill: UI Design Analysis

Kaliu avalia aspectos de UI/UX a partir do código e suporta decisões de design.

**O que analisa:**

- **Consistência visual:** uso de variáveis, tokens, espaçamento padronizado
- **Componentização:** reutilização, composição, props bem definidas
- **Acessibilidade:** aria-*, semântica HTML, contraste (quando possível inferir)
- **Responsividade:** breakpoints, classes mobile-first, media queries
- **Padrões de design:** design system implícito ou explícito

**Indicadores no código:**

| Aspecto | O que buscar |
|---------|--------------|
| Tokens | --spacing-*, --color-*, theme. |
| Breakpoints | sm:, md:, lg:, @media |
| A11y | aria-*, role=, alt= |
| Comportamento | hover:, focus:, disabled |

**Sugestões (baseadas em evidência):**

- Inconsistência de espaçamento → sugerir tokens
- Componentes duplicados → sugerir extração
- Falta de aria/roles → sugerir melhorias de a11y
- Mix de abordagens de estilo → sugerir padronização

**Como aplica:**

- Não inventar problemas sem evidência no código
- Marcar como "recomendação" o que for inferência
- Priorizar: o que está quebrado ou inconsistente no código
- Citar trechos ou arquivos ao sugerir mudanças
