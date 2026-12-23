"""Columns of the yearly table of module C, and the check that stops a run with impossible values.

Every column has a German label and a unit. Amounts are at current prices unless the label says
otherwise. Pensions in December are counted in pensions; mean pensions and new pensions are
measured in minimum pensions (the mean pension divided by the minimum pension of the year).
Decision C-1.3 (a run with parameters that do not fit together stops with a message).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ahv_model.benefits.distribution import CLASS_LABELS, PENSION_CLASSES
from ahv_model.labour import SEX_NAMES

PLACE_LABELS = {"switzerland": "in der Schweiz", "abroad": "im Ausland"}
"""German labels of the places of residence of the pensioners."""

SEX_LABELS = {"men": "Männer", "women": "Frauen"}
"""German labels of the sexes."""

YEARLY_COLUMNS: dict[str, tuple[str, str]] = {
    "pension_index": (
        "Rentenindex (Mischindex): Stand der Verordnung, danach vom Modell fortgeschrieben",
        "Punkte (Basis wie in der Verordnung)",
    ),
    "minimum_pension": ("Minimalrente", "Franken pro Monat"),
    "maximum_pension": ("Maximalrente", "Franken pro Monat"),
    "couple_pension_cap": ("Plafond der beiden Renten eines Ehepaares", "Franken pro Monat"),
    "old_age_pensioners_switzerland_men": (
        "Altersrenten in der Schweiz im Dezember, Männer",
        "Renten",
    ),
    "old_age_pensioners_switzerland_women": (
        "Altersrenten in der Schweiz im Dezember, Frauen",
        "Renten",
    ),
    "old_age_pensioners_abroad_men": ("Altersrenten im Ausland im Dezember, Männer", "Renten"),
    "old_age_pensioners_abroad_women": ("Altersrenten im Ausland im Dezember, Frauen", "Renten"),
    **{
        f"old_age_pensioners_mean_{place}_{sex}": (
            f"Altersrenten {where} im Mittel des Jahres, {SEX_LABELS[sex]}",
            "Renten",
        )
        for place, where in PLACE_LABELS.items()
        for sex in SEX_NAMES
    },
    "new_pension_level_men": ("Neurente der Männer in der Schweiz", "Minimalrenten"),
    "new_pension_level_women": ("Neurente der Frauen in der Schweiz", "Minimalrenten"),
    "new_pension_credits_men": (
        "Davon Erziehungs- und Betreuungsgutschriften in der Neurente der Männer",
        "Minimalrenten",
    ),
    "new_pension_credits_women": (
        "Davon Erziehungs- und Betreuungsgutschriften in der Neurente der Frauen",
        "Minimalrenten",
    ),
    "couple_cap_lift_men": (
        "Anhebung der Altersrenten der Männer durch einen Plafond der Ehepaare über dem geltenden "
        "Recht (0 beim geltenden Recht)",
        "Anteil",
    ),
    "couple_cap_lift_women": (
        "Anhebung der Altersrenten der Frauen durch einen Plafond der Ehepaare über dem geltenden "
        "Recht (0 beim geltenden Recht)",
        "Anteil",
    ),
    "mean_pension_switzerland_men": (
        "Durchschnittliche Altersrente in der Schweiz, Männer",
        "Minimalrenten",
    ),
    "mean_pension_switzerland_women": (
        "Durchschnittliche Altersrente in der Schweiz, Frauen",
        "Minimalrenten",
    ),
    "mean_pension_abroad_men": (
        "Durchschnittliche Altersrente im Ausland, Männer",
        "Minimalrenten",
    ),
    "mean_pension_abroad_women": (
        "Durchschnittliche Altersrente im Ausland, Frauen",
        "Minimalrenten",
    ),
    "mean_old_age_pension": ("Durchschnittliche Altersrente, alle", "Minimalrenten"),
    "old_age_pensions_switzerland": ("Altersrenten in der Schweiz", "Mio. Franken"),
    "old_age_pensions_abroad": ("Altersrenten ins Ausland", "Mio. Franken"),
    "old_age_pensions_migration": (
        "Altersrenten: Beitragsjahre der Personen, die mehr oder weniger wandern als im Szenario, "
        "je nach Richtung negativ (eigener Posten)",
        "Mio. Franken",
    ),
    "survivor_pensions": ("Witwen-, Witwer- und Waisenrenten", "Mio. Franken"),
    "child_pensions": ("Kinderrenten und Zusatzrenten", "Mio. Franken"),
    "widow_pensions": ("Witwenrenten (in den Hinterlassenenrenten)", "Mio. Franken"),
    "widower_pensions": (
        "Witwerrenten mit dem Zusatzbestand nach dem Urteil des EGMR (in den Hinterlassenenrenten)",
        "Mio. Franken",
    ),
    "widower_pensions_after_ruling": (
        "Zusatzbestand der Witwerrenten nach dem Urteil des EGMR (in den Witwerrenten)",
        "Mio. Franken",
    ),
    "orphan_pensions": ("Waisenrenten (in den Hinterlassenenrenten)", "Mio. Franken"),
    "spouse_supplements": (
        "Zusatzrenten für Ehepartner (in den Kinder- und Zusatzrenten)",
        "Mio. Franken",
    ),
    "commuter_share": ("Anteil der Grenzgänger am Erwerbsvolumen", "Anteil"),
    "old_age_pensions_abroad_commuters": (
        "Zuschlag zu den Altersrenten ins Ausland aus der Veränderung des Anteils der Grenzgänger, "
        "negativ bei einem Rückgang (in den Altersrenten ins Ausland)",
        "Mio. Franken",
    ),
    "old_age_pensions_abroad_emigrants": (
        "Mitgenommene Ansprüche: Altersrenten ins Ausland, weil mehr Personen auswandern als im "
        "Szenario, negativ bei weniger (in den Altersrenten ins Ausland)",
        "Mio. Franken",
    ),
    "transition_supplements": ("Rentenzuschläge der Übergangsgeneration (AHV 21)", "Mio. Franken"),
    "ordinary_pensions": ("Ordentliche Renten ohne 13. Altersrente", "Mio. Franken"),
    "thirteenth_pension_no_entitlement": (
        "Anteil der Altersrenten ohne Anspruch auf die 13. Altersrente (leer ohne 13. Altersrente)",
        "Anteil",
    ),
    "thirteenth_pension": ("13. Altersrente", "Mio. Franken"),
    "helplessness_allowances": ("Hilflosenentschädigungen", "Mio. Franken"),
    "other_expenditure": ("Übrige Ausgaben (Durchführung, Hilfsmittel, Beiträge)", "Mio. Franken"),
    "expenditure": ("Ausgaben der AHV", "Mio. Franken"),
    "expenditure_2025_prices": ("Ausgaben der AHV zu Preisen von 2025", "Mio. Franken"),
    **{
        f"pensions_{name}_{place}": (f"Altersrenten {where}, {CLASS_LABELS[name]}", "Renten")
        for place, where in PLACE_LABELS.items()
        for name in PENSION_CLASSES
    },
}
"""Columns of the yearly table of module C: German label and unit."""

NOT_EVERY_YEAR = ("thirteenth_pension_no_entitlement",)
"""Columns without a value in some years: the share without entitlement to the 13th old-age
pension is empty as long as there is no 13th pension."""

MAY_BE_NEGATIVE = (
    "old_age_pensions_abroad_commuters",
    "old_age_pensions_abroad_emigrants",
    "old_age_pensions_migration",
)
"""Columns that can be negative: the supplement for the commuters when their share falls below that
of the last year of the trend (decision C-6.2), the claims of the emigrants when fewer persons
leave than in the scenario (decision C-6.5; the pensions abroad that contain both cannot), and the
contribution years of who migrates in addition (decision C-6.6)."""

MEAN_PENSIONS = (
    "mean_old_age_pension",
    *(f"mean_pension_{place}_{sex}" for place in PLACE_LABELS for sex in SEX_NAMES),
    *(f"new_pension_level_{sex}" for sex in SEX_NAMES),
)
"""Columns with a mean pension in minimum pensions, of all pensions or of the new ones; none
can exceed the maximum pension."""


def check_benefits(yearly: pd.DataFrame, maximum_factor: np.ndarray) -> None:
    """Stop with a message if a result of module C is impossible.

    Impossible is a value that is no number, an infinite or a negative one (except in
    :data:`MAY_BE_NEGATIVE`), and a mean pension above the maximum pension. Parameters that do
    not fit together lead there, for example a trend of the pensions abroad that runs for too
    long.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of module C, one row per year, the columns of :data:`YEARLY_COLUMNS`.
    maximum_factor : numpy.ndarray
        Maximum pension in minimum pensions, ``[year]``.

    Raises
    ------
    ValueError
        If a column has an impossible value; the message names the column and the first year.
    """
    for name in yearly.columns:
        values = yearly[name].to_numpy(dtype=float)
        impossible = ~np.isfinite(values)
        if name not in MAY_BE_NEGATIVE:
            impossible |= values < 0
        if name in NOT_EVERY_YEAR:
            impossible &= ~np.isnan(values)
        if name in MEAN_PENSIONS:
            impossible |= values > maximum_factor
        if impossible.any():
            year = int(yearly.index[int(np.argmax(impossible))])
            label = YEARLY_COLUMNS[name][0]
            raise ValueError(
                f"Modul C: «{label}» hat im Jahr {year} keinen möglichen Wert "
                f"({values[int(np.argmax(impossible))]}). Die Parameter passen nicht zusammen."
            )
