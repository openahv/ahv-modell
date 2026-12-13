"""Reading YAML files.

All parameter and source files are YAML. They are read with the safe loader, which only
creates plain data (dicts, lists, numbers, strings, dates) and never runs code. A key that
appears twice in the same mapping is an error.
"""

from pathlib import Path
from typing import Any

from ruamel.yaml import YAML
from ruamel.yaml.error import YAMLError


class YamlError(ValueError):
    """The file is not valid YAML (syntax error, key written twice …)."""


def read_yaml(path: Path) -> Any:
    """Read a YAML file and return plain Python data.

    Parameters
    ----------
    path : pathlib.Path
        File to read (UTF-8).

    Returns
    -------
    Any
        The content as dicts, lists, numbers, strings and dates. ``None`` for an empty file.

    Raises
    ------
    YamlError
        If the file is not valid YAML; the message names the line of the problem.
    """
    yaml = YAML(typ="safe", pure=True)
    try:
        with path.open(encoding="utf-8") as handle:
            return yaml.load(handle)
    except YAMLError as error:
        first_line = str(error).strip().splitlines()
        raise YamlError(f"kein gültiges YAML: {' '.join(first_line[:4])}") from error
