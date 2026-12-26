"""The former address of the website, after it moved (``alte_adresse`` in ``web/site.yaml``)."""

from __future__ import annotations

import importlib.util
import sys
from typing import Any

import pytest

from ahv_model import paths
from ahv_model.yaml_io import read_yaml

WEB = paths.REPO_ROOT / "web"


def load_script() -> Any:
    """``web/plattform.py`` as a module (``web/`` is a folder of scripts, no package)."""
    spec = importlib.util.spec_from_file_location("plattform_umzug", WEB / "plattform.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["plattform_umzug"] = module
    spec.loader.exec_module(module)
    return module


plattform = load_script()


@pytest.mark.parametrize(
    "settings",
    [
        {"site_url": "https://alt.test"},
        {"site_url": "https://alt.test", "alte_adresse": "alt.test"},
        {"alte_adresse": "alt.test"},
    ],
)
def test_without_a_new_address_no_page_moves_anybody(settings: dict[str, str]) -> None:
    assert plattform.moved_from(settings) == ""


def test_after_the_move_every_page_knows_both_addresses() -> None:
    settings = {"site_url": "https://neu.test", "alte_adresse": "alt.test"}
    assert plattform.moved_from(settings) == ' data-umzug="alt.test https://neu.test"'


def test_the_former_address_is_a_host_without_a_protocol() -> None:
    settings = read_yaml(WEB / "site.yaml")
    assert "/" not in settings["alte_adresse"]
    assert not settings["site_url"].endswith("/")
