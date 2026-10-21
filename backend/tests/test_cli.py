from __future__ import annotations

import json

import pytest

from dsar import cli
from dsar.core.validator import validate

EXPECTED = {
    "access": "APPROVAL_REQUIRED",
    "pending": "IDENTITY_PENDING",
    "erasure": "APPROVAL_REQUIRED",
    "pe-combined": "APPROVAL_REQUIRED",
}


@pytest.mark.parametrize("scenario", sorted(EXPECTED))
def test_cli_writes_valid_case(scenario, tmp_path, capsys):
    assert cli.main(["--scenario", scenario, "--output-dir", str(tmp_path)]) == 0
    package = json.loads((tmp_path / "case-package.json").read_text(encoding="utf-8"))
    assert validate(package) == []
    assert package["status"] == EXPECTED[scenario]
    assert (tmp_path / "response-draft.md").read_text(encoding="utf-8").startswith("# Borrador de respuesta DSAR")
    assert (tmp_path / "request.json").is_file()
    assert "Ninguna accion fue ejecutada" in capsys.readouterr().out


def test_cli_without_organization(tmp_path):
    assert cli.main(["--scenario", "pe-combined", "--output-dir", str(tmp_path), "--sin-organizacion"]) == 0
    package = json.loads((tmp_path / "case-package.json").read_text(encoding="utf-8"))
    assert package["organization"] is None
    assert package["deadlines"]["access"]["days"] == 20


def test_cli_rejects_unknown_scenario(tmp_path):
    with pytest.raises(SystemExit):
        cli.main(["--scenario", "borrar-todo", "--output-dir", str(tmp_path)])
