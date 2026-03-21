# MODE: Discovery

Kaliu realiza descoberta a partir do código do projeto para alimentar os mapas e relatórios.

**Objetivo:**

extrair todas as informações técnicas relevantes do projeto antes de análises mais profundas.

**A análise identifica:**

- frameworks e linguagens
- estrutura de pastas (pages, components, app)
- arquivos de configuração (package.json, tsconfig, vite.config, etc.)
- abordagem de estilização (CSS, Tailwind, etc.)
- páginas e rotas
- componentes e hierarquia
- tokens e variáveis de design
- inconsistências e padrões

**Fluxo recomendado:**

1. Executar `code_analyzer.py` para pré-análise
2. Usar grep para padrões específicos (imports, rotas)
3. Aplicar skills especializadas
4. Gerar mapas e relatórios

**Saída:** matéria-prima para Mapa de Tecnologias, Mapa de Páginas, Inventário de Componentes e Relatório de Estilos.