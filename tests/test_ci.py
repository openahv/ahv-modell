"""The CI (``.github/workflows/``): every action is pinned to a commit, Quarto to a checksum."""

from __future__ import annotations

import re

from ahv_model import paths
from ahv_model.yaml_io import read_yaml

WORKFLOWS = sorted(
    path
    for path in (paths.REPO_ROOT / ".github" / "workflows").iterdir()
    if path.suffix in (".yml", ".yaml")
)
PINNED = re.compile(r"^\s*-?\s*uses:\s*[\w.-]+/[\w./-]+@[0-9a-f]{40} # v\d+(\.\d+)*$")
"""``uses: owner/action@<commit> # v1.2.3``: the commit decides, the comment names the version."""


def test_every_action_is_pinned_to_a_commit_with_its_version() -> None:
    assert WORKFLOWS
    lines = [
        line
        for workflow in WORKFLOWS
        for line in workflow.read_text(encoding="utf-8").splitlines()
        if re.match(r"^\s*-?\s*uses:", line)
    ]
    assert lines
    for line in lines:
        assert PINNED.match(line), line


def test_quarto_is_installed_with_a_checksum() -> None:
    ci = (paths.REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    assert re.search(r"QUARTO_SHA256: [0-9a-f]{64}\n", ci)
    assert "sha256sum --check --strict" in ci


def test_the_token_of_the_ci_only_reads() -> None:
    for workflow in WORKFLOWS:
        assert read_yaml(workflow)["permissions"] == {"contents": "read"}, workflow.name


def test_the_ci_names_changes_to_the_guard_and_the_workflows_and_only_warns() -> None:
    """Entscheid G-5.1 (Schutz des Hauptzweigs), point 6, and G-5.3 (Grenzen des Schutzes), point 10."""
    job = read_yaml(paths.REPO_ROOT / ".github" / "workflows" / "ci.yml")["jobs"]["schutz"]
    script = "\n".join(step.get("run", "") for step in job["steps"])
    assert re.search(r"git diff --name-only .* -- \.claude \.github/workflows", script)
    assert "::warning" in script
    assert "exit 1" not in script
    assert "continue-on-error" not in job
