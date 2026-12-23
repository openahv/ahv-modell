"""The words beside the inserted numbers of the method report (``src/ahv_model/docs_claims.py``)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from ahv_model.docs_claims import (
    ClaimError,
    check_claims,
    load_claims,
    number_of,
    sentences_missing,
    size_and_sign,
)

VARIABLES = {
    "validation": {
        "gap": "0,34",
        "gap_signed": "−0,34",
        "largest": "+1,10 %",
        "year": "2040",
        "last_year": "2040",
        "million": "1’490",
        "lever": "Strukturfaktor nach 2040 (fest)",
        "own": "Strukturfaktor nach 2040 (fest)",
    }
}
SENTENCE = "liegt 0,34 Prozent unter der Rechnung"


def claims_file(
    folder: Path, *conditions: str, chapter: str = f"Das Modell\n{SENTENCE}.\n"
) -> Path:
    """A chapter with one sentence and the file with its conditions."""
    (folder / "kapitel.qmd").write_text(chapter, encoding="utf-8")
    path = folder / "zahl_und_wort.yaml"
    entry = {"satz": SENTENCE, "gilt": list(conditions)}
    path.write_text(json.dumps({"kapitel.qmd": [entry]}), encoding="utf-8")  # JSON is YAML
    return path


def test_numbers_are_read_as_the_reader_sees_them() -> None:
    assert number_of("−0,34") == -0.34
    assert number_of("1’490") == 1490
    assert number_of("+1,10 %") == 1.1
    assert number_of("Lebenserwartung (BFS tief / hoch)") is None


def test_a_number_stands_with_and_without_its_sign() -> None:
    assert size_and_sign("gap", -0.344) == {"gap": "0,34", "gap_signed": "−0,34"}
    assert size_and_sign("gap", 12.31, 1) == {"gap": "12,3", "gap_signed": "+12,3"}
    # What rounds to zero is neither above nor below: a condition on the sign fails.
    assert size_and_sign("gap", 0.004) == {"gap": "0,00", "gap_signed": "0,00"}


@pytest.mark.parametrize(
    "condition",
    [
        "validation.gap_signed < 0",
        "validation.gap_signed < 0 < validation.largest",
        "|validation.gap_signed| = 0.34",
        "|validation.gap_signed| < |validation.largest|",
        "validation.million = 1490",
        "validation.year = validation.last_year",
        "validation.year >= 2040",
        "validation.lever = validation.own",
        "validation.lever = «Strukturfaktor nach 2040 (fest)»",
    ],
)
def test_a_condition_that_holds_lets_the_build_go_on(tmp_path: Path, condition: str) -> None:
    assert check_claims(VARIABLES, claims_file(tmp_path, condition)) == 1


@pytest.mark.parametrize(
    ("condition", "message"),
    [
        ("validation.gap_signed > 0", "stimmt nicht (validation.gap_signed = −0,34)"),
        ("validation.largest < validation.gap_signed", "stimmt nicht"),
        ("validation.year < 2040", "stimmt nicht"),
        ("validation.lever < validation.own", "stimmt nicht"),
        ("validation.lever = «Lebenserwartung»", "stimmt nicht"),
        ("validation.gone > 0", "unbekannt ist validation.gone"),
        ("validation.gap_signed", "vergleicht nichts"),
    ],
)
def test_a_condition_that_fails_stops_the_build_and_names_the_sentence(
    tmp_path: Path, condition: str, message: str
) -> None:
    with pytest.raises(ClaimError) as error:
        check_claims(VARIABLES, claims_file(tmp_path, condition))
    assert f"kapitel.qmd, «{SENTENCE}»: " in str(error.value)
    assert message in str(error.value)


def test_every_problem_is_named_at_once(tmp_path: Path) -> None:
    path = claims_file(tmp_path, "validation.gap_signed > 0", "validation.year = 2050")
    with pytest.raises(ClaimError) as error:
        check_claims(VARIABLES, path)
    assert str(error.value).count("stimmt nicht") == 2


def test_a_changed_sentence_asks_for_its_condition(tmp_path: Path) -> None:
    """The words and the condition belong together: a new sentence may need another condition."""
    path = claims_file(tmp_path, "validation.gap_signed < 0", chapter="Das Modell liegt darüber.")
    with pytest.raises(ClaimError, match="steht nicht mehr im Kapitel"):
        check_claims(VARIABLES, path)


def test_a_number_without_its_sign_needs_a_condition(tmp_path: Path) -> None:
    """Without one the build would not notice when «darunter» becomes «darüber»."""
    chapter = f"{SENTENCE}, genau {{{{< var validation.gap >}}}} Prozent."
    path = claims_file(tmp_path, "validation.year = 2040", chapter=chapter)
    with pytest.raises(ClaimError, match=r"fehlt eine Bedingung zu «validation\.gap_signed»"):
        check_claims(VARIABLES, path)
    path = claims_file(tmp_path, "validation.gap_signed < 0", chapter=chapter)
    assert check_claims(VARIABLES, path) == 1


def test_every_sentence_of_the_file_stands_in_its_chapter() -> None:
    """The build checks the numbers; this one needs no run and finds a changed sentence at once."""
    assert load_claims()
    assert sentences_missing() == []
