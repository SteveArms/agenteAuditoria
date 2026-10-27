"""Un expediente solo se fundamenta con los fragmentos de su perfil (y de su organización, si se aplicó)."""

from __future__ import annotations

from dsar.rag.applicability import applicable_chunks, applies


def chunk(chunk_id: str, source: str, rank: int) -> dict:
    return {"chunk_id": chunk_id, "source": source, "rank": rank}


def test_profile_documents_apply_only_to_their_profile():
    assert applies("perfil-pe-ley29733.md", "PE-LEY29733", False)
    assert not applies("perfil-pe-ley29733.md", "LAB-30", False)
    assert applies("perfil-lab.md", "LAB-30", False) and applies("perfil-lab.md", "LAB-15-REVIEW", False)
    assert not applies("perfil-lab.md", "PE-LEY29733", False)


def test_generic_documents_always_apply_and_so_do_all_when_there_is_no_case():
    for source in ("demo-questions.md", "iso-control-map.md", "workflow-and-states.md", "case-schema.md"):
        assert applies(source, "LAB-30", False)
    assert applies("perfil-pe-ley29733.md", None, False)


def test_the_organization_procedure_applies_only_when_the_policy_was_applied():
    assert applies("organizacion-politica-interna.md", "PE-LEY29733", True)
    assert not applies("organizacion-politica-interna.md", "LAB-30", False)


def test_chunks_from_another_profile_are_dropped_and_ranks_renumbered():
    chunks = [chunk("a", "perfil-pe-ley29733.md", 1), chunk("b", "demo-questions.md", 2),
              chunk("c", "organizacion-politica-interna.md", 3), chunk("d", "perfil-lab.md", 4),
              chunk("e", "iso-control-map.md", 5)]
    kept = applicable_chunks(chunks, "LAB-30", False, limit=3)
    assert [(item["chunk_id"], item["rank"]) for item in kept] == [("b", 1), ("d", 2), ("e", 3)]
    assert chunks[0]["rank"] == 1, "no modifica la lista recibida"
