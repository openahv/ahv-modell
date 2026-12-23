"""Fixed locations inside the repository.

The model is used from a checkout of the repository (``uv sync`` installs the package in
editable mode), so data and parameter files are found relative to the source tree.
"""

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
"""Root of the repository (the folder that contains ``pyproject.toml``)."""

SOURCES_FILE = REPO_ROOT / "data" / "sources.yaml"
"""Register of all sources (URL, table, retrieval date, SHA-256, licence)."""

RAW_DATA_DIR = REPO_ROOT / "data" / "raw"
"""Original files of the sources, changed only by ``uv run ahv update-data``."""

PARAMETERS_DIR = REPO_ROOT / "parameters"
"""Folder of the parameter files."""

BASE_PARAMETERS_FILE = PARAMETERS_DIR / "base.yaml"
"""All parameters with their values, scenarios and sources."""

ASSUMPTIONS_FILE = PARAMETERS_DIR / "assumptions.yaml"
"""Second values of the uncertain assumptions (Entscheid L-3.6)."""

SCENARIOS_DIR = PARAMETERS_DIR / "scenarios"
"""Scenario files: parameter sets that hold only deviations from the base."""

TOLERANCES_FILE = REPO_ROOT / "validation" / "tolerances.yaml"
"""Check thresholds for the comparisons with official figures."""

REFERENCE_DIR = REPO_ROOT / "validation" / "reference"
"""Reference values for the comparison with official figures, one CSV per source."""

DOCS_DIR = REPO_ROOT / "docs"
"""Documentation: method report and decision catalog."""

GENERATED_DOCS_DIR = DOCS_DIR / "_generated"
"""Tables and charts that the model writes for the method report."""
