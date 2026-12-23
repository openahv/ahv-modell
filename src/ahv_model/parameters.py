r"""Parameter schema: load, check and resolve the assumptions of the model.

Every assumption of the model is a *parameter* in a YAML file (``parameters/base.yaml``).
A parameter carries everything a reader needs to judge it: label and explanation in plain
German, unit, kind, value or time path, values in the scenarios low and high, slider range
for the website, sources with the location of each value and a rationale. The schema follows
Entscheid Q-2.1 (Arten von Parametern); the location of each value in its source follows
Entscheid Q-1.7 (Fundstelle je Wert). The rules below are
also shown to readers in the chapter ``docs/methodenbericht/parameter.qmd`` of the method
report.

A parameter is rejected when

* it has no source, cites an unknown source ID, or cites only example sources,
* a source reference lacks a usable location of the value in the source (``at``: table,
  page or cell, with a number or a word such as «Tabelle», «Seite», «Art.»),
* a value (base, and low or high unless it is ``base``) is not covered by a reference: a
  reference without ``for`` covers the base value, ``for: [low, high]`` covers the scenario
  values,
* it is of kind ``official`` and a value is not covered by an official source (dataset,
  publication or law of an official publisher, see :meth:`SourceRegistry.is_official`),
* it is of kind ``assumption`` or ``calibration`` and cites no decision of ours or does not say
  who set it (``set_by``, Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)),
* it gives only one of the scenario values ``low`` and ``high`` (both or ``{}``; ``base``
  means "same as the base value"), or gives a scenario value that equals the base value in
  every model year instead of writing ``base``,
* a number is not a number (``true``, ``"0.5"``), a support year is written twice or a time
  path is empty,
* its value, a point of its time path or a scenario value lies outside the slider range,
* it has no slider (the law of the base year) but a time path or scenario values
  (Entscheid Q-2.10 (Regler und Reglerbereiche)),
* it is official without a law as source and names no ``horizon``, it has a support year after
  its horizon, or the assumption that continues it does not fit: another unit, or a support year
  inside the official range (Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)).

A scenario file is checked by :func:`load_scenario`.

Time paths: values are given for support years. Between two support years the value is
interpolated linearly, before the first and after the last support year it stays constant
(Entscheid Q-2.3 (Verlauf zwischen und ausserhalb der Stützjahre); equation ``eq-zeitpfad`` in
``docs/methodenbericht/f-unsicherheit.qmd``):

.. math::

    x(t) = x(t_i) + \frac{t - t_i}{t_{i+1} - t_i}\,\bigl(x(t_{i+1}) - x(t_i)\bigr)
    \quad\text{for } t_i \le t \le t_{i+1}

Rates are written as decimal fractions (0.02 = 2 %), as in the models of the Policy
Simulation Library (Entscheid Q-2.2 (Schreibweise der Werte und Einheiten)).
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from enum import StrEnum
from itertools import pairwise
from pathlib import Path
from typing import Annotated, Any, Literal, Self

import numpy as np
import pandas as pd
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    Strict,
    ValidationError,
    field_validator,
    model_validator,
)

from ahv_model.developments import Supports, deviation, staged_reform_path
from ahv_model.numerics import ROUNDING_TOLERANCE
from ahv_model.sources import ID_PATTERN, SourceKind, SourceRegistry
from ahv_model.yaml_io import YamlError, read_yaml

Number = Annotated[float, Strict()]
"""A number. ``true``, ``false`` and quoted numbers such as ``"0.5"`` are rejected."""

Year = Annotated[int, Strict()]
"""A support year, written as a whole number (not ``"2025"``)."""

TimePath = Annotated[dict[Year, Number], Field(min_length=1)]
"""Support years and values, e.g. ``{2025: 1.29, 2055: 1.45}``; at least one."""

ValueSpec = float | dict[int, float]
"""A constant value or a time path (after validation)."""

BASE = "base"
"""Name of the base scenario: the value written in the parameter itself."""

OFFICIAL_SCENARIOS = ("low", "high")
"""Scenarios defined inside each parameter (Tief, Hoch). The base is the parameter value."""

SAME_AS_BASE = "base"
"""Scenario value that means "same as the base value" (``scenarios: {low: 0.4, high: base}``)."""

WHOLE_NUMBER_UNITS = ("Jahr", "Jahre", "Paare")
"""Units of the parameters that the model reads as whole numbers: a calendar year, an age or a
number of years, a number of pairs. A note in brackets after the unit does not count: «Jahre
(Alter am 31. Dezember)» is «Jahre». See :attr:`Parameter.takes_whole_steps`."""

Coverage = Literal["base", "low", "high"]
"""A value of a parameter that a source reference can cover."""

LOCATION_WORDS = re.compile(
    r"(?<!\w)(tabelle|tab\.|tableau|table|blatt|sheet|feuille|seite|s\.|page|p\.|zeile|row|"
    r"ligne|spalte|column|colonne|zelle|cell|cellule|art\.|artikel|article|abs\.|absatz|al\.|"
    r"ziff\.|ziffer|bst\.|abschnitt|section|kapitel|chapter|chapitre|anhang|annexe|appendix|"
    r"grafik|graphique|figure|abbildung|rz\.|randziffer|fussnote|anmerkung)(?!\w)",
    re.IGNORECASE,
)
"""Words that make a location without a number specific enough (e.g. «Abschnitt Entscheid»)."""


class ParameterKind(StrEnum):
    """Where the value of a parameter comes from (Entscheid Q-2.1 (Arten von Parametern))."""

    OFFICIAL = "official"
    """Published by a federal office or set by law."""
    ASSUMPTION = "assumption"
    """Set by us, with a rationale and a decision (e.g. a path beyond the official horizon)."""
    CALIBRATION = "calibration"
    """Factor that aligns the model with official projections; always shown, with a decision."""


SetBy = Literal["KI (Claude)", "Projekt OpenAHV"]
"""Who set an assumption or a calibration (Entscheid Q-2.9).

«KI (Claude)»: set by the AI that built the model (Claude), after research and professional
practice, with the reasons in the decision that the parameter cites; replaceable by a slider or a
scenario file. «Projekt OpenAHV»: a decision of the people of the project. An official value has
no ``set_by``; its source says where it comes from.
"""

SET_BY_REQUIRED = (ParameterKind.ASSUMPTION, ParameterKind.CALIBRATION)
"""Kinds that must say who set them; an official value is set by its source."""


def set_by_problem(kind: ParameterKind, set_by: str | None) -> str | None:
    """Find a problem if ``set_by`` is missing for an assumption or given for another kind.

    An assumption or a calibration says who set it; an official value does not, its source
    says where it comes from (Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)).

    Parameters
    ----------
    kind : ParameterKind
        Kind of the parameter or of the deviation in a scenario file.
    set_by : str or None
        Value of the field ``set_by``; ``None`` if it is not given.

    Returns
    -------
    str or None
        A German message that names the problem, or ``None`` if the combination is allowed.
    """
    if kind in SET_BY_REQUIRED and set_by is None:
        return (
            f"Art «{kind}» nennt, wer den Wert festgelegt hat: «set_by: KI (Claude)» oder "
            "«set_by: Projekt OpenAHV» (Entscheid Q-2.9)"
        )
    if kind not in SET_BY_REQUIRED and set_by is not None:
        return f"«set_by» gibt es nur bei den Arten «assumption» und «calibration», nicht «{kind}»"
    return None


class ParameterError(ValueError):
    """A parameter or scenario file is invalid; the message lists every problem.

    Inconsistent inputs stop the run with such a message
    (Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)).
    """


class SiteRange(BaseModel):
    """How the website offers a slider, if not over its whole range.

    A slider of the website gives a possible result over its whole range, alone and together with
    the main other sliders; where an end of the range does not, the website offers a narrower
    range or, for a slider that only experts need, none (Entscheid Q-2.10 (Regler und
    Reglerbereiche)). Scenario files keep the whole range.

    Attributes
    ----------
    offered : bool
        Whether the website shows the slider at all.
    min : float | None
        Smallest value on the website, in the unit of the parameter; ``None``: that of the slider.
    max : float | None
        Largest value on the website, in the unit of the parameter; ``None``: that of the slider.
    reason : str
        Why the website offers less than the whole range.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    offered: bool = Field(default=True, description="Zeigt die Webseite den Regler?")
    min: Number | None = Field(default=None, description="Kleinster Wert auf der Webseite.")
    max: Number | None = Field(default=None, description="Grösster Wert auf der Webseite.")
    reason: str = Field(min_length=1, description="Warum die Webseite weniger anbietet.")


