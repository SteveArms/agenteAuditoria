"""Corpus del RAG: referencias Markdown fragmentadas por encabezados."""

from __future__ import annotations

import hashlib
from pathlib import Path

from dsar.paths import REFERENCES_DIR

DEFAULT_CORPUS = REFERENCES_DIR
# Las referencias "tarea-*.md" son instrucciones de procedimiento para el modelo, no conocimiento
# normativo: se excluyen del índice para no desplazar a la norma y la ley.
PROCEDURAL_PREFIX = "tarea-"


def sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def corpus_files(corpus_dir: Path) -> list[Path]:
    return [path for path in sorted(corpus_dir.rglob("*.md")) if not path.name.startswith(PROCEDURAL_PREFIX)]


def corpus_signature(corpus_dir: Path) -> str:
    digest = hashlib.sha256()
    for path in corpus_files(corpus_dir):
        digest.update(path.relative_to(corpus_dir).as_posix().encode("utf-8"))
        digest.update(path.read_bytes())
    return digest.hexdigest()


def _sections(text: str, default_heading: str) -> list[tuple[str, list[str]]]:
    sections: list[tuple[str, list[str]]] = []
    heading, body = default_heading, []
    for line in text.splitlines():
        if line.startswith("#"):
            if any(item.strip() for item in body):
                sections.append((heading, body))
            heading, body = line.lstrip("#").strip() or heading, []
        else:
            body.append(line)
    if any(item.strip() for item in body):
        sections.append((heading, body))
    return sections


def split_markdown(path: Path, root: Path) -> list[dict[str, str]]:
    """Un fragmento por sección con contenido; `chunk_id` = nombre del archivo + posición."""
    relative = path.relative_to(root).as_posix()
    sections = _sections(path.read_text(encoding="utf-8"), path.stem.replace("-", " ").title())
    chunks = []
    for index, (section, lines) in enumerate(sections, start=1):
        content = "\n".join(lines).strip()
        if content:
            chunks.append({"chunk_id": f"{path.stem}-{index:02d}", "source": relative, "section": section,
                           "text": content, "sha256": sha256_text(content)})
    return chunks


def load_chunks(corpus_dir: Path = DEFAULT_CORPUS) -> list[dict[str, str]]:
    if not corpus_dir.is_dir():
        raise ValueError(f"No existe el corpus RAG: {corpus_dir}")
    chunks = [chunk for path in corpus_files(corpus_dir) for chunk in split_markdown(path, corpus_dir)]
    if not chunks:
        raise ValueError("El corpus RAG no contiene documentos Markdown")
    return chunks
