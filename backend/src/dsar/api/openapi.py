"""Vuelca el esquema OpenAPI a un archivo (lo usa `pnpm run gen:api` del frontend).

Uso (desde backend/): python -m dsar.api.openapi --out ../frontend/openapi.json
"""

from __future__ import annotations

import argparse
import json
from dataclasses import replace
from pathlib import Path

from dsar.api.main import create_app
from dsar.services.context import Settings, build_context


def schema() -> dict:
    settings = replace(Settings.from_env(), environment="development", warmup=False)
    return create_app(build_context(settings)).openapi()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    args.out.write_text(json.dumps(schema(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