class Slider(BaseModel):
    """Range of the slider on the website. Every value of the parameter must lie inside.

    The range is chosen so that each end of the slider gives possible results
    (Entscheid Q-2.10 (Regler und Reglerbereiche)).

    Attributes
    ----------
    min : float
        Smallest value of the slider, in the unit of the parameter.
    max : float
        Largest value of the slider, in the unit of the parameter; greater than ``min``.
    step : float
        Step of the slider, in the unit of the parameter; positive and at most ``max - min``.
    site : SiteRange | None
        A narrower range on the website, or none at all; ``None``: the whole range.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    min: Number = Field(description="Kleinster Wert des Reglers.")
    max: Number = Field(description="Grösster Wert des Reglers.")
    step: Number = Field(gt=0, description="Schrittweite des Reglers.")
    site: SiteRange | None = Field(
        default=None,
        description="Engerer Bereich auf der Webseite oder kein Regler dort (Entscheid Q-2.10).",
    )

    @model_validator(mode="after")
    def _check_order(self) -> Self:
        if not self.min < self.max:
            raise ValueError(f"Regler: min ({self.min}) muss kleiner als max ({self.max}) sein")
        if self.step > self.max - self.min:
            raise ValueError("Regler: Schritt ist grösser als der ganze Bereich")
        low, high = self.site_range
        if not self.min <= low < high <= self.max:
            raise ValueError("Regler: Bereich der Webseite liegt nicht im Bereich des Reglers")
        return self

    @property
    def offered_on_site(self) -> bool:
        """Whether the website shows this slider."""
        return self.site is None or self.site.offered

    @property
    def site_range(self) -> tuple[float, float]:
        """Smallest and largest value on the website, in the unit of the parameter."""
        if self.site is None:
            return float(self.min), float(self.max)
        low = self.min if self.site.min is None else self.site.min
        high = self.max if self.site.max is None else self.site.max
        return float(low), float(high)

    def contains(self, value: float) -> bool:
        """Test whether a value lies inside the slider range.

        Parameters
        ----------
        value : float
            A value of the parameter, in its unit.

        Returns
        -------
        bool
            ``True`` if ``min <= value <= max``.
        """
        return self.min <= value <= self.max

    @property
    def in_whole_steps(self) -> bool:
        """Whether the slider starts at a whole number and moves in whole steps (1, 5, 100 …).

        Returns
        -------
        bool
            ``True`` if both ``min`` and ``step`` are whole numbers.
        """
        return float(self.min).is_integer() and float(self.step).is_integer()

    def on_step(self, value: float) -> bool:
        """Test whether a value is ``min + k · step`` for a whole number ``k``.

        Parameters
        ----------
        value : float
            A value of the parameter, in its unit.

        Returns
        -------
        bool
            Whether the slider can reach the value, up to a rounding rest of
            :data:`ahv_model.numerics.ROUNDING_TOLERANCE` of a step.
        """
        steps = (value - self.min) / self.step
        return abs(steps - round(steps)) <= ROUNDING_TOLERANCE * max(1.0, abs(steps))


class _VisibleCharacters(dict[int, str | None]):
    """Translation table of :func:`clean_location`: code point -> itself, a space or ``None``.

    Every character is looked up once and then kept. The tables of the model hold some four million
    characters of locations; looking up each one took most of the start of the calculator in the
    browser.
    """

    def __missing__(self, code: int) -> str | None:
        character = chr(code)
        category = unicodedata.category(character)
        if character in "\t\r\n" or category.startswith("Z"):
            shown: str | None = " "
        else:
            shown = None if category.startswith(("C", "M")) else character
        self[code] = shown
        return shown


_VISIBLE = _VisibleCharacters()


def clean_location(text: str) -> str:
    """Normalise the location of a value in its source.

    Applies Unicode normalisation NFKC, removes invisible, control, format and combining
    characters, turns every kind of space into a plain space and collapses runs of spaces.

    Parameters
    ----------
    text : str
        Location as written in the YAML file, e.g. ``"Blatt T1,  Zeile 12"``.

    Returns
    -------
    str
        The cleaned location; empty if nothing visible is left.
    """
    return " ".join(unicodedata.normalize("NFKC", text).translate(_VISIBLE).split())


class SourceRef(BaseModel):
    """A source of a value and the place where the value is found in it.

    Without the location a reader cannot check the number
    (Entscheid Q-1.7 (Fundstelle je Wert)).

    Attributes
    ----------
    id : str
        ID of the source in ``data/sources.yaml``.
    at : str or None
        Location of the value in the source: table, page or cell, with a number or a word such
        as «Tabelle», «Seite», «Art.». A whole number is read as a page or row number. Required
        for every real source (checked against the source register).
    covers : list of {"base", "low", "high"} or None
        Values this location is for; the YAML key is ``for``. Without it the location covers
        the base value only.
    """

    model_config = ConfigDict(extra="forbid", frozen=True, populate_by_name=True)

    id: str = Field(pattern=ID_PATTERN, description="Quellen-ID aus `data/sources.yaml`.")
    at: str | None = Field(
        default=None,
        description="Fundstelle in der Quelle: Tabelle, Seite oder Zelle, so genau, dass die "
        "Zahl auffindbar ist (mit einer Zahl oder einem Wort wie «Tabelle», «Seite», «Art.»). "
        "Pflicht.",
    )
    covers: list[Coverage] | None = Field(
        default=None,
        alias="for",
        min_length=1,
        description="Für welche Werte die Fundstelle gilt: `base`, `low`, `high`. Ohne Angabe "
        "nur für den Basiswert.",
    )

    @field_validator("at", mode="before")
    @classmethod
    def _location_text(cls, value: Any) -> Any:
        if isinstance(value, int) and not isinstance(value, bool):
            return str(value)  # «at: 12» means page or row 12
        return value

    @field_validator("at", mode="after")
    @classmethod
    def _check_location(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_location(value)
        if not cleaned:
            raise ValueError("«at» ist leer")
        if not (re.search(r"\d", cleaned) or LOCATION_WORDS.search(cleaned)):
            raise ValueError(
                f"Fundstelle «{cleaned}» zu ungenau: Tabelle, Seite oder Zelle nennen, "
                "z. B. «Blatt T1, Zeile 12» oder «Art. 34ter Abs. 2»"
            )
        return cleaned

    @field_validator("covers", mode="after")
    @classmethod
    def _check_covers(cls, value: list[str] | None) -> list[str] | None:
        if value is not None and len(set(value)) != len(value):
            raise ValueError("«for» nennt einen Wert doppelt")
        return value

    @property
    def coverage(self) -> set[str]:
        """The values this location is for.

        Returns
        -------
        set of str
            The names in ``for``; ``{"base"}`` if ``for`` is not given.
        """
        return set(self.covers) if self.covers else {BASE}


class Parameter(BaseModel):
    """One assumption of the model, with everything needed to judge it.

    Exactly one of ``value`` and ``path`` is given. Whoever reads the number can see its kind,
    unit, sources with location, and rationale (Entscheid Q-2.1 (Arten von Parametern)).

    Attributes
    ----------
    id : str
        Name in the code (English), key in the YAML file, e.g. ``fertility_rate``.
    label : str
        Name in German, as the website shows it.
    description : str
        Explanation in plain German: what the value means and what it does.
    unit : str
        Unit of the value, e.g. «Kinder pro Frau» or «Anteil (0,01 = 1 %)».
    kind : ParameterKind
        Official, assumption or calibration.
    value : float or None
        Constant value, in ``unit``.
    path : dict of int to float or None
        Time path ``{support year: value}``, values in ``unit``.
    scenarios : dict
        Values in the scenarios ``low`` and ``high``, each a number, a time path or ``"base"``
        ("same as the base"); both or ``{}`` (Entscheid Q-2.4 (Szenariowerte im Parameter)).
    slider : Slider or None
        Slider range for the website. It is missing for fixed parameters that describe the law
        of the base year: they have one value, no scenario values, and a scenario file may not
        give them a time path (Entscheid Q-2.10 (Regler und Reglerbereiche)).
    sources : list of SourceRef
        Sources with the location of each value; at least one, every value needs one.
    rationale : str
        Why this value and why this source.
    set_by : {"KI (Claude)", "Projekt OpenAHV"} or None
        Who set the assumption; required for assumptions and calibrations
        (Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)).
    horizon : int or None
        Official horizon: the last year for which the official source gives the value (BFS 2055,
        BSV 2040). Required for official values without a law as source
        (Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)).
    continues : str or None
        For assumptions: ID of the official parameter that this parameter continues after the
        horizon of that parameter.
    no_alternative : str or None
        Why an assumption has no alternative (no low and high value, no sensitivity range, no
        scenario file); the table «Alle Annahmen» shows the reason
        (Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)).
    measured : float or None
        For a development with support points: the last measured value, in the base year. The
        own path of a setting starts there, not at the official path (Entscheid Q-2.12). The
        value and its source stand in ``validation/reference/bfs_annahmen_1981_2025.csv``; a
        test compares the two.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(
        pattern=ID_PATTERN,
        description="Name im Code (Englisch), steht als Schlüssel in der YAML-Datei, "
        "z. B. `fertility_rate`.",
    )
    label: str = Field(
        min_length=1, description="Bezeichnung auf Deutsch, wie sie die Webseite zeigt."
    )
    description: str = Field(
        min_length=1, description="Erklärung in Klartext: was der Wert bedeutet und was er bewirkt."
    )
    unit: str = Field(
        min_length=1, description="Einheit, z. B. «Kinder pro Frau» oder «Anteil (0,01 = 1 %)»."
    )
    kind: ParameterKind = Field(
        description="Art: official (amtlich), assumption (Annahme) oder calibration (Kalibrierung)."
    )
    value: Number | None = Field(
        default=None, description="Konstanter Wert. Entweder `value` oder `path`."
    )
    path: TimePath | None = Field(
        default=None,
        description="Zeitpfad: Stützjahre und Werte. Dazwischen linear, davor und danach konstant.",
    )
    scenarios: dict[Literal["low", "high"], Number | TimePath | Literal["base"]] = Field(
        description="Werte in den Szenarien Tief (`low`) und Hoch (`high`), je als Zahl, "
        "Zeitpfad oder `base` («gleich wie Basis»). Entweder beide oder `{}` («in allen "
        "Szenarien gleich»)."
    )
    slider: Slider | None = Field(
        default=None,
        description="Reglerbereich: `min`, `max`, `step`. Fehlt bei festen Parametern, die das "
        "Recht des Basisjahres beschreiben: Sie sind kein Reformregler, haben nur einen Wert "
        "(`value`), und eine Szenariodatei darf ihnen keinen Zeitpfad geben (Entscheid Q-2.10).",
    )
    sources: list[SourceRef] = Field(
        min_length=1,
        description="Quellen mit Fundstelle, mindestens eine: `[{id: <quellen_id>, at: "
        "<Tabelle, Seite oder Zelle>, for: [base, low, high]}]`. Jeder Wert braucht eine.",
    )
    rationale: str = Field(
        min_length=1, description="Begründung: warum dieser Wert, warum diese Quelle."
    )
    set_by: SetBy | None = Field(
        default=None,
        description="Wer die Annahme festgelegt hat: «KI (Claude)» oder «Projekt OpenAHV». "
        "Pflicht für die Arten assumption und calibration (Entscheid Q-2.9).",
    )
    horizon: Year | None = Field(
        default=None,
        description="Amtlicher Horizont: letztes Jahr, für das die amtliche Quelle den Wert nennt "
        "(BFS: 2055, BSV: 2040). Pflicht für amtliche Werte ohne Gesetzesquelle. Danach gilt die "
        "Fortsetzung (`continues`) oder kein Wert.",
    )
    continues: str | None = Field(
        default=None,
        pattern=ID_PATTERN,
        description="Nur für Annahmen: ID des amtlichen Parameters, den dieser nach dessen "
        "Horizont fortsetzt, z. B. `total_fertility_rate`.",
    )
    no_alternative: str | None = Field(
        default=None,
        min_length=1,
        description="Warum es zu dieser Annahme keine Alternative gibt (keine Werte «tief» und "
        "«hoch», keine Bandbreite der Sensitivität, keine Szenariodatei). Die Tabelle «Alle "
        "Annahmen» zeigt den Grund (Entscheid L-2.1).",
    )

    measured: Number | None = Field(
        default=None,
        description="Nur für Entwicklungen mit Stützpunkten: der letzte gemessene Wert, im "
        "Basisjahr. Der eigene Weg einer Einstellung beginnt dort, nicht beim amtlichen Pfad "
        "(Entscheid Q-2.12). Wert und Quelle stehen in der Referenzdatei der Vergangenheit; ein "
        "Test vergleicht beide.",
    )

    @field_validator("scenarios", mode="before")
    @classmethod
    def _scenario_words(cls, value: Any) -> Any:
        if isinstance(value, dict):
            for side, spec in value.items():
                if isinstance(spec, str) and spec != SAME_AS_BASE:
                    raise ValueError(
                        f"«{side}: {spec}» ist kein Szenariowert. Erlaubt: Zahl, Zeitpfad "
                        "oder «base» (gleich wie Basis)"
                    )
        return value

    @model_validator(mode="after")
    def _check_value_and_range(self) -> Self:
        if (self.value is None) == (self.path is None):
            raise ValueError("genau eines von «value» oder «path» angeben")
        if self.slider is None and (self.path is not None or self.scenarios):
            raise ValueError(
                "fester Parameter ohne Regler (Recht des Basisjahres): nur «value», kein Zeitpfad "
                "und keine Szenariowerte (Entscheid Q-2.10)"
            )
        if self.scenarios and set(self.scenarios) != set(OFFICIAL_SCENARIOS):
            raise ValueError(
                "«scenarios» braucht beide Werte «low» und «high» oder {} (in allen Szenarien "
                "gleich). Gleich wie Basis: «base» schreiben"
            )
        for scenario, spec in self.own_specs().items():
            if scenario != BASE and spec == self.base_spec:
                raise ValueError(
                    f"«scenarios.{scenario}» ist gleich wie die Basis: «base» schreiben"
                )
            for number in _numbers(spec):
                if self.slider is not None and not self.slider.contains(number):
                    raise ValueError(
                        f"Wert {number} ({scenario}) liegt ausserhalb des Reglerbereichs "
                        f"[{self.slider.min}, {self.slider.max}]"
                    )
        for ref in self.sources:
            extra = ref.coverage - set(self.own_specs())
            if extra:
                raise ValueError(
                    f"Quelle «{ref.id}»: «for» nennt {sorted(extra)}, dort steht aber «base» "
                    "oder kein Wert"
                )
        uncovered = set(self.own_specs()) - set().union(*(r.coverage for r in self.sources))
        if uncovered:
            raise ValueError(
                f"Kein Quellenverweis für {sorted(uncovered)}: mit «for: [low, high]» angeben, "
                "wo der Wert steht"
            )
        return self

    @model_validator(mode="after")
    def _check_set_by(self) -> Self:
        """An assumption or a calibration says who set it (Entscheid Q-2.9)."""
        problem = set_by_problem(self.kind, self.set_by)
        if problem:
            raise ValueError(problem)
        return self

    @model_validator(mode="after")
    def _check_horizon(self) -> Self:
        """An official value ends at its horizon; only an assumption continues it."""
        if self.horizon is not None:
            if self.kind != ParameterKind.OFFICIAL:
                raise ValueError("«horizon» gibt es nur bei der Art «official»")
            late = [
                y for spec in self.own_specs().values() for y in _years(spec) if y > self.horizon
            ]
            if late:
                raise ValueError(
                    f"Stützjahr {min(late)} liegt nach dem amtlichen Horizont {self.horizon}"
                )
        if self.continues is not None and self.kind not in (
            ParameterKind.ASSUMPTION,
            ParameterKind.CALIBRATION,
        ):
            raise ValueError(
                "«continues» gibt es nur bei den Arten «assumption» und «calibration»: Nach dem "
                "amtlichen Horizont ist ein Wert nie «official»"
            )
        return self

    @property
    def base_spec(self) -> ValueSpec:
        """The value or time path of the base scenario.

        Returns
        -------
        float or dict of int to float
            ``path`` if the parameter has one, else ``value``; in the unit of the parameter.
        """
        if self.path is not None:
            return self.path
        assert self.value is not None  # guaranteed by the validator
        return self.value

    @property
    def takes_whole_steps(self) -> bool:
        """Whether the model reads the parameter as a whole number on the steps of its slider.

        This holds for a calendar year, an age, a number of years or of pairs (a unit in
        :data:`WHOLE_NUMBER_UNITS`) whose slider moves in whole steps and whose own values all
        lie on a step. A scenario file may then only set values on the steps of the slider: the
        year 2040.5 would be neither 2040 nor 2041. Amounts such as the minimum pension in
        francs, index points and counts such as pensions or persons are read as decimal numbers
        and may lie between the steps (Entscheid Q-2.10 (Regler und Reglerbereiche)).

        Returns
        -------
        bool
            ``True`` if the unit is one of :data:`WHOLE_NUMBER_UNITS`, the slider moves in whole
            steps and the base, low and high values all lie on a step.
        """
        if self.unit.split(" (", 1)[0] not in WHOLE_NUMBER_UNITS:
            return False
        if self.slider is None or not self.slider.in_whole_steps:
            return False
        slider = self.slider
        return all(slider.on_step(n) for spec in self.own_specs().values() for n in _numbers(spec))

    def own_specs(self) -> dict[str, ValueSpec]:
        """The values written in this parameter: base, and low or high unless they are base.

        Returns
        -------
        dict of str to (float or dict of int to float)
            The scenario name (``base``, ``low``, ``high``) and its value or time path, in the
            unit of the parameter. A scenario written as ``base`` is not listed.
        """
        specs: dict[str, ValueSpec] = {BASE: self.base_spec}
        for scenario, spec in self.scenarios.items():
            if not isinstance(spec, str):  # str: SAME_AS_BASE
                specs[scenario] = spec
        return specs

    def spec_for(self, scenario: str) -> ValueSpec:
        """Value or time path in an official scenario.

        Parameters
        ----------
        scenario : str
            ``base``, ``low`` or ``high``.

        Returns
        -------
        float or dict of int to float
            The value or time path of the scenario, in the unit of the parameter; the base
            value if the scenario is written as ``base``.

        Raises
        ------
        KeyError
            If ``scenario`` is not one of ``base``, ``low`` and ``high``.
        """
        if scenario == BASE:
            return self.base_spec
        if scenario not in OFFICIAL_SCENARIOS:
            raise KeyError(f"unbekanntes Szenario «{scenario}»")
        return self.own_specs().get(scenario, self.base_spec)


