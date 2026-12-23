"""Check that the words of the method report still fit the numbers beside them.

``ahv build-docs`` inserts the numbers of the chapters from ``docs/_variables.yml``. The words
beside them are typed: «darunter», «am meisten 2032», «ausserhalb liegt nur 2040». When the model
changes, a number can change its sign or its rank while the word stays, and the sentence says the
opposite. So :data:`CLAIMS_FILE` holds, per chapter, the words of such a sentence (``satz``) and
what the numbers must fulfil for them (``gilt``):

.. code-block:: yaml

    validierung.qmd:
      - satz: "Mio. Franken über der Rechnung"
        gilt: validation.back_expenditure_2025_mio_signed > 0

:func:`check_claims` reads the file at the end of the build and stops it if one of them does not
hold (Entscheid G-4.6 (Jede Zahl aus einem Lauf)). It also stops if the words no longer stand in the
chapter: whoever changes the sentence looks at its condition as well.

A condition compares variables and numbers, also in a chain: ``0 < validation.a < validation.b``.
``|…|`` is the absolute value. ``=`` also compares texts, such as the label of an assumption,
with another variable or with a text in guillemets: ``longterm.lever_first = «Strukturfaktor»``.
``gilt`` holds one condition or a list of them. Compared are the numbers as the reader sees them,
after rounding: a sentence must not say «0,00 Prozent darüber».
"""

from __future__ import annotations

import operator
import re
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from ahv_model import paths
from ahv_model.formatting import format_number, format_signed
from ahv_model.texts import text
from ahv_model.yaml_io import read_yaml

CLAIMS_FILE = paths.DOCS_DIR / "methodenbericht" / "zahl_und_wort.yaml"
"""The sentences of the chapters whose words depend on a sign or a rank, with their conditions."""

SIGNED = "_signed"
"""Ending of the key that holds the same number with its sign (:func:`size_and_sign`)."""

CITED = re.compile(r"\{\{<\s*var\s+([\w.]+)\s*>\}\}")
"""A variable in the text of a chapter."""
OPERATOR = re.compile(r"\s(<=|>=|<|>|=)\s")
COMPARISONS = {
    "<": operator.lt,
    "<=": operator.le,
    ">": operator.gt,
    ">=": operator.ge,
}


class ClaimError(ValueError):
    """A sentence of a chapter does not fit the numbers beside it any more."""


@dataclass(frozen=True)
class Claim:
    """Words of a chapter and what the numbers beside them must fulfil.

    Attributes
    ----------
    chapter : str
        File name of the chapter, in the folder of :data:`CLAIMS_FILE`.
    sentence : str
        The words, as they stand in the chapter; a line break counts as a space.
    conditions : tuple of str
        The conditions, all of which must hold.
    """

    chapter: str
    sentence: str
    conditions: tuple[str, ...]


def size_and_sign(key: str, value: float, decimals: int = 2) -> dict[str, str]:
    """A number without its sign, for a sentence that says the direction, and the same with it.

    A chapter that cites ``key`` must have a condition on ``key_signed`` (:func:`check_claims`).

    Parameters
    ----------
    key : str
        Key of the variable, without the group.
    value : float
        The number in the unit of the text, with its sign.
    decimals : int, optional
        Digits after the decimal comma, by default 2.

    Returns
    -------
    dict of str to str
        ``key`` -> the size, ``key_signed`` -> the number with ``+`` or ``−``.
    """
    return {
        key: format_number(abs(value), decimals),
        f"{key}{SIGNED}": format_signed(value, decimals),
    }


def number_of(shown: str) -> float | None:
    """The value of a number as the report writes it, e.g. ``−0,34``, ``1’490`` or ``+1,10 %``.

    Parameters
    ----------
    shown : str
        The value of a variable.

    Returns
    -------
    float or None
        The number; ``None`` for a text such as the label of an assumption.
    """
    plain = shown.removesuffix("%").strip().replace("’", "").replace("−", "-").replace(",", ".")
    try:
        return float(plain)
    except ValueError:
        return None


def load_claims(path: Path = CLAIMS_FILE) -> list[Claim]:
    """The sentences and their conditions.

    Parameters
    ----------
    path : pathlib.Path, optional
        The file, :data:`CLAIMS_FILE` by default.

    Returns
    -------
    list of Claim
        In the order of the file.
    """
    claims = []
    for chapter, entries in read_yaml(path).items():
        for entry in entries:
            held = entry["gilt"]
            conditions = (held,) if isinstance(held, str) else tuple(held)
            claims.append(Claim(chapter, " ".join(entry["satz"].split()), conditions))
    return claims


