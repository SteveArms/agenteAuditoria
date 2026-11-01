from __future__ import annotations

import ast
import sys
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

import pytest

import dsar.mail
from dsar.mail.parse import MAX_TEXT, parse_message
from dsar.mail.sources import FolderSource, ImapSource

SERVER_TIME = datetime(2026, 10, 21, 3, 0, tzinfo=timezone.utc)


def mail(body: str = "Solicito acceso a mis datos personales.", **headers: str) -> EmailMessage:
    message = EmailMessage()
    message["From"] = headers.pop("From", "Ana Demo <Ana.Demo@Example.test>")
    message["To"] = "dsar@example.test"
    message["Subject"] = headers.pop("Subject", "Solicitud")
    message["Date"] = headers.pop("Date", "Tue, 20 Oct 2026 10:00:00 -0500")
    for name, value in headers.items():
        message[name.replace("_", "-")] = value
    message.set_content(body)
    return message


def test_plain_message_is_parsed_and_cleaned():
    body = "Hola,\nSolicito acceso a mis datos.\n\n--\nAna\n"
    parsed = parse_message(bytes(mail(body, Message_ID="<abc@example.test>", In_Reply_To="<prev@example.test>")))
    assert parsed.sender == "ana.demo@example.test"
    assert parsed.message_id == "<abc@example.test>"
    assert parsed.in_reply_to == "<prev@example.test>"
    assert parsed.text == "Hola,\nSolicito acceso a mis datos."
    assert parsed.received_at == datetime(2026, 10, 20, 15, 0, tzinfo=timezone.utc)
    assert parsed.automatic is False and len(parsed.sha256) == 64


def test_quoted_reply_is_removed_and_text_is_capped():
    body = "Adjunto lo pedido.\n\nEl lun, 19 oct 2026 a las 9:00, DSAR <dsar@example.test> escribió:\n> texto anterior\n"
    assert parse_message(bytes(mail(body))).text == "Adjunto lo pedido."
    assert len(parse_message(bytes(mail("a" * (MAX_TEXT + 500)))).text) == MAX_TEXT


def test_server_date_wins_over_the_sender_date():
    assert parse_message(bytes(mail()), SERVER_TIME).received_at == SERVER_TIME


def test_html_only_message_becomes_text():
    message = mail()
    message.set_content("<p>Quiero <b>eliminar</b> mis datos</p><script>alert(1)</script>", subtype="html")
    assert parse_message(bytes(message)).text == "Quiero eliminar mis datos"


def test_attachments_are_only_hashed():
    message = mail()
    message.add_attachment(b"%PDF-ficticio", maintype="application", subtype="pdf", filename="dni.pdf")
    attachment = parse_message(bytes(message)).attachments[0]
    assert attachment.filename == "dni.pdf" and attachment.size == len(b"%PDF-ficticio")
    assert len(attachment.sha256) == 64


@pytest.mark.parametrize("headers", [{"Auto_Submitted": "auto-replied"}, {"Precedence": "bulk"},
                                     {"List_Unsubscribe": "<mailto:baja@example.test>"},
                                     {"From": "MAILER-DAEMON@example.test"}])
def test_automatic_messages_are_flagged(headers):
    assert parse_message(bytes(mail(**headers))).automatic is True


def test_message_without_id_gets_a_stable_one():
    first, second = (parse_message(bytes(mail())) for _ in range(2))
    assert first.message_id == second.message_id and first.message_id.endswith("@sin-message-id>")


def test_mail_package_only_uses_the_standard_library():
    for path in Path(dsar.mail.__file__).parent.glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            names = [alias.name for alias in node.names] if isinstance(node, ast.Import) else (
                [node.module] if isinstance(node, ast.ImportFrom) and node.level == 0 and node.module else [])
            for name in names:
                root = name.split(".")[0]
                internal = name.startswith("dsar.mail")
                assert internal or root == "__future__" or root in sys.stdlib_module_names, f"{path.name} importa {name}"


def test_folder_source_reads_in_order_and_moves_on_ack(tmp_path):
    for name in ("b.eml", "a.eml", "nota.txt"):
        (tmp_path / name).write_bytes(bytes(mail()))
    with FolderSource(tmp_path) as source:
        mails = source.fetch(limit=10)
        assert [item.uid for item in mails] == ["a.eml", "b.eml"]
        assert len(source.fetch(limit=1)) == 1
        source.ack("a.eml")
    assert not (tmp_path / "a.eml").exists() and (tmp_path / "procesados" / "a.eml").exists()


class FakeImap:
    def __init__(self, messages: dict[bytes, bytes]) -> None:
        self.messages, self.seen, self.logged_in, self.closed = messages, [], None, False

    def login(self, user, password):
        self.logged_in = (user, password)

    def select(self, folder):
        return ("OK", [b"1"]) if folder == "INBOX" else ("NO", [b""])

    def uid(self, command, *args):
        if command == "SEARCH":
            return "OK", [b" ".join(self.messages)]
        if command == "FETCH":
            header = b'1 (UID ' + args[0] + b' INTERNALDATE "21-Oct-2026 03:00:00 +0000" BODY[] {10}'
            return "OK", [(header, self.messages[args[0]]), b")"]
        self.seen.append(args[0])
        return "OK", [b""]

    def logout(self):
        self.closed = True


def test_imap_source_peeks_and_marks_seen_only_on_ack():
    fake = FakeImap({b"7": bytes(mail()), b"8": bytes(mail("Otro"))})
    source = ImapSource("imap.example.test", "demo@example.test", "clave", connect=lambda: fake)
    with source:
        mails = source.fetch(limit=1)
        assert [item.uid for item in mails] == ["7"]
        assert mails[0].received_at == SERVER_TIME
        assert fake.seen == []
        source.ack("7")
    assert fake.seen == ["7"] and fake.closed and fake.logged_in == ("demo@example.test", "clave")


def test_imap_source_requires_configuration_and_folder():
    with pytest.raises(ValueError):
        ImapSource("", "demo@example.test", "clave")
    with pytest.raises(ValueError, match="carpeta"):
        with ImapSource("imap.example.test", "u", "p", folder="Otra", connect=lambda: FakeImap({})):
            pass