class ModelYears(BaseModel):
    """Base year (last actual values) and last projection year.

    Attributes
    ----------
    start : int
        Base year with the last actual values (calendar year).
    end : int
        Last projection year (calendar year); after ``start``.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    start: Year = Field(description="Basisjahr mit den letzten Ist-Werten.")
    end: Year = Field(description="Letztes Projektionsjahr.")

    @model_validator(mode="after")
    def _check_order(self) -> Self:
        if not self.start < self.end:
            raise ValueError("«start» muss vor «end» liegen")
        return self

    def as_array(self) -> np.ndarray:
        """All model years.

        Returns
        -------
        numpy.ndarray
            The calendar years from ``start`` to ``end``, both included.
        """
        return np.arange(self.start, self.end + 1)


SEXES = ("men", "women")
"""Order of the sexes in every table and result of the model."""


class AgeRange(BaseModel):
    """First and last age of a table, in completed years.

    Attributes
    ----------
    first : int
        First age of the table, in completed years; at least 0.
    last : int
        Last age of the table, in completed years; not before ``first``.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    first: Year = Field(ge=0, description="Erstes Alter der Tabelle.")
    last: Year = Field(description="Letztes Alter der Tabelle.")

    @model_validator(mode="after")
    def _check_order(self) -> Self:
        if self.first > self.last:
            raise ValueError("«first» darf nicht nach «last» liegen")
        return self


class Bounds(BaseModel):
    """Smallest and largest value a table may hold.

    Attributes
    ----------
    min : float
        Smallest allowed value, in the unit of the table.
    max : float
        Largest allowed value, in the unit of the table.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    min: Number
    max: Number


class Table(BaseModel):
    """A table of official values by age and sex, e.g. death probabilities.

    A table is data, not a slider: sliders only scale it. The values lie in a CSV file in
    ``data/processed/``; every line names its source and location. :mod:`ahv_model.tables`
    reads and checks the file (Entscheid Q-2.8 (Altersprofile als Tabellen)).

    Attributes
    ----------
    id : str
        Name in the code, key in the YAML file.
    label : str
        Name in German.
    description : str
        Explanation in plain German: what the table contains and what it does.
    unit : str
        Unit of the values.
    kind : {"official"}
        Tables contain only official values.
    file : str
        CSV file in ``data/processed/``, written by a script in ``scripts/``.
    scenarios : list of {"base", "low", "high", "actual"}
        Scenarios of the file: ``[base]`` (valid for all), ``[base, low, high]`` or ``[actual]``
        (actual value, valid for all).
    years : list of int
        Support years, ascending; linear in between, constant before the first and after the
        last.
    sexes : list of {"men", "women"}
        Sexes of the file, ``men`` before ``women``.
    ages : AgeRange
        First and last age, in completed years.
    bounds : Bounds
        Allowed range of the values, in ``unit``.
    sources : list of str
        Source IDs; the location is in every line of the file.
    rationale : str
        Why this table.
    horizon : int
        Official horizon: the last year for which the official source gives the table; no
        support year lies after it.
    after_horizon : str or None
        Source ID of the decision under which the last table stays valid beyond the horizon (an
        assumption of ours); required if the horizon lies between the base year and the last
        model year.
    no_alternative : str or None
        Why this assumption has no alternative; the table «Alle Annahmen» shows the reason
        (Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)).
    set_by : {"KI (Claude)", "Projekt OpenAHV"} or None
        Who set the assumption after the horizon; required together with ``after_horizon``
        (Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)).
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(pattern=ID_PATTERN, description="Name im Code, Schlüssel in der YAML-Datei.")
    label: str = Field(min_length=1, description="Bezeichnung auf Deutsch.")
    description: str = Field(
        min_length=1, description="Erklärung in Klartext: was die Tabelle enthält und bewirkt."
    )
    unit: str = Field(min_length=1, description="Einheit der Werte.")
    kind: Literal["official"] = Field(
        description="Art: Tabellen enthalten nur amtliche Werte (official)."
    )
    file: str = Field(
        pattern=r"^data/processed/[a-z0-9_/]+\.csv$",
        description="CSV-Datei in `data/processed/`, von einem Skript in `scripts/` erzeugt.",
    )
    scenarios: list[Literal["base", "low", "high", "actual"]] = Field(
        description="Szenarien der Datei: `[base]` (gilt für alle), `[base, low, high]` oder "
        "`[actual]` (Ist-Wert, gilt für alle)."
    )
    years: list[Year] = Field(
        min_length=1,
        description="Stützjahre. Dazwischen linear, davor und danach konstant.",
    )
    sexes: list[Literal["men", "women"]] = Field(
        min_length=1, description="Geschlechter der Datei: `men`, `women`."
    )
    ages: AgeRange = Field(description="Erstes und letztes Alter: `{first: 0, last: 110}`.")
    bounds: Bounds = Field(description="Erlaubter Wertebereich: `{min: 0, max: 1}`.")
    sources: list[str] = Field(
        min_length=1, description="Quellen-IDs; die Fundstelle steht in jeder Zeile der Datei."
    )
    rationale: str = Field(min_length=1, description="Begründung: warum diese Tabelle.")
    horizon: Year = Field(
        description="Amtlicher Horizont: letztes Jahr, für das die amtliche Quelle die Tabelle "
        "nennt. Kein Stützjahr liegt danach."
    )
    after_horizon: str | None = Field(
        default=None,
        pattern=ID_PATTERN,
        description="Quellen-ID des Entscheids, nach dem die letzte Tabelle über den Horizont "
        "hinaus weiter gilt (eigene Annahme). Pflicht, wenn der Horizont zwischen Basisjahr und "
        "letztem Modelljahr liegt.",
    )
    no_alternative: str | None = Field(
        default=None,
        min_length=1,
        description="Warum es zu dieser Annahme keine Alternative gibt (keine Werte «tief» und "
        "«hoch», keine Bandbreite der Sensitivität, keine Szenariodatei). Die Tabelle «Alle "
        "Annahmen» zeigt den Grund (Entscheid L-2.1).",
    )
    set_by: SetBy | None = Field(
        default=None,
        description="Wer die Annahme nach dem Horizont festgelegt hat (wie bei Parametern); "
        "Pflicht mit «after_horizon» (Entscheid Q-2.9).",
    )

    @model_validator(mode="after")
    def _check_set_by(self) -> Self:
        """The assumption after the horizon says who set it (Entscheid Q-2.9)."""
        if self.after_horizon is not None and self.set_by is None:
            raise ValueError(
                "«after_horizon» ist eine Annahme: «set_by» nennt, wer sie festgelegt hat "
                "(KI (Claude) oder Projekt OpenAHV; Entscheid Q-2.9)"
            )
        if self.after_horizon is None and self.set_by is not None:
            raise ValueError("«set_by» gibt es bei Tabellen nur zusammen mit «after_horizon»")
        return self

    @model_validator(mode="after")
    def _check_lists(self) -> Self:
        if self.scenarios not in (["base"], ["base", "low", "high"], ["actual"]):
            raise ValueError("«scenarios» ist [base], [base, low, high] oder [actual]")
        if self.years != sorted(set(self.years)):
            raise ValueError("«years»: Stützjahre aufsteigend und jedes nur einmal")
        if self.sexes != [sex for sex in SEXES if sex in self.sexes]:
            raise ValueError("«sexes»: jedes Geschlecht nur einmal, «men» vor «women»")
        if self.years[-1] > self.horizon:
            raise ValueError(
                f"Stützjahr {self.years[-1]} liegt nach dem amtlichen Horizont {self.horizon}"
            )
        return self


