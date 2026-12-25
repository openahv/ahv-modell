"""Build the charts to look something up in: one page, picture and table per question.

Runs at the end of a build of the website if the platform is on (``web/build.py``) and writes:

- ``grafiken.html``: the library with every chart,
- ``grafiken/<name>.html``: the page of one chart; the picture stands in it already,
- ``grafiken/<name>.svg`` and ``<name>-quadrat.svg``: the whole picture with source and badge,
- ``grafiken/<name>.csv``: the numbers for Excel,
- ``daten/fakten/<name>.json``: the same for the browser,
- ``daten/fakten/verzeichnis.json``: every chart with its question, answer and series.
- ``daten/fakten/reihen.json``: the series people may put into charts of their own,
- ``daten/fakten/pruefwert.json``: changes when a number of a series does (``fakten_pruefwert.py``).

All of it are plain files, no server is needed. The pages stand in the frame of the website;
``web/plattform.py`` then puts menu, account and foot of the platform around them.

The pictures are drawn by the same scripts the browser uses (``web/static/js/plattform/grafiken/``),
so there is only one way to draw. They run in Node, which the server of the platform needs anyway.

Usage, after a full build of the website::

    uv run python web/fakten/bauen.py                              # only the charts, in seconds
    OPENAHV_PLATTFORM=vorschau uv run python web/plattform.py      # then the frame around them
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import subprocess
import sys
from collections.abc import Iterable, Iterator, Mapping
from datetime import date
from pathlib import Path
from types import ModuleType
from typing import Any

FAKTEN_DIR = Path(__file__).resolve().parent
WEB_DIR = FAKTEN_DIR.parent
if str(FAKTEN_DIR) not in sys.path:  # this folder is no package; its modules are siblings
    sys.path.insert(0, str(FAKTEN_DIR))

import fakten_eigene  # noqa: E402
import fakten_pruefwert  # noqa: E402
import fakten_seiten  # noqa: E402
from fakten_daten import (  # noqa: E402
    Chart,
    FactError,
    Series,
    Sources,
    SourceText,
    load_everyday_words,
    load_facts,
    load_source_texts,
    source_problems,
    table_rows,
)

from ahv_model.yaml_io import read_yaml  # noqa: E402

DRAW_SCRIPT = FAKTEN_DIR / "zeichnen.mjs"
PREVIEW_FILES = (FAKTEN_DIR / "teilen-grafik.png", FAKTEN_DIR / "teilen-vortrag.png")
"""The pictures next to a link to someone's own chart or slides, 1200 × 630, the same for all."""
TEXTS_DIR = WEB_DIR / "texts"
FOLDER = "grafiken"


def plattform() -> ModuleType:
    """``web/plattform.py``, which knows how a page gets the frame of the website."""
    key = "web_plattform"
    if key not in sys.modules:
        spec = importlib.util.spec_from_file_location(key, WEB_DIR / "plattform.py")
        if spec is None or spec.loader is None:
            raise FactError("web/plattform.py lässt sich nicht laden")
        module = importlib.util.module_from_spec(spec)
        sys.modules[key] = module
        spec.loader.exec_module(module)
    return sys.modules[key]


def load_texts(language: str) -> dict[str, str]:
    """The sentences every part shares, those of the browser and those only the build needs."""
    folder = TEXTS_DIR / language / "plattform"
    files = ("gemeinsam", "grafiken", "bau/grafiken")
    return {key: text for name in files for key, text in read_yaml(folder / f"{name}.yaml").items()}


# --------------------------------------------------------------------------------------
# From the calculated series to the form of the interface
# --------------------------------------------------------------------------------------


def rounded(value: float) -> float:
    """Ten significant digits: more than any source has, and free of rests of the calculation."""
    return float(f"{value:.10g}")


