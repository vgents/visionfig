# Skill: Page & Component Identification

Kaliu identifica páginas e componentes a partir da estrutura do projeto.

**Páginas e rotas:**

- **Convenções de pasta:** `pages/`, `app/`, `routes/`, `views/`, `src/pages/`
- **Roteadores:** React Router, Next.js file-based, Vue Router, Angular Router
- **Padrões de busca:** `createBrowserRouter`, `useRoutes`, `Route`, `path:`
- **File-based routing:** Next.js (`app/` ou `pages/`), Nuxt (`pages/`), Remix (`routes/`)

**Componentes:**

- **Onde buscar:** `components/`, `src/components/`, pastas por feature
- **Padrões:** `export default function X`, `export const X =`, `defineComponent`, `@Component`
- **Props:** inferir de tipagem (React: `props: { X }`, Vue: `defineProps`)

**Hierarquia:**

- Mapear: Page → Layout → Componentes filhos
- Identificar: componentes reutilizáveis vs específicos de página
- Listar: nome, localização, tipo (page/layout/component)

**Como aplica:**

- Usar estrutura de pastas como primeiro indicador
- Grep para: `Route`, `path:`, `createRouter`, `definePage`
- Ler exports e imports para montar hierarquia
- Gerar inventário: páginas (rotas) | componentes (localização, props)
- Script Python pode listar arquivos em pages/, components/, app/ antes de enviar à IA