class ParameterSet(BaseModel):
    """Content of a parameter file such as ``parameters/base.yaml``.

    Attributes
    ----------
    schema_version : int
        Version of the file format; currently 1.
    title : str
        Title of the parameter set.
    description : str
        Description of the parameter set.
    years : ModelYears
        Base year and last projection year.
    parameters : dict of str to Parameter
        The parameters by ID.
    tables : dict of str to Table
        The tables by ID.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal[1]
    title: str
    description: str = ""
    years: ModelYears
    parameters: dict[str, Parameter]
    tables: dict[str, Table] = Field(default_factory=dict)

    def __getitem__(self, parameter_id: str) -> Parameter:
        """The parameter with this ID; ``KeyError`` if there is none."""
        return self.parameters[parameter_id]

    def continuation_of(self, parameter_id: str) -> Parameter | None:
        """Find the assumption that continues an official parameter after its horizon.

        Parameters
        ----------
        parameter_id : str
            ID of the official parameter.

        Returns
        -------
        Parameter or None
            The parameter with ``continues`` equal to ``parameter_id``, or ``None`` if there
            is none.
        """
        for parameter in self.parameters.values():
            if parameter.continues == parameter_id:
                return parameter
        return None

    def without_continuation(self) -> list[Parameter]:
        """List the official time paths that no assumption continues up to the last model year.

        They have no value after their horizon. Start values (horizon = base year) are not
        listed; they are only used in the base year.

        Returns
        -------
        list of Parameter
            The official parameters with a horizon between the base year and the last model
            year and without a continuation.
        """
        return [
            p
            for p in self.parameters.values()
            if p.horizon is not None
            and self.years.start < p.horizon < self.years.end
            and self.continuation_of(p.id) is None
        ]


class ReformStage(BaseModel):
    """One stage of a reform: a new value from a start year on, at once or with a transition.

    Entscheid Q-2.13 (Reformen mit Startjahr und Übergang); formula in
    :func:`ahv_model.developments.reform_path`.

    Attributes
    ----------
    value : float
        The new value, in the unit of the parameter.
    start : int
        The first year with a changed value; after the base year.
    per_year : float | None
        The largest change per year during the transition, in the unit of the parameter per
        year; ``None``: the new value applies at once.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    value: Number = Field(description="Neuer Wert.")
    start: Year = Field(description="Erstes Jahr mit geändertem Wert.")
    per_year: Number | None = Field(
        default=None, gt=0, description="Grösste Änderung pro Jahr im Übergang; ohne: sofort."
    )


class Reform(ReformStage):
    """A law that changes from a start year on, in one or several stages.

    Entscheid Q-2.13 (Reformen mit Startjahr und Übergang). The fields of the class itself are the
    first stage; ``then`` holds the later ones (point 7).

    Attributes
    ----------
    then : list of ReformStage or None
        The later stages, each starting after the one before it; ``None``: a reform with one stage.
    """

    then: list[ReformStage] | None = Field(
        default=None,
        min_length=1,
        description="Weitere Stufen nach der ersten, jede mit Wert, Startjahr und Übergang.",
    )

    @property
    def stages(self) -> list[ReformStage]:
        """All stages in the order of the file, the first one included."""
        return [self, *(self.then or [])]

    def path(self, own: np.ndarray, years: np.ndarray) -> np.ndarray:
        """The path of the reform, one value per year (:func:`staged_reform_path`)."""
        return staged_reform_path(
            own, years, [(stage.value, stage.start, stage.per_year) for stage in self.stages]
        )


class Override(BaseModel):
    """Deviation of one parameter in a scenario file.

    Exactly one of ``value``, ``path``, ``support`` and ``reform`` is given (Entscheid Q-2.5
    (Szenariodateien)).

    Attributes
    ----------
    value : float or None
        New constant value, in the unit of the parameter.
    path : dict of int to float or None
        New time path ``{support year: value}``, values in the unit of the parameter.
    support : dict of int to float or None
        Support points of a development ``{year: level}``, in the unit of the parameter: the path
        moves without a jump from the official one to these levels (Entscheid Q-2.12
        (Stützpunkte für Entwicklungen)).
    reform : Reform or None
        A change of a law with start year and transition (Entscheid Q-2.13 (Reformen mit
        Startjahr und Übergang)).
    from_measured : bool or None
        Only with ``support``: whether the own path of the development starts at the last measured
        value (field ``measured`` of the parameter) or at the official path. Without it the path
        starts at the measured value if a support point lies up to the official horizon, and at
        the official path if there is only one after it (Entscheid Q-2.12, point 6). ``True``
        with a support point on the level of the scenario starts at the measured value alone.
    kind : {"official", "assumption", "calibration"} or None
        Kind of the new value. Without it the kind of the parameter. An official value that is
        replaced by one of our own is an ``assumption`` and needs a decision.
    sources : list of SourceRef
        Sources with the location of the new value; at least one.
    rationale : str
        Why this deviation.
    set_by : {"KI (Claude)", "Projekt OpenAHV"} or None
        Who set the value; required for assumptions
        (Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)).
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    value: Number | None = None
    path: TimePath | None = None
    support: TimePath | None = Field(
        default=None, description="Stützpunkte einer Entwicklung {Jahr: Wert} (Entscheid Q-2.12)."
    )
    reform: Reform | None = Field(
        default=None, description="Reform mit Startjahr und Übergang (Entscheid Q-2.13)."
    )
    from_measured: bool | None = Field(
        default=None,
        description="Nur mit «support»: Beginnt die eigene Linie beim letzten gemessenen Wert "
        "(Feld «measured») oder beim amtlichen Pfad? Ohne Angabe: beim Messwert, wenn ein "
        "Stützpunkt bis zum Horizont liegt, sonst beim amtlichen Pfad (Entscheid Q-2.12).",
    )
    kind: Literal["official", "assumption", "calibration"] | None = Field(
        default=None,
        description="Art des neuen Werts. Ohne Angabe die Art des Parameters. Ein amtlicher Wert, "
        "der durch einen eigenen ersetzt wird, ist «assumption» und braucht einen Entscheid.",
    )
    sources: list[SourceRef] = Field(min_length=1)
    rationale: str = Field(min_length=1)
    set_by: SetBy | None = Field(
        default=None,
        description="Wer den Wert festgelegt hat; Pflicht für Annahmen (Entscheid Q-2.9).",
    )

    @model_validator(mode="after")
    def _check_one_of(self) -> Self:
        given = [self.value, self.path, self.support, self.reform]
        if sum(item is not None for item in given) != 1:
            raise ValueError("genau eines von «value», «path», «support» oder «reform» angeben")
        if any(ref.covers is not None for ref in self.sources):
            raise ValueError("«for» gilt nur in Parametern; eine Abweichung hat einen Wert")
        if self.from_measured is not None and self.support is None:
            raise ValueError("«from_measured» gibt es nur mit «support» (Entscheid Q-2.12)")
        return self

    @property
    def spec(self) -> ValueSpec:
        """The new value or time path, or the levels of the support points, or the reform value.

        Returns
        -------
        float or dict of int to float
            ``path``, ``support`` (``{year: level}``), the value of ``reform`` or ``value``; in the
            unit of the parameter.
        """
        if self.path is not None:
            return self.path
        if self.support is not None:
            return self.support
        if self.reform is not None:
            return self.reform.value
        assert self.value is not None
        return self.value

    @property
    def numbers(self) -> list[float]:
        """Every value the deviation names: of the path, the support points or all reform stages."""
        if self.reform is not None:
            return [stage.value for stage in self.reform.stages]
        return _numbers(self.spec)


class Scenario(BaseModel):
    """Additional parameter set: only the deviations from an official scenario.

    Attributes
    ----------
    schema_version : int
        Version of the file format; currently 1.
    id : str
        Name of the scenario in the code and in the file name.
    label : str
        Name in German.
    description : str
        Explanation in plain German.
    based_on : {"base", "low", "high"}
        The official scenario that the deviations start from, always given explicitly.
    years : ModelYears or None
        Own model years: base year and last year, e.g. for the back-calculation
        (Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)). Without it the years of the
        parameter file.
    overrides : dict of str to Override
        The deviations by parameter ID; at least one.
    website_settings : bool
        The settings of a person on the website, written as a scenario file
        (:func:`ahv_model.web_export.scenario_file`). Their values are the person's own: they
        name no ``set_by``, and no such file lies in the repository (Entscheid Q-2.12
        (Stützpunkte für Entwicklungen)).
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal[1]
    id: str = Field(pattern=ID_PATTERN)
    label: str = Field(min_length=1)
    description: str = Field(min_length=1)
    based_on: Literal["base", "low", "high"] = Field(
        description="Ausgangsszenario, ausdrücklich: base, low oder high."
    )
    years: ModelYears | None = Field(
        default=None,
        description="Eigene Modelljahre: Basisjahr und letztes Jahr, z. B. für die Rückrechnung "
        "(Entscheid V-2.1). Ohne Angabe die Jahre der Parameterdatei.",
    )
    overrides: dict[str, Override] = Field(min_length=1)
    website_settings: bool = Field(
        default=False,
        description="Einstellungen einer Person auf der Webseite: ohne set_by, nie im Repo.",
    )

    def model_years(self, parameter_set: ParameterSet) -> ModelYears:
        """The years of this scenario: its own, or those of the parameter file.

        Parameters
        ----------
        parameter_set : ParameterSet
            The parameter file the scenario deviates from.

        Returns
        -------
        ModelYears
            ``years`` of the scenario if given, else ``years`` of ``parameter_set``.
        """
        return self.years if self.years is not None else parameter_set.years


# --------------------------------------------------------------------------------------
# Loading and checking
# --------------------------------------------------------------------------------------


