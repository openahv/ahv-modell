"""The workplace for experts offers every control of the calculator, also those to come.

``server/tests/arbeitsplatz/alle-regler.test.js`` opens both pages, moves every control and compares
what they set. It runs in the job of the server, without Python and without a built website, so it
reads the controls from ``alle-regler.yaml`` next to it. The test here keeps that file in step with
the model: a new control turns it red until somebody writes the file anew. From then on the other
test is red as long as the workplace does not offer the control.

    uv run python tests/test_plattform_arbeitsplatz_regler.py    # writes the file anew
"""

from __future__ import annotations

import json
from typing import Any

from ahv_model import paths, web_export, web_result
from ahv_model.parameters import resolve
from ahv_model.yaml_io import read_yaml

FILE = paths.REPO_ROOT / "server" / "tests" / "arbeitsplatz" / "alle-regler.yaml"
COMMAND = "uv run python tests/test_plattform_arbeitsplatz_regler.py"
HEAD = f"""\
# Alle Regler des Rechners aus dem Export des Modells, eine Zeile je Regler, ohne die langen Texte und mit einer Zahl je Szenario.
# alle-regler.test.js prüft damit, ob der Arbeitsplatz jeden davon auch hat. Nicht von Hand ändern, sondern neu schreiben:
#   {COMMAND}
"""


def controls() -> dict[str, dict[str, Any]]:
    """Every parameter with a control on the website, as small as the two pages can live with."""
    inputs = web_export.inputs()
    data = inputs.parameter_set
    resolved = {name: resolve(data, name, inputs.tables) for name in web_export.OFFICIAL}
    entries = {
        parameter.id: web_export.parameter_entry(parameter, data, resolved)
        for parameter in data.parameters.values()
        if parameter.slider is not None and parameter.slider.offered_on_site
    }
    words, place = ("label", "unit", "kind"), ("horizon", "continues", "continued_by")
    return {
        key: {
            **{name: entry[name] for name in words},
            **{name: entry[name] for name in place if entry[name] is not None},
            "measure": web_result.is_measure(key),
            "slider": {name: value for name, value in entry["slider"].items() if name != "reason"},
            "values": {
                name: value[-1] if isinstance(value, list) else value
                for name, value in entry["values"].items()
            },
        }
        for key, entry in entries.items()
    }


def shape(entry: dict[str, Any]) -> tuple[Any, ...]:
    """On which card a control stands, what it writes, and whether it is a measure. Words may change."""
    slider = entry["slider"]
    place = (entry.get("continues"), entry.get("continued_by"))
    return (*place, slider["support_year"], slider["reform"], entry["measure"])


def test_the_check_of_the_workplace_knows_every_control_of_the_calculator() -> None:
    kept, today = read_yaml(FILE), controls()
    both = kept.keys() & today.keys()
    old = {
        "fehlt": sorted(today.keys() - kept.keys()),
        "gibt es nicht mehr": sorted(kept.keys() - today.keys()),
        "hat sich geändert": sorted(key for key in both if shape(kept[key]) != shape(today[key])),
    }
    assert not any(old.values()), f"{FILE.name} ist alt, neu schreiben mit «{COMMAND}»: {old}"


if __name__ == "__main__":
    lines = [f"{key}: {json.dumps(one, ensure_ascii=False)}\n" for key, one in controls().items()]
    FILE.write_text(HEAD + "".join(lines), encoding="utf-8", newline="\n")
