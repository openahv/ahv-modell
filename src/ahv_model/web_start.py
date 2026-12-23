"""A faster start of the model in the browser: what the build has already read and checked.

Before a run the model reads its YAML files and checks every line of its tables
(:func:`ahv_model.web_export.inputs`). On a computer that takes a moment, in the browser of a
visitor several seconds, and the build of the website has just done the same with the same files.
So the build writes what it has read (:func:`prepared`), and the browser takes it over
(:func:`use`), file by file and only if the content of the file has the same checksum. Any other
file is read and checked as usual. Nothing is computed here; the numbers come from ``run()`` as
everywhere (Entscheid G-3.1).
"""

from __future__ import annotations

import hashlib
import pickle
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

from ahv_model import parameters, sources, tables, texts

FILE_NAME = "gelesen.pickle"
"""Name of the file next to the model bundle of the website."""


def checksum(path: Path) -> str:
    """SHA-256 of the content of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepared(yaml_files: Iterable[Path], table_files: Iterable[Path], registry: Any) -> bytes:
    """What the browser need not read again: the content of YAML files, the list of valid tables.

    Parameters
    ----------
    yaml_files : Iterable[Path]
        YAML files of the model; the content is kept under the checksum of the file.
    table_files : Iterable[Path]
        Tables of the model; the checksum is kept if the file has no problem.
    registry : ahv_model.sources.SourceRegistry
        The source register the tables are checked against.

    Returns
    -------
    bytes
        ``{"yaml": {checksum: pickled content}, "tables": [checksum, ...]}``, pickled. Only plain
        data (dicts, lists, texts, numbers, dates), so every version of Python can read it.
    """
    content = {checksum(path): pickle.dumps(sources.read_yaml(path), 4) for path in yaml_files}
    valid = [checksum(p) for p in table_files if not tables.check_reference_file(p, registry)]
    return pickle.dumps({"yaml": content, "tables": sorted(valid)}, 4)


def use(content: bytes) -> None:
    """Take over what :func:`prepared` wrote, for files with the same checksum.

    The file comes from the website itself, like the code of the model. Every call of a reader gets
    its own copy of the content.
    """
    known = pickle.loads(content)
    valid = frozenset(known["tables"])

    def reader(read: Callable[[Path], Any]) -> Callable[[Path], Any]:
        def read_known(path: Path) -> Any:
            kept = known["yaml"].get(checksum(path))
            return read(path) if kept is None else pickle.loads(kept)

        return read_known

    check = tables.check_reference_file

    def check_known(path: Path, registry: Any) -> list[str]:
        return [] if checksum(path) in valid else check(path, registry)

    for module in (parameters, sources, texts):
        setattr(module, "read_yaml", reader(module.read_yaml))  # noqa: B010 (three modules)
    tables.check_reference_file = check_known