def load_parameter_set(path: Path, sources: SourceRegistry) -> ParameterSet:
    """Load a parameter file and check it against the schema and the source register.

    The rules are listed in the module docstring.

    Parameters
    ----------
    path : pathlib.Path
        The YAML file, e.g. ``parameters/base.yaml``.
    sources : SourceRegistry
        The source register (``data/sources.yaml``).

    Returns
    -------
    ParameterSet
        The validated parameter set.

    Raises
    ------
    ParameterError
        With a list of all problems found.
    """
    raw = read_parameter_file(path)
    if not isinstance(raw, dict):
        raise ParameterError(f"{path}: erwartet eine Zuordnung mit Kopf und «parameters»")
    entries = raw.get("parameters") or {}
    if not isinstance(entries, dict):
        raise ParameterError(f"{path}: «parameters» muss eine Zuordnung ID → Parameter sein")
    problems: list[str] = []
    parameters: dict[str, Parameter] = {}
    parameter_set: ParameterSet | None = None
    for parameter_id, entry in entries.items():
        if entry is not None and not isinstance(entry, dict):
            problems.append(f"  - Parameter «{parameter_id}»: erwartet eine Zuordnung (Feld: Wert)")
            continue
        try:
            parameter = Parameter.model_validate({**(entry or {}), "id": parameter_id})
        except ValidationError as error:
            problems.extend(describe_errors(f"Parameter «{parameter_id}»", error))
            continue
        problems.extend(check_sources(parameter.id, parameter.sources, sources))
        problems.extend(_check_kind(parameter, sources))
        parameters[parameter_id] = parameter
    tables, table_problems = read_tables(raw.get("tables"), sources)
    problems.extend(table_problems)
    try:
        parameter_set = ParameterSet.model_validate(
            {**raw, "parameters": parameters, "tables": tables}
        )
    except ValidationError as error:
        problems.extend(describe_errors("Kopf", error))
    if parameter_set is not None:
        problems.extend(_check_horizons(parameter_set, sources))
        problems.extend(_check_table_horizons(parameter_set, sources))
        years = parameter_set.years.as_array()
        for parameter in parameter_set.parameters.values():
            for scenario, spec in parameter.own_specs().items():
                if scenario != BASE and _same_in_every_year(spec, parameter.base_spec, years):
                    problems.append(
                        f"  - Parameter «{parameter.id}»: «{scenario}» ist in jedem Modelljahr "
                        "gleich wie die Basis: «base» schreiben"
                    )
    if problems or parameter_set is None:
        raise ParameterError(f"{path}:\n" + "\n".join(problems))
    return parameter_set


def load_scenario(path: Path, parameter_set: ParameterSet, sources: SourceRegistry) -> Scenario:
    """Load a scenario file and check that it only contains real deviations.

    Each override must name an existing parameter, stay inside its slider range (a fixed
    parameter without slider takes no override at all), cite valid sources with a location and
    differ in at least one model year from the value it replaces, unless it only marks the
    value as another kind for the years of the scenario (an official value that the scenario
    uses as an assumption, e.g. before the first year of its path).

    A start value of another base year (a scenario with its own ``years``, e.g. the
    back-calculation) is not checked against the slider of the base year: the slider describes
    the base year of the parameter file.

    The deviation of an official parameter ends at its horizon; if an assumption continues the
    parameter, the file must change that assumption too (:func:`_check_override_horizon`,
    Entscheid Q-2.5 (Szenariodateien)). A calibration factor takes one value for all years, not
    a time path (Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte) and
    Entscheid Q-2.10 (Regler und Reglerbereiche)).

    Parameters
    ----------
    path : pathlib.Path
        The YAML file, e.g. ``parameters/scenarios/alternative_rendite_minus_1.yaml``.
    parameter_set : ParameterSet
        The parameters the scenario deviates from.
    sources : SourceRegistry
        The source register (``data/sources.yaml``).

    Returns
    -------
    Scenario
        The validated scenario.

    Raises
    ------
    ParameterError
        With a list of all problems found.
    """
    raw = read_parameter_file(path)
    try:
        scenario = Scenario.model_validate(raw)
    except ValidationError as error:
        raise ParameterError(
            f"{path}:\n" + "\n".join(describe_errors("Szenario", error))
        ) from error
    problems = scenario_problems(scenario, parameter_set, sources)
    if problems:
        raise ParameterError(f"{path}:\n" + "\n".join(problems))
    return scenario


def scenario_problems(
    scenario: Scenario, parameter_set: ParameterSet, sources: SourceRegistry
) -> list[str]:
    """Find the problems of an additional parameter set (rules: :func:`load_scenario`).

    Parameters
    ----------
    scenario : Scenario
        The scenario, already validated against the schema.
    parameter_set : ParameterSet
        The parameters the scenario deviates from.
    sources : SourceRegistry
        The source register (``data/sources.yaml``).

    Returns
    -------
    list of str
        One German line per problem; empty if the scenario is valid.
    """
    years = scenario.model_years(parameter_set).as_array()
    problems: list[str] = []
    for parameter_id, override in scenario.overrides.items():
        if parameter_id not in parameter_set.parameters:
            problems.append(
                f"  - «{parameter_id}»: kein solcher Parameter in «{parameter_set.title}»"
            )
            continue
        parameter = parameter_set[parameter_id]
        start_of_other_year = (
            scenario.years is not None
            and parameter.horizon == parameter_set.years.start
            and scenario.years.start != parameter_set.years.start
        )
        if parameter.slider is None:
            problems.append(
                f"  - «{parameter_id}»: fester Parameter (Recht des Basisjahres, kein Regler); "
                "eine Szenariodatei darf ihn nicht ändern, weder mit einem Wert noch mit einem "
                "Zeitpfad (Entscheid Q-2.10)"
            )
        outside = [
            n
            for n in override.numbers
            if parameter.slider is not None
            and not parameter.slider.contains(n)
            and not start_of_other_year
        ]
        if outside:
            problems.append(
                f"  - «{parameter_id}»: Wert {outside[0]} ausserhalb des Reglerbereichs"
            )
        problems.extend(_step_problems(parameter, override, start_of_other_year))
        if parameter.kind == ParameterKind.CALIBRATION and override.path is not None:
            problems.append(
                f"  - «{parameter_id}»: Kalibrierungsfaktor mit Zeitpfad; er hat einen Wert "
                "für alle Jahre (Entscheid V-1.4 und Q-2.10), ein Zeitpfad braucht einen eigenen "
                "Entscheid"
            )
        relabels = override.kind is not None and ParameterKind(override.kind) != parameter.kind
        same = override_unchanged(parameter, override, scenario.based_on, years)
        if same and not relabels:
            problems.append(
                f"  - «{parameter_id}»: in jedem Modelljahr gleich wie «{scenario.based_on}». "
                "Szenariodateien enthalten nur Abweichungen."
            )
        problems.extend(check_sources(parameter_id, override.sources, sources))
        problems.extend(
            _check_override_kind(
                parameter_id, parameter, override, sources, scenario.website_settings
            )
        )
        problems.extend(_check_override_horizon(parameter, override, scenario, parameter_set))
        problems.extend(_form_problems(parameter, override, scenario, parameter_set))
    return problems


def is_development(parameter: Parameter, parameter_set: ParameterSet) -> bool:
    """Whether a parameter belongs to a development (Entscheid Q-2.12).

    A development is an official path with a horizon that an assumption continues, together with
    that assumption.

    Parameters
    ----------
    parameter : Parameter
        The parameter.
    parameter_set : ParameterSet
        The parameters it belongs to.

    Returns
    -------
    bool
        ``True`` for the official path and for its continuation.
    """
    if parameter.continues is not None:
        return True
    return parameter.horizon is not None and parameter_set.continuation_of(parameter.id) is not None


def is_law(parameter: Parameter, parameter_set: ParameterSet) -> bool:
    """Whether a parameter is a law that a reform changes (Entscheid Q-2.13).

    A law: an official value without horizon and with a slider, not a development and not of the
    base year.

    Parameters
    ----------
    parameter : Parameter
        The parameter.
    parameter_set : ParameterSet
        The parameters it belongs to.

    Returns
    -------
    bool
        ``True`` for a law: a new value acts from the year after the base year on.
    """
    return (
        parameter.kind == ParameterKind.OFFICIAL
        and parameter.horizon is None
        and parameter.slider is not None
        and not is_development(parameter, parameter_set)
    )


def override_unchanged(
    parameter: Parameter, override: Override, based_on: str, years: np.ndarray
) -> bool:
    """Whether a deviation gives the values of ``based_on`` in every model year."""
    own_spec = parameter.spec_for(based_on)
    if override.support is not None:
        own = evaluate(own_spec, np.array(sorted(override.support)))
        on_levels = all(
            level == value
            for level, value in zip(
                [override.support[year] for year in sorted(override.support)], own, strict=True
            )
        )
        if on_levels and override.from_measured and parameter.measured is not None:
            # a start at the measured value changes the path unless it is the official value
            return bool(evaluate(own_spec, years[:1])[0] == parameter.measured)
        return on_levels
    if override.reform is not None:
        own = evaluate(own_spec, years)
        reform = override.reform
        if any(not years[0] < stage.start <= years[-1] for stage in reform.stages):
            return False
        return bool(np.array_equal(reform.path(own, years), own))
    return _same_in_every_year(override.spec, own_spec, years)


def _form_problems(
    parameter: Parameter, override: Override, scenario: Scenario, parameter_set: ParameterSet
) -> list[str]:
    """Support points only for a development, a reform only for a value without horizon.

    Entscheid Q-2.12 (Stützpunkte für Entwicklungen) and Entscheid Q-2.13 (Reformen mit
    Startjahr und Übergang).
    """
    context = f"  - «{parameter.id}»"
    years = scenario.model_years(parameter_set)
    development = is_development(parameter, parameter_set)
    problems: list[str] = []
    if override.support is not None:
        if not development:
            problems.append(
                f"{context}: Stützpunkte gibt es nur für eine Entwicklung mit amtlichem Pfad und "
                "Fortsetzung (Entscheid Q-2.12)"
            )
        outside = [year for year in override.support if not years.start < year <= years.end]
        if outside:
            problems.append(
                f"{context}: Stützjahr {outside[0]} liegt nicht zwischen {years.start + 1} und "
                f"{years.end}"
            )
    if override.reform is not None:
        reform = override.reform
        if development or parameter.kind == ParameterKind.CALIBRATION:
            problems.append(
                f"{context}: Eine Reform gibt es nur für einen Wert ohne amtlichen Horizont, nicht "
                "für eine Entwicklung oder einen Kalibrierungsfaktor (Entscheid Q-2.13)"
            )
        for stage in reform.stages:
            problems.extend(_stage_problems(context, parameter, stage, years))
        starts = [stage.start for stage in reform.stages]
        if any(later <= earlier for earlier, later in pairwise(starts)):
            problems.append(
                f"{context}: Jede Stufe einer Reform beginnt nach der Stufe davor "
                "(Entscheid Q-2.13)"
            )
    return problems


def _stage_problems(
    context: str, parameter: Parameter, stage: ReformStage, years: ModelYears
) -> list[str]:
    """What is wrong with the start year and the transition of one stage of a reform."""
    problems: list[str] = []
    if not years.start < stage.start <= years.end:
        problems.append(
            f"{context}: Startjahr {stage.start} liegt nicht zwischen {years.start + 1} und "
            f"{years.end}"
        )
    slider = parameter.slider
    if (
        stage.per_year is not None
        and slider is not None
        and not slider.on_step(slider.min + stage.per_year)
    ):
        problems.append(
            f"{context}: Übergang von {stage.per_year:g} pro Jahr liegt zwischen den "
            f"Schritten des Reglers (Schritt {slider.step:g}; Entscheid Q-2.13)"
        )
    return problems


