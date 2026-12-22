"""The faster start in the browser: what the build has read counts only for the very same files."""

import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

from ahv_model import parameters, paths, sources, tables, texts, web_export, web_start


@pytest.fixture
def readers(monkeypatch: pytest.MonkeyPatch) -> None:
    """:func:`web_start.use` replaces functions of three modules; undo it after the test."""
    for module in (parameters, sources, texts):
        monkeypatch.setattr(module, "read_yaml", module.read_yaml)
    monkeypatch.setattr(tables, "check_reference_file", tables.check_reference_file)


@pytest.mark.usefixtures("readers")
def test_a_known_file_is_taken_over_and_a_changed_one_is_read_again(tmp_path: Path) -> None:
    source = tmp_path / "a.yaml"
    source.write_text("2025: [1, 0.25]\nday: 2026-12-22\n", encoding="utf-8")
    content = parameters.read_yaml(source)
    read: list[Path] = []
    real = parameters.read_yaml

    def counted(path: Path) -> Any:
        read.append(path)
        return real(path)

    prepared = web_start.prepared([source], [], None)
    parameters.read_yaml = counted
    web_start.use(prepared)
    first: Any = parameters.read_yaml(source)
    assert first == content and not read
    first[2025].append(3)  # a caller may change its copy: the next one is untouched
    assert parameters.read_yaml(source) == content
    source.write_text("2025: [2]\n", encoding="utf-8")
    assert parameters.read_yaml(source) == {2025: [2]} and read == [source]


@pytest.mark.usefixtures("readers")
def test_only_a_table_without_a_problem_is_left_out_of_the_check(tmp_path: Path) -> None:
    data = web_export.inputs()
    good = paths.REPO_ROOT / next(iter(data.parameter_set.tables.values())).file
    bad = tmp_path / "bad.csv"
    bad.write_text("year,value\n2025,1\n", encoding="utf-8", newline="\n")
    problems = tables.check_reference_file(bad, data.sources)
    assert problems
    web_start.use(web_start.prepared([], [good, bad], data.sources))
    assert tables.check_reference_file(bad, data.sources) == problems
    assert tables.check_reference_file(good, data.sources) == []
    changed = tmp_path / good.name
    changed.write_bytes(good.read_bytes().replace(b",", b";", 1))
    assert tables.check_reference_file(changed, data.sources), "another content is checked"


def test_the_model_computes_the_same_with_what_the_build_has_read(tmp_path: Path) -> None:
    """In a process of its own, as in the browser: the same inputs, bit for bit the same run."""
    data = web_export.inputs()
    files = [paths.SOURCES_FILE, paths.BASE_PARAMETERS_FILE]
    tables_ = [paths.REPO_ROOT / table.file for table in data.parameter_set.tables.values()]
    prepared = tmp_path / web_start.FILE_NAME
    prepared.write_bytes(web_start.prepared(files, tables_, data.sources))
    script = (
        "import sys, pathlib\n"
        "from ahv_model import web_export, web_start\n"
        "web_start.use(pathlib.Path(sys.argv[1]).read_bytes())\n"
        'sys.stdout.write(web_export.calculate_json(\'{"based_on": "base", "values": {}}\'))\n'
    )
    command = [sys.executable, "-c", script, str(prepared)]
    done = subprocess.run(command, capture_output=True, text=True, check=True, encoding="utf-8")
    assert done.stdout == web_export.calculate_json('{"based_on": "base", "values": {}}')
