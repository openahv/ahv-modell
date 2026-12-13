"""Text catalogue: every key is used, every used key exists, no German text in the code of the
modules that show texts (Entscheid G-2.2 (Textkatalog und Übersetzung))."""

import ast
import re
from pathlib import Path

import pytest

from ahv_model import paths
from ahv_model.texts import TextError, catalogue, text

SOURCE_DIR = paths.REPO_ROOT / "src" / "ahv_model"


def imports_text(tree: ast.Module) -> bool:
    """True if a module imports ``text`` from the catalogue: it shows texts to readers."""
    return any(
        isinstance(node, ast.ImportFrom)
        and node.module == "ahv_model.texts"
        and any(alias.name == "text" for alias in node.names)
        for node in ast.walk(tree)
    )


CODE_WITHOUT_GERMAN = tuple(
    sorted(
        path.relative_to(SOURCE_DIR).as_posix()
        for path in SOURCE_DIR.rglob("*.py")
        if imports_text(ast.parse(path.read_text(encoding="utf-8")))
    )
)
"""Modules that show texts (every module that imports ``text``): their strings hold no German
text, it stands in the catalogue. The list follows the code; no one keeps it by hand."""
DATA_VALUES = {
    "docs_longterm.py": {"KI (Claude)"},
    "docs_finance.py": {r"(?<=\.)(?<!Mio\.)\s+(?=[A-ZÄÖÜ])"},
}
"""German values that the code hands to a schema or matches against data, and that no reader sees
as a text. «KI (Claude)» is a value of the field ``set_by``
(``parameters.SetBy``): the schema accepts this wording and no other. The pattern splits the German
descriptions of ``parameters/base.yaml`` into sentences (``description_sentence``): «Mio.» is an
abbreviation of the data, not a text of the output."""
IDENTIFIER = re.compile(r"[a-z0-9]+(_[a-z0-9]+)+(\.[a-z]+)?")
"""A name in snake case (``price_basis``) or the file name of one (``scenario_name.yaml``) is a
column, a key or a file, not a text a reader sees."""
GERMAN_WORDS = {
    "und", "oder", "der", "die", "das", "den", "dem", "nach", "von", "vom", "für", "mit",
    "ohne", "jahr", "jahre", "jahren", "szenario", "prozent", "franken", "personen", "alter",
    "männer", "frauen", "basis", "referenz", "tief", "hoch", "annahme", "annahmen", "ende",
    "eigene", "fortschreibung", "bevölkerung", "fonds", "ausgaben", "beiträge", "folie",
    "quelle", "wert", "werte", "art", "seite", "weitere", "nicht", "ist", "sind", "mio", "mrd",
    "bis", "ja", "nein", "im", "gegen", "keine", "keinen", "je", "zu", "aus", "auf", "bei", "als",
    "wie", "des", "ein", "eine", "einer", "einen", "auch", "zur", "zum", "beim", "wird", "werden",
    "kein", "mal", "abweichung", "entscheid", "rechnung", "laufende", "preise", "gesamt",
}  # fmt: skip
"""Words that must not stand in a string of the code; the catalogue holds them."""


def modules() -> list[tuple[Path, ast.Module]]:
    return [
        (path, ast.parse(path.read_text(encoding="utf-8"))) for path in SOURCE_DIR.rglob("*.py")
    ]


def keys_used_in(tree: ast.Module) -> list[ast.expr]:
    """First argument of every call of ``text(...)`` in a module that imports ``text``."""
    if not imports_text(tree):
        return []
    return [
        node.args[0]
        for node in ast.walk(tree)
        if isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id == "text"
        and node.args
    ]


def test_every_key_used_in_the_code_is_a_fixed_string_in_the_catalogue() -> None:
    entries = catalogue()
    used = [arg for _, tree in modules() for arg in keys_used_in(tree)]
    assert len(used) > 50  # the scan finds the calls
    for arg in used:
        assert isinstance(arg, ast.Constant) and isinstance(arg.value, str), ast.dump(arg)
        assert arg.value in entries, f"Schlüssel «{arg.value}» fehlt im Katalog"


def test_every_key_of_the_catalogue_is_used() -> None:
    used = {
        arg.value
        for _, tree in modules()
        for arg in keys_used_in(tree)
        if isinstance(arg, ast.Constant)
    }
    assert set(catalogue()) - used == set()