def _step_problems(
    parameter: Parameter, override: Override, start_of_other_year: bool
) -> list[str]:
    """A problem if a scenario file sets a parameter in whole steps between two of its steps.

    Applies to parameters for which :attr:`Parameter.takes_whole_steps` holds, with the same
    exception as the range: a start value of another base year is not checked.
    """
    slider = parameter.slider
    if slider is None or start_of_other_year or not parameter.takes_whole_steps:
        return []
    between = [n for n in override.numbers if not slider.on_step(n)]
    if not between:
        return []
    return [
        f"  - «{parameter.id}»: Wert {between[0]} liegt zwischen den Schritten des Reglers "
        f"(ab {slider.min:g} in Schritten von {slider.step:g}; Entscheid Q-2.10)"
    ]


def read_parameter_file(path: Path) -> Any:
    """The content of a YAML file of the parameters; a file that cannot be read is a problem."""
    try:
        return read_yaml(path)
    except YamlError as error:
        raise ParameterError(f"{path}: {error}") from error


def read_tables(entries: Any, sources: SourceRegistry) -> tuple[dict[str, Table], list[str]]:
    """Check the entries of ``tables:``; every source must be official.

    Used for ``parameters/base.yaml`` and for the tables of the test against the past
    (``validation/vergangenheit_tabellen.yaml``). The CSV files themselves are read and checked
    by :func:`ahv_model.tables.check_table_files`
    (Entscheid Q-2.8 (Altersprofile als Tabellen)).

    Parameters
    ----------
    entries : Any
        The content of ``tables:`` as read from YAML; ``None`` if the file has no tables.
    sources : SourceRegistry
        The source register (``data/sources.yaml``).

    Returns
    -------
    tuple of (dict of str to Table, list of str)
        The valid tables by ID, and one German line per problem found.
    """
    if entries is None:
        return {}, []
    if not isinstance(entries, dict):
        return {}, ["  - «tables» muss eine Zuordnung ID → Tabelle sein"]
    tables: dict[str, Table] = {}
    problems: list[str] = []
    for table_id, entry in entries.items():
        if not isinstance(entry, dict):
            problems.append(f"  - Tabelle «{table_id}»: erwartet eine Zuordnung (Feld: Wert)")
            continue
        try:
            table = Table.model_validate({**entry, "id": table_id})
        except ValidationError as error:
            problems.extend(describe_errors(f"Tabelle «{table_id}»", error))
            continue
        for source_id in table.sources:
            if source_id not in sources:
                problems.append(f"  - Tabelle «{table_id}»: unbekannte Quellen-ID «{source_id}»")
            elif sources[source_id].example or not carries_official_value(sources, source_id):
                problems.append(
                    f"  - Tabelle «{table_id}»: «{source_id}» ist keine amtliche Quelle mit "
                    "Originaldatei"
                )
        tables[table_id] = table
    return tables, problems


def _check_horizons(parameter_set: ParameterSet, sources: SourceRegistry) -> list[str]:
    """An official path ends at its horizon; an assumption continues it (Entscheid Q-2.6).

    * An official parameter without a source of kind ``law`` names its ``horizon``. A law is
      valid until it is changed and needs none.
    * ``continues`` names an official parameter with a horizon before the last model year. The
      continuation has the same unit and no support year inside the official range. Only one
      parameter continues another.
    """
    problems: list[str] = []
    for parameter in parameter_set.parameters.values():
        context = f"  - Parameter «{parameter.id}»"
        from_law = any(
            sources[ref.id].kind == SourceKind.LAW for ref in parameter.sources if ref.id in sources
        )
        if parameter.kind == ParameterKind.OFFICIAL and not from_law and parameter.horizon is None:
            problems.append(
                f"{context}: «horizon» fehlt (letztes Jahr, für das die amtliche Quelle den "
                "Wert nennt). Nur Werte aus einem Gesetz brauchen keinen Horizont"
            )
        if parameter.continues is None:
            continue
        target = parameter_set.parameters.get(parameter.continues)
        if target is None or target.horizon is None:
            problems.append(
                f"{context}: «continues: {parameter.continues}» braucht einen amtlichen "
                "Parameter mit «horizon»"
            )
            continue
        if target.horizon >= parameter_set.years.end:
            problems.append(
                f"{context}: «{target.id}» reicht bis zum letzten Modelljahr, es gibt nichts "
                "fortzusetzen"
            )
        if parameter.unit != target.unit:
            problems.append(f"{context}: andere Einheit als «{target.id}»")
        early = [
            year
            for spec in parameter.own_specs().values()
            for year in _years(spec)
            if year <= target.horizon
        ]
        if early:
            problems.append(
                f"{context}: Stützjahr {min(early)} liegt im amtlichen Bereich von "
                f"«{target.id}» (bis {target.horizon})"
            )
        if parameter_set.continuation_of(target.id) is not parameter:
            problems.append(f"{context}: «{target.id}» hat schon eine Fortsetzung")
    return problems


def _same_in_every_year(spec: ValueSpec, other: ValueSpec, years: np.ndarray) -> bool:
    """True if two values or time paths give the same number in every model year."""
    return bool(np.allclose(evaluate(spec, years), evaluate(other, years), rtol=1e-12, atol=0))


def check_sources(parameter_id: str, refs: list[SourceRef], sources: SourceRegistry) -> list[str]:
    """Check that every source exists, names the location of the value and is valid.

    Example entries are never valid; every parameter needs at least one real source. Every
    reference to a real source says where the value is found (``at``).
    """
    problems: list[str] = []
    valid = 0
    for ref in refs:
        source_id = ref.id
        if source_id not in sources:
            problems.append(f"  - Parameter «{parameter_id}»: unbekannte Quellen-ID «{source_id}»")
            continue
        source = sources[source_id]
        if source.example:
            problems.append(
                f"  - Parameter «{parameter_id}»: «{source_id}» ist nur ein Beispiel, keine Quelle"
            )
        else:
            valid += 1
            if ref.at is None:
                problems.append(
                    f"  - Parameter «{parameter_id}», Quelle «{source_id}»: Fundstelle «at» "
                    "fehlt (Tabelle, Seite oder Zelle)"
                )
    if valid == 0 and not problems:
        problems.append(f"  - Parameter «{parameter_id}»: keine gültige Quelle")
    return problems


def _check_kind(parameter: Parameter, sources: SourceRegistry) -> list[str]:
    """The kind of a parameter must fit its sources (Entscheid Q-2.1).

    * ``official``: every value (base, low, high) has a location in an official source;
      our own decision or a private study alone is not enough. A publication counts only
      with its original file and SHA-256 checksum.
    * ``assumption`` and ``calibration``: at least one of our decisions documents the choice.
    """
    values = set(parameter.own_specs())
    return _kind_problems(
        f"Parameter «{parameter.id}»", parameter.kind, parameter.sources, values, sources
    )


def _kind_problems(
    context: str,
    kind: ParameterKind,
    refs: list[SourceRef],
    values: set[str],
    sources: SourceRegistry,
) -> list[str]:
    """Problems if the sources do not carry the kind (shared by parameters and overrides)."""
    known = [ref for ref in refs if ref.id in sources]
    if kind == ParameterKind.OFFICIAL:
        without_file = [
            ref.id
            for ref in known
            if sources.is_official(sources[ref.id])
            and sources[ref.id].kind == SourceKind.PUBLICATION
            and not sources[ref.id].has_original
        ]
        official = [ref for ref in known if carries_official_value(sources, ref.id)]
        missing = values - set().union(*(r.coverage for r in official))
        if missing and without_file:
            return [
                f"  - {context}: Ein amtlicher Wert aus der Publikation «{without_file[0]}» "
                "braucht "
                "deren Originaldatei mit Prüfsumme («file», «sha256»; ohne Erlaubnis zur "
                "Weitergabe mit «redistributable: false» und «retrieval»)"
            ]
        if missing:
            return [
                f"  - {context}: Art «official» braucht für {sorted(missing)} eine amtliche "
                "Quelle (Datensatz, Publikation mit Originaldatei oder Gesetz eines Herausgebers "
                "aus «official_publishers»). Ein eigener Entscheid allein genügt nicht"
            ]
    if kind in (ParameterKind.ASSUMPTION, ParameterKind.CALIBRATION) and not any(
        sources[ref.id].kind == SourceKind.DECISION for ref in known
    ):
        return [
            f"  - {context}: Art «{kind}» braucht einen Entscheid (Quelle der Art «decision»), "
            "der die Wahl begründet"
        ]
    return []


def _check_override_kind(
    parameter_id: str,
    parameter: Parameter,
    override: Override,
    sources: SourceRegistry,
    website_settings: bool = False,
) -> list[str]:
    """A deviation keeps its kind only with fitting sources (Entscheid Q-2.5).

    A value replacing an ``official`` value stays official only with an official source.
    Otherwise it must say ``kind: assumption`` and cite one of our decisions. The settings of a
    person on the website name no ``set_by``: the values are that person's own (Entscheid Q-2.12
    (Stützpunkte für Entwicklungen)).
    """
    kind = ParameterKind(override.kind) if override.kind else parameter.kind
    context = f"«{parameter_id}» (Abweichung)"
    problems = _kind_problems(context, kind, override.sources, {BASE}, sources)
    if problems and kind == ParameterKind.OFFICIAL and override.kind is None:
        problems = [
            f"  - {context}: Ein amtlicher Parameter darf nur mit einer amtlichen Quelle "
            "überschrieben werden. Sonst «kind: assumption» angeben und einen Entscheid nennen"
        ]
    if website_settings:
        if override.set_by is not None:
            problems.append(f"  - {context}: Einstellungen der Webseite nennen kein «set_by»")
        return problems
    set_by = set_by_problem(kind, override.set_by)
    if set_by:
        problems.append(f"  - {context}: {set_by}")
    return problems


def carries_official_value(sources: SourceRegistry, source_id: str) -> bool:
    """Test whether a source can carry an official value.

    A publication carries an official value only with its original file
    (Entscheid Q-2.1 (Arten von Parametern)).

    Parameters
    ----------
    sources : SourceRegistry
        The source register (``data/sources.yaml``).
    source_id : str
        ID of a source in the register.

    Returns
    -------
    bool
        ``True`` if the source is official and, if it is a publication, has its original file.
    """
    source = sources[source_id]
    if not sources.is_official(source):
        return False
    return source.kind != SourceKind.PUBLICATION or source.has_original


def _check_table_horizons(parameter_set: ParameterSet, sources: SourceRegistry) -> list[str]:
    """After its horizon a table is no longer official (Entscheid Q-2.8).

    A table whose horizon lies between the base year and the last model year stays as it is
    after the horizon. That is an assumption of ours: the table names the decision behind it
    in ``after_horizon``. A table of start values (horizon = base year) needs none.
    """
    problems: list[str] = []
    years = parameter_set.years
    for table in parameter_set.tables.values():
        context = f"  - Tabelle «{table.id}»"
        if table.after_horizon is None:
            if years.start < table.horizon < years.end:
                problems.append(
                    f"{context}: amtlich nur bis {table.horizon}. «after_horizon» muss den "
                    "Entscheid nennen, nach dem die Tabelle danach weiter gilt"
                )
        elif (
            table.after_horizon not in sources
            or sources[table.after_horizon].kind != SourceKind.DECISION
        ):
            problems.append(f"{context}: «after_horizon» nennt keinen Entscheid (Art «decision»)")
    return problems


