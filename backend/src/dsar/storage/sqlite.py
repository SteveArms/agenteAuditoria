"""Repositorio SQLite (solo biblioteca estándar). Una conexión por operación."""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS cases (
    case_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    request_types TEXT NOT NULL,
    policy_id TEXT NOT NULL,
    org_version TEXT,
    deadline_at TEXT NOT NULL,
    approver TEXT,
    package_json TEXT NOT NULL,
    payload_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id TEXT NOT NULL REFERENCES cases(case_id),
    reviewer TEXT NOT NULL,
    decision TEXT NOT NULL,
    note TEXT NOT NULL,
    at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS handoffs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id TEXT NOT NULL REFERENCES cases(case_id),
    to_agent TEXT NOT NULL,
    control_ref TEXT NOT NULL,
    action TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    requires_hitl INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pendiente',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS llm_calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id TEXT,
    task TEXT,
    provider TEXT NOT NULL,
    model TEXT,
    prompt_sha256 TEXT NOT NULL,
    latency_s REAL,
    ok INTEGER NOT NULL,
    error TEXT,
    at TEXT NOT NULL
);
"""


def _now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _dumps(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


def _upsert_case(conn: sqlite3.Connection, package: dict[str, Any], payload: dict[str, Any] | None = None) -> None:
    rights = package.get("request_types") or [package["request_type"]]
    org = package.get("organization") or {}
    stamp = _now()
    conn.execute(
        """INSERT INTO cases (case_id, status, request_types, policy_id, org_version, deadline_at,
                              approver, package_json, payload_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(case_id) DO UPDATE SET status=excluded.status,
               deadline_at=excluded.deadline_at, approver=excluded.approver,
               package_json=excluded.package_json,
               payload_json=COALESCE(excluded.payload_json, cases.payload_json),
               updated_at=excluded.updated_at""",
        (package["case_id"], package["status"], ",".join(rights), package["policy"]["policy_id"],
         org.get("version") if org.get("applied") else None, package["deadline_at"],
         package["hitl"].get("approver"), _dumps(package), _dumps(payload) if payload else None,
         stamp, stamp),
    )


def _insert_decision(conn: sqlite3.Connection, case_id: str, reviewer: str, decision: str, note: str,
                     at: str) -> None:
    conn.execute("INSERT INTO decisions (case_id, reviewer, decision, note, at) VALUES (?, ?, ?, ?, ?)",
                 (case_id, reviewer, decision, note, at))


def _insert_handoff(conn: sqlite3.Connection, handoff: dict[str, Any]) -> None:
    conn.execute(
        """INSERT INTO handoffs (case_id, to_agent, control_ref, action, payload_json, requires_hitl,
                                 sha256, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (handoff["case_ref"], handoff["to_agent"], handoff["control_ref"], handoff["action"],
         _dumps(handoff["payload"]), int(handoff["requires_hitl"]), handoff["sha256"], handoff["created_at"]),
    )


class SqliteRepository:
    def __init__(self, path: Path) -> None:
        self.path = Path(path)

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.path)
        conn.row_factory = sqlite3.Row
        try:
            conn.executescript(SCHEMA)
            yield conn
            conn.commit()
        finally:
            conn.close()

    def save_case(self, package: dict[str, Any], payload: dict[str, Any] | None = None) -> None:
        with self.connect() as conn:
            _upsert_case(conn, package, payload)

    def get_case(self, case_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute("SELECT package_json FROM cases WHERE case_id = ?", (case_id,)).fetchone()
        return json.loads(row["package_json"]) if row else None

    def get_payload(self, case_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute("SELECT payload_json FROM cases WHERE case_id = ?", (case_id,)).fetchone()
        return json.loads(row["payload_json"]) if row and row["payload_json"] else None

    def list_cases(self, status: str | None = None) -> list[dict[str, Any]]:
        query = ("SELECT case_id, status, request_types, policy_id, org_version, deadline_at, approver, "
                 "updated_at FROM cases")
        params: tuple[Any, ...] = ()
        if status:
            query += " WHERE status = ?"
            params = (status,)
        with self.connect() as conn:
            rows = conn.execute(query + " ORDER BY deadline_at, case_id", params).fetchall()
        return [dict(row) | {"request_types": row["request_types"].split(",")} for row in rows]

    def record_decision(self, case_id: str, reviewer: str, decision: str, note: str, at: str) -> None:
        with self.connect() as conn:
            _insert_decision(conn, case_id, reviewer, decision, note, at)

    def save_handoff(self, handoff: dict[str, Any]) -> None:
        with self.connect() as conn:
            _insert_handoff(conn, handoff)

    def save_decision(self, package: dict[str, Any], decision: dict[str, Any],
                      handoffs: list[dict[str, Any]]) -> None:
        """Expediente, decisión y handoffs en una sola transacción: o se guardan los tres o ninguno."""
        with self.connect() as conn:
            _upsert_case(conn, package)
            _insert_decision(conn, package["case_id"], decision["reviewer"], decision["decision"],
                             decision["note"], decision["at"])
            for handoff in handoffs:
                _insert_handoff(conn, handoff)

    def list_handoffs(self, case_id: str | None = None) -> list[dict[str, Any]]:
        query = ("SELECT case_id, to_agent, control_ref, action, payload_json, requires_hitl, sha256, status, "
                 "created_at FROM handoffs")
        params: tuple[Any, ...] = ()
        if case_id:
            query += " WHERE case_id = ?"
            params = (case_id,)
        with self.connect() as conn:
            rows = conn.execute(query + " ORDER BY id", params).fetchall()
        result = []
        for row in rows:
            item = dict(row)
            item["payload"] = json.loads(item.pop("payload_json"))
            item["requires_hitl"] = bool(item["requires_hitl"])
            result.append(item)
        return result

    def log_llm_call(self, entry: dict[str, Any]) -> None:
        with self.connect() as conn:
            conn.execute(
                """INSERT INTO llm_calls (case_id, task, provider, model, prompt_sha256, latency_s, ok, error, at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (entry.get("case_id"), entry.get("task"), entry["provider"], entry.get("model"),
                 entry["prompt_sha256"], entry.get("latency_s"), int(bool(entry.get("ok"))),
                 entry.get("error"), entry.get("at") or _now()),
            )

    def list_llm_calls(self, limit: int = 50) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM llm_calls ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(row) | {"ok": bool(row["ok"])} for row in rows]
