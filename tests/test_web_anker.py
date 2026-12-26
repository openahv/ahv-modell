"""Places for private notes keep their names, or ``web/anker-umzug.yaml`` says where they went."""

from __future__ import annotations

import importlib.util
import sys
from typing import Any

import ahv_model
from ahv_model import paths
from ahv_model.yaml_io import read_yaml


def load_script() -> Any:
    """``web/anker.py`` as a module (``web/`` is a folder of scripts, no package)."""
    path = paths.REPO_ROOT / "web" / "anker.py"
    spec = importlib.util.spec_from_file_location("anker", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["anker"] = module
    spec.loader.exec_module(module)
    return module


anker = load_script()


def moves() -> dict[str, str | None]:
    entries: dict[str, str | None] = read_yaml(anker.MOVES) or {}
    return entries


def test_no_place_disappears_silently() -> None:
    _, known = anker.read_known()
    assert len(known) > 400
    missing = anker.lost(known, anker.names_today(), moves())
    assert missing == [], (
        "Diese Orte gibt es nicht mehr. Eine Zeile je Ort in web/anker-umzug.yaml sagt, wie er "
        "heute heisst, oder null, wenn nichts an seine Stelle trat"
    )


def test_every_move_leads_to_a_place() -> None:
    assert anker.dead_ends(anker.names_today(), moves()) == []


def test_the_list_belongs_to_this_version_of_the_model() -> None:
    version, _ = anker.read_known()
    assert version == ahv_model.__version__, (
        "Das Modell hat eine neue Version. «uv run python web/anker.py» nimmt ihre Namen auf"
    )


def test_a_lost_name_and_a_wrong_move_are_noticed() -> None:
    today = {"regler:a", "regler:b"}
    known = {"regler:a", "regler:alt", "regler:weg"}
    assert anker.lost(known, today, {}) == ["regler:alt", "regler:weg"]
    assert anker.lost(known, today, {"regler:alt": "regler:b", "regler:weg": None}) == []
    circle = {"regler:x": "regler:y", "regler:y": "regler:x"}
    assert anker.dead_ends(today, {"regler:alt": "regler:gibt_es_nicht"}) == ["regler:alt"]
    assert anker.dead_ends(today, circle) == ["regler:x", "regler:y"]
    assert (
        anker.dead_ends(today, {"regler:alt": "regler:aelter", "regler:aelter": "regler:b"}) == []
    )
