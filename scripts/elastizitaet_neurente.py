r"""Derive the elasticity of the mean old-age pension to the income from the pension formula.

Decision C-3.7: after 2040 the level of new pensions follows the structural factor of the
incomes with the elasticity :math:`\eta`. If every relevant average income grows by :math:`g`,
a full pension between the minimum :math:`m` and the maximum pension :math:`2m` grows by its
variable part times :math:`g` (Art. 34 paras. 2 and 3 AHVG):

.. math::

    v(R) = R - 0.74\,m \quad (R \le 1.52\,m), \qquad v(R) = R - 1.04\,m \quad (R > 1.52\,m)

Minimum and maximum pensions, pensions above the maximum (supplements) and couples at the cap
(3780 francs together) do not grow. Over all old-age pensions in Switzerland in December 2025:

.. math::

    \eta = \frac{\sum v(R)}{\sum R}

with the middle of each class of table T8 of the AHV statistics. Partial pensions (below the
minimum) have no class of their income; they count with the elasticity of the full pensions of
single persons. The sum of partial pensions of single persons comes from the total and the mean
of the table. Couples (T8.3) count with the mean pension of the man and of the woman of each
class; classes at or above the cap do not grow.

Usage::

    uv run python scripts/elastizitaet_neurente.py   # prints eta (reads the local original files)

The variant «upper bound» of decision C-3.7 is the highest elasticity of a single
pension, :func:`maximum_elasticity`.
"""

import sys

from openpyxl.worksheet.worksheet import Worksheet

from ahv_model import paths
from ahv_model.excel import get_sheet, open_workbook
from ahv_model.reference import LayoutError, raw_file
from ahv_model.sources import load_sources

MINIMUM = 1260.0
"""Minimum pension of December 2025 in francs (parameter ``minimum_pension``, Art. 34 para. 5)."""
FIXED_LOW, FIXED_HIGH, KINK = 0.74, 1.04, 1.52
"""Fixed parts of the pension and the kink, in minimum pensions (Art. 34 paras. 2 and 3 AHVG)."""
CAP = 3780.0
"""Cap of the two pensions of a couple in December 2025: 150 percent of the maximum pension."""
YEAR = "2025"
SINGLES = ("bfs_ahv_t08_1_rentenhoehe_maenner", "bfs_ahv_t08_2_rentenhoehe_frauen")
COUPLES = "bfs_ahv_t08_3_rentenhoehe_ehepaare"
TOTAL_COLUMN = 7


def variable_part(pension: float) -> float:
    """The part of a full pension that grows with the income, :math:`v(R)`."""
    if pension <= MINIMUM or pension >= 2 * MINIMUM:
        return 0.0
    fixed = FIXED_LOW if pension <= KINK * MINIMUM else FIXED_HIGH
    return pension - fixed * MINIMUM


def single_classes(table: Worksheet) -> tuple[list[tuple[float, float]], float, float]:
    """Classes of T8.1 or T8.2: full pensions (pension, number), partial ones (number, sum)."""
    full: list[tuple[float, float]] = []
    partial_number = total_number = mean = None
    for row in range(1, table.max_row + 1):
        label, number = table.cell(row, 1).value, table.cell(row, TOTAL_COLUMN).value
        if label == "Total":
            total_number = float(number)
        elif label == "Durchschnitt":
            mean = float(number)
        elif isinstance(label, int | float):
            full.append((float(label), float(number)))
        elif isinstance(label, str) and " - " in label:
            low, high = (float(x) for x in label.split(" - "))
            full.append(((low + high) / 2, float(number)))
        elif isinstance(label, str) and label.startswith("<"):
            partial_number = float(number)
        elif isinstance(label, str) and label.startswith("mehr als"):
            full.append((2 * MINIMUM, float(number)))
    if partial_number is None or total_number is None or mean is None:
        raise LayoutError("Tabelle T8: Zeilen «<», «Total» oder «Durchschnitt» fehlen")
    partial_sum = total_number * mean - sum(p * n for p, n in full)
    return full, partial_number, partial_sum


def couple_classes(table: Worksheet) -> list[tuple[float, float, float, bool]]:
    """Classes of T8.3: (number of couples, mean pension of the man, of the woman, at the cap)."""
    rows = []
    for row in range(1, table.max_row + 1):
        label = table.cell(row, 1).value
        if table.cell(row, 2).value != "BezügerInnen" or label == "Total":
            continue
        capped = label == CAP or (isinstance(label, str) and label.startswith("mehr als"))
        number = float(table.cell(row, TOTAL_COLUMN).value)
        men = float(table.cell(row + 1, TOTAL_COLUMN).value)
        women = float(table.cell(row + 2, TOTAL_COLUMN).value)
        rows.append((number, men, women, capped))
    if not rows:
        raise LayoutError("Tabelle T8.3: keine Zeilen «BezügerInnen»")
    return rows


def maximum_elasticity() -> float:
    r"""The highest elasticity of a single pension: at the kink, :math:`(1.52 - 0.74) / 1.52`.

    Below the kink the share :math:`v(R)/R = 1 - 0.74\,m/R` grows with :math:`R`; above it the fixed
    part is :math:`1.04\,m`, so the share drops to 0.316 just above the kink and rises again to
    :math:`(2 - 1.04)/2 = 0.48` at the maximum.
    """
    return (KINK - FIXED_LOW) / KINK


def elasticity() -> float:
    r""":math:`\eta` from the local original files of table T8 (module docstring)."""
    repo_root = paths.REPO_ROOT
    registry = load_sources(paths.SOURCES_FILE)
    variable = full = partial = 0.0
    for source_id in SINGLES:
        path = raw_file(registry, source_id, repo_root)
        classes, _, partial_sum = single_classes(get_sheet(open_workbook(path), YEAR, path))
        variable += sum(n * variable_part(p) for p, n in classes)
        full += sum(n * p for p, n in classes)
        partial += partial_sum
    single_elasticity = variable / full
    path = raw_file(registry, COUPLES, repo_root)
    couple_variable = couple_sum = couple_partial = 0.0
    for number, men, women, capped in couple_classes(get_sheet(open_workbook(path), YEAR, path)):
        for pension in (men, women):
            couple_sum += number * pension
            if capped:
                continue
            if pension < MINIMUM:
                couple_partial += number * pension
            else:
                couple_variable += number * variable_part(pension)
    moving = variable + couple_variable + single_elasticity * (partial + couple_partial)
    return moving / (full + partial + couple_sum)


def main() -> int:
    """Print the elasticity."""
    print(f"Elastizität der mittleren Altersrente (Dezember {YEAR}): {elasticity():.4f}")
    print(f"Höchste Elastizität einer einzelnen Rente (am Knick): {maximum_elasticity():.4f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