def source_line(text: SourceText) -> str:
    """A source as it stands in a picture: publisher, title and address, as the BFS asks for."""
    return f"{fakten_seiten.kept(text.name)}, {text.shown or fakten_seiten.bare(text.link)}."


def sources_of(series: Series, sources: Sources) -> list[str]:
    """The sources a series is calculated from."""
    used = {place[0] for column in series.inputs.values() for place in column.places.values()}
    named = [sources.texts[key] for key in sources.texts if key in used]
    return [source_line(one) for one in named]


def as_of(keys: Iterable[str], sources: Sources) -> str:
    """The days these sources were read: «3.12.2026» or «3.12.2026 und 24.12.2026»."""
    named = [sources.registry[key].retrieved for key in keys if not sources.texts[key].own]
    return listed_days(one for one in named if one is not None)


def listed_days(days: Iterable[date]) -> str:
    """«3.12.2026» or «3.12.2026 und 24.12.2026»; nothing without a day."""
    *earlier, last = [fakten_seiten.day(one) for one in sorted(set(days))] or [""]
    return f"{', '.join(earlier)} und {last}" if earlier else last


def calculated_on(chart: Chart) -> str:
    """The day our own model calculated what the chart shows, if it did."""
    tables = {o.table for s in chart.series.values() for o in s.text.origins()}
    rows = [row for table in tables for row in table_rows(table)]
    return listed_days({date.fromisoformat(row["computed"]) for row in rows if "computed" in row})


def link_problems(charts: Mapping[str, Chart]) -> Iterator[str]:
    """Charts that point to one that does not exist; a slip in a name would go unnoticed."""
    for name, chart in charts.items():
        for other in chart.fact.about.see_also:
            if other not in charts:
                yield f"{name}.yaml: about.see_also: die Grafik «{other}» gibt es nicht"


def columns_of(chart: Chart, sources: Sources) -> list[tuple[str, dict[str, Any]]]:
    """Every series, in the form of the interface: those of the picture, then further ones."""
    fact = chart.fact
    found: list[tuple[str, dict[str, Any]]] = []
    for number, name in enumerate([*(name for name, _ in chart.shown()), *fact.extra], 1):
        series, text = chart.series[name], chart.series[name].text
        key = f"s{number}" if name in fact.series else f"t{number - len(chart.shown())}"
        entry: dict[str, Any] = {
            "id": name,
            "x": list(series.values),
            "y": [rounded(value) for value in series.values.values()],
            "label": text.label,
            "unit": text.unit,
            "decimals": text.decimals,
            "kind": "fact" if (series.measured_to or 0) >= max(series.values) else text.kind,
            "measured_to": series.measured_to,
            "sources": sources_of(series, sources),
            "as_of": as_of(fact.about.sources, sources),
        }
        entry |= fakten_eigene.own_name(chart, name)
        if text.short:
            entry["short"] = text.short
        if text.guide:
            entry["guide"] = text.guide.model_dump()
        if chart.steps:
            entry["steps"] = True
            entry["until"] = text.until
        breaks = [b for b in fact.about.breaks if (b.of or chart.shown()[0][0]) == name]
        if breaks:
            entry["breaks"] = [
                {"from": b.first, "to": b.last, "kind": b.kind, "short": b.short} for b in breaks
            ]
        found.append((key, entry))
    return found


def input_columns(chart: Chart) -> list[dict[str, Any]]:
    """What the series are calculated from, as columns with the unit of the source."""
    found: dict[tuple[str, str, str], dict[str, Any]] = {}
    for series in chart.series.values():
        if series.text.value.strip() in series.inputs:
            continue
        for name, column in series.inputs.items():
            origin = series.text.inputs[name]
            key = (origin.table, origin.quantity, origin.scenario)
            label = fakten_seiten.label_of(origin)
            values = column.values
            entry = {
                "label": f"{label} ({column.unit})",
                "x": list(values),
                "y": list(values.values()),
            }
            found.setdefault(key, entry)
    return list(found.values())


