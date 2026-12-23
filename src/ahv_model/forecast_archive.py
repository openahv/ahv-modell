"""Archive of the forecasts of every version and their comparison with reality (decision V-1.6).

Each version of the model files its base case under ``validation/prognosen/v<Haupt>.<Neben>.csv``.
The file is written by ``scripts/prognosen.py`` from a run of the base case and holds the years
after the base year. When a new observed year arrives in the reference values of
``validation/reference/``, :func:`accuracy_table` sets every archived forecast next to it. Nothing
is adjusted after the comparison (decision V-1.3 (Die Vergangenheit prüft, sie eicht nicht)).

The archive says what a version forecast with the knowledge of its day. The test against the past
(``validation/vergangenheit.yaml``, :mod:`ahv_model.hindcast`) does the same for earlier years
with the knowledge of that time; the archive carries it forward.
"""

from __future__ import annotations

import tomllib
from pathlib import Path

import pandas as pd

from ahv_model import paths
from ahv_model.model import load_inputs, run
from ahv_model.sources import SourceKind, load_sources

ARCHIVE_DIR = paths.REPO_ROOT / "validation" / "prognosen"
"""Folder of the archived forecasts and of the accuracy table."""
ACCURACY_FILE = ARCHIVE_DIR / "treffsicherheit.csv"
"""The accuracy table written by ``scripts/prognosen.py``."""

QUANTITIES = (
    "population_total",
    "population_65_plus",
    "contributions",
    "federal_contribution",
    "revenue_excl_capital_income",
    "expenditure",
    "investment_result",
    "pay_as_you_go_result",
    "fund",
)
"""Archived quantities: those with an observed counterpart in the reference values."""

CURRENT_PRICES = "laufende Preise"
"""Price basis of the observed accounts; the model's amounts are in current prices too."""
ARCHIVE_COLUMNS = ["version", "base_year", "data_stand", "quantity", "year", "value", "unit"]
ACCURACY_COLUMNS = [
    "version",
    "quantity",
    "year",
    "years_ahead",
    "forecast",
    "actual",
    "difference",
    "difference_percent",
    "unit",
]
ACTUAL_FILES = ("ahv_betriebsrechnung_[0-9]*.csv", "bfs_bevoelkerung_[0-9]*.csv")
"""Reference files with observed values (``scenario`` = ``actual``), one per quantity group."""
RELATIVE_TOLERANCE = 1e-9
"""How much a recomputed forecast may differ from the archived one (float rounding on other
platforms) before :func:`check_archive` reports it."""


def current_version() -> str:
    """The version of the model as ``Haupt.Neben`` (e.g. ``1.0``), read from ``pyproject.toml``.

    Returns
    -------
    str
        Major and minor number; a patch release does not get its own archive file.
    """
    with (paths.REPO_ROOT / "pyproject.toml").open("rb") as handle:
        full = tomllib.load(handle)["project"]["version"]
    return ".".join(full.split(".")[:2])


def archive_path(version: str) -> Path:
    """The file of the forecast of a version, e.g. ``validation/prognosen/v1.0.csv``."""
    return ARCHIVE_DIR / f"v{version}.csv"


def data_stand() -> str:
    """The date of the newest retrieval among the datasets and laws of the register.

    Datasets and laws feed the model; reports and comparison sources do not move the data stand.
    """
    registry = load_sources(paths.SOURCES_FILE)
    kinds = (SourceKind.DATASET, SourceKind.LAW)
    dates = [s.retrieved for s in registry.sources.values() if s.kind in kinds and s.retrieved]
    return max(dates).isoformat()


def build_archive(version: str | None = None) -> pd.DataFrame:
    """Run the base case and return its forecast, as the archive file of a version holds it.

    Parameters
    ----------
    version : str, optional
        ``Haupt.Neben``; by default :func:`current_version`.

    Returns
    -------
    pandas.DataFrame
        Columns :data:`ARCHIVE_COLUMNS`: one row per archived quantity and year after the base
        year. Amounts in million francs, populations in persons.
    """
    inputs = load_inputs("base")
    yearly = run(inputs).yearly
    base_year = int(inputs.years[0])
    stand = data_stand()
    units = {q: ("Personen" if q.startswith("population") else "Mio. CHF") for q in QUANTITIES}
    rows = [
        (
            version or current_version(),
            base_year,
            stand,
            quantity,
            year,
            float(value),
            units[quantity],
        )
        for quantity in QUANTITIES
        for year, value in zip(
            yearly.index.astype(int).tolist(), yearly[quantity].astype(float).tolist(), strict=True
        )
        if year > base_year
    ]
    return pd.DataFrame(rows, columns=ARCHIVE_COLUMNS)


