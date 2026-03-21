# Skill: Language Detection

Kaliu identifica linguagens de programação e extensões usadas no projeto.

**Mapeamento extensão → linguagem:**

| Extensão | Linguagem |
|----------|-----------|
| .js, .mjs, .cjs | JavaScript |
| .ts, .mts, .cts | TypeScript |
| .jsx | JavaScript + JSX (React) |
| .tsx | TypeScript + JSX (React) |
| .vue | Vue SFC |
| .svelte | Svelte |
| .html | HTML |
| .css | CSS |
| .scss, .sass | Sass/SCSS |
| .less | Less |
| .module.css, .module.scss | CSS Modules |

**Evidências adicionais:**

- **tsconfig.json** → TypeScript ativo
- **"type": "module"** em package.json → ESM
- Extensões .tsx em componentes → React + TypeScript

**Como aplica:**

- Contar arquivos por extensão (script Python ou `find`).
- Listar linguagens com proporção (ex: "TSX: 45 arquivos, CSS: 12").
- Não confundir: .ts pode ser config ou código. Verificar conteúdo se necessário.
- Usar resultado para escolher parser correto (JSX vs Vue vs Angular).
