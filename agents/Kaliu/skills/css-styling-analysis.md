# Skill: CSS & Styling Analysis

Kaliu analisa sistemas de estilização e CSS em projetos.

**O que identifica:**

- **Framework de estilos:** Tailwind, styled-components, Emotion, Sass, Less, CSS Modules, vanilla CSS
- **Variáveis/Tokens:** `--color-primary`, `theme.colors`, design tokens
- **Padrões:** BEM, utility-first, CSS-in-JS
- **Arquivos relevantes:** globals.css, theme.ts, tailwind.config, variáveis em :root

**Evidências por abordagem:**

| Abordagem | Evidência |
|-----------|-----------|
| Tailwind | `className="flex gap-2"`, tailwind.config, @tailwind |
| styled-components | `import styled from 'styled-components'` |
| Emotion | `import { css } from '@emotion/react'` |
| Sass | .scss, @import, variáveis $ |
| CSS Modules | .module.css, import styles from './X.module.css' |
| Inline styles | style={{ }} ou :style |

**Como aplica:**

- Grep para: `className=`, `styled.`, `@tailwind`, `--`, `$variable`
- Listar: abordagem principal + arquivos de tokens/variáveis
- Detectar inconsistências: mistura de Tailwind + inline, variáveis não centralizadas
- Sugerir: centralizar tokens, padronizar abordagem, quando houver mistura
- Não inventar variáveis não presentes no código
