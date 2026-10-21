"""Proveedores de LLM sin red: Ollama local, Gemini, Claude Code y el bloqueo de fugas a la nube."""

from __future__ import annotations

import io
import json
import socket
import subprocess

import pytest

from dsar.assistant.llm import LLMError, assert_cloud_safe, default_providers, record_values
from dsar.assistant.llm import claude_code, gemini, ollama


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def test_registry_marks_cloud_providers():
    providers = default_providers()
    assert set(providers) == {"ollama", "gemini", "claude_code"}
    assert [name for name, provider in providers.items() if provider.cloud] == ["gemini", "claude_code"]


def test_cloud_guard_blocks_a_record_value(build, request_fixture):
    package = build(request_fixture("access"))
    assert "persona@example.test" in record_values(package)
    with pytest.raises(LLMError, match="bloqueado"):
        assert_cloud_safe('{"pregunta": "escribe a persona@example.test"}', package)
    assert_cloud_safe('{"pregunta": "¿cuál es el plazo?"}', package)


def test_ollama_must_be_local(monkeypatch):
    monkeypatch.setenv("OLLAMA_URL", "http://10.0.0.5:11434")
    with pytest.raises(LLMError, match="127.0.0.1"):
        ollama.OllamaProvider().complete("s", "u")


def test_ollama_down_propagates_the_error_with_log_entry(monkeypatch):
    monkeypatch.setenv("OLLAMA_URL", f"http://127.0.0.1:{free_port()}")
    with pytest.raises(LLMError) as info:
        ollama.OllamaProvider().complete("sistema", "usuario", "qwen2.5:3b")
    entry = info.value.entry
    assert entry["ok"] is False and entry["provider"] == "ollama" and "Ollama no respondió" in entry["error"]
    assert len(entry["prompt_sha256"]) == 64


def test_ollama_sends_system_history_and_question(monkeypatch):
    sent = {}

    def fake_call(endpoint, payload=None, timeout=5):
        sent.update(endpoint=endpoint, payload=payload)
        return {"message": {"content": "Respuesta local"}}
    monkeypatch.setattr(ollama, "call", fake_call)
    history = [{"role": "user", "content": f"turno {i}"} for i in range(6)] + [{"role": "system", "content": "x"}]
    result = ollama.OllamaProvider().complete("sistema", "pregunta", "qwen2.5:3b", history)
    messages = sent["payload"]["messages"]
    assert messages[0] == {"role": "system", "content": "sistema"} and messages[-1]["content"] == "pregunta"
    assert len(messages) == 2 + 3  # últimos 4 turnos; el de rol "system" se descarta
    assert result.text == "Respuesta local" and result.log_entry()["ok"] is True
    assert "text" not in result.log_entry()


def test_gemini_requires_key_and_parses_responses(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(LLMError, match="GEMINI_API_KEY"):
        gemini.GeminiProvider().complete("s", "u")
    ok = {"candidates": [{"content": {"parts": [{"text": "Hola "}, {"text": "titular"}]}}]}
    assert gemini.parse_response(ok) == "Hola titular"
    with pytest.raises(LLMError, match="MAX_TOKENS"):
        gemini.parse_response({"candidates": [{"finishReason": "MAX_TOKENS"}]})
    with pytest.raises(LLMError, match="vacía"):
        gemini.parse_response({"candidates": [{}]})


def test_gemini_sends_the_key_in_a_header(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "clave-de-prueba")
    captured = {}

    def fake_urlopen(req, timeout):
        captured.update(url=req.full_url, headers=dict(req.header_items()), body=json.loads(req.data))
        return io.BytesIO(json.dumps({"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}).encode())
    monkeypatch.setattr(gemini.request, "urlopen", fake_urlopen)
    result = gemini.GeminiProvider().complete("sistema", "usuario", "gemini-x")
    assert result.text == "ok" and "clave-de-prueba" not in captured["url"]
    assert captured["headers"]["X-goog-api-key"] == "clave-de-prueba"
    assert captured["body"]["system_instruction"]["parts"][0]["text"] == "sistema"


def test_claude_code_runs_without_tools_in_an_empty_directory(monkeypatch):
    seen = {}

    def fake_run(command, **kwargs):
        seen.update(command=command, cwd=kwargs["cwd"], input=kwargs["input"])
        output = [{"type": "result", "result": "Carta", "modelUsage": {"claude-haiku-5-5": {}}, "total_cost_usd": 0.0012}]
        return subprocess.CompletedProcess(command, 0, json.dumps(output), "")
    monkeypatch.setattr(claude_code.subprocess, "run", fake_run)
    result = claude_code.ClaudeCodeProvider().complete("sistema", "usuario", "haiku")
    command = seen["command"]
    assert command[command.index("--tools") + 1] == "" and "--strict-mcp-config" in command
    assert "dsar-claude-" in seen["cwd"] and seen["input"] == "usuario"
    assert (result.text, result.model, result.model_requested, result.cost_usd) == ("Carta", "claude-haiku-5-5", "haiku", 0.0012)


def test_claude_code_errors_are_propagated(monkeypatch):
    def missing(command, **kwargs):
        raise FileNotFoundError("claude")
    monkeypatch.setattr(claude_code.subprocess, "run", missing)
    with pytest.raises(LLMError, match="no está instalado") as info:
        claude_code.ClaudeCodeProvider().complete("s", "u")
    assert info.value.entry["ok"] is False
    with pytest.raises(LLMError, match="terminó con error"):
        claude_code.parse_output(subprocess.CompletedProcess([], 1, "", "fallo"))
