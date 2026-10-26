"""RAG: corpus, almacén versionado, formato de salida y funcionamiento sin el extra `dense`."""

from __future__ import annotations

import ast
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

import dsar.rag
from dsar.core.validator import validate
from dsar.paths import REFERENCES_DIR
from dsar.rag import dense
from dsar.rag.corpus import corpus_files, corpus_signature, load_chunks
from dsar.rag.dense import DenseUnavailable
from dsar.rag.lexical import LEXICAL_DEFAULT, lexical_search, stem_es
from dsar.rag.retrieve import dense_relevance, hybrid_search, retrieve
from dsar.rag.store import CHUNK_KEYS, DEFAULT_STORE, file_sha256, load_index, store_paths
from support import FIXTURES, GENERATED_AT, HASHES, read_json

BM25 = LEXICAL_DEFAULT
RESULT_KEYS = {"enabled", "method", "retrieval_method", "requested_method", "fallback_reason", "embedding_model",
               "model_revision", "vectors_sha256", "query", "corpus", "vector_store", "vector_store_sha256",
               "vector_dimensions", "documents_indexed", "chunks_indexed", "retrieved_chunks"}


@pytest.fixture
def no_dense(monkeypatch):
    def unavailable(*args, **kwargs):
        raise DenseUnavailable("sin modelo (prueba)")
    for name in ("embedder", "encode", "encode_one", "encode_query"):
        monkeypatch.setattr(dense, name, unavailable)


def test_corpus_excludes_task_references():
    names = [path.name for path in corpus_files(REFERENCES_DIR)]
    assert names and not any(name.startswith("tarea-") for name in names)
    assert {"iso-control-map.md", "perfil-pe-ley29733.md", "workflow-and-states.md"} <= set(names)


def test_versioned_store_matches_the_corpus():
    stored = read_json(store_paths(DEFAULT_STORE)[0])
    assert stored["format_version"] == 2
    assert stored["corpus"] == "knowledge/references"
    assert stored["corpus_sha256"] == corpus_signature(REFERENCES_DIR)
    assert [{key: chunk[key] for key in CHUNK_KEYS} for chunk in load_chunks()] == stored["chunks"]


def test_versioned_vectors_match_their_metadata():
    meta = read_json(store_paths(DEFAULT_STORE)[0])["dense"]
    assert meta["model"] == dense.DENSE_MODEL and meta["revision"] == dense.DENSE_REVISION
    assert meta["count"] == len(load_chunks())
    assert file_sha256(store_paths(DEFAULT_STORE)[1]) == meta["vectors_sha256"]


def test_eval_sets_point_to_existing_chunks():
    ids = {chunk["chunk_id"] for chunk in load_chunks()}
    for name in ("rag-eval.json", "rag-eval-holdout.json", "rag-eval-holdout2.json"):
        for query in read_json(FIXTURES / name)["queries"]:
            assert set(query["relevant"]) & ids, (name, query["id"])


def test_stale_store_is_rebuilt_in_place(tmp_path, no_dense):
    corpus = tmp_path / "refs"
    shutil.copytree(REFERENCES_DIR, corpus)
    first = load_index(corpus, tmp_path / "store")
    assert first["dense"] is None
    (corpus / "nuevo.md").write_text("# Nuevo\n\n## Seccion\n\nTexto de prueba.\n", encoding="utf-8")
    second = load_index(corpus, tmp_path / "store")
    assert second["corpus_sha256"] != first["corpus_sha256"]
    assert "nuevo-01" in {chunk["chunk_id"] for chunk in second["chunks"]}


def test_retrieve_keeps_the_v4_output_format(no_dense):
    result = retrieve("plazo de acceso en Peru", top_k=3, method=BM25)
    assert set(result) == RESULT_KEYS
    assert result["retrieval_method"] == BM25 and result["fallback_reason"] is None
    assert result["vector_store"] == "rag_store/chunks.json"
    assert len(result["vector_store_sha256"]) == 64
    for rank, hit in enumerate(result["retrieved_chunks"], 1):
        assert hit["rank"] == rank and len(hit["sha256"]) == 64 and len(hit["excerpt"]) <= 1500


def test_auto_without_model_falls_back_to_bm25_with_reason(no_dense):
    result = retrieve("identidad pendiente", top_k=3)
    assert result["requested_method"] == "auto"
    assert result["retrieval_method"] == BM25
    assert result["fallback_reason"]  # sin numpy: «faltan dependencias»; con numpy y sin modelo: el simulado
    assert result["retrieved_chunks"]