def _check_override_horizon(
    parameter: Parameter, override: Override, scenario: Scenario, parameter_set: ParameterSet
) -> list[str]:
    """A deviation never ends silently at the official horizon (Entscheid Q-2.5 and Q-2.6).

    * The deviation of an official parameter is valid up to its horizon. If an assumption
      continues the parameter, the scenario file must change that assumption as well;
      otherwise the continuation of the base would take over after the horizon without notice.
      A path that is back at the official value at the horizon needs none: it ended before.
    * No support year of the deviation lies after the horizon; a deviation of a continuation
      has none inside the official range.
    """
    context = f"  - «{parameter.id}»"
    problems: list[str] = []
    if parameter.horizon is not None:
        late = [year for year in _years(override.spec) if year > parameter.horizon]
        if late:
            problems.append(
                f"{context}: Stützjahr {min(late)} liegt nach dem amtlichen Horizont "
                f"{parameter.horizon}"
            )
        continuation = parameter_set.continuation_of(parameter.id)
        last_year = scenario.model_years(parameter_set).end
        if (
            continuation is not None
            and override.support is None  # the deviation of support points goes on by itself
            and last_year > parameter.horizon
            and continuation.id not in scenario.overrides
            and not _back_at_horizon(parameter, override, scenario.based_on)
        ):
            problems.append(
                f"{context}: gilt nur bis {parameter.horizon}; für die Jahre danach auch "
                f"«{continuation.id}» angeben"
            )
    if parameter.continues is not None:
        horizon = parameter_set[parameter.continues].horizon
        early = [year for year in _years(override.spec) if horizon is not None and year <= horizon]
        if early:
            problems.append(
                f"{context}: Stützjahr {min(early)} liegt im amtlichen Bereich von "
                f"«{parameter.continues}» (bis {horizon})"
            )
    return problems


def _back_at_horizon(parameter: Parameter, override: Override, based_on: str) -> bool:
    """Whether a time path is back at the official value at the horizon of its parameter."""
    if override.path is None or parameter.horizon is None:
        return False
    horizon = np.array([parameter.horizon])
    official = evaluate(parameter.spec_for(based_on), horizon)
    return bool(evaluate(override.path, horizon)[0] == official[0])


def _numbers(spec: ValueSpec) -> list[float]:
    """All numbers of a value or time path."""
    return list(spec.values()) if isinstance(spec, dict) else [spec]


def _years(spec: ValueSpec) -> list[int]:
    """The support years of a time path; none for a constant value."""
    return list(spec) if isinstance(spec, dict) else []


def describe_errors(context: str, error: ValidationError) -> list[str]:
    """One German line per violation of a schema, with the field it concerns."""
    lines = []
    for item in error.errors():
        location = ".".join(str(part) for part in item["loc"])
        where = f"{context}, Feld «{location}»" if location else context
        message = item["msg"].removeprefix("Value error, ")
        lines.append(f"  - {where}: {message}")
    return lines


# --------------------------------------------------------------------------------------
# Resolving: from parameters to one value per year
# --------------------------------------------------------------------------------------


def interpolate_path(path: dict[int, float], years: np.ndarray) -> np.ndarray:
    """Evaluate a time path for each year.

    Linear between support years, constant before the first and after the last one
    (formula in the module docstring, equation ``eq-zeitpfad`` in
    ``docs/methodenbericht/f-unsicherheit.qmd``; Entscheid Q-2.3 (Verlauf zwischen und
    ausserhalb der Stützjahre)).

    Parameters
    ----------
    path : dict of int to float
        Support years and values, the values in the unit of the parameter.
    years : numpy.ndarray
        Years to evaluate, e.g. ``np.arange(2025, 2131)``.

    Returns
    -------
    numpy.ndarray
        One value per year, as floats, in the unit of the parameter.
    """
    support_years = sorted(path)
    support_values = [path[year] for year in support_years]
    return np.interp(years, support_years, support_values).astype(float)


def evaluate(spec: ValueSpec, years: np.ndarray) -> np.ndarray:
    """Evaluate a constant or a time path for each year.

    Parameters
    ----------
    spec : float or dict of int to float
        A constant value or a time path, in the unit of the parameter.
    years : numpy.ndarray
        Years to evaluate.

    Returns
    -------
    numpy.ndarray
        One value per year, as floats; a constant value is repeated in every year.
    """
    if isinstance(spec, dict):
        return interpolate_path(spec, years)
    return np.full(years.shape, float(spec))


@dataclass(frozen=True)
class ResolvedTable:
    """The values of a table in one scenario.

    Attributes
    ----------
    years : numpy.ndarray
        The support years.
    values : numpy.ndarray
        One number per support year, sex and age: ``values[i, s, a - first_age]``, with the
        sexes in the order of the table (``men`` before ``women``); in the unit of the table.
    first_age : int
        The age of the first column, in completed years.
    """

    years: np.ndarray
    values: np.ndarray
    first_age: int

    def in_years(self, years: np.ndarray) -> np.ndarray:
        """Evaluate the table in each year.

        Same rule as for time paths: linear between two support years, constant before the
        first and after the last one.

        Parameters
        ----------
        years : numpy.ndarray
            Years to evaluate.

        Returns
        -------
        numpy.ndarray
            The values by ``[year, sex, age]``, in the unit of the table.
        """
        position = np.interp(years, self.years, np.arange(len(self.years)))
        lower = np.floor(position).astype(int)
        upper = np.minimum(lower + 1, len(self.years) - 1)
        weight = (position - lower)[:, None, None]
        return (1 - weight) * self.values[lower] + weight * self.values[upper]

    def at_year(self, year: int) -> np.ndarray:
        """Return the values of one support year.

        Parameters
        ----------
        year : int
            A support year of the table.

        Returns
        -------
        numpy.ndarray
            The values by ``[sex, age]``, in the unit of the table.

        Raises
        ------
        ValueError
            If the table has no such support year.
        """
        position = np.flatnonzero(self.years == year)
        if len(position) == 0:
            raise ValueError(f"Die Tabelle hat kein Stützjahr {year}")
        return self.values[position[0]]

    def until(self, last_year: int, first_year: int) -> ResolvedTable:
        """Keep the support years in a range.

        Parameters
        ----------
        last_year : int
            Last support year to keep.
        first_year : int
            First support year to keep.

        Returns
        -------
        ResolvedTable
            The table with the support years from ``first_year`` to ``last_year``, both
            included.
        """
        rows = (self.years >= first_year) & (self.years <= last_year)
        return replace(self, years=self.years[rows], values=self.values[rows])


HISTORY_PARAMETERS = ("minimum_pension",)
"""Parameters whose values before the base year the model reads.

The minimum pension tells which years of the pension statistics lie without an adjustment in
between (ageing factors; Entscheid C-3.8 (Altersfaktor des Bestands)).
"""


POPULATION_PARAMETERS = (
    "total_fertility_rate",
    "immigration",
    "emigration",
    "life_expectancy_at_birth_men",
    "life_expectancy_at_birth_women",
    "sex_ratio_at_birth",
    "mortality_decline_constant_from",
    "mortality_decline_scale",
    "mortality_decline_taper_age",
    "mortality_plateau",
    "mortality_plateau_age",
)
"""Reference paths of module A: only a deviation from one of them changes the population."""

PROJECTED_ONLY = ("structural_factor_men", "structural_factor_women")
"""Reference paths without a value up to the base year of the parameter set: the BSV publishes the
structural factor from the first projected year on, so runs of the past have nothing to compare."""

ORDINANCE_PARAMETERS = ("minimum_pension", "pension_index")
"""Reference paths of the ordinances on the pension adjustment."""

REFERENCE_PARAMETERS = (*POPULATION_PARAMETERS, *PROJECTED_ONLY, *ORDINANCE_PARAMETERS)
"""Parameters whose path without any deviation the model also reads.

The child-raising and care credits follow the births relative to the scenario: only a deviation
of the birth rate from the path of the scenario changes them (Entscheid C-3.10 (Gutschriften
folgen der Geburtenziffer)). The pensions abroad follow those in Switzerland for the migration of
the scenario; who migrates beyond it changes the contribution years (Entscheid C-6.5 (Ansprüche der
Ausgewanderten), Entscheid C-6.6 (Beitragsjahre der zusätzlich Gewanderten)). The scenario without
any deviation of module A gives the emigration rates to compare with. New pensions follow a
structural factor that deviates from the scenario already before their trend ends (Entscheid C-3.7
(Neurente nach 2040 und Strukturfaktor)). A reform of the minimum pension counts from the amounts
of the ordinances, also in the years they name (Entscheid C-4.5 (Rundung der Minimalrente)).
"""


@dataclass(frozen=True)
class ResolvedParameters:
    """The input of :func:`ahv_model.model.run`: one value per parameter and year, and the tables.

    Attributes
    ----------
    scenario : str
        Name of the scenario.
    years : numpy.ndarray
        The model years.
    values : dict of str to numpy.ndarray
        One value per year for every parameter, in its unit. After the horizon of an official
        parameter the values are those of its continuation, or ``NaN`` if it has none.
    tables : dict of str to ResolvedTable
        The tables in this scenario (empty if none were given).
    official_until : dict of str to int
        The last official year of every official parameter with a horizon and of every table.
        Later values are assumptions; charts mark that range.
    based_on : str
        The official scenario a scenario file deviates from; empty for an official scenario.
    history : dict of str to (dict of int to float)
        For the parameters of :data:`HISTORY_PARAMETERS`, the values of the years before the
        base year that their own time path covers, up to its last support year,
        ``{year: value}``. Always from the parameter in ``parameters/base.yaml`` (or its low or
        high path), never from a scenario file or a slider: the past is observed like the base
        year (Entscheid C-3.8 (Altersfaktor des Bestands)). Empty if the path starts with the
        base year.
    supports : dict of str to Supports
        The support points of a setting, by official parameter of a development (Entscheid
        Q-2.12 (Stützpunkte für Entwicklungen)); empty without such a setting.
    references : dict of str to numpy.ndarray
        For each parameter in ``supports``, its path without the setting, one value per year.
    scenario_paths : dict of str to numpy.ndarray
        For each parameter in :data:`REFERENCE_PARAMETERS`, the path of the official scenario
        without any deviation (slider, scenario file or support point), joined with its
        continuation after the horizon, one value per year.
    """

    scenario: str
    years: np.ndarray
    values: dict[str, np.ndarray]
    tables: dict[str, ResolvedTable] = field(default_factory=dict)
    official_until: dict[str, int] = field(default_factory=dict)
    based_on: str = ""
    history: dict[str, dict[int, float]] = field(default_factory=dict)
    supports: dict[str, Supports] = field(default_factory=dict)
    references: dict[str, np.ndarray] = field(default_factory=dict)
    scenario_paths: dict[str, np.ndarray] = field(default_factory=dict)

    @property
    def official_scenario(self) -> str:
        """The official scenario to compare with.

        Returns
        -------
        str
            ``base``, ``low`` or ``high``: the scenario this one deviates from, or the
            scenario itself if it is official.
        """
        return self.based_on or self.scenario

    def __getitem__(self, parameter_id: str) -> np.ndarray:
        """The values per year of one parameter; ``KeyError`` if there is none."""
        return self.values[parameter_id]

    def at_start(self, parameter_id: str) -> float:
        """Return the value of a parameter in the base year.

        Parameters
        ----------
        parameter_id : str
            ID of the parameter.

        Returns
        -------
        float
            The value in the first model year, in the unit of the parameter.
        """
        return float(self.values[parameter_id][0])


