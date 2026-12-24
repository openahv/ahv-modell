"""Compute the invented proposals that the preview and the server on this computer show.

Reads ``web/plattform_beispiele.yaml`` (people, texts, settings), runs the model for every proposal
and writes ``web/static/js/plattform/beispiele.js``. The people do not exist, the numbers are real
runs of the model. Run it again after a change of the model::

    uv run python web/plattform_beispiele.py

The results have the forms ``Card`` and ``Result`` of ``server/schnittstelle.yaml`` and come from
:mod:`ahv_model.web_result`, as on the real website. Here the numbers are only rounded, and the
series end in 2070, so a person can read the file.
"""

from __future__ import annotations

import importlib.util
import json
import re
import subprocess
import sys
from collections.abc import Mapping
from importlib import metadata
from pathlib import Path
from typing import Any

from ahv_model import paths, web_result
from ahv_model.yaml_io import read_yaml

WEB_DIR = Path(__file__).resolve().parent
SOURCE = WEB_DIR / "plattform_beispiele.yaml"
RULES = WEB_DIR / "recht" / "huerden.yaml"
TARGET = WEB_DIR / "static" / "js" / "plattform" / "beispiele.js"

LAST_YEAR = 2070
DIGITS = 4


def rounded(content: Any) -> Any:
    """The same content with every number rounded to :data:`DIGITS` digits."""
    if isinstance(content, Mapping):
        return {name: rounded(value) for name, value in content.items()}
    if isinstance(content, list):
        return [rounded(value) for value in content]
    return round(content, DIGITS) if isinstance(content, float) else content


def shortened(runs: Mapping[str, Any]) -> dict[str, Any]:
    """Runs of a result (form ``Run``) up to :data:`LAST_YEAR`."""
    return {
        name: {
            **run,
            "years": {**run["years"], "to": LAST_YEAR},
            "yearly": {
                column: values[: LAST_YEAR - run["years"]["from"] + 1]
                for column, values in run["yearly"].items()
            },
        }
        for name, run in runs.items()
    }


def computed(content: Mapping[str, Any], model: dict[str, str]) -> dict[str, Any]:
    """Card and result of a proposal, computed as in the browser."""
    found = rounded(web_result.proposal_result(web_result.Proposal(content), read_yaml(RULES)))
    runs = {name: shortened(found["result"][name]) for name in ("runs", "without")}
    return {
        "card": {**found["card"], "model": model},
        "result": {"model": model, **found["result"], **runs},
    }


def months(scenario: str, values: Mapping[str, Any], year: int) -> float:
    """Months for which the money in the fund lasts at the end of a year."""
    ratio = web_result.kept_run(scenario, values).at("fund_ratio", year)
    assert ratio is not None
    return ratio * web_result.MONTHS / 100


def published(day: str) -> str:
    """A day as a moment, nine o'clock in the morning."""
    return f"{day}T09:00:00.000Z"


def example(proposal: dict[str, Any], model: dict[str, str]) -> dict[str, Any]:
    """One proposal with its text (form ``Content``) and its numbers."""
    values = proposal["values"]
    settings = {"scenario": "base", "values": values}
    own = ("code", "owner", "title", "summary", "editions", "values")
    content = {
        "format": 1,
        "settings": settings,
        "model": model,
        "summary": proposal["summary"],
        **{name: value for name, value in proposal.items() if name not in own},
    }
    editions = [
        {
            "number": number,
            "published_at": published(edition["published_on"]),
            "change_note": edition["change_note"],
        }
        for number, edition in enumerate(proposal["editions"], start=1)
    ]
    numbers = computed(content, model)
    return {
        **{name: proposal[name] for name in ("code", "owner", "title", "summary")},
        "kind": "proposal",
        "editions": editions,
        "content": content,
        "card": numbers["card"],
        "result": {**numbers["result"], "computed_at": editions[-1]["published_at"]},
    }


def fingerprint() -> str:
    """The same fingerprint the build writes for these files (``write_model`` in ``plattform.py``).

    ``web/`` is a folder of scripts and no package, so the build is loaded by its path.
    """
    spec = importlib.util.spec_from_file_location("web_build", WEB_DIR / "build.py")
    assert spec is not None and spec.loader is not None
    site = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = site
    spec.loader.exec_module(site)
    root, rules = paths.REPO_ROOT, site.web_script("recht/bauen").load_rules()
    files = {path.relative_to(root).as_posix(): path.read_bytes() for path in site.model_files()}
    files["web_result.py"] = Path(web_result.__file__).read_bytes()
    files["huerden.json"] = site.plattform.sorted_json(json.dumps(rules).encode())
    return site.plattform.fingerprint(files)