def drawing_task(chart: Chart, sources: Sources, address: str) -> dict[str, Any]:
    """Everything the script needs to draw one chart."""
    fact = chart.fact
    columns = columns_of(chart, sources)
    named = [sources.texts[key] for key in fact.about.sources]
    about = fact.about.model_dump(by_alias=True)
    order = [name for name, _ in chart.shown()]
    return {
        "name": fact.name,
        "group": fact.group,
        "content": {
            "format": 1,
            "form": fact.content.form,
            "title": fact.content.title,
            "statement": fact.content.statement,
            "x": fact.content.x.model_dump(by_alias=True),
            "series": [
                {"ref": f"fakt:{fact.name}/{name}", **({"role": role} if role != "main" else {})}
                for name, role in chart.shown()
            ],
            "marks": [
                {"x": mark.x}
                | ({"text": mark.text} if mark.text else {})
                | ({"series": order.index(mark.of) + 1} if mark.of else {})
                for mark in fact.content.marks
            ],
        },
        "values": {"series": dict(columns)},
        "names": {entry["id"]: key for key, entry in columns},
        "numbers": chart.numbers,
        "about": {key: about[key] for key in ("measure", "reading", "misreading", "note")}
        | {"breaks": about["breaks"]},
        "columns": [key for key, _ in columns],
        "inputs": input_columns(chart),
        "source_texts": [source_line(one) for one in named],
        "as_of": as_of(fact.about.sources, sources),
        "computed": calculated_on(chart),
        "address": f"{address}/{FOLDER}/{fact.name}",
    }


