"""OpenAHV: open, reviewable projection model of the Swiss AHV finances, 2025–2130.

The package follows four separate layers (Entscheid G-3.2
(Vier getrennte Schichten)):

* data (``data/``) – official files, never edited by hand
* assumptions (``parameters/``) – YAML files, validated by :mod:`ahv_model.parameters`
* mechanics (this package) – formulas with tests
* presentation (:mod:`ahv_model.charts`, ``docs/``) – reads results only

Every chart, report and test calls the same entry point :func:`ahv_model.model.run` (Entscheid
G-3.1 (Ein Rechenkern)).
"""

__version__ = "1.1.0"
"""Version of the model, the same as in ``pyproject.toml`` (``tests/test_forecast_archive.py``
compares them). A fixed line, because the browser runs the package without that file."""
