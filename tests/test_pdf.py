"""Command ``ahv pdf``: the chapter «Unklarheiten und Streitpunkte» as PDF through Quarto, with the
index of the decisions (Entscheid L-3.4)."""

import re
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from ahv_model import paths
from ahv_model.cli import GENERATED, PDF_HEADER, VARIABLE, main, pdf_tables
from ahv_model.decisions import anchor, load_catalog
from ahv_model.docs_decisions import decision_index, github_links, repository_url

CHAPTER = "# Kapitel\n\nWert {{< var group.number >}} und {{< var group.text >}}.\n\n"
TABLE = "| A | B |\n|---|---|\n| 1 | 2 |\n"


@pytest.fixture
def docs(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A small report folder with the chapter, a generated table and the variables."""
    folder = tmp_path / "docs"
    (folder / "methodenbericht").mkdir(parents=True)
    (folder / "_generated").mkdir()
    (folder / "methodenbericht" / "unklarheiten.qmd").write_text(
        CHAPTER + "{{< generated table.md >}}\n", encoding="utf-8"
    )
    (folder / "_generated" / "table.md").write_text(TABLE, encoding="utf-8")
    (folder / "_variables.yml").write_text(
        'group:\n  number: 7\n  text: "+1,5 %"\n', encoding="utf-8"
    )
    monkeypatch.setattr(paths, "DOCS_DIR", folder)
    return folder


def with_quarto(monkeypatch: pytest.MonkeyPatch, returncode: int = 0) -> dict[str, Any]:
    """Quarto is installed; ``subprocess.run`` and ``ahv build-docs`` only note their calls."""
    calls: dict[str, Any] = {"order": []}

    def run(command: list[str], **options: Any) -> SimpleNamespace:
        calls["command"] = command
        calls["order"].append("quarto")
        return SimpleNamespace(returncode=returncode)

    monkeypatch.setattr("shutil.which", lambda name: "/opt/quarto/bin/quarto")
    monkeypatch.setattr("subprocess.run", run)
    monkeypatch.setattr(
        "ahv_model.docs_build.build_docs", lambda *args, **options: calls["order"].append("build")
    )
    return calls


def test_the_command_writes_the_generated_parts_first_then_renders_with_typst(
    docs: Path, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    calls = with_quarto(monkeypatch)
    out = tmp_path / "ausgabe" / "unklarheiten.pdf"
    assert main(["pdf", "--out", str(out)]) == 0
    source = out.with_suffix(".qmd")
    assert calls["order"] == ["build", "quarto"]
    assert calls["command"] == ["/opt/quarto/bin/quarto", "render", str(source), "--to", "typst"]
    assert f"PDF gespeichert: {out}" in capsys.readouterr().out


def test_the_document_resolves_both_shortcodes_and_asks_for_typst_in_a4(
    docs: Path, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    with_quarto(monkeypatch)
    out = tmp_path / "unklarheiten.pdf"
    assert main(["pdf", "--out", str(out)]) == 0
    document = out.with_suffix(".qmd").read_text(encoding="utf-8")
    assert document.startswith(PDF_HEADER)
    assert "typst:" in document and "papersize: a4" in document
    assert "Wert 7 und +1,5 %." in document
    assert TABLE in document
    assert "{{<" not in document


def test_the_default_file_is_out_unklarheiten_pdf(
    docs: Path, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    calls = with_quarto(monkeypatch)
    monkeypatch.chdir(tmp_path)
    assert main(["pdf"]) == 0
    assert calls["command"][2] == str(Path("out") / "unklarheiten.qmd")


def test_without_quarto_the_command_says_so_and_does_nothing_else(
    docs: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def forbidden(*args: Any, **options: Any) -> None:
        raise AssertionError("darf ohne Quarto nichts tun")

    monkeypatch.setattr("shutil.which", lambda name: None)
    monkeypatch.setattr("subprocess.run", forbidden)
    monkeypatch.setattr("ahv_model.docs_build.build_docs", forbidden)
    assert main(["pdf"]) == 1
    output = capsys.readouterr().out
    assert "FEHLER  Quarto ist nicht installiert" in output and "quarto.org" in output


def test_a_failing_quarto_gives_an_error_and_no_success_message(
    docs: Path, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    with_quarto(monkeypatch, returncode=1)
    assert main(["pdf", "--out", str(tmp_path / "x.pdf")]) == 1
    output = capsys.readouterr().out
    assert "Quarto konnte das PDF nicht erzeugen" in output and "gespeichert" not in output


def test_a_missing_variable_or_file_is_reported_before_quarto_runs(
    docs: Path, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    calls = with_quarto(monkeypatch)
    (docs / "_generated" / "table.md").unlink()
    assert main(["pdf", "--out", str(tmp_path / "x.pdf")]) == 1
    (docs / "_generated" / "table.md").write_text(TABLE, encoding="utf-8")
    (docs / "_variables.yml").write_text("group:\n  number: 7\n", encoding="utf-8")
    assert main(["pdf", "--out", str(tmp_path / "x.pdf")]) == 1
    assert "Kapitel nicht vollständig" in capsys.readouterr().out
    assert "quarto" not in calls["order"]


def test_the_real_chapter_uses_only_the_two_shortcodes_the_command_resolves() -> None:
    chapter = (paths.DOCS_DIR / "methodenbericht" / "unklarheiten.qmd").read_text(encoding="utf-8")
    assert GENERATED.findall(chapter) and VARIABLE.findall(chapter)
    left = VARIABLE.sub("", GENERATED.sub("", chapter))
    assert re.findall(r"\{\{<.*?>\}\}", left) == []


def test_pdf_tables_give_text_columns_room_and_keep_number_columns_narrow() -> None:
    document = (
        "Text davor\n"
        "| Annahme | Wert |\n"
        "|---|---:|\n"
        "| Eine lange Bezeichnung einer Annahme mit vielen Wörtern | 1,5 |\n"
        "| Kurz | 12,25 |\n"
    )
    lines = pdf_tables(document).splitlines()
    assert lines[0] == "Text davor"
    first, second = lines[2].strip("|").split("|")
    assert len(first) > len(second) >= 3
    assert second.endswith(":") and not first.startswith(":")


def test_pdf_tables_let_long_identifiers_break_and_leave_other_text() -> None:
    document = "Kein `code_ausserhalb` einer Tabelle\n\n| Satz | Datei |\n|---|---|\n| A | `a_b_c.yaml` |\n"
    lines = pdf_tables(document).splitlines()
    assert lines[0] == "Kein `code_ausserhalb` einer Tabelle"
    assert lines[4] == "| A | a\\_\u200bb\\_\u200bc.yaml |"


def test_the_pdf_tables_are_smaller_than_the_text() -> None:
    assert "#show table: set text(size: 7pt)" in PDF_HEADER


def test_a_link_widens_its_column_only_by_its_text() -> None:
    address = (
        "https://github.com/openahv/ahv-modell/blob/main/docs/entscheidungen/V-1-grundsaetze.md"
    )
    document = (
        "| Entscheid | Titel |\n"
        "|---|---|\n"
        f"| [V-1.3]({address}#v-1-3) | Die Vergangenheit prüft, sie eicht nicht |\n"
    )
    first, second = pdf_tables(document).splitlines()[1].strip("|").split("|")
    assert len(first) < len(second)


def test_the_index_names_every_decision_of_the_catalog_with_its_anchor_on_github() -> None:
    catalog, problems = load_catalog(paths.REPO_ROOT)
    assert problems == []
    index = decision_index()
    rows = [line for line in index.splitlines() if line.startswith("| [")]
    assert len(rows) == len(catalog)
    for code, decision in catalog.items():
        link = f"[{code}]({repository_url()}/blob/main/{decision.page}#{anchor(code)})"
        assert f"| {link} | {decision.title} |" in rows


def test_links_to_the_catalog_lead_to_github_and_others_stay() -> None:
    document = (
        "[Entscheid V-1.3 (Titel)](../entscheidungen/V-1-grundsaetze.md#v-1-3), "
        "[Katalog](../entscheidungen/V-1-grundsaetze.md), [Validierung](validierung.qmd#sec-x)"
    )
    page = f"{repository_url()}/blob/main/docs/entscheidungen/V-1-grundsaetze.md"
    assert github_links(document) == (
        f"[Entscheid V-1.3 (Titel)]({page}#v-1-3), [Katalog]({page}), "
        "[Validierung](validierung.qmd#sec-x)"
    )


def test_every_dispute_of_the_chapter_names_its_decision() -> None:
    """Entscheid L-3.4: each section on a dispute links the decision it belongs to."""
    chapter = (paths.DOCS_DIR / "methodenbericht" / "unklarheiten.qmd").read_text(encoding="utf-8")
    sections = re.split(r"\n(?=#{2,3} )", chapter)
    disputes = [s for s in sections if s.startswith(("## Streitpunkt", "### "))]
    assert len(disputes) > 10
    without = [s.splitlines()[0] for s in disputes if "](../entscheidungen/" not in s]
    assert without == []


def test_the_chapter_ends_with_the_index_of_the_decisions() -> None:
    chapter = (paths.DOCS_DIR / "methodenbericht" / "unklarheiten.qmd").read_text(encoding="utf-8")
    assert chapter.rstrip().endswith("{{< generated decision-index.md >}}")
