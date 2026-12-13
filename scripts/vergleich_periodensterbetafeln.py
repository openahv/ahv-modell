r"""Write the comparison run «life expectancy after the period life tables 2023 of the BFS».

The run ``parameters/scenarios/lebenserwartung_bfs_periodentafeln.yaml`` lets the life
expectancy at birth steer the mortality up to 2130 (``mortality_decline_constant_from`` = 2131).
Up to 2055 the path is that of the reference scenario of the BFS; after 2055 it grows as in the
period life tables 2023 of the BFS (Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)):

.. math::

    e_s(t) = e^{\text{Ref}}_s(H)
        + \bigl(e^{\text{PT}}_s(t) - e^{\text{PT}}_s(H)\bigr), \qquad t > H

with :math:`H` = 2055, the path :math:`e^{\text{Ref}}` of ``parameters/base.yaml`` and the life
expectancy at birth :math:`e^{\text{PT}}` of the period life tables (cube px-x-0102020300_102,
source ``bfs_periodensterbetafeln_2023``), rounded to two decimals like the cube.

Usage::

    uv run python scripts/vergleich_periodensterbetafeln.py          # write the scenario file
    uv run python scripts/vergleich_periodensterbetafeln.py --check  # only compare
"""

import argparse
import sys
from pathlib import Path

from ahv_model import paths
from ahv_model.parameters import load_parameter_set
from ahv_model.px import read_px
from ahv_model.reference import raw_file
from ahv_model.sources import load_sources

TARGET = Path("parameters/scenarios/lebenserwartung_bfs_periodentafeln.yaml")
SOURCE_ID = "bfs_periodensterbetafeln_2023"
HORIZON = 2055
LAST_YEAR = 2130
SEXES = {"men": "Mann", "women": "Frau"}
SEX_LABELS = {"men": "Männer", "women": "Frauen"}
PATH_INDENT = " " * 7  # after the indent of the key: column 11 like the other scenario files
LINE_LENGTH = 108

DECISION = '{id: entscheid_l_2_4, at: "Entscheid L-2.4"}'
CUBE_AT = (
    "Würfel px-x-0102020300_102: Geschlecht «{sex}», Alter «0 Jahre», Beobachtungseinheit "
    "«Lebenserwartung (ex)», Jahre {first} bis {last}"
)
HEAD = [
    "# Vergleichslauf (Entscheid L-2.4): Die Lebenserwartung bei Geburt steuert die Sterblichkeit",
    "# bis 2130. Bis 2055 der Pfad der Referenz, danach wächst sie wie in den Periodensterbetafeln",
    "# 2023 des BFS (anderes Modell des BFS, Stand 2023). Kein amtliches Szenario. Geschrieben von",
    "# scripts/vergleich_periodensterbetafeln.py; nicht von Hand ändern.",
    "",
    "schema_version: 1",
    "id: lebenserwartung_bfs_periodentafeln",
    'label: "Vergleich: Lebenserwartung nach 2055 wie die Periodensterbetafeln 2023 des BFS"',
    "description: >-",
    "  Nach 2055 steigt die Lebenserwartung bei Geburt so stark wie in den Periodensterbetafeln",
    "  2023 des BFS, für Männer bis {men} und für Frauen bis {women} Jahre im Jahr 2130; sie",
    "  steuert die Sterblichkeit bis 2130.",
    "based_on: base",
    "",
    "overrides:",
    "  mortality_decline_constant_from:",
    "    set_by: KI (Claude)",
    "    value: 2131",
    "    sources:",
    "      - " + DECISION,
    "    rationale: Ein Jahr nach 2130 heisst «nie»; die Lebenserwartung steuert dann bis 2130.",
]


def period_table_life_expectancy(repo_root: Path) -> dict[str, dict[int, float]]:
    r"""Life expectancy at birth of the period life tables 2023, 2055 to 2130, by sex.

    Parameters
    ----------
    repo_root : pathlib.Path
        Root of the repository; the cube lies in ``data/raw/``.

    Returns
    -------
    dict of str to dict of int to float
        ``"men"`` and ``"women"`` -> calendar year -> :math:`e^{\text{PT}}_s(t)` in years.
    """
    cube = read_px(raw_file(load_sources(paths.SOURCES_FILE), SOURCE_ID, repo_root))
    return {
        sex: {
            year: float(
                cube.select(
                    {
                        "Jahr": str(year),
                        "Geschlecht": label,
                        "Alter": "0 Jahre",
                        "Beobachtungseinheit": "Lebenserwartung (ex)",
                    }
                )
            )
            for year in range(HORIZON, LAST_YEAR + 1)
        }
        for sex, label in SEXES.items()
    }


