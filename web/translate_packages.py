"""Translate the Python code of the calculator into bytecode, once at build time.

The browser of a visitor runs the model with Pyodide. Its packages come as source code, so Python
would translate every file again on every visit; that took about a third of the start of the
calculator. This script translates the same files once. ``web/build.py`` runs it with the Python
version of the runtime (bytecode fits one version only) and ships the result as
``modell/uebersetzt.zip``.

The sources stay on the website unchanged and checked; the bytecode only lies next to them, where
Python looks for it (``__pycache__``). Python ignores bytecode of another version and translates the
source itself, so a wrong version makes the start slower, not wrong.

Usage (``build.py`` calls it)::

    python3.14 web/translate_packages.py web/dist/pyodide web/dist/modell

Only the standard library is used.
"""

from __future__ import annotations

import sys
import zipfile
from importlib._bootstrap_external import _code_to_hash_pyc  # type: ignore[attr-defined]
from importlib.util import cache_from_source, source_hash
from pathlib import Path

MODEL_ROOT = "repo"
"""Where the worker of the website unpacks the model (``rechen-worker.js``)."""
MODEL_FILE = "ahv-modell.zip"
TARGET_FILE = "uebersetzt.zip"
UNUSED = (
    "numpy/f2py/",
    "numpy/fft/",
    "numpy/polynomial/",
    "numpy/testing/",
    "pydantic/deprecated/",
    "pydantic/v1/",
)
"""Large parts of the packages the model never loads; left out to keep the download small. If one is
needed after all, Python translates it in the browser."""
DATE = (2025, 1, 1, 0, 0, 0)
"""A fixed file date: the same content gives the same archive."""


def translated(path: str, source: bytes) -> tuple[str, bytes]:
    """Place and content of the bytecode of one file (``path`` as in the browser, without ``/``).

    The bytecode carries the hash of its source and is marked as not to be checked again: the build
    has just read both from the same files.
    """
    code = compile(source, f"/{path}", "exec", dont_inherit=True, optimize=0)
    content = _code_to_hash_pyc(code, source_hash(source), checked=False)
    return Path(cache_from_source(path)).as_posix(), bytes(content)


def python_files(archive: Path, root: str) -> list[tuple[str, bytes]]:
    """The Python files of a package or of the model, with their place in the browser."""
    with zipfile.ZipFile(archive) as content:
        return [
            (f"{root}/{name}", content.read(name))
            for name in sorted(content.namelist())
            if name.endswith(".py") and not name.startswith(UNUSED)
        ]


def main(runtime: Path, model: Path) -> int:
    """Translate the packages in ``runtime`` and the model in ``model``; write the archive."""
    packages = f"lib/python{sys.version_info.major}.{sys.version_info.minor}/site-packages"
    files = [
        file for wheel in sorted(runtime.glob("*.whl")) for file in python_files(wheel, packages)
    ]
    files += python_files(model / MODEL_FILE, MODEL_ROOT)
    target = model / TARGET_FILE
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path, source in files:
            name, content = translated(path, source)
            info = zipfile.ZipInfo(name, date_time=DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, content)
    print(f"Übersetzt: {len(files)} Dateien, {target.stat().st_size / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2])))
