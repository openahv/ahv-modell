"""Uncertain assumptions with a second value (decision L-3.6).

``parameters/assumptions.yaml`` lists the big assumptions of the base case that a good source
answers differently, each with its alternatives. An alternative is a handful of deviations in the
form of a scenario file (:class:`ahv_model.parameters.Override`) and keeps its rules. The website
switches one on like any other setting, ``{"assumption.<id>": "<alternative>"}``;
:func:`overrides_of` turns such settings into the deviations of the run, so an assumption combines
with every reform, takes part in the effects and goes into the scenario file. Nothing here changes
the base case.
"""

from __future__ import annotations

from collections.abc import Mapping
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ahv_model.parameters import (
    BASE,
    Override,
    ParameterError,
    ParameterSet,
    Scenario,
    SourceRef,
    check_sources,
    describe_errors,
    read_parameter_file,
    scenario_problems,
)
from ahv_model.sources import ID_PATTERN, SourceRegistry

PREFIX = "assumption."
"""Start of the key of an uncertain assumption among the settings of the website."""


class Assumption(BaseModel):
    """One uncertain assumption with its alternatives.

    Attributes
    ----------
    decision : str
        Decision of the catalog behind the value of the base case, e.g. ``B-1.4``.
    open_since : str
        Month since which the question is open, ``YYYY-MM``.
    base_sources : list of SourceRef
        What supports the value of the base case, each source with its location.
    base_only : bool
        Whether the values fit the base scenario only: They were measured against the reference
        scenario of the BFS, or low and high have values of their own there.
    overlap : str or None
        Assumptions with the same name describe partly the same gap: nobody adds their effects.
    alternatives : dict of str to dict of str to Override
        Alternative -> parameter -> deviation.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    decision: str = Field(pattern=r"^[A-Z]-\d+\.\d+$")
    open_since: str = Field(pattern=r"^20\d\d-(0[1-9]|1[0-2])$")
    base_sources: list[SourceRef] = Field(min_length=1)
    base_only: bool = False
    overlap: str | None = Field(default=None, pattern=ID_PATTERN)
    alternatives: dict[str, dict[str, Override]] = Field(min_length=1)


class AssumptionSet(BaseModel):
    """The content of ``parameters/assumptions.yaml``.

    Attributes
    ----------
    schema_version : int
        Version of the file format; currently 1.
    assumptions : dict of str to Assumption
        The uncertain assumptions.
    together : dict of str to dict of str to str
        Name of a run with several alternatives -> assumption -> alternative.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal[1]
    assumptions: dict[str, Assumption] = Field(min_length=1)
    together: dict[str, dict[str, str]]

    def settings(self, name: str) -> dict[str, str]:
        """The settings of the website for one of the runs of :attr:`together`."""
        return {PREFIX + key: alternative for key, alternative in self.together[name].items()}

    def scenarios(self) -> list[Scenario]:
        """Every alternative as a deviation from the base scenario; ``id`` and ``label`` name it."""
        return [
            Scenario(
                schema_version=1,
                id=key,
                label=f"{key}.{name}",
                description=name,
                based_on=BASE,
                overrides=overrides,
            )
            for key, assumption in self.assumptions.items()
            for name, overrides in assumption.alternatives.items()
        ]


def load_assumptions(
    path: Path, parameter_set: ParameterSet, sources: SourceRegistry
) -> AssumptionSet:
    """Load the uncertain assumptions and check them like scenario files.

    Every alternative must be a valid deviation from the base scenario
    (:func:`ahv_model.parameters.scenario_problems`). Two assumptions never change the same
    parameter, so they always combine, and a run of several alternatives names one alternative per
    assumption and one assumption per overlap.

    Raises
    ------
    ParameterError
        With a list of all problems found.
    """
    try:
        content = AssumptionSet.model_validate(read_parameter_file(path))
    except ValidationError as error:
        problems = describe_errors("Unsichere Annahmen", error)
        raise ParameterError(f"{path}:\n" + "\n".join(problems)) from error
    problems = [
        f"  - Unsichere Annahme «{scenario.label}»: {problem.strip().removeprefix('- ')}"
        for scenario in content.scenarios()
        for problem in scenario_problems(scenario, parameter_set, sources)
    ]
    for key, assumption in content.assumptions.items():
        problems += check_sources(key, assumption.base_sources, sources)
    problems += _shared_parameters(content) + _together_problems(content)
    if problems:
        raise ParameterError(f"{path}:\n" + "\n".join(problems))
    return content


def _shared_parameters(content: AssumptionSet) -> list[str]:
    owner: dict[str, str] = {}
    problems = []
    for key, assumption in content.assumptions.items():
        for parameter_id in {p for a in assumption.alternatives.values() for p in a}:
            other = owner.setdefault(parameter_id, key)
            if other != key:
                problems.append(f"  - «{parameter_id}» gehört zu zwei Annahmen: «{other}», «{key}»")
    return problems


def _together_problems(content: AssumptionSet) -> list[str]:
    problems = []
    for name, chosen in content.together.items():
        seen: set[str] = set()
        for key, alternative in chosen.items():
            assumption = content.assumptions.get(key)
            if assumption is None or alternative not in assumption.alternatives:
                problems.append(f"  - Gesamtlauf «{name}»: unbekannt «{key}: {alternative}»")
            elif assumption.overlap in seen:
                problems.append(f"  - Gesamtlauf «{name}»: «{assumption.overlap}» zählt doppelt")
            elif assumption.overlap is not None:
                seen.add(assumption.overlap)
    return problems


def is_assumption(key: str) -> bool:
    """Whether the key of a setting of the website names an uncertain assumption."""
    return key.startswith(PREFIX)


def problem_of(
    content: AssumptionSet, based_on: str, key: str, alternative: object
) -> dict[str, Any] | None:
    """What is wrong with the setting of an uncertain assumption, or ``None``."""
    assumption = content.assumptions.get(key.removeprefix(PREFIX))
    if assumption is None:
        return {"code": "unknown_assumption"}
    if not isinstance(alternative, str) or alternative not in assumption.alternatives:
        return {"code": "unknown_alternative"}
    if assumption.base_only and based_on != BASE:
        return {"code": "assumption_base_only"}
    return None


def overrides_of(content: AssumptionSet, values: Mapping[str, Any]) -> dict[str, Override]:
    """The deviations of the assumptions among the settings of the website.

    They name no ``set_by``: in the settings of the website every value is the choice of the person
    who switched it on (decision Q-2.12).
    """
    return {
        parameter_id: override.model_copy(update={"set_by": None})
        for key, alternative in values.items()
        if is_assumption(key)
        for parameter_id, override in content.assumptions[key.removeprefix(PREFIX)]
        .alternatives[alternative]
        .items()
    }
