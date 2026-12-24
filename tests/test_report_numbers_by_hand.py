"""Numbers in the report that are typed by hand, checked against a run of the model.

The run behind such a number switches off a part of the model that no parameter controls, or the
docs build has no variable for it. These tests keep the typed numbers from going stale.
"""

import re
from dataclasses import replace

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits import pension_level
from ahv_model.demography import MEN, WOMEN
from ahv_model.model import load_inputs, run
from tests.helpers import load_script

CHAPTERS = ("c-leistungen.qmd", "unklarheiten.qmd")
YEARS = (2030, 2040, 2070, 2130)


def _typed_effects(chapter: str) -> list[str]:
    """The four effects of the ageing factor as they stand in a chapter."""
    text = (paths.REPO_ROOT / "docs" / "methodenbericht" / chapter).read_text(encoding="utf-8")
    start = text.index("hne Altersfaktor")
    sentence = text[start : text.index("Prozent tiefer", start)]
    return re.findall(r"\d{4} um (\d+,\d+)", sentence)


def test_the_effect_without_ageing_factor_matches_a_run(monkeypatch: pytest.MonkeyPatch) -> None:
    """Expenditure without ageing factor (all 1) against the base case, minus 1, in percent."""
    parameters = load_inputs("base")
    base = run(parameters).yearly["expenditure"]
    monkeypatch.setattr(
        pension_level, "ageing_factors", lambda before, _after: np.ones(before.shape[1:])
    )
    without = run(parameters).yearly["expenditure"]
    expected = [f"{100 * (1 - without[year] / base[year]):.2f}".replace(".", ",") for year in YEARS]
    for chapter in CHAPTERS:
        assert _typed_effects(chapter) == expected, chapter


def _on_one_line(page: str, folder: str = "methodenbericht") -> str:
    """The text of a page with every line break as a blank."""
    text = (paths.REPO_ROOT / "docs" / folder / page).read_text(encoding="utf-8")
    return " ".join(text.split())


def _from_65_with_open_class(values: np.ndarray) -> np.ndarray:
    """Ages 65 to 99 one by one and everybody from 100 on, as in the statistics, ``[sex, age]``."""
    return np.column_stack([values[:, 65:100], values[:, 100:].sum(axis=1)])


def test_the_ages_with_a_take_up_rate_above_one_are_those_of_the_text() -> None:
    """Without the widows the statistics counts (Entscheid C-1.6), one age of the women is left."""
    results = run(load_inputs("base"))
    people = results.demography.population.population[0]
    rates = _from_65_with_open_class(results.benefits.pensioners[0])
    rates = rates / _from_65_with_open_class(people)
    above = {(int(sex), int(age) + 65): rates[sex, age] for sex, age in np.argwhere(rates > 1)}
    assert above == {
        (WOMEN, 99): pytest.approx(1.0007, abs=5e-5),
        (MEN, 100): pytest.approx(1.0208, abs=5e-5),
    }
    text = _on_one_line("c-leistungen.qmd")
    assert "den Frauen mit 99 Jahren 1,0007" in text
    assert "den Männern ab 100 Jahren 1,0208" in text


def test_the_level_of_the_early_pensions_of_the_transition_cohorts_matters_little() -> None:
    """Five points more raise the expenditure 2030 by 0.04 percent and nothing from 2035 on."""
    parameters = load_inputs("base")
    level = "early_pension_level_transition"
    values = {**parameters.values, level: parameters.values[level] + 0.05}
    raised = run(replace(parameters, values=values)).yearly["expenditure"]
    effect = raised / run(parameters).yearly["expenditure"] - 1
    assert 100 * effect[2030] == pytest.approx(0.04, abs=0.005)
    assert effect.loc[2035:].abs().max() < 1e-12
    assert "heben die Ausgaben 2030 um 0,04 Prozent, ab 2035 nicht" in _on_one_line(
        "c-leistungen.qmd"
    )


def test_the_growth_of_the_child_pensions_is_that_of_the_table() -> None:
    """Child pensions without the supplements for spouses, over the minimum pension, against 2025:
    the model and the old driver (Entscheid C-2.6) with the same pension per child in every year."""
    parameters = load_inputs("base")
    rules = (
        "child_pension_growth_by_births",
        "child_pensions_by_parents_age",
        "child_pension_follows_new_pension",
    )

    def growth(switched_off: tuple[str, ...]) -> list[str]:
        off = dict.fromkeys(switched_off, np.zeros(len(parameters.years)))
        yearly = run(replace(parameters, values={**parameters.values, **off})).yearly
        pensions = yearly["child_pensions"] - yearly["spouse_supplements"]
        pensions = pensions / yearly["minimum_pension"]
        return [f"{100 * (pensions[year] / pensions[2025] - 1):.0f}" for year in (2030, 2035, 2040)]

    model, old = growth(()), growth(rules)
    table = _on_one_line("unklarheiten.qmd")
    for now, before in zip(model, old, strict=True):
        assert f" Prozent | +{now} Prozent | +{before} Prozent |" in table
    decision = _on_one_line("C-2-hinterlassenen-und-kinderrenten.md", "entscheidungen")
    assert "Das Modell rechnet mit {}, {} und {} Prozent".format(*model) in decision
    assert "der alte Treiber lag bei {}, {} und {} Prozent".format(*old) in decision


def test_the_pensions_abroad_in_2100_are_those_of_the_cross_check() -> None:
    """Entscheid C-6.5 compares them with the claims of all emigrants since 2026 and the commuters."""
    abroad, claims, commuters = load_script("anspruch_ausgewanderte").cross_check()
    shares = (abroad, claims, commuters, claims + commuters)
    numbers = [f"{share:.1f}".replace(".", ",") for share in shares]
    chapter = (
        "2100 {} Prozent jener in der Schweiz; die Ansprüche aller Ausgewanderten seit 2026 ({} Prozent) und "
        "der Anteil der Grenzgänger ({} Prozent) ergeben zusammen {} Prozent"
    )
    decision = (
        "2100 {} Prozent jener in der Schweiz (aus dem Trend 2015 bis 2025); die Ansprüche aller "
        "Ausgewanderten seit 2026 geben {} Prozent, die Grenzgänger {} Prozent, zusammen {} Prozent."
    )
    assert chapter.format(*numbers) in _on_one_line("c-leistungen.qmd")
    page = _on_one_line("C-6-renten-im-ausland.md", "entscheidungen")
    assert decision.format(*numbers) in page