def test_explicit_hybrid_without_model_raises(no_dense):
    with pytest.raises(DenseUnavailable):
        retrieve("identidad pendiente", method="hybrid")


def test_ties_are_broken_by_chunk_id_and_results_are_stable(no_dense):
    index = load_index()
    first = lexical_search("datos", index, 10, BM25)
    assert first == lexical_search("datos", index, 10, BM25)
    for left, right in zip(first, first[1:]):
        assert (-left["score"], left["chunk_id"]) <= (-right["score"], right["chunk_id"])


def test_top_k_and_method_are_validated(no_dense):
    with pytest.raises(ValueError):
        lexical_search("plazo", load_index(), 0)
    with pytest.raises(ValueError):
        retrieve("plazo", method="magia")


def test_stemmer_and_synonyms():
    assert stem_es("eliminacion") == stem_es("eliminar")
    hits = lexical_search("quiero que borren mi informacion", load_index(), 3)
    assert any("Cancelaci" in hit["section"] or "supres" in hit["excerpt"].lower() for hit in hits)


def test_rag_block_passes_the_validator(request_fixture, no_dense, profiles, records):
    from dsar.core.engine import build_case
    context = retrieve("access derechos titular identidad verificada", top_k=3)
    package = build_case(request_fixture("access"), records, profiles, generated_at=GENERATED_AT,
                         source_hashes=HASHES, rag_context=context)
    assert package["rag"]["enabled"] is True
    assert validate(package) == []


def test_rag_package_has_no_top_level_heavy_imports():
    for path in Path(dsar.rag.__file__).parent.glob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        top = [node for node in tree.body if isinstance(node, (ast.Import, ast.ImportFrom))]
        names = {alias.name.split(".")[0] for node in top for alias in node.names} | {
            (node.module or "").split(".")[0] for node in top if isinstance(node, ast.ImportFrom)}
        assert not names & {"numpy", "sentence_transformers", "torch", "transformers"}, path.name


def test_rag_works_without_the_dense_extra(tmp_path):
    """Proceso aparte en el que numpy y sentence-transformers no se pueden importar."""
    script = (
        "import sys, json\n"
        "for name in ('numpy', 'sentence_transformers', 'torch'): sys.modules[name] = None\n"
        "from dsar.rag.retrieve import retrieve\n"
        "from dsar.rag.dense import DenseUnavailable\n"
        "r = retrieve('identidad pendiente', top_k=3)\n"
        "try:\n"
        "    retrieve('identidad pendiente', method='hybrid'); hybrid = 'sin error'\n"
        "except DenseUnavailable as exc:\n"
        "    hybrid = 'DenseUnavailable'\n"
        "print(json.dumps({'method': r['retrieval_method'], 'reason': r['fallback_reason'],"
        " 'hits': len(r['retrieved_chunks']), 'hybrid': hybrid}))\n"
    )
    # Ruta absoluta de `dsar`: sirve con el paquete instalado o con PYTHONPATH relativo (cwd distinto).
    src = str(Path(dsar.__file__).resolve().parents[1])
    env = os.environ | {"PYTHONPATH": os.pathsep.join(filter(None, [src, os.environ.get("PYTHONPATH")]))}
    completed = subprocess.run([sys.executable, "-c", script], capture_output=True, text=True, check=True,
                               cwd=tmp_path, encoding="utf-8", env=env)
    result = json.loads(completed.stdout.strip().splitlines()[-1])
    assert result["method"] == BM25 and result["hits"] == 3
    assert "numpy" in result["reason"]
    assert result["hybrid"] == "DenseUnavailable"


@pytest.mark.usefixtures("dense_ready")
class TestDense:
    def test_auto_uses_hybrid_with_pinned_model(self):
        result = retrieve("cuanto tiempo tienen para contestarme", top_k=3)
        assert result["retrieval_method"] == "hybrid" and result["fallback_reason"] is None
        assert result["model_revision"] == dense.DENSE_REVISION
        assert result["vector_dimensions"] == 1024

    def test_hybrid_is_deterministic(self):
        index = load_index()
        assert hybrid_search("portabilidad formato", index, 5) == hybrid_search("portabilidad formato", index, 5)

    def test_relevance_separates_domain_from_unrelated(self):
        assert dense_relevance("plazo para responder una solicitud de acceso") >= dense.DENSE_MIN_SIMILARITY
        assert dense_relevance("receta de pizza napolitana") < dense.DENSE_MIN_SIMILARITY