def paths_after_horizon(repo_root: Path = paths.REPO_ROOT) -> dict[str, dict[int, float]]:
    """:math:`e_s(t)` for 2056 to 2130 (module docstring), by sex.

    Parameters
    ----------
    repo_root : pathlib.Path
        Root of the repository.

    Returns
    -------
    dict of str to dict of int to float
        ``"men"`` and ``"women"`` -> calendar year -> life expectancy at birth in years, rounded
        to two decimals.
    """
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))
    table = period_table_life_expectancy(repo_root)
    result = {}
    for sex, values in table.items():
        path = parameter_set[f"life_expectancy_at_birth_{sex}"].path
        assert path is not None
        start = float(path[HORIZON])
        result[sex] = {
            year: round(start + values[year] - values[HORIZON], 2)
            for year in range(HORIZON + 1, LAST_YEAR + 1)
        }
    return result


def _path_lines(path: dict[int, float]) -> list[str]:
    """A time path as a YAML flow mapping, wrapped like the other scenario files."""
    items = [f"{year}: {value!r}" for year, value in path.items()]
    lines, line = [], "    path: {"
    for index, item in enumerate(items):
        piece = item + ("}" if index == len(items) - 1 else ",")
        if len(line) + 1 + len(piece) > LINE_LENGTH:
            lines.append(line)
            line = "    " + PATH_INDENT + piece
        else:
            line = line + ("" if line.endswith("{") else " ") + piece
    return [*lines, line]


def _override_lines(sex: str, path: dict[int, float]) -> list[str]:
    """The override of the life expectancy after 2055 of one sex."""
    cube_at = CUBE_AT.format(sex=SEXES[sex], first=HORIZON, last=LAST_YEAR)
    return [
        "",
        f"  life_expectancy_at_birth_{sex}_after_2055:",
        "    set_by: KI (Claude)",
        *_path_lines(path),
        "    sources:",
        "      - " + DECISION,
        f"      - id: {SOURCE_ID}",
        f'        at: "{cube_at}"',
        "    rationale: >-",
        f"      Wert 2055 der Referenz ({SEX_LABELS[sex]}) plus der Zuwachs der",
        "      Periodensterbetafeln 2023 seit 2055.",
    ]


def scenario_text(repo_root: Path = paths.REPO_ROOT) -> str:
    """The text of ``parameters/scenarios/lebenserwartung_bfs_periodentafeln.yaml``.

    Parameters
    ----------
    repo_root : pathlib.Path
        Root of the repository.

    Returns
    -------
    str
        YAML text of the scenario file.
    """
    after = paths_after_horizon(repo_root)
    end = {sex: f"{path[LAST_YEAR]:.2f}".replace(".", ",") for sex, path in after.items()}
    lines = [line.format(**end) if "{men}" in line else line for line in HEAD]
    for sex, path in after.items():
        lines.extend(_override_lines(sex, path))
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    """Write the scenario file, or with ``--check`` only compare it.

    Parameters
    ----------
    argv : list of str, optional
        Command-line arguments; by default those of the process.

    Returns
    -------
    int
        Exit code: 0 if written or up to date, 1 if ``--check`` finds the file stale.
    """
    parser = argparse.ArgumentParser(description="Vergleichslauf Periodensterbetafeln 2023")
    parser.add_argument("--check", action="store_true", help="nichts schreiben, nur vergleichen")
    check = parser.parse_args(argv).check
    target = paths.REPO_ROOT / TARGET
    content = scenario_text()
    if check:
        same = target.exists() and target.read_bytes().decode("utf-8") == content
        print(f"{TARGET}: {'aktuell' if same else 'weicht ab'}")
        return 0 if same else 1
    target.write_bytes(content.encode("utf-8"))
    print(f"{TARGET} geschrieben")
    return 0


if __name__ == "__main__":
    sys.exit(main())
