"""What a proposal needs besides the calculator: the way into law, the calibration and its code.

Runs at the end of a build of the website if the platform is on (``web/build.py``) and writes to
``daten/recht/``:

- ``huerden.json``: which way into law a value of a lever needs (``huerden.yaml``),
- ``regler.json``: which values a lever can have on the website. The server refuses a proposal with
  others, so nobody hides a number there. Whether a setting computes, only the model says. With
  the name, the unit and today's value of each lever the page of a proposal says in words what
  changes, without the 650 kB of ``annahmen.json``,
- ``referenz.json``: the card of current law, what every proposal is compared with,
- ``eichung.json``: three settings and their numbers, computed here with the model. The browser of a
  person of the team computes them again before it hands in a result (``eichung.yaml``),
- ``web_result.py``: the code that computes a proposal. The calculator does not load it, it comes
  when somebody computes a proposal for the first time,
- ``teilen-vorschlag.png``: the picture next to a link to a proposal.

The build stops if a lever of the law has no way, if a way can never apply, or if the model refuses
a setting of the calibration.

Usage::

    uv run python web/recht/bauen.py             # writes web/dist/daten/recht/, in seconds
"""

from __future__ import annotations

import argparse
import shutil
import sys
from collections.abc import Mapping, Sequence
from itertools import pairwise
from pathlib import Path
from typing import Any

import numpy as np

from ahv_model import web_result
from ahv_model.web_export import BASE, QUANTITIES, inputs, resolved_settings, to_json
from ahv_model.yaml_io import read_yaml

RECHT_DIR = Path(__file__).resolve().parent
RULES_FILE = RECHT_DIR / "huerden.yaml"
CALIBRATION_FILE = RECHT_DIR / "eichung.yaml"
PREVIEW_FILE = RECHT_DIR / "teilen-vorschlag.png"
"""The picture next to a link to a proposal, 1200 × 630, the same for all and without a number."""
TEXTS_FILE = RECHT_DIR.parent / "texts" / "de" / "ui.yaml"
"""The sentences of the calculator, for the names of a choice."""
FOLDER = Path("daten") / "recht"

STEPS = (*web_result.WAYS, web_result.UNCLEAR)
"""The names of a way in ``huerden.yaml``."""

BOUNDS = ("unter", "bis")
"""How a part of the range of a lever ends: below a value, or up to and with it."""


class LawError(ValueError):
    """``huerden.yaml`` or ``eichung.yaml`` does not fit the model."""


def _is_bound(bound: Any) -> bool:
    """Whether a bound is a number, or a multiple of a quantity of the website."""
    if not isinstance(bound, Mapping):
        return isinstance(bound, int | float)
    columns = {quantity.column for quantity in QUANTITIES}
    return set(bound) == {"mal", "groesse"} and bound["groesse"] in columns and bound["mal"] > 0


def _way_problems(lever: str, ways: Sequence[Mapping[str, Any]]) -> list[str]:
    """What is wrong with the ways of one lever.

    Only the last one has no bound, so every value has a way, and the bounds rise, so every way can
    apply. Whether they rise is only known for numbers.
    """
    problems = [
        f"{lever}: ein Weg braucht «stufe» ({', '.join(STEPS)}) und «artikel»"
        for way in ways
        if way.get("stufe") not in STEPS or not way.get("artikel")
    ]
    bounds = [[way[name] for name in BOUNDS if name in way] for way in ways]
    if not ways or bounds[-1] or any(len(bound) != 1 for bound in bounds[:-1]):
        problems.append(f"{lever}: jeder Weg ausser dem letzten braucht genau eine Grenze")
    elif not all(_is_bound(bound) for (bound,) in bounds[:-1]):
        problems.append(f"{lever}: eine Grenze ist eine Zahl oder «mal» und «groesse»")
    else:
        numbers = [bound for (bound,) in bounds[:-1] if not isinstance(bound, Mapping)]
        if any(low >= high for low, high in pairwise(numbers)):
            problems.append(f"{lever}: die Grenzen steigen nicht")
    return problems