def draw(tasks: list[dict[str, Any]], texts: Mapping[str, str]) -> dict[str, Any]:
    """Let the scripts of the website draw every chart and fill the numbers into the sentences."""
    node = shutil.which("node")
    if node is None:
        raise FactError("für die Grafiken braucht der Bau Node ab Version 22 (nodejs.org)")
    done = subprocess.run(
        [node, str(DRAW_SCRIPT)],
        input=json.dumps({"facts": tasks, "texts": dict(texts)}, ensure_ascii=False),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    if done.returncode:
        raise FactError("Faktengrafiken:\n  " + done.stderr.strip().replace("\n", "\n  "))
    result: dict[str, Any] = json.loads(done.stdout)
    return result


# --------------------------------------------------------------------------------------
# Files
# --------------------------------------------------------------------------------------


def write(path: Path, content: str, newline: str = "\n") -> None:
    """Write a text file the same way on every system; ``newline=""`` keeps its line ends."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8", newline=newline)


def framed(dist: Path, name: str, title: str, description: str, body: str, script: str) -> str:
    """A page in the frame of the website, as it is without the platform."""
    module = plattform()
    around = dist / module.FRAME_PAGE
    if module.is_dressed(around):  # a build of the platform was here before
        around = module.store(dist) / "heute" / module.FRAME_PAGE
    if not around.is_file():
        raise FactError(f"{module.FRAME_PAGE} fehlt. Bitte zuerst die ganze Seite bauen")
    page = module.Page(
        name=name,
        title=title,
        description=description,
        stage=1,
        menu_from=None,
        section=FOLDER,
        scripts=(),
        styles=(),
        preview_only=False,
        replaces=False,
        body="",
    )
    html: str = module.in_frame(around.read_text(encoding="utf-8"), page, body)
    style = '<link rel="stylesheet" href="/css/plattform/grafiken.css">\n'
    tag = f'<script type="module" src="/js/plattform/grafiken/{script}.js"></script>\n'
    html = html.replace("</head>\n", f"{style}</head>\n", 1)
    return html.replace("</body>\n", f"{tag}</body>\n", 1)


def build(
    dist: Path, export: Mapping[str, Any] | None = None, language: str = "de"
) -> dict[str, dict[str, list[str]]]:
    """Build every chart into a finished website.

    Parameters
    ----------
    dist : Path
        Folder of the built website.
    export : Mapping, optional
        The data of the website. The charts of facts need nothing of it.
    language : str
        Language of the texts.

    Returns
    -------
    dict[str, dict[str, list[str]]]
        Everyday words and questions of every chart for the search, by the id of its page:
        ``{"grafiken.wer-bezahlt-die-ahv": {"questions": […], "words": […], "core": […]}}``.
        ``core`` are the words of its own file, which count more than ``alltagswoerter.yaml``.

    Raises
    ------
    FactError
        If a number, a sentence or a source of a chart is not right.
    """
    del export
    charts = load_facts()
    everyday = load_everyday_words(charts)
    sources = load_source_texts()
    problems = [f"{n}.yaml: {p}" for n, c in charts.items() for p in source_problems(c, sources)]
    problems += [*link_problems(charts), *fakten_eigene.own_problems(charts)]
    if problems:
        raise FactError("Faktengrafiken:\n  " + "\n  ".join(problems))
    texts = load_texts(language)
    address = fakten_seiten.bare(read_yaml(WEB_DIR / "site.yaml")["site_url"])
    tasks = {name: drawing_task(chart, sources, address) for name, chart in charts.items()}
    drawn = draw(list(tasks.values()), texts)
    folder, data = dist / FOLDER, dist / "daten" / "fakten"
    for old in (folder, data):
        shutil.rmtree(old, ignore_errors=True)
    site = fakten_seiten.Texts(texts)
    entries = []
    for name, chart in charts.items():
        view = fakten_seiten.View(chart, tasks[name], drawn[name], sources, site)
        entries.append(view)
        write(folder / f"{name}.svg", view.drawn["pictures"]["wide"])
        write(folder / f"{name}-quadrat.svg", view.drawn["pictures"]["square"])
        write(folder / f"{name}.csv", view.drawn["table"], newline="")
        write(data / f"{name}.json", json.dumps(view.data(), ensure_ascii=False))
    known = {view.name: view for view in entries}
    for view in entries:
        body = view.page(known)
        title, description = view.title, view.drawn["content"]["statement"]
        name = f"{FOLDER}/{view.name}"
        write(dist / f"{name}.html", framed(dist, name, title, description, body, "seite"))
    listing = fakten_seiten.library(entries, site)
    heading, summary = texts["bibliothek.titel"], texts["bibliothek.beschreibung"]
    write(dist / f"{FOLDER}.html", framed(dist, FOLDER, heading, summary, listing, "bibliothek"))
    index = {"facts": [view.entry() for view in entries]}
    write(data / "verzeichnis.json", json.dumps(index, ensure_ascii=False))
    groups = {chart.fact.group: texts[f"thema.{chart.fact.group}"] for chart in charts.values()}
    offered = fakten_eigene.offered(charts, groups)
    write(data / "reihen.json", json.dumps(offered, ensure_ascii=False))
    delivered = {view.name: view.data()["values"]["series"] for view in entries}
    value = fakten_pruefwert.fingerprint(delivered, offered["model"])
    write(data / "pruefwert.json", json.dumps({"fingerprint": value}))
    for picture in PREVIEW_FILES:
        shutil.copyfile(picture, data / picture.name)
    return {
        f"{FOLDER}.{name}": {
            "questions": list(chart.fact.about.questions),
            "words": [*chart.fact.about.words, *everyday[name]],
            "core": list(chart.fact.about.words),
        }
        for name, chart in charts.items()
    }


def main() -> int:
    """Build the charts into a website that is built already."""
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument(
        "--dist", type=Path, default=WEB_DIR / "dist", help="Ordner der gebauten Seite"
    )
    arguments = parser.parse_args()
    try:
        words = build(arguments.dist)
    except FactError as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 1
    print(f"Faktengrafiken: {len(words)} Seiten mit Bild und Tabelle -> {arguments.dist / FOLDER}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
