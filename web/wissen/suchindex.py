"""The index of the search: which word leads to which place, and how strongly.

The search ranks places with BM25, the usual rule for full texts: a word counts the more, the
rarer it is on the whole website and the more often it stands in a short text. All of that is
computed here, when the website is built. The browser only adds up the weights of the words
somebody types (``static/js/plattform/fragen/suchlogik.js``), so both sides cut words in the same
way: a test compares :func:`words`, :func:`stem` and :func:`parts` with their twins in JavaScript.
"""

from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import cache
from typing import Any

from stellen import Place, fold

FILLERS = """
ab aber alle allem allen aller allerdings alles als also am an andere anderem anderen anderer
anderes auch auf aus bald bei beide beiden beim beispiel bekomme bekommen bekommt besonders
besser bevor bin bis bisher bist bitte brauchen braucht bräuchte bringen bringt bzw da dabei
dadurch dafür daher dahinter damit danach dann daran darauf daraus darf darüber darum das dass
davon dazu dein dem den denen denken denn dennoch der deren des deshalb dessen deswegen die dies
diese diesem diesen dieser dieses doch dort drin du durch dürfen eben eher eigentlich ein eine
einem einen einer eines einfach einige einmal er erst es etwa etwas euch euer eure eurem euren
eurer fast finde finden findet für gab ganz ganze ganzen gar geben gehen geht gehts genau
genauso gerade geschieht gewisse gibt gibts glaube glauben grösste grössten grösster grösstes
gut gute guten habe haben habt halt hat hätte hatte hätten heissen heisst helfen her hier hiess
hilft hin hinter hoch hohe hohen ich ihm ihn ihnen ihr ihre ihrem ihren ihrer im immer in ins
irgend irgendwann irgendwie irgendwo ist ja jede jedem jeden jeder jedes jemand jetzt kann
kannst kein keine keinen keiner kommen kommt können könnte könnten lassen lässt letzte letzten
letztes lieber los mach machen macht mal man mehr mehrere mein meine meinem meinen meiner meint
mich mir mit möchte möglich muss müssen müsste müssten nach nächste nächsten nächstes nämlich
nehmen nein nicht nie niemand nimmt noch nochmals nun nur nützt ob obwohl oder ohne passieren
passiert plötzlich rauf raus rein rund runter sagen sagt schon sehen sehr sein seine seinen
seiner seit selber selbst sich sicher sie sieht sind so sogar solche soll sollen sollte sollten
sondern sonst sowieso statt stimmt tun tut über überhaupt um und ungefähr uns unser unsere
unserem unseren unserer unter viel viele vielen vielleicht vom von vor während wann war wäre
waren wären warum was weg weil weiss weitere weiteren welche welchem welchen welcher welches wem
wen wenig wenn wer werden weshalb wessen wie wieder wieso will wir wird wirklich wissen wo woher
wohin wohl wollen worin wozu würde wurde würden wurden zeigen zeigt ziemlich zu zum zur zusammen
zwar zwischen
"""
MUNDART = """
isch esch ish gsi gsii gsy gwesen sy sii mer miar mr öpper öppis öpis ebber chan cha chani
chame chamer chönd chönne chönnt chasch chunnt chunt chum chume chumi chömed ha han hani hät
het hend händ hei heit hesch häsch hätt hetti hett wott wotti wett wetti wänd wei mues muess
muessi muesi müend münd mönd machi machsch gaht goht geit gahts gönd ga gah go git gits
gäh gä isches wäge wäg wägem wänn wenni wänni wän wär wäm wiso werum worum wele weli weles
welem wieviel wievil wievill vill vil mi mis min mini mine mim minere üse üses üsi üsne ois
eus öis nois us dis dini dine dim ihres sini sis sin em dr de di ne ere vo vode bi bim uf ufem
ufe ufde ine inne ide nöd nid nit ned nümm nüm nümme nomal nomol au ou scho schu dänn dän
dött dert do dete jetz etz ez itz hüt nochli chli chly bitzli eigetli eigetlich eigentli
eifach würkli süsch susch sust alli öpe öppe öppen me meh ohni gäll säg sägemer sälber sölber
findi gseh gsehn gsehni gsehne gseht luege lueg füre zumne wils wil ond onn en ig worde gworde
würd wird gmacht gmachet macht chont chönti chönnti söll sött sötti sötted dörf darfi darf
müesst müest gange gsait gseit drüber derzue dezue drum emal emol nüt nüüt öppert viellecht
vilicht zerscht
"""
"""The same in dialect. Without them a question like «Wie vill goht a d AHV?» finds whatever place
happens to have an everyday question in dialect, whatever it is about."""
DIALECT = frozenset(fold(word) for word in MUNDART.split()) - {fold(w) for w in FILLERS.split()}
STOP_WORDS = frozenset(fold(word) for word in (FILLERS + MUNDART).split())
"""Words that say nothing about the subject of a question, but what kind of question it is: «wann»,
«wie viel», «bekomme ich». They count only for the places of :data:`ASKED_KINDS`."""