def rule_problems(rules: Mapping[str, Any]) -> list[str]:
    """What is wrong with the ways into law: every lever of the model stands there, no other one."""
    known, given = set(web_result.lever_ids()), set(rules["regler"])
    problems = [f"{lever}: der Weg ins Recht fehlt" for lever in sorted(known - given)]
    problems += [f"{lever}: kein Regler des Gesetzes" for lever in sorted(given - known)]
    for lever, entry in rules["regler"].items():
        problems += _way_problems(lever, entry["wege"])
    for rule in rules["zusammen"]:
        if len(set(rule["wenn_verschieden"]) & known) != 2:
            problems.append(f"zusammen: {rule['wenn_verschieden']} sind nicht zwei Regler")
        if rule.get("stufe") not in STEPS or not rule.get("artikel"):
            problems.append("zusammen: eine Regel braucht «stufe» und «artikel»")
    return problems


def load_rules(path: Path = RULES_FILE) -> dict[str, Any]:
    """The ways into law, checked, without the questions to the expert.

    Raises
    ------
    LawError
        With every problem of :func:`rule_problems`.
    """
    rules = read_yaml(path)
    if problems := rule_problems(rules):
        raise LawError("\n".join([path.name, *problems]))
    levers = {lever: {"wege": entry["wege"]} for lever, entry in rules["regler"].items()}
    return {**rules, "regler": levers}


def calibration(path: Path = CALIBRATION_FILE) -> dict[str, Any]:
    """The settings of the calibration with the numbers of the model on this computer."""
    cases = read_yaml(path)["cases"]
    try:
        return {"cases": cases, "numbers": web_result.calibration(cases)}
    except (ValueError, AssertionError) as error:
        raise LawError(f"{path.name}: {error}") from error


def levers() -> dict[str, Any]:
    """What a page and the server have to know of the levers, without computing anything.

    Returns
    -------
    dict[str, Any]
        ``levers``: name -> ``range`` (smallest and largest value on the website), ``label``,
        ``unit``, ``measure`` (a law or a pot, no assumption), ``today`` (the value of current law,
        ``None`` if it changes over the years) and, for a lever that only knows 0, 1 and
        sometimes 2, ``choices`` (their names). ``assumptions``: the uncertain ones with the
        names of their other values, their titles are in ``daten/unsicher.json``.
    """
    given = inputs()
    law = resolved_settings(BASE, {}).values
    texts = read_yaml(TEXTS_FILE)
    entries: dict[str, Any] = {}
    for parameter in given.parameter_set.parameters.values():
        if parameter.slider is None or not parameter.slider.offered_on_site:
            continue
        today = np.unique(law[parameter.id])
        named = [texts.get(f"wahl.{parameter.id}.{value}") for value in range(3)]
        choices = [name for name in named if name is not None]
        entries[parameter.id] = {
            "range": list(parameter.slider.site_range),
            "label": parameter.label,
            "unit": parameter.unit,
            "measure": web_result.is_measure(parameter.id),
            "today": float(today[0]) if len(today) == 1 else None,
            **({"choices": choices} if choices else {}),
        }
    return {
        "levers": entries,
        "assumptions": {
            key: {"names": list(assumption.alternatives)}
            for key, assumption in given.assumptions.assumptions.items()
        },
    }


def reference(rules: Mapping[str, Any]) -> dict[str, Any]:
    """The card of a proposal that changes nothing: the numbers of current law."""
    nothing = {"format": 1, "settings": {"scenario": BASE, "values": {}}, "steps": []}
    return {"card": web_result.proposal_result(web_result.Proposal(nothing), rules)["card"]}


def build(dist: Path, export: Mapping[str, Any] | None = None) -> None:
    """Write ``daten/recht/`` (module docstring). ``export`` is not needed.

    Parameters
    ----------
    dist : Path
        Folder of the finished website.
    export : Mapping[str, Any], optional
        The export of the model that every part of the build gets.
    """
    folder = dist / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    rules = load_rules()
    parts = {
        "huerden": rules,
        "regler": levers(),
        "referenz": reference(rules),
        "eichung": calibration(),
    }
    for name, content in parts.items():
        (folder / f"{name}.json").write_text(to_json(content), encoding="utf-8", newline="\n")
    for source in (Path(web_result.__file__), PREVIEW_FILE):
        shutil.copyfile(source, folder / source.name)


def main() -> int:
    """Write the files into a finished website and say how many numbers the calibration has."""
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--dist", type=Path, default=RECHT_DIR.parent / "dist")
    arguments = parser.parse_args()
    try:
        build(arguments.dist)
    except LawError as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 1
    print(f"Geschrieben: {arguments.dist / FOLDER}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
