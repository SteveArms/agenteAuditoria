"""Fragmentación del corpus: solape entre ventanas de una sección larga, sin partir tablas ni código."""

from __future__ import annotations

from dsar.rag import corpus
from dsar.rag.corpus import MAX_CHARS, OVERLAP_CHARS, corpus_signature, split_markdown

PARAGRAPHS = [(f"Párrafo {index}: " + "texto de relleno sobre derechos del titular. " * 4).strip() for index in range(12)]


def write(tmp_path, body: str):
    path = tmp_path / "doc.md"
    path.write_text(body, encoding="utf-8")
    return path


def test_short_sections_keep_one_chunk_with_the_same_id(tmp_path):
    path = write(tmp_path, "# Corto\n\nUn párrafo breve.\n")
    chunks = split_markdown(path, tmp_path)
    assert [chunk["chunk_id"] for chunk in chunks] == ["doc-01"]


def test_long_section_is_split_into_overlapping_windows(tmp_path):
    path = write(tmp_path, "# Largo\n\n" + "\n\n".join(PARAGRAPHS) + "\n")
    chunks = split_markdown(path, tmp_path)
    assert len(chunks) > 1
    assert [chunk["chunk_id"] for chunk in chunks][:2] == ["doc-01", "doc-01b"]
    for first, second in zip(chunks, chunks[1:]):
        assert len(first["text"]) <= MAX_CHARS
        # El final de una ventana abre la siguiente: ninguna idea queda cortada entre las dos.
        assert first["text"].split("\n\n")[-1] == second["text"].split("\n\n")[0]
        assert len(second["text"].split("\n\n")[0]) <= OVERLAP_CHARS
    covered = "\n\n".join(chunk["text"] for chunk in chunks)
    assert all(paragraph in covered for paragraph in PARAGRAPHS)


def test_tables_and_code_blocks_are_never_split(tmp_path):
    table = "| Estado | Significado |\n|---|---|\n" + "\n".join(f"| `S{i}` | {'x' * 60} |" for i in range(20))
    code = "```json\n{\n" + ",\n".join(f'  "k{i}": "{"v" * 50}"' for i in range(20)) + "\n}\n```"
    path = write(tmp_path, f"# Mixto\n\nIntroducción.\n\n{table}\n\n{code}\n\nCierre.\n")
    texts = [chunk["text"] for chunk in split_markdown(path, tmp_path)]
    assert any(table in text for text in texts)
    assert any(code in text for text in texts)


def test_chunking_parameters_invalidate_the_stored_index(tmp_path, monkeypatch):
    write(tmp_path, "# Corto\n\nUn párrafo breve.\n")
    before = corpus_signature(tmp_path)
    monkeypatch.setattr(corpus, "OVERLAP_CHARS", OVERLAP_CHARS + 1)
    assert corpus_signature(tmp_path) != before