RICHTIG = """
hingeschrieben hinschreiben witer wiiter wyter witers wiiters abgeben abgibt ablegen ablesen
abgezogen abschicken abschicke abschreiben absenkung anzeigen auszogen ausgewogen ausgewogene
behandeln besonderes bestätigen bestätigt betagten dokter exportieren exportiert exportierte
geschadet geschichtsunterricht geschlechtseintrag gescheitert gscheiteret gescheiter gschider
geschter gesprochen halbtags heimkosten heimliche migranten muster nonne schlagen schwerer
schweizer schwizer starken starten trend überlegen umschalten umschalter umschalte verbände
verglichen vergliche verhängt verschuldet versehen verstecken versteckte verstehen verstehe
verstoht verstönd verstande verstellen verstelle versteuern versteueren versteuren verwenden
verwendeten verwendet zurückbekommen zurücknehmen
"""
"""Correct words that look like a misspelt word for a hard situation: «witer» is not «Witwer»,
«abgeben» not «ableben». They never count as typing errors."""

ASKED_KINDS = {"answer", "number"}
"""Kinds of places that answer a question as it is asked."""

GENDER_ENDINGS = ("innen", "in")
"""Endings of the female forms, cut first: «Rentnerinnen» and «Rentner» are searched alike."""

ENDINGS = (
    *("ierungen", "ierung", "ieren", "ierte", "ierten", "iert", "ungen", "heiten", "keiten", "ung"),
    *("ern", "end", "en", "er", "es", "em", "et", "e", "n", "s"),
)
"""Endings that are cut as long as four characters remain, the longest first."""

KEPT = {fold(word) for word in ("Teuerung", "Termin", "Medizin", "Berlin")}
"""Words whose ending belongs to them: «Teuerung» is not «teuer»."""

YEAR = re.compile(r"(?<![0-9])(?:20|21)[0-9]{2}(?![0-9])")
"""A year as people write it in a question."""

MIN_STEM = 4
MIN_COMPOUND = 9
PART_WEIGHT = 0.5
"""Weight of the parts of a compound («rentenalter» also counts a little as «renten», «alter»)."""

K1 = 1.2
"""How fast repeating a word stops to count more (the usual constant of BM25)."""

FIELDS = {"title": (3.0, 0.5), "asked": (2.5, 0.5), "text": (0.25, 0.75)}
"""Field of a place -> how much a word in it counts, and how much its length takes away from it."""

KIND_WEIGHT = {
    "answer": 2.0,
    "number": 1.2,
    "page": 1.3,
    "term": 1.1,
    "uncertain": 1.2,
    "chart": 1.2,
    "decision": 1.0,
    "parameter": 1.0,
    "office": 1.0,
    "method": 0.9,
    "law": 0.9,
    "table": 0.8,
    "run": 0.7,
    "source": 0.6,
}
"""How much a kind of place counts: what is written for everybody comes before the evidence."""

EARLIER_WEIGHT = 0.5
LEVELS = 6.0
"""Steps per unit of a weight in the index; the browser needs no finer number."""

LEAST = 0.12
"""A place stands in the index of a word only if the word counts there at least this share of what
it counts for its best place. The rest changed no hit in 508 questions (December 2026) and makes the
file a fifth larger."""

CHART_FIELDS = {"title": 60, "core": 120, "asked": 26, "words": 20, "lead": 20}
"""Field of a chart -> how much a word in it counts for the search among the charts only.

The weights come from the everyday questions of the charts: each was left out once and then searched
for (December 2026, 478 questions). How long a field is takes nothing away: all charts have as much.
"""

LEAD_LINES = 2
"""The first lines of a chart are its statement and what it measures. Below stand sources, breaks
and how to read it, in the same words for many charts."""

