"""Fetch the Python runtime for the browser (Pyodide) into ``web/vendor/pyodide/``.

The website computes slider values with the model itself, in the browser of the visitor. For
that it ships Pyodide (CPython compiled to WebAssembly) and the packages the model imports. The
files are served from the website itself, never from a foreign server; this script fetches them
once, at build time, from the official distribution and checks every file against a checksum:

* the core files against the SHA-256 values pinned in ``web/pyodide.json``,
* every package against the SHA-256 value in ``pyodide-lock.json`` (itself a pinned core file).

Usage::

    uv run python web/fetch_pyodide.py          # fetch what is missing, check everything
    uv run python web/fetch_pyodide.py --pin    # after changing the version: write new checksums

Only the standard library is used. Nothing is written if a checksum does not match.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import urllib.request
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent
PIN_FILE = WEB_DIR / "pyodide.json"
VENDOR_DIR = WEB_DIR / "vendor" / "pyodide"
LOCK_FILE = "pyodide-lock.json"


def sha256_of(content: bytes) -> str:
    """SHA-256 of a file content, as lower-case hex."""
    return hashlib.sha256(content).hexdigest()


def download(url: str) -> bytes:
    """The content at an address of the pinned distribution (https only)."""
    if not url.startswith("https://"):
        raise ValueError(f"Nur https-Adressen: {url}")
    with urllib.request.urlopen(url, timeout=120) as response:
        return response.read()


def fetch(name: str, expected: str | None, source: str) -> bytes:
    """One file of the distribution: from ``web/vendor/pyodide/`` or the pinned address.

    Parameters
    ----------
    name : str
        File name.
    expected : str | None
        Its SHA-256, or ``None`` while pinning.
    source : str
        Address of the folder of the distribution, ending with ``/``.

    Raises
    ------
    ValueError
        If the content does not have the expected checksum.
    """
    target = VENDOR_DIR / name
    content = target.read_bytes() if target.is_file() else download(source + name)
    if expected is not None and sha256_of(content) != expected:
        raise ValueError(
            f"{name}: Prüfsumme {sha256_of(content)} statt {expected}. Datei in "
            f"{VENDOR_DIR} löschen und neu holen; bleibt der Fehler, die Quelle prüfen."
        )
    if not target.is_file():
        target.write_bytes(content)
        print(f"geholt   {name} ({len(content) / 1e6:.1f} MB)")
    return content


def package_files(lock: dict, packages: list[str]) -> dict[str, str]:
    """File name -> SHA-256 of the given packages and everything they depend on."""
    by_name = {entry["name"].lower(): entry for entry in lock["packages"].values()}
    by_name.update({key.lower(): entry for key, entry in lock["packages"].items()})
    files: dict[str, str] = {}
    waiting = [name.lower() for name in packages]
    while waiting:
        entry = by_name[waiting.pop()]
        if entry["file_name"] not in files:
            files[entry["file_name"]] = entry["sha256"]
            waiting.extend(name.lower() for name in entry["depends"])
    return files


def main() -> int:
    """Fetch and check the runtime; with ``--pin`` write the checksums of the core files."""
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument(
        "--pin", action="store_true", help="Prüfsummen der Kerndateien neu schreiben"
    )
    arguments = parser.parse_args()

    pin = json.loads(PIN_FILE.read_text(encoding="utf-8"))
    VENDOR_DIR.mkdir(parents=True, exist_ok=True)
    try:
        if arguments.pin:
            pin["core"] = {
                name: sha256_of(fetch(name, None, pin["source"])) for name in pin["core"]
            }
            PIN_FILE.write_text(json.dumps(pin, indent=2) + "\n", encoding="utf-8")
        contents = {name: fetch(name, sha, pin["source"]) for name, sha in pin["core"].items()}
        lock = json.loads(contents[LOCK_FILE])
        files = package_files(lock, pin["packages"])
        for name, sha in files.items():
            fetch(name, sha, pin["source"])
    except (ValueError, OSError) as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 1
    total = sum((VENDOR_DIR / name).stat().st_size for name in [*pin["core"], *files])
    print(
        f"Pyodide {pin['version']} (Python {lock['info']['python']}): {len(pin['core'])} "
        f"Kerndateien und {len(files)} Pakete geprüft, {total / 1e6:.1f} MB in {VENDOR_DIR}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