def resolve(
    parameter_set: ParameterSet,
    scenario: str | Scenario = BASE,
    tables: Mapping[str, pd.DataFrame] | None = None,
) -> ResolvedParameters:
    """Turn a parameter set and a scenario into one value per year.

    Low and high take the value that each parameter gives for them, or its base value where it
    says ``base`` or ``{}`` (equation ``eq-szenario`` in
    ``docs/methodenbericht/f-unsicherheit.qmd``).

    Only use sets and scenarios from :func:`load_parameter_set` and :func:`load_scenario`:
    they check sources and locations, the models alone do not.

    An official parameter is valid up to its ``horizon``. In later years it takes the values of
    the assumption that continues it (``continues``), never its own last value. Without a
    continuation it has no value there (``NaN``), so nothing runs on silently
    (Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)).

    A deviation with one value (a slider) on a parameter with a time path or on a law changes the
    years after the base year; the base year keeps its value, because it is observed
    (Entscheid C-1.3 (Basisjahr beobachtet, Regler ab 2026), Entscheid Q-2.13 (Reformen mit
    Startjahr und Übergang), point 4). A deviation with a time path sets every year it covers.

    Parameters
    ----------
    parameter_set : ParameterSet
        The validated parameters.
    scenario : str or Scenario, default ``"base"``
        ``"base"``, ``"low"``, ``"high"`` or a loaded additional scenario.
    tables : mapping of str to pandas.DataFrame, optional
        The checked content of the table files, from :func:`ahv_model.tables.load_tables`.
        Without it the result has no tables.

    Returns
    -------
    ResolvedParameters
        Values per year for every parameter, and the tables of the scenario.

    Raises
    ------
    ParameterError
        If a scenario file names a parameter that the parameter set does not have.
    """
    years = (
        scenario.model_years(parameter_set)
        if isinstance(scenario, Scenario)
        else parameter_set.years
    ).as_array()
    if isinstance(scenario, Scenario):
        unknown = set(scenario.overrides) - set(parameter_set.parameters)
        if unknown:
            raise ParameterError(
                f"Szenario «{scenario.id}»: unbekannte Parameter {sorted(unknown)}"
            )
        name, official, overrides = scenario.id, scenario.based_on, scenario.overrides
    else:
        name, official, overrides = scenario, scenario, {}
    values = {}
    for parameter_id, parameter in parameter_set.parameters.items():
        own = evaluate(parameter.spec_for(official), years)
        override = overrides.get(parameter_id)
        if override is None or override.support is not None:
            values[parameter_id] = own  # support points act after the horizon is joined
        elif override.reform is not None:
            reform = override.reform
            before = own
            if parameter_id in ORDINANCE_PARAMETERS:
                # the amount counts at the level of the last ordinance (Entscheid C-4.5), so a
                # transition starts from there and not from the amount of the year before
                before = np.full(len(years), own[-1])
            path = reform.path(before, years)
            values[parameter_id] = np.where(years < reform.start, own, path)
        else:
            values[parameter_id] = evaluate(override.spec, years)
            if override.value is not None and (
                parameter.path is not None or is_law(parameter, parameter_set)
            ):
                values[parameter_id][0] = own[0]  # a time path or a law: the base year stays

    official_until: dict[str, int] = {}
    for parameter in parameter_set.parameters.values():
        if parameter.horizon is None:
            continue
        continuation = parameter_set.continuation_of(parameter.id)
        later = years > parameter.horizon
        values[parameter.id][later] = values[continuation.id][later] if continuation else np.nan
        own_value = parameter.id in overrides and overrides[parameter.id].kind not in (
            None,
            ParameterKind.OFFICIAL,
        )
        if not own_value:  # a deviation that is an assumption is official in no year
            official_until[parameter.id] = parameter.horizon
    supports, references = _apply_supports(parameter_set, overrides, years, values)

    history = {}
    for parameter_id in HISTORY_PARAMETERS:
        if parameter_id not in parameter_set.parameters:
            continue
        spec = parameter_set.parameters[parameter_id].spec_for(official)
        before = (
            np.arange(min(spec), min(int(years[0]), max(spec) + 1))
            if isinstance(spec, dict)
            else np.array([], int)
        )
        earlier = evaluate(spec, before)
        history[parameter_id] = {
            int(year): float(value) for year, value in zip(before, earlier, strict=True)
        }

    resolved_tables = {
        table_id: resolve_table(parameter_set.tables[table_id], frame, official)
        for table_id, frame in (tables or {}).items()
    }
    official_until.update(
        {table_id: parameter_set.tables[table_id].horizon for table_id in resolved_tables}
    )
    return ResolvedParameters(
        scenario=name,
        years=years,
        values=values,
        tables=resolved_tables,
        official_until=official_until,
        based_on=official if official != name else "",
        history=history,
        supports=supports,
        references=references,
        scenario_paths=_scenario_paths(parameter_set, official, years),
    )


def _scenario_paths(
    parameter_set: ParameterSet, official: str, years: np.ndarray
) -> dict[str, np.ndarray]:
    """The paths of :data:`REFERENCE_PARAMETERS` in the official scenario, without a deviation.

    An official parameter ends at its horizon; later years take the values of the assumption
    that continues it, as in :func:`resolve`.

    Parameters
    ----------
    parameter_set : ParameterSet
        The validated parameters.
    official : str
        ``base``, ``low`` or ``high``: the official scenario of the run.
    years : numpy.ndarray
        The model years.

    Returns
    -------
    dict of str to numpy.ndarray
        One value per year, by parameter; parameters the set does not have are left out.
    """
    paths: dict[str, np.ndarray] = {}
    for parameter_id in REFERENCE_PARAMETERS:
        parameter = parameter_set.parameters.get(parameter_id)
        if parameter is None:
            continue
        path = evaluate(parameter.spec_for(official), years)
        if parameter.horizon is not None:
            continuation = parameter_set.continuation_of(parameter_id)
            later = years > parameter.horizon
            path[later] = (
                evaluate(continuation.spec_for(official), years)[later] if continuation else np.nan
            )
        if parameter_id in PROJECTED_ONLY:
            path[years <= parameter_set.years.start] = np.nan
        paths[parameter_id] = path
    return paths


def _apply_supports(
    parameter_set: ParameterSet,
    overrides: Mapping[str, Override],
    years: np.ndarray,
    values: dict[str, np.ndarray],
) -> tuple[dict[str, Supports], dict[str, np.ndarray]]:
    """Add the deviation of support points to each development that has them (in place).

    The support points of the official parameter and of its continuation make one deviation of
    the joined path (Entscheid Q-2.12 (Stützpunkte für Entwicklungen),
    :func:`ahv_model.developments.deviation`).

    Returns
    -------
    tuple of (dict of str to Supports, dict of str to numpy.ndarray)
        The support points and the path without them, by official parameter.
    """
    supports: dict[str, Supports] = {}
    references: dict[str, np.ndarray] = {}
    for parameter in parameter_set.parameters.values():
        continuation = parameter_set.continuation_of(parameter.id)
        if parameter.horizon is None or continuation is None or continuation.slider is None:
            continue
        own = overrides.get(parameter.id)
        later = overrides.get(continuation.id)
        given = {
            **(own.support if own is not None and own.support is not None else {}),
            **(later.support if later is not None and later.support is not None else {}),
        }
        # a support point on the value of the scenario is no deviation (as in a scenario file)
        deviating = {
            year: level
            for year, level in given.items()
            if level != float(values[parameter.id][years == year][0])
        }
        early = any(year <= parameter.horizon for year in deviating)
        flag = own.from_measured if own is not None else None
        from_measured = early if flag is None else flag
        if not deviating and not from_measured:
            continue
        # next to a deviation before the horizon, or after any deviation, a point on the value of
        # the scenario is a knot: the path comes back to the scenario there
        first = min(deviating, default=int(years[-1]))
        points = {
            year: level
            for year, level in given.items()
            if year in deviating or (early and year <= parameter.horizon) or year > first
        }
        supports[parameter.id] = Supports(
            points=tuple(sorted((int(year), float(level)) for year, level in points.items())),
            official_until=None if early else parameter.horizon,
            end_range=(float(continuation.slider.min), float(continuation.slider.max)),
            # the start at the last measured value: by default only with a support point up to the
            # horizon, and the switch of the website sets it either way (Entscheid Q-2.12, point 6)
            measured=parameter.measured if from_measured else None,
        )
        references[parameter.id] = values[parameter.id].copy()
        values[parameter.id] = values[parameter.id] + deviation(
            values[parameter.id], years, supports[parameter.id]
        )
        after = years > parameter.horizon
        values[continuation.id] = np.where(after, values[parameter.id], values[continuation.id])
    return supports, references


def resolve_table(table: Table, frame: pd.DataFrame, scenario: str) -> ResolvedTable:
    """Turn the numbers of a checked table file into an array ``[support year, sex, age]``.

    A table with the scenarios ``[base, low, high]`` gives the lines of ``scenario``; a table
    with one scenario (``[base]`` or ``[actual]``) is the same in every scenario.

    Parameters
    ----------
    table : Table
        The table as declared in the parameter file.
    frame : pandas.DataFrame
        The checked content of the table file, one line per scenario, year, sex and age, with
        the columns ``scenario``, ``year``, ``sex``, ``age`` and ``value``.
    scenario : str
        ``base``, ``low`` or ``high``.

    Returns
    -------
    ResolvedTable
        The values of the table in this scenario, in the unit of the table.
    """
    wanted = scenario if len(table.scenarios) > 1 else table.scenarios[0]
    lines = frame[frame["scenario"] == wanted]
    lines = lines.assign(sex_rank=lines["sex"].map(SEXES.index))
    lines = lines.sort_values(["year", "sex_rank", "age"])
    n_ages = table.ages.last - table.ages.first + 1
    values = lines["value"].to_numpy(dtype=float)
    return ResolvedTable(
        years=np.array(table.years),
        values=values.reshape(len(table.years), len(table.sexes), n_ages),
        first_age=table.ages.first,
    )


# --------------------------------------------------------------------------------------
# Documentation
# --------------------------------------------------------------------------------------


def schema_fields() -> list[tuple[str, bool, str]]:
    """List the fields of a parameter for the documentation.

    The table in the method report is generated from this, so schema and documentation
    cannot drift apart.

    Returns
    -------
    list of tuple of (str, bool, str)
        For each field of :class:`Parameter`: its name, whether it is required, and its
        description in German.
    """
    rows = []
    for name, info in Parameter.model_fields.items():
        rows.append((name, info.is_required(), info.description or ""))
    return rows