UNKNOWN = 120
"""Steps a word would count that stands nowhere on the website, about as much as a rare one. The
browser compares a hit with the best one possible and finds nothing rather than something random."""


@cache
def stem(word: str) -> str:
    """A rough base form of a folded word: its ending is cut while four characters remain."""
    if word.isdigit() or word in KEPT:
        return word
    for endings in (GENDER_ENDINGS, ENDINGS):
        for ending in endings:
            if word.endswith(ending) and len(word) - len(ending) >= MIN_STEM:
                word = word[: -len(ending)]
                break
    return word


@cache
def all_words(text: str) -> tuple[str, ...]:
    """Every word of a text, folded, in their order; «1’260» and «120 000» are one word each."""
    joined = re.sub(r"(?<=[0-9])[’' ](?=[0-9]{3}(?![0-9]))", "", text)
    return tuple(re.findall(r"[a-z0-9]+", fold(joined).replace("ß", "ss")))


def words(text: str) -> tuple[str, ...]:
    """The words of a text that say something about its subject."""
    return tuple(w for w in all_words(text) if w not in STOP_WORDS and (len(w) > 1 or w.isdigit()))


def asking_words(text: str) -> tuple[str, ...]:
    """The words of a text that say what kind of question it is."""
    return tuple(w for w in all_words(text) if w in STOP_WORDS and w not in DIALECT)


def parts(word: str, known: Mapping[str, Any]) -> tuple[str, str] | None:
    """The two known words a stem is made of, or ``None``: «rent» and «alt» for «rentenalt»."""
    if len(word) < MIN_COMPOUND or word.isdigit():
        return None
    for place in range(MIN_STEM, len(word) - MIN_STEM + 1):
        first, second = word[:place], word[place:]
        if second not in known:
            continue
        for form in (first, stem(first)):
            if len(form) >= MIN_STEM and form in known:
                return form, second
    return None


def rules(first_year: int, last_year: int) -> dict[str, Any]:
    """What the browser must know to cut the words of a question as this module cuts texts.

    The two years are the first and the last one the number cards know.
    """
    return {
        "years": [first_year, last_year],
        "stop": sorted(STOP_WORDS),
        "dialect": sorted(DIALECT),
        "correct": sorted({fold(word) for word in RICHTIG.split()}),
        "endings": [list(GENDER_ENDINGS), list(ENDINGS)],
        "kept": sorted(KEPT),
        "stem": MIN_STEM,
        "compound": MIN_COMPOUND,
        "part": PART_WEIGHT,
        "unknown": UNKNOWN,
    }


@dataclass
class SearchIndex:
    """Weight of every word for every place: ``terms[stem][number of the place]``."""

    terms: dict[str, dict[int, float]] = field(default_factory=dict)

    @classmethod
    def of(
        cls, places: list[Place], questions: Mapping[str, Mapping[str, list[str]]]
    ) -> SearchIndex:
        """Weigh every word of the places and of the everyday questions about them (BM25F)."""
        fields = [
            {name: [stem(w) for w in words(text)] for name, text in texts.items()}
            for texts in (field_texts(place, questions.get(place.id, {})) for place in places)
        ]
        spread = Counter(word for texts in fields for word in set().union(*texts.values()))
        common = {word: count for word, count in spread.items() if count > 1}
        pairs = {word: parts(word, common) for word in spread}
        filled = {name: [len(texts[name]) for texts in fields if texts[name]] for name in FIELDS}
        means = {name: sum(sizes) / max(1, len(sizes)) for name, sizes in filled.items()}
        counted: list[dict[str, float]] = []
        for texts in fields:
            counts: dict[str, float] = defaultdict(float)
            for name, (weight, takes) in FIELDS.items():
                share = weight / (1 - takes + takes * len(texts[name]) / means[name])
                for word in texts[name]:
                    counts[word] += share
                    for part in pairs[word] or ():
                        counts[part] += PART_WEIGHT * share
            counted.append(counts)
        return cls.weighed(places, dict(enumerate(counted)))

    @classmethod
    def of_asking(
        cls, places: list[Place], questions: Mapping[str, Mapping[str, list[str]]]
    ) -> SearchIndex:
        """Weigh the words that say what kind of question a place answers."""
        found = {}
        for number, place in enumerate(places):
            if place.kind in ASKED_KINDS:
                texts = field_texts(place, questions.get(place.id, {}))
                asked = asking_words(f"{texts['title']} {texts['asked']}")
                found[number] = Counter(stem(word) for word in asked)
        mean = sum(c.total() for c in found.values()) / max(1, len(found))
        takes = FIELDS["asked"][1]
        counted = {
            number: {w: n / (1 - takes + takes * counts.total() / mean) for w, n in counts.items()}
            for number, counts in found.items()
        }
        return cls.weighed(places, counted)

    @classmethod
    def weighed(
        cls, places: list[Place], counted: Mapping[int, Mapping[str, float]]
    ) -> SearchIndex:
        """The weights from how often a word stands in a place, by the number of the place."""
        frequency = Counter(word for counts in counted.values() for word in counts)
        index = cls()
        for number, counts in counted.items():
            place = places[number]
            factor = KIND_WEIGHT[place.kind] * (EARLIER_WEIGHT if place.earlier else 1.0)
            for word, count in counts.items():
                seen = frequency[word]
                rarity = math.log(1 + (len(counted) - seen + 0.5) / (seen + 0.5))
                weight = factor * rarity * count * (K1 + 1) / (count + K1)
                index.terms.setdefault(word, {})[number] = weight
        return index

    def written(self) -> dict[str, list[int]]:
        """The weights in whole steps: per word pairs of (distance to the last place, weight)."""
        written = {}
        for word, found in sorted(self.terms.items()):
            levels = {place: round(weight * LEVELS) for place, weight in sorted(found.items())}
            least = max(1, LEAST * max(levels.values()))
            pairs, last = [], 0
            for place, level in levels.items():
                if level >= least:
                    pairs += [place - last, level]
                    last = place
            if pairs:
                written[word] = pairs
        return written


