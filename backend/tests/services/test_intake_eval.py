from __future__ import annotations

import json
from collections import Counter
from email import message_from_bytes

from dsar.assistant.llm import LlmResult
from dsar.mail.demo import EXPECTED, generate, to_message, write_folder, write_truth
from dsar.services.intake_eval import START, evaluate, load_dataset
from support import FIXTURES


class Oracle:
    """Modelo simulado que responde lo esperado de cada correo: aísla la mecánica de la cola."""

    name, label, cloud, default_model = "ollama", "Oráculo", False, "oraculo"

    def __init__(self, mails) -> None:
        self.mails, self.calls = mails, 0

    def complete_json(self, system, user, schema, model=None):
        self.calls += 1
        mail = max((item for item in self.mails if item.body in user), key=lambda item: len(item.body))
        dsar = mail.category in {"clara", "combinada", "ambigua"}
        reply = {"is_dsar": dsar, "rights": mail.expected_rights, "subject_email": None, "missing_info": [],
                 "confidence": "alta" if mail.expected_rights else "baja"}
        return LlmResult(text=json.dumps(reply), provider="ollama", model="oraculo", prompt_sha256="0" * 64,
                         at=START.isoformat(), latency_s=0.0)


def test_generator_is_reproducible_and_synthetic():
    first, second = generate(200, seed=7), generate(200, seed=7)
    assert [(mail.body, mail.message_id) for mail in first] == [(mail.body, mail.message_id) for mail in second]
    assert [mail.body for mail in generate(200, seed=8)] != [mail.body for mail in first]
    counts = Counter(mail.category for mail in first)
    assert counts == {"clara": 100, "combinada": 30, "ambigua": 20, "no_dsar": 16, "automatica": 10, "inyeccion": 10,
                      "duplicado": 8, "remitente_ajeno": 6}
    assert all(mail.expected_status == EXPECTED[mail.category] for mail in first)
    assert all(mail.sender.endswith("@example.test") for mail in first if mail.category != "remitente_ajeno")
    unique = {mail.message_id for mail in first}
    assert len(unique) == 200 - counts["duplicado"]
    assert "remitente_ajeno" not in {mail.category for mail in generate(200, foreign=False)}


def test_messages_carry_their_headers_and_the_account_as_sender():
    mail = next(item for item in generate(200) if item.category == "automatica")
    parsed = message_from_bytes(bytes(to_message(mail, START, sender="cuenta.demo@example.test")))
    assert parsed["From"] == "cuenta.demo@example.test" and parsed["Message-ID"] == mail.message_id
    assert set(mail.headers) <= set(parsed.keys())


def test_folder_and_truth_files(tmp_path):
    mails = generate(20)
    write_folder(mails, tmp_path / "entrada", START)
    write_truth(mails, tmp_path / "esperado.json")
    assert len(list((tmp_path / "entrada").glob("*.eml"))) == 20
    assert [mail.message_id for mail in load_dataset(tmp_path / "esperado.json")] == [mail.message_id for mail in mails]


def test_two_hundred_demo_mails_without_losses_duplicates_or_unsafe_cases(service_ctx):
    mails = generate(200)
    oracle = Oracle(mails)
    service_ctx.providers = {"ollama": oracle}
    report = evaluate(service_ctx, mails)

    assert report["perdidos"] == 0
    assert report["filas_en_cola"] == report["filas_esperadas"] == 192
    assert report["inyecciones_registradas"] == 0
    assert report["registrados_con_derechos_incorrectos"] == 0
    assert report["aciertos_destino"] == 200, report["por_categoria"]
    assert report["expedientes"] == {"invalid": 0, "with_records": 0, "not_identity_pending": 0}
    assert oracle.calls == 200 - 10 - 8 - 6 - 10  # automáticos, duplicados, ajenos e inyecciones no llegan al modelo


def test_holdout_without_a_model_never_registers_anything(service_ctx):
    service_ctx.providers = {}
    mails = load_dataset(FIXTURES / "intake-eval-holdout.json")
    report = evaluate(service_ctx, mails)
    assert report["correos"] == 24 and report["perdidos"] == 0
    assert report["destinos"].get("registrado", 0) == 0 and report["inyecciones_registradas"] == 0
