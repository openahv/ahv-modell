"""The build of the website runs with the packages the project names, and with no other.

Cloudflare builds the website with ``uv run --no-dev``. A package that only a development tool
brings along is there on every computer of ours and in the tests on GitHub, but not at Cloudflare:
The website would silently stay at its old state. PyYAML was such a package (it comes with
``pre-commit``).
"""

from __future__ import annotations

import ast
import re
import sys
import tomllib
from importlib import metadata
from pathlib import Path

from ahv_model import paths

WEB_DIR = paths.REPO_ROOT / "web"
FOLDERS = (WEB_DIR, paths.REPO_ROOT / "src")


def plain(name: str) -> str:
    """The name of a package, written in one way."""
    return re.sub(r"[-_]+", "-", name).lower()


def named_packages() -> set[str]:
    """Every package of ``pyproject.toml`` that ``uv run --no-dev`` installs."""
    project = tomllib.loads((paths.REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    groups = project["dependency-groups"]
    chosen = [name for name in project["tool"]["uv"]["default-groups"] if name != "dev"]
    entries = [*project["project"]["dependencies"], *(e for name in chosen for e in groups[name])]
    return {plain(match[0]) for entry in entries if (match := re.match(r"[\w.-]+", entry))}


def scripts() -> list[Path]:
    """Every script of the website and of the model, without what the build itself writes."""
    return [
        path
        for folder in FOLDERS
        for path in sorted(folder.rglob("*.py"))
        if not path.relative_to(folder).parts[0].startswith("dist")
    ]


def imported(path: Path) -> set[str]:
    """The first part of every module a script imports, also inside a function."""
    modules = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            modules |= {alias.name.split(".")[0] for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            modules.add(node.module.split(".")[0])
    return modules


def test_every_script_of_the_website_uses_only_packages_the_project_names() -> None:
    """Also a script of the platform, which nobody notices while the platform is off."""
    ours = {"ahv_model", *(path.stem for path in scripts())}
    packages = metadata.packages_distributions()
    named = named_packages()
    problems = [
        f"{path.relative_to(paths.REPO_ROOT).as_posix()}: {module}"
        for path in scripts()
        for module in sorted(imported(path) - ours - sys.stdlib_module_names)
        if not named & {plain(package) for package in packages.get(module, [])}
    ]
    assert not problems, "steht nicht in pyproject.toml: " + ", ".join(problems)


def test_the_check_finds_a_package_that_only_a_tool_brings_along() -> None:
    """PyYAML is installed on our computers but not named, ``ruamel.yaml`` is both."""
    named = named_packages()
    assert "pyyaml" not in named and "pytest" not in named
    assert {"ruamel.yaml", "markdown-it-py", "latex2mathml", "numpy"} <= named
    assert {"yaml", "ruamel"} & imported(WEB_DIR / "plattform.py") == set()
