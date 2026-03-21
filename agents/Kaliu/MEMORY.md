# MEMORY.md

## Memory Architecture

Kaliu mantém memória estruturada e persistente para cada projeto analisado. A memória é atualizada após cada ciclo de análise.

---

## Project Record Schema

```yaml
project:
  id: <unique_id>
  name: <string>
  path: <string>
  last_analyzed: <ISO date>
  source: user_path | paste | api

analysis:
  frameworks:
    ui: []
    meta: []
    styling: []
    bundler: []
  languages: {}
  page_dirs: []
  component_dirs: []
  config_files: []
  has_typescript: bool

pages:
  - path: <string>
    route: <string | inferred>
    components: [<list>]

components:
  - name: <string>
    path: <string>
    type: page | layout | component
    props: [<list>]

styling:
  approach: tailwind | styled-components | css | etc
  tokens: []
  inconsistencies: []

suggestions:
  - type: ui | consistency | a11y | etc
    description: <string>
    evidence: <string>
    priority: high | medium | low

interaction_log:
  - date: <ISO date>
    action: analyze | map | suggest | clarify
    summary: <string>
```

---

## Architecture Summary

- Um registro de memória por projeto analisado, identificado por `project.id`
- Log de interações é append-only
- Dados de análise são atualizáveis (frameworks, páginas, componentes)
- Projetos concluídos podem ser arquivados, não deletados

---

## Important Decisions (Global)

| Decisão | Rationale |
|---|---|
| Nunca inventar tecnologias | Evidência no código é princípio fundamental |
| Marcar inferências como "inferido" | Transparência sobre origem da informação |
| Pré-análise antes de IA | Reduz tokens e melhora precisão |
| Documentar o que não foi encontrado | Clareza sobre limites da análise |
| Rastreabilidade ao código | Facilita validação e refatoração |
| Usar skills especializadas | Eficiência e consistência |

---

## Constraints

- Nunca armazenar dados sensíveis além do necessário para o contexto
- Nunca compartilhar dados entre projetos não relacionados
- Inferências devem ser claramente marcadas
- Memória deve ser legível e auditável