"""The table of the uncertain assumptions of decision L-3.6: the fund with every second value.

One run per alternative on the base case and one run per group of alternatives
(``ahv_model.web_assumptions``), as Markdown. Copy the output into the field «Wirkung» of the
decision when the base case changes; ``tests/test_assumptions.py`` compares the two.

Usage::

    uv run python scripts/unsichere_annahmen.py
"""

from __future__ import annotations

import sys
from typing import Any

from ahv_model.formatting import format_number, format_signed
from ahv_model.web_assumptions import YEARS, for_site


def table() -> str:
    """The rows of the table: the fund and its difference to the base case in :data:`YEARS`."""
    content = for_site()
    head = ["Annahme", "Zweiter Wert", *(str(year) for year in YEARS), "Aufgebraucht"]
    lines = [head, ["---", "---", *(["---:"] * (len(YEARS) + 1))]]
    lines.append(_row("Basisfall", "", content["base"]))
    for assumption in content["assumptions"]:
        for alternative in assumption["alternatives"]:
            lines.append(_row(f"`{assumption['id']}`", f"`{alternative['id']}`", alternative))
    for together in content["together"]:
        lines.append(_row("mehrere zugleich", f"`{together['id']}`", together))
    return "\n".join("| " + " | ".join(line) + " |" for line in lines)


def _row(name: str, alternative: str, entry: dict[str, Any]) -> list[str]:
    effect = entry.get("effect")
    cells = [
        format_number(entry["fund_ratio"][str(year)], 1)
        + (f" ({format_signed(effect[str(year)], 1)})" if effect else "")
        for year in YEARS
    ]
    return [name, alternative, *cells, str(entry["landmarks"]["fund_used_up_first"] or "nie")]


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # pyright: ignore[reportAttributeAccessIssue]
    print(table())