def sentences_missing(path: Path = CLAIMS_FILE) -> list[str]:
    """The sentences of the file that do not stand in their chapter any more.

    Parameters
    ----------
    path : pathlib.Path, optional
        The file, :data:`CLAIMS_FILE` by default; the chapters stand in the same folder.

    Returns
    -------
    list of str
        One message per sentence.
    """
    return [
        text("docs_claim_sentence_missing", chapter=claim.chapter, sentence=claim.sentence)
        for claim in load_claims(path)
        if claim.sentence not in _words(path.parent / claim.chapter)
    ]


def check_claims(variables: Mapping[str, Mapping[str, str]], path: Path = CLAIMS_FILE) -> int:
    """Stop if a sentence of a chapter does not fit the numbers beside it.

    Parameters
    ----------
    variables : dict of str to dict
        The groups of ``docs/_variables.yml`` with their values as text.
    path : pathlib.Path, optional
        The file with the conditions, :data:`CLAIMS_FILE` by default; the chapters stand in the
        same folder.

    Returns
    -------
    int
        Number of conditions that hold.

    Raises
    ------
    ClaimError
        If a condition does not hold, names an unknown variable or compares nothing, if its
        sentence is missing in the chapter, or if a chapter cites a number without its sign and has
        no condition on the sign. The message names every such case with its numbers.
    """
    values = {
        f"{group}.{key}": shown for group, keys in variables.items() for key, shown in keys.items()
    }
    problems = sentences_missing(path)
    held = 0
    named: dict[str, str] = {}
    for claim in load_claims(path):
        for condition in claim.conditions:
            named[claim.chapter] = named.get(claim.chapter, "") + f" {condition} "
            problem = _problem_of(condition, values)
            if problem is None:
                held += 1
            else:
                problems.append(f"{claim.chapter}, «{claim.sentence}»: {problem}")
    for chapter in sorted(path.parent.glob("*.qmd")):
        conditions = set(re.findall(r"[a-z_]+\.\w+", named.get(chapter.name, "")))
        for key in sorted(set(CITED.findall(chapter.read_text(encoding="utf-8")))):
            signed = f"{key}{SIGNED}"
            if signed in values and signed not in conditions:
                missing = text("docs_claim_missing", name=key, signed=signed)
                problems.append(f"{chapter.name}: {missing}")
    if problems:
        raise ClaimError(text("docs_claims_broken", problems="\n  ".join(problems)))
    return held


def _words(chapter: Path) -> str:
    """The text of a chapter on one line."""
    return " ".join(chapter.read_text(encoding="utf-8").split())


def _problem_of(condition: str, values: Mapping[str, str]) -> str | None:
    """What is wrong with one condition, or ``None`` if it holds."""
    parts = OPERATOR.split(condition)
    if len(parts) < 3:
        return text("docs_claim_without_comparison", claim=condition)
    names = [part.strip() for part in parts[::2]]
    unknown = [name.strip("|") for name in names if _value_of(name, values) is None]
    if unknown:
        return text("docs_claim_unknown", claim=condition, names=", ".join(unknown))
    terms = [_value_of(name, values) for name in names]
    if all(_holds(*pair) for pair in zip(terms, parts[1::2], terms[1:], strict=False)):
        return None
    shown = {name.strip("|"): values.get(name.strip("|")) for name in names}
    return text(
        "docs_claim_wrong",
        claim=condition,
        values=", ".join(f"{name} = {value}" for name, value in shown.items() if value),
    )


def _value_of(name: str, values: Mapping[str, str]) -> float | str | None:
    """The number of a term, the text of a variable that is none, ``None`` if it is unknown."""
    if name.startswith("«"):
        return name.strip("«»")
    bare = name.strip("|")
    shown = values.get(bare)
    number = number_of(bare.replace(".", ",") if shown is None else shown)
    if number is None:
        return shown
    return abs(number) if name.startswith("|") else number


def _holds(left: float | str | None, sign: str, right: float | str | None) -> bool:
    if sign == "=":
        return left == right
    if not isinstance(left, float) or not isinstance(right, float):
        return False
    return bool(COMPARISONS[sign](left, right))