def string_literals(tree: ast.Module) -> list[str]:
    """Strings of the code without docstrings (any string standing alone as a statement)."""
    docstrings = {
        id(node.value)
        for node in ast.walk(tree)
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant)
    }
    return [
        node.value
        for node in ast.walk(tree)
        if isinstance(node, ast.Constant)
        and isinstance(node.value, str)
        and id(node) not in docstrings
    ]


def test_the_modules_that_show_texts_are_found() -> None:
    assert {"cli.py", "compare.py", "charts.py", "slides.py", "scenarios.py"} <= set(
        CODE_WITHOUT_GERMAN
    )


@pytest.mark.parametrize("name", CODE_WITHOUT_GERMAN)
def test_no_german_text_stands_in_the_code_of_the_modules_that_show_texts(name: str) -> None:
    tree = ast.parse((SOURCE_DIR / name).read_text(encoding="utf-8"))
    literals = string_literals(tree)
    assert len(literals) > 10  # the scan finds the strings
    for literal in literals:
        if literal in DATA_VALUES.get(name, set()):
            continue
        assert not re.search("[äöüÄÖÜß]", literal), literal
        if IDENTIFIER.fullmatch(literal):
            continue
        words = {word.lower() for word in re.findall(r"[A-Za-zäöüÄÖÜß]+", literal)}
        assert not words & GERMAN_WORDS, (literal, words & GERMAN_WORDS)


def test_every_exempt_value_still_stands_in_its_module() -> None:
    for name, values in DATA_VALUES.items():
        assert name in CODE_WITHOUT_GERMAN
        literals = string_literals(ast.parse((SOURCE_DIR / name).read_text(encoding="utf-8")))
        assert values <= set(literals), (name, values - set(literals))


def test_the_scan_skips_docstrings() -> None:
    tree = ast.parse('name = "Fonds in Prozent"\n"""docstring der Fonds"""\n')
    assert string_literals(tree) == ["Fonds in Prozent"]


def test_the_scan_takes_a_name_in_snake_case_for_no_text() -> None:
    assert IDENTIFIER.fullmatch("price_basis")
    assert IDENTIFIER.fullmatch("alternative_ohne_mwst.yaml")
    assert not IDENTIFIER.fullmatch("Fonds in Prozent.yaml")
    assert not IDENTIFIER.fullmatch("Fonds_in_Prozent")
    assert not IDENTIFIER.fullmatch("basis")


# --------------------------------------------------------------------------------------
# The function text()
# --------------------------------------------------------------------------------------


def test_text_fills_placeholders() -> None:
    assert text("year") == "Jahr"
    assert text("scenario_low") == "BFS tief"
    assert text("deviation_tolerance", value="0,5") == "Toleranz ±0,5 %"


def test_text_keeps_the_placeholders_of_plotly_in_hover_texts() -> None:
    hover = text("hover_line", label="BFS tief", number_format=",.0f", unit="Mio. Franken")
    assert hover == "BFS tief, %{x}: %{y:,.0f} Mio. Franken<extra></extra>"


def test_a_missing_key_is_an_error_with_a_message() -> None:
    with pytest.raises(TextError, match=r"«kein_solcher_schluessel» fehlt im Katalog de\.yaml"):
        text("kein_solcher_schluessel")


def test_a_missing_value_for_a_placeholder_is_an_error_with_a_message() -> None:
    with pytest.raises(TextError, match=r"«continuation_after_bsv».*'year'"):
        text("continuation_after_bsv", continuation="x")


def test_the_credits_note_has_the_short_wording_of_the_decision() -> None:
    decision = (paths.DOCS_DIR / "entscheidungen" / "C-3-hoehe-der-altersrenten.md").read_text(
        encoding="utf-8"
    )
    short = " ".join(decision.split()).split("Kurzform: «")[1].split("»")[0]
    assert text("credits_note") == short


def test_the_note_after_2040_has_the_wording_of_the_decision() -> None:
    """Decision D-4.7 orders the note on every evaluation after 2040 but gives no literal wording.
    The catalogue holds one fixed sentence for it."""
    decision = (paths.DOCS_DIR / "entscheidungen" / "D-4-abgleich-mit-dem-bsv.md").read_text(
        encoding="utf-8"
    )
    assert "als Hinweis bei jeder Auswertung nach 2040" in " ".join(decision.split())
    assert text("note_after_bsv", year=2040) == (
        "Werte nach 2040: Der Abgleich mit dem BSV ist nicht erfüllt; das Modell ist mit "
        "ausgewiesener Abweichung abgenommen. Siehe Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)."
    )
