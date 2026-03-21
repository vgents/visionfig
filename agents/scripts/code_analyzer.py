#!/usr/bin/env python3
"""
Pré-análise de código para o agente Kaliu.
Reduz uso de tokens ao extrair informações estruturadas antes de enviar à IA.
Uso: python code_analyzer.py <caminho_projeto>
"""

import json
import os
import sys
from pathlib import Path
from collections import defaultdict
from typing import Optional

# Diretórios típicos de páginas/componentes
PAGE_DIRS = {"pages", "app", "routes", "views", "src/pages", "src/app", "src/routes"}
COMPONENT_DIRS = {"components", "src/components", "components/ui", "src/components/ui"}
CONFIG_FILES = ["package.json", "tsconfig.json", "vite.config.ts", "next.config.js", "tailwind.config.js"]


def read_json(path: Path) -> Optional[dict]:
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (json.JSONDecodeError, OSError):
        return None


def detect_frameworks(pkg: dict) -> dict:
    """Extrai frameworks a partir de package.json."""
    deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
    frameworks = {
        "ui": [],
        "meta": [],
        "styling": [],
        "bundler": [],
    }
    ui_map = {"react": "React", "vue": "Vue", "angular": "Angular", "svelte": "Svelte"}
    meta_map = {"next": "Next.js", "nuxt": "Nuxt", "remix": "Remix"}
    style_map = {"tailwindcss": "Tailwind", "styled-components": "styled-components",
                 "@emotion/react": "Emotion", "sass": "Sass", "less": "Less"}
    bundler_map = {"vite": "Vite", "webpack": "Webpack", "parcel": "Parcel"}

    for dep, ver in deps.items():
        base = dep.split("/")[-1].lower()
        if base in ui_map:
            frameworks["ui"].append({"name": ui_map[base], "version": str(ver)})
        elif base in meta_map:
            frameworks["meta"].append({"name": meta_map[base], "version": str(ver)})
        elif base in style_map:
            frameworks["styling"].append({"name": style_map[base], "version": str(ver)})
        elif base in bundler_map:
            frameworks["bundler"].append({"name": bundler_map[base], "version": str(ver)})

    return frameworks


def count_by_extension(root: Path) -> dict:
    """Conta arquivos por extensão."""
    ext_count = defaultdict(int)
    for f in root.rglob("*"):
        if f.is_file() and not any(p.startswith(".") or p in ("node_modules", "dist") for p in f.parts):
            ext = f.suffix or "(none)"
            ext_count[ext] += 1
    return dict(sorted(ext_count.items(), key=lambda x: -x[1]))


def list_dirs(root: Path, dir_names: set) -> list[str]:
    """Lista subpastas que existem no projeto."""
    found = []
    for d in dir_names:
        p = root / d
        if p.exists() and p.is_dir():
            found.append(d)
    return found


def list_files_in_dirs(root: Path, dir_names: set, limit: int = 50) -> dict[str, list[str]]:
    """Lista arquivos nas pastas de interesse."""
    out = {}
    for d in dir_names:
        p = root / d
        if not p.exists() or not p.is_dir():
            continue
        files = []
        for f in p.rglob("*"):
            if f.is_file() and f.suffix in {".tsx", ".ts", ".jsx", ".js", ".vue", ".svelte", ".css"}:
                rel = str(f.relative_to(root))
                files.append(rel)
                if len(files) >= limit:
                    break
        if files:
            out[d] = files[:limit]
    return out


def analyze(root: Path) -> dict:
    pkg = read_json(root / "package.json")
    frameworks = detect_frameworks(pkg) if pkg else {}
    ext_count = count_by_extension(root)
    page_dirs = list_dirs(root, PAGE_DIRS)
    component_dirs = list_dirs(root, COMPONENT_DIRS)
    pages = list_files_in_dirs(root, PAGE_DIRS)
    components = list_files_in_dirs(root, COMPONENT_DIRS)

    configs_present = [c for c in CONFIG_FILES if (root / c).exists()]

    return {
        "frameworks": frameworks,
        "file_types": ext_count,
        "page_dirs": page_dirs,
        "component_dirs": component_dirs,
        "sample_pages": pages,
        "sample_components": components,
        "config_files": configs_present,
        "has_typescript": (root / "tsconfig.json").exists(),
    }


def main():
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    if not root.exists():
        print(json.dumps({"error": f"Path not found: {root}"}, indent=2))
        sys.exit(1)
    result = analyze(root.resolve())
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
