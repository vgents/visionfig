# Scripts de Pré-análise — Kaliu

Scripts para reduzir uso de tokens na análise de projetos, extraindo dados estruturados antes de enviar à IA.

## code_analyzer.py

Pré-análise de estrutura e tecnologias do projeto.

**Uso:**
```bash
python agents/scripts/code_analyzer.py /caminho/do/projeto
```

**Output (JSON):**
- `frameworks`: UI, meta-framework, estilização, bundler
- `file_types`: contagem por extensão (.tsx, .css, etc.)
- `page_dirs`, `component_dirs`: pastas identificadas
- `sample_pages`, `sample_components`: amostra de arquivos
- `config_files`: package.json, tsconfig, vite.config, etc.
- `has_typescript`: booleano

**Integração com Kaliu:**
1. Executar o script no projeto alvo
2. Passar o JSON ao agente como contexto inicial
3. Kaliu usa o resultado para focar análise e reduzir chamadas

**Exemplo:**
```bash
cd /projeto
python ../agents/scripts/code_analyzer.py . > /tmp/analysis.json
# Enviar analysis.json ao Kaliu junto com pergunta
```
