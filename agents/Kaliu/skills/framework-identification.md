# Skill: Framework Identification

Kaliu identifica frameworks de UI e build a partir do código e configuração.

**Fontes de evidência (prioridade):**

1. **package.json** — dependencies e devDependencies
   - react, vue, angular, svelte → framework UI
   - next, nuxt, remix, create-react-app → meta-framework/SSR
   - vite, webpack, parcel → bundler
   - tailwindcss, styled-components, emotion, sass → estilização

2. **Arquivos de config**
   - vite.config.ts, next.config.js, nuxt.config.ts
   - tailwind.config.js, postcss.config.js
   - angular.json, vue.config.js

3. **Padrões no código**
   - `import React` / `from 'react'` → React
   - `defineComponent`, `setup()` → Vue 3
   - `@Component`, `@NgModule` → Angular
   - `className=` vs `class=` → React vs Vue
   - `createRoot`, `ReactDOM` → React 18

**Como aplica:**

- Não inferir sem evidência. Listar: framework + evidência (arquivo:linha ou package).
- Diferenciar: framework base (React) vs meta-framework (Next) vs estilização (Tailwind).
- Marcar como "a confirmar" quando houver dúvida.
- Usar grep/ripgrep em `package.json` e imports antes de enviar à IA.