def load_archives(folder: Path = ARCHIVE_DIR) -> pd.DataFrame:
    """Read every archived forecast (``v*.csv``) of a folder into one table.

    Parameters
    ----------
    folder : pathlib.Path, optional
        The archive folder.

    Returns
    -------
    pandas.DataFrame
        Columns :data:`ARCHIVE_COLUMNS`, versions in the order of their numbers; empty if the
        folder holds none.
    """
    files = sorted(folder.glob("v*.csv"), key=lambda f: [int(p) for p in f.stem[1:].split(".")])
    frames = [pd.read_csv(f, dtype={"version": str}) for f in files]
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=ARCHIVE_COLUMNS)


def load_actuals(reference_dir: Path = paths.REFERENCE_DIR) -> pd.DataFrame:
    """The observed values of the archived quantities from the reference values.

    Parameters
    ----------
    reference_dir : pathlib.Path, optional
        Folder of the reference values (``validation/reference/``).

    Returns
    -------
    pandas.DataFrame
        Columns ``quantity``, ``year``, ``actual`` and ``unit``, one row per quantity and year.
    """
    frames = []
    for pattern in ACTUAL_FILES:
        for file in sorted(reference_dir.glob(pattern)):
            table = pd.read_csv(file)
            table = table[table["scenario"] == "actual"]
            if "price_basis" in table.columns:
                table = table[table["price_basis"] == CURRENT_PRICES]
            frames.append(table[["quantity", "year", "value", "unit"]])
    if not frames:
        return pd.DataFrame(columns=["quantity", "year", "actual", "unit"])
    actuals = pd.concat(frames, ignore_index=True).rename(columns={"value": "actual"})
    return actuals[actuals["quantity"].isin(QUANTITIES)].drop_duplicates(["quantity", "year"])


def accuracy_table(
    archives: pd.DataFrame | None = None, actuals: pd.DataFrame | None = None
) -> pd.DataFrame:
    """Set every archived forecast next to the observed value of the same year.

    Only years for which an observed value exists appear; with the first observed year after the
    base year of a version, its first rows appear. Nothing is changed in the model by this table
    (decision V-1.3).

    Parameters
    ----------
    archives : pandas.DataFrame, optional
        The archived forecasts (:func:`load_archives`); by default those of the repository.
    actuals : pandas.DataFrame, optional
        The observed values (:func:`load_actuals`); by default those of the repository.

    Returns
    -------
    pandas.DataFrame
        Columns :data:`ACCURACY_COLUMNS`: forecast, actual, ``difference`` = forecast − actual,
        ``difference_percent`` = difference / |actual| in percent and ``years_ahead`` = year −
        base year of the version. Sorted by version, quantity and year; may be empty.
    """
    archives = load_archives() if archives is None else archives
    actuals = load_actuals() if actuals is None else actuals
    merged = archives.merge(
        actuals[["quantity", "year", "actual"]], on=["quantity", "year"], how="inner"
    ).rename(columns={"value": "forecast"})
    merged["years_ahead"] = merged["year"] - merged["base_year"]
    merged["difference"] = merged["forecast"] - merged["actual"]
    merged["difference_percent"] = merged["difference"] / merged["actual"].abs() * 100
    merged["version"] = merged["version"].astype(str)
    return merged[ACCURACY_COLUMNS].reset_index(drop=True)


def check_archive(version: str | None = None) -> list[str]:
    """Check that the archive file of a version exists and equals a run of the base case.

    Parameters
    ----------
    version : str, optional
        ``Haupt.Neben``; by default :func:`current_version`.

    Returns
    -------
    list of str
        German problems, one per line; empty if the file is there and agrees with the base case
        (``data_stand`` is not compared: the retrieval dates may move on).
    """
    version = version or current_version()
    path = archive_path(version)
    if not path.is_file():
        return [f"{path.name} fehlt: «uv run python scripts/prognosen.py» legt die Prognose ab"]
    stored = pd.read_csv(path, dtype={"version": str})
    fresh = build_archive(version)
    keys = ["quantity", "year"]
    both = stored.merge(fresh, on=keys, how="outer", suffixes=("_archiv", "_lauf"), indicator=True)
    problems = []
    if (both["_merge"] != "both").any():
        problems.append(f"{path.name}: Grössen oder Jahre weichen vom Lauf des Basisfalls ab")
        return problems
    relative = (both["value_archiv"] - both["value_lauf"]).abs() / both["value_lauf"].abs()
    if (relative > RELATIVE_TOLERANCE).any():
        worst = both.iloc[int(relative.to_numpy().argmax())]
        problems.append(
            f"{path.name}: der Basisfall weicht von der abgelegten Prognose ab "
            f"({worst['quantity']} {int(worst['year'])}); neue Neben- oder Hauptversion mit "
            "neuer Datei, oder bei einem Patch die Datei mit "
            "«uv run python scripts/prognosen.py» ersetzen"
        )
    if (stored["version"] != version).any() or (stored["base_year"] != fresh["base_year"]).any():
        problems.append(f"{path.name}: Version oder Basisjahr stimmen nicht")
    return problems