def chart_index(
    places: list[Place], asked: Mapping[str, Mapping[str, list[str]]], known: Mapping[str, Any]
) -> dict[str, Any]:
    """How often every word stands with every chart, for the search among the charts only.

    Among 1500 places a chart is one of many: a word counts little that stands in its long list
    of everyday words, and «kommt … woher» counts nothing. Among 53 charts just these words tell
    them apart. So the charts are weighed by themselves, small words included. The browser works
    out how rare a word is and adds the pieces of the words (``rankedCharts`` in
    ``suchlogik.js``), here they would make the file much larger. ``known`` are the words of the
    whole website, compounds are cut into them.

    Returns
    -------
    dict[str, Any]
        ``at``: the numbers of the charts. ``terms``: per word pairs of (place in ``at``, weight).
    """
    at = [number for number, place in enumerate(places) if place.kind == "chart"]
    terms: dict[str, list[int]] = defaultdict(list)
    for position, number in enumerate(at):
        place = places[number]
        own = asked.get(place.id, {})
        texts = {
            "title": place.title,
            "core": " ".join(own.get("core", ())),
            "asked": " ".join(own.get("questions", ())),
            "words": " ".join(own.get("words", ())),
            "lead": " ".join(place.pieces[0].text.split("\n")[:LEAD_LINES]),
        }
        counts: Counter[str] = Counter()
        for name, text in texts.items():
            for word in all_words(text):
                if len(word) == 1 and not word.isdigit():
                    continue
                counts[stem(word)] += CHART_FIELDS[name]
                for part in () if word in STOP_WORDS else parts(stem(word), known) or ():
                    counts[part] += round(PART_WEIGHT * CHART_FIELDS[name])
        for word, count in counts.items():
            terms[word] += [position, count]
    return {"at": at, "terms": dict(sorted(terms.items()))}


def field_texts(place: Place, asked: Mapping[str, list[str]]) -> dict[str, str]:
    """The three fields of a place: its title, the everyday questions about it and its text.

    The rows of values on a number card stay out: nobody searches for them, and they would make a
    card look long. A year of an everyday question counts only if the title names it. «Bekomme ich
    2060 noch eine Rente?» asks for the year as an example, and «Ausgaben 2060» would lead there
    instead of to the numbers.
    """
    asked_for = " ".join([*asked.get("questions", ()), *asked.get("words", ())])
    named = set(YEAR.findall(place.title))
    return {
        "title": place.title,
        "asked": YEAR.sub(lambda year: year[0] if year[0] in named else " ", asked_for),
        "text": " ".join(piece.text for piece in place.pieces if piece.part != "values"),
    }