def model_of_today() -> dict[str, str]:
    """Version, commit and fingerprint of the model. The commit is the last one that touched it."""
    commit = subprocess.run(
        ["git", "log", "-1", "--format=%H", "--", "src/ahv_model", "parameters", "data"],
        cwd=paths.REPO_ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    return {
        "version": metadata.version("ahv-model"),
        "commit": commit,
        "fingerprint": fingerprint(),
        "data_as_of": f"{web_result.kept_run('base', {}).years[0]}-12-31",
    }


ACCOUNTS = [
    ("beispiel-team", "T", {"what": "Team", "role": "team"}),
    ("beispiel-team-2", "U", {"what": "Team, zweite Person", "role": "team"}),
    ("beispiel-h", "H", {"what": "Konto, Bestätigung wartet", "role": "member", "pending": True}),
    ("beispiel-i", "I", {"what": "Konto, noch nicht bestätigt", "role": "member"}),
    ("beispiel-j", "J", {"what": "gesperrt", "role": "member", "blocked": True}),
]
"""Accounts without a proposal: identifier, letter of the name, what they are for."""

HEAD = """\
// biome-ignore-all format: erzeugt, eine Reihe von Zahlen bleibt auf einer Zeile
// biome-ignore-all lint/suspicious/noThenProperty: «then» heisst im Rechner «danach»
// Erzeugt von web/plattform_beispiele.py aus web/plattform_beispiele.yaml. Nicht von Hand ändern.
//
// Beispiele für die Vorschau im Browser (attrappe.js) und für den Server auf dem Laptop
// (server/werkzeuge/beispiele.js). Personen und Texte sind erfunden. Die Zahlen sind echte Läufe
// des Modells, welche Fassung es war, steht in MODEL.
"""

NOTES = {
    "MODEL": "",
    "REFERENCE": "/** Fonds, Rente und Verlauf mit geltendem Recht, zum Vergleich. */\n",
    "PEOPLE": "",
    "ACCOUNTS": "/** Alle, als die man die Vorschau ansehen oder angemeldet sein kann. */\n",
    "PROPOSALS": (
        "/** Veröffentlichte Vorschläge, einer je Person. Die ersten sechs sind kurz, "
        "der letzte ist eine ganze Begründung. */\n"
    ),
}

NUMBER = r"(?:-?[\d.]+(?:e-?\d+)?|null)"
NUMBER_LIST = re.compile(rf"\[\s+({NUMBER}(?:,\s+{NUMBER})*)\s+\]")


def as_js(content: Any) -> str:
    """JSON that a person can read: one value per line, a series of numbers on one line."""
    text = json.dumps(content, ensure_ascii=False, indent=1)
    return NUMBER_LIST.sub(lambda match: f"[{' '.join(match.group(1).split())}]", text)


def accounts(people: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Everyone one can be in the preview: team, people with a proposal, special cases."""
    given = [
        {"id": name, "name": f"Beispielperson {letter}", **what} for name, letter, what in ACCOUNTS
    ]
    known = {"what": "bestätigte Person mit einem Vorschlag", "role": "member", "verified": True}
    authors = [{"id": person["id"], "name": person["name"], **known} for person in people]
    team = [account for account in given if account["role"] == "team"]
    return [*team, *authors, *(account for account in given if account["role"] != "team")]


def main() -> None:
    """Compute everything and write the file."""
    source = read_yaml(SOURCE)
    model = model_of_today()
    law = computed({"settings": {"scenario": "base", "values": {}}}, model)
    content = {
        "MODEL": model,
        "REFERENCE": {"card": law["card"], "runs": law["result"]["runs"]},
        "PEOPLE": source["people"],
        "ACCOUNTS": accounts(source["people"]),
        "PROPOSALS": [example(proposal, model) for proposal in source["proposals"]],
    }
    parts = [
        f"{NOTES[name]}export const {name} = {as_js(part)};\n" for name, part in content.items()
    ]
    TARGET.write_text("\n".join([HEAD, *parts]), encoding="utf-8", newline="\n")
    print(
        f"{len(source['proposals'])} Vorschläge, Modell {model['version']} ({model['commit'][:7]})"
    )


if __name__ == "__main__":
    main()
