"""Text catalogue of charts, slides and command line, one flat file per language (``de.yaml``).

Every text a reader sees on a chart, a slide or in the output of a command (titles, axes, legends,
notes, scenario names, messages) stands in the catalogue under a key; the code only names the key
(Entscheid G-2.2 (Textkatalog und Übersetzung)). A text may hold placeholders in Python format,
e.g. ``{year}``; a literal brace is written ``{{`` or ``}}``. Labels of parameters are not in the
catalogue: they stand in the field ``label`` of ``parameters/base.yaml``.

Only German exists so far. A further language is a further file ``<language>.yaml`` with the same
keys, chosen with :data:`LANGUAGE`.
"""

from __future__ import annotations

from functools import cache
from pathlib import Path

from ahv_model.yaml_io import read_yaml

LANGUAGE = "de"
"""Language of the texts: the name of the catalogue file without ``.yaml``."""


class TextError(ValueError):
    """A text is missing in the catalogue, or a placeholder of it has no value."""


@cache
def catalogue() -> dict[str, str]:
    """All texts of the language :data:`LANGUAGE`.

    Returns
    -------
    dict[str, str]
        Key -> text, as read from ``texts/<LANGUAGE>.yaml`` (once per run).
    """
    return read_yaml(Path(__file__).with_name(f"{LANGUAGE}.yaml"))


def text(key: str, **values: object) -> str:
    """The text with this key, its placeholders filled with ``values``.

    Parameters
    ----------
    key : str
        Key of the text in the catalogue.
    **values : object
        One value for each placeholder of the text, e.g. ``year=2040``.

    Returns
    -------
    str
        The text with every placeholder replaced.

    Raises
    ------
    TextError
        If the key is not in the catalogue, or a placeholder has no value.
    """
    entries = catalogue()
    if key not in entries:
        raise TextError(f"Text «{key}» fehlt im Katalog {LANGUAGE}.yaml")
    try:
        return entries[key].format(**values)
    except KeyError as error:
        raise TextError(f"Text «{key}»: Wert für den Platzhalter {error} fehlt") from error
