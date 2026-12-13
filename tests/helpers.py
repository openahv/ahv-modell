"""Helpers for tests: write parameter and scenario files, load a script of ``scripts/``."""

import importlib.util
import sys
from pathlib import Path
from types import ModuleType
from typing import Any

from ruamel.yaml import YAML

from ahv_model import paths


def load_script(name: str) -> ModuleType:
    """Load ``scripts/<name>.py`` as a module (the folder ``scripts/`` is no package)."""
    spec = importlib.util.spec_from_file_location(name, paths.REPO_ROOT / "scripts" / f"{name}.py")
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module  # dataclasses look their module up here
    spec.loader.exec_module(module)
    return module


def write_yaml(path: Path, data: Any) -> Path:
    """Write ``data`` as YAML and return the path."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        YAML().dump(data, handle)
    return path


def ref(
    source_id: str, at: str | None = "Tabelle T1, Zeile 2", covers: list[str] | None = None
) -> dict[str, Any]:
    """A source reference with the location of the value (``at``) and, optionally, ``for``."""
    data: dict[str, Any] = {"id": source_id}
    if at is not None:
        data["at"] = at
    if covers is not None:
        data["for"] = covers
    return data


def parameter(auto_cover: bool = True, **changes: Any) -> dict[str, Any]:
    """A valid official parameter as YAML data; keyword arguments replace fields.

    With ``auto_cover`` (default), references without ``for`` get ``for`` with every value
    the parameter writes (base, and low or high unless they are ``base``), so tests that are
    not about coverage stay short.
    """
    data: dict[str, Any] = {
        "label": "Testparameter",
        "description": "Ein Wert für Tests.",
        "unit": "Anteil pro Jahr (0,01 = 1 %)",
        "kind": "official",
        "value": 0.02,
        "scenarios": {"low": 0.01, "high": 0.03},
        "slider": {"min": 0.0, "max": 0.05, "step": 0.001},
        "sources": [ref("office_table")],
        "rationale": "Für Tests.",
    }
    # Every assumption says who set it (Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)).
    if changes.get("kind") in ("assumption", "calibration"):
        data["set_by"] = "KI (Claude)"
    data.update(changes)
    if data.get("kind") == "official":  # the test source is a dataset, so a horizon is needed
        data.setdefault("horizon", 2130)
    scenarios = data.get("scenarios")
    if auto_cover and isinstance(scenarios, dict) and isinstance(data.get("sources"), list):
        values = ["base"] + [
            k for k, v in scenarios.items() if v != "base" and k in ("low", "high")
        ]
        data["sources"] = [
            {**r, "for": values} if isinstance(r, dict) and "for" not in r else r
            for r in data["sources"]
        ]
    return {key: value for key, value in data.items() if value is not None}


def parameter_file(tmp_path: Path, parameters: dict[str, Any], name: str = "base.yaml") -> Path:
    """Write a parameter file with the standard header."""
    content = {
        "schema_version": 1,
        "title": "Test",
        "years": {"start": 2025, "end": 2130},
        "parameters": parameters,
    }
    return write_yaml(tmp_path / name, content)
