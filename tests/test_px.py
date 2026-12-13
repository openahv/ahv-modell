"""PX reader (src/ahv_model/px.py): small artificial files with invented numbers.

The files of the BFS in ``data/raw/`` are only checked for their structure (dimensions, shape,
no missing values in the part that is read), never for official figures.
"""

import codecs
from pathlib import Path

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.px import PxError, PxTable, read_px

HEADER_2D = """\
CHARSET="ANSI";
TITLE="Testwürfel";
STUB="Zeile";
HEADING="Spalte";
VALUES("Zeile")="z1","z2";
VALUES("Spalte")="s1","s2","s3";
"""
"""Two dimensions: 2 rows (STUB), 3 columns (HEADING)."""

HEADER_3D = """\
CHARSET="ANSI";
STUB="A","B";
HEADING="C";
VALUES("C")="c1","c2";
VALUES("B")="b1","b2","b3";
VALUES("A")="a1","a2";
"""
"""Three dimensions: 2 x 3 (STUB), 2 (HEADING); the VALUES lines are not in dimension order."""


def _px(header: str, data: str = "1 2 3\n4 5 6") -> str:
    return f"{header}DATA=\n{data}\n;\n"


def _file(folder: Path, text: str, encoding: str = "cp1252", *, bom: bool = False) -> Path:
    path = folder / "test.px"
    path.write_bytes((codecs.BOM_UTF8 if bom else b"") + text.encode(encoding))
    return path


def _read(folder: Path, text: str) -> PxTable:
    return read_px(_file(folder, text))


# --------------------------------------------------------------------------------------
# Dimensions and numbers
# --------------------------------------------------------------------------------------


def test_two_dimensions_stub_and_heading(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    assert table.title == "Testwürfel"
    assert table.dimensions == {"Zeile": ("z1", "z2"), "Spalte": ("s1", "s2", "s3")}
    assert table.values.shape == (2, 3)
    assert table.values.tolist() == [[1, 2, 3], [4, 5, 6]]


def test_three_dimensions_run_in_c_order_with_stub_before_heading(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_3D, " ".join(str(n) for n in range(12))))
    assert list(table.dimensions) == ["A", "B", "C"]
    assert table.values.shape == (2, 3, 2)
    assert table.values.tolist() == np.arange(12).reshape(2, 3, 2).tolist()
    assert table.values[1, 2, 0] == 10  # (1 * 3 + 2) * 2 + 0


def test_a_file_with_only_heading_has_its_dimensions_in_heading(tmp_path: Path) -> None:
    header = 'HEADING="A","B";\nVALUES("A")="a1","a2";\nVALUES("B")="b1","b2";\n'
    table = _read(tmp_path, _px(header, "1 2 3 4"))
    assert list(table.dimensions) == ["A", "B"]
    assert table.values.tolist() == [[1, 2], [3, 4]]


def test_numbers_may_be_negative_decimal_and_in_exponent_form(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D, "-1 2.5 3e2\n0 -0.25 1E-1"))
    assert table.values.tolist() == [[-1, 2.5, 300], [0, -0.25, 0.1]]


@pytest.mark.parametrize("marker", ['"."', '".."', '"..."', '"...."', '"-"'])
def test_missing_values_become_nan(tmp_path: Path, marker: str) -> None:
    table = _read(tmp_path, _px(HEADER_2D, f"1 {marker} 3\n{marker} 5 6"))
    assert np.isnan(table.values).tolist() == [[False, True, False], [True, False, False]]
    assert table.values[1, 2] == 6


def test_values_are_read_only(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    assert not table.values.flags.writeable
    part = table.select({"Zeile": "z1"})
    assert isinstance(part, np.ndarray)
    assert not part.flags.writeable


# --------------------------------------------------------------------------------------
# Header
# --------------------------------------------------------------------------------------


def test_long_texts_in_pieces_are_one_text(tmp_path: Path) -> None:
    header = (
        'STUB="Zeile";\nHEADING="Spalte";\n'
        'VALUES("Zeile")="z" "1",\n"z2";\n'
        'VALUES("Spalte")="s1","lang"\n"er Name" ,\n "s3";\n'
    )
    table = _read(tmp_path, _px(header))
    assert table.dimensions["Zeile"] == ("z1", "z2")
    assert table.dimensions["Spalte"] == ("s1", "langer Name", "s3")


def test_a_comma_between_pieces_starts_a_new_element(tmp_path: Path) -> None:
    header = 'STUB="Zeile";\nHEADING="Spalte";\nVALUES("Zeile")="a","b";\nVALUES("Spalte")="x","y"\n,"z";\n'
    table = _read(tmp_path, _px(header))
    assert table.dimensions["Spalte"] == ("x", "y", "z")


def test_semicolon_and_comma_inside_quotes_belong_to_the_text(tmp_path: Path) -> None:
    header = (
        'TITLE="Titel; mit Strichpunkt, und Komma";\n'
        'STUB="Zeile";\nHEADING="Spalte";\n'
        'VALUES("Zeile")="a;b","c,d";\n'
        'VALUES("Spalte")="s1","s2","DATA=";\n'
    )
    table = _read(tmp_path, _px(header))
    assert table.title == "Titel; mit Strichpunkt, und Komma"
    assert table.dimensions["Zeile"] == ("a;b", "c,d")
    assert table.dimensions["Spalte"][2] == "DATA="


def test_entries_with_a_language_code_are_skipped(tmp_path: Path) -> None:
    header = (
        'TITLE="Titel";\nTITLE[fr]="Titre";\n'
        'STUB="Zeile";\nSTUB[fr]="Ligne","Autre";\n'
        'HEADING="Spalte";\nHEADING[fr]="Colonne";\n'
        'VALUES("Zeile")="z1","z2";\n'
        'VALUES[fr]("Ligne")="a";\n'
        'VALUES("Spalte")="s1","s2","s3";\n'
        'VALUES[fr]("Colonne")="x","y";\n'
        'NOTE[fr]("Ligne")="nur; französisch";\n'
    )
    table = _read(tmp_path, _px(header))
    assert table.title == "Titel"
    assert list(table.dimensions) == ["Zeile", "Spalte"]
    assert table.values.shape == (2, 3)
    assert "NOTE" not in table.keywords


def test_keywords_hold_the_other_entries_without_sub_key(tmp_path: Path) -> None:
    header = (
        'CHARSET="ANSI";\nLANGUAGES="de","fr";\nDECIMALS=0;\nAGGREGALLOWED=NO;\n'
        'LAST-UPDATED="20260101 08:30";\nNOTE("Zeile")="Hinweis";\nNOTE[fr]="Note";\n'
        'TITLE="Titel";\nSTUB="Zeile";\nHEADING="Spalte";\n'
        'VALUES("Zeile")="z1","z2";\nVALUES("Spalte")="s1","s2","s3";\n'
    )
    table = _read(tmp_path, _px(header))
    assert table.keywords == {
        "CHARSET": "ANSI",
        "LANGUAGES": "de, fr",
        "DECIMALS": "0",
        "AGGREGALLOWED": "NO",
        "LAST-UPDATED": "20260101 08:30",
    }


def test_a_file_without_title_has_an_empty_title(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D.replace('TITLE="Testwürfel";\n', "")))
    assert table.title == ""


# --------------------------------------------------------------------------------------
# index and select
# --------------------------------------------------------------------------------------


def test_index_gives_the_position(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    assert table.index("Spalte", "s1") == 0
    assert table.index("Spalte", "s3") == 2


def test_index_of_an_unknown_value_names_dimension_and_value(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    with pytest.raises(PxError, match=r"Ausprägung «s9» fehlt in der Dimension «Spalte»") as info:
        table.index("Spalte", "s9")
    assert "«s1»" in str(info.value)


def test_index_of_an_unknown_dimension_names_the_known_ones(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    with pytest.raises(PxError, match=r"Dimension «Jahr» fehlt \(vorhanden: «Zeile», «Spalte»\)"):
        table.index("Jahr", "2020")


def test_select_holds_dimensions_and_keeps_the_order_of_the_others(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_3D, " ".join(str(n) for n in range(12))))
    by_a = table.select({"A": "a2"})
    assert isinstance(by_a, np.ndarray)
    assert by_a.tolist() == np.arange(6, 12).reshape(3, 2).tolist()
    by_b = table.select({"B": "b3"})
    assert isinstance(by_b, np.ndarray)
    assert by_b.tolist() == [[4, 5], [10, 11]]
    by_a_and_c = table.select({"C": "c2", "A": "a1"})
    assert isinstance(by_a_and_c, np.ndarray)
    assert by_a_and_c.tolist() == [1, 3, 5]


def test_select_with_every_dimension_held_gives_a_number(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    number = table.select({"Zeile": "z2", "Spalte": "s2"})
    assert number == 5
    assert isinstance(number, float)


def test_select_with_nothing_held_gives_the_whole_cube(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    assert np.array_equal(table.select({}), table.values)


def test_select_with_an_unknown_value_or_dimension_is_rejected(tmp_path: Path) -> None:
    table = _read(tmp_path, _px(HEADER_2D))
    with pytest.raises(PxError, match="Ausprägung «z9» fehlt in der Dimension «Zeile»"):
        table.select({"Zeile": "z9"})
    with pytest.raises(PxError, match="Dimension «Jahr» fehlt"):
        table.select({"Jahr": "2020"})


# --------------------------------------------------------------------------------------
# Encoding
# --------------------------------------------------------------------------------------

UMLAUTS = (
    'STUB="Größe (Kategorie)";\nHEADING="Äpfel";\n'
    'VALUES("Größe (Kategorie)")="Grösse Total","Über 5 €";\n'
    'VALUES("Äpfel")="Mönch","Süss";\n'
)
"""Umlauts in names and values, and the euro sign (it is another byte in every encoding)."""


def _check_umlauts(table: PxTable) -> None:
    assert table.dimensions == {
        "Größe (Kategorie)": ("Grösse Total", "Über 5 €"),
        "Äpfel": ("Mönch", "Süss"),
    }
    assert table.values.tolist() == [[1, 2], [3, 4]]


def test_ansi_means_windows_1252(tmp_path: Path) -> None:
    text = _px('CHARSET="ANSI";\n' + UMLAUTS, "1 2 3 4")
    _check_umlauts(read_px(_file(tmp_path, text, "cp1252")))


def test_a_file_without_charset_and_codepage_is_windows_1252(tmp_path: Path) -> None:
    _check_umlauts(read_px(_file(tmp_path, _px(UMLAUTS, "1 2 3 4"), "cp1252")))


def test_codepage_of_the_header_names_the_encoding(tmp_path: Path) -> None:
    header = 'CHARSET="ANSI";\nCODEPAGE="iso-8859-15";\n' + UMLAUTS
    text = _px(header, "1 2 3 4")
    _check_umlauts(read_px(_file(tmp_path, text, "iso-8859-15")))
    # Read as Windows-1252, the euro sign (byte A4) would be «¤»: the codepage decides.
    assert (
        "¤" not in read_px(_file(tmp_path, text, "iso-8859-15")).dimensions["Größe (Kategorie)"][1]
    )


def test_utf8_without_bom_with_codepage_utf8(tmp_path: Path) -> None:
    text = _px('CHARSET="ANSI";\nCODEPAGE="utf-8";\n' + UMLAUTS, "1 2 3 4")
    _check_umlauts(read_px(_file(tmp_path, text, "utf-8")))


def test_utf8_with_bom_wins_over_the_header(tmp_path: Path) -> None:
    header = 'CHARSET="ANSI";\nCODEPAGE="iso-8859-15";\n' + UMLAUTS
    text = _px(header, "1 2 3 4")
    path = _file(tmp_path, text, "utf-8", bom=True)
    table = read_px(path)
    _check_umlauts(table)
    assert "CHARSET" in table.keywords  # the first entry is not damaged by the BOM


@pytest.mark.parametrize(
    ("header", "name", "encoding", "bom", "message"),
    [
        ('CODEPAGE="utf-8";\n', "Sö", "iso-8859-15", False, r"nicht als «utf-8» lesen.*CODEPAGE"),
        (
            'CODEPAGE="iso-8859-15";\n',
            "Sö",
            "iso-8859-15",
            True,
            r"nicht als «utf-8-sig» lesen.*UTF-8-BOM",
        ),
        ('CHARSET="ANSI";\n', "S\x81", "latin-1", False, r"nicht als «cp1252» lesen.*Windows-1252"),
        ('CODEPAGE="gibt-es-nicht";\n', "Sö", "cp1252", False, "unbekannter Zeichensatz «gibt-es"),
        ('CHARSET="OEM";\n', "Sö", "cp1252", False, "unbekannter Zeichensatz CHARSET=«OEM»"),
    ],
    ids=[
        "utf8_declared_but_not_utf8",
        "bom_but_not_utf8",
        "undefined_byte",
        "unknown_codepage",
        "unknown_charset",
    ],
)
def test_a_file_that_cannot_be_decoded_is_rejected(
    tmp_path: Path, header: str, name: str, encoding: str, bom: bool, message: str
) -> None:
    body = f'STUB="{name}";\nVALUES("{name}")="a";\n'
    with pytest.raises(PxError, match=message):
        read_px(_file(tmp_path, _px(header + body, "1"), encoding, bom=bom))


# --------------------------------------------------------------------------------------
# Files that are not as promised
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "message"),
    [
        (_px(HEADER_2D, "1 2 3 4 5"), r"5 Zahlen in DATA, erwartet 6 \(Dimensionen: 2 × 3\)"),
        (_px(HEADER_2D, "1 2 3 4 5 6 7"), "7 Zahlen in DATA, erwartet 6"),
        (_px(HEADER_2D, ""), "0 Zahlen in DATA, erwartet 6"),
        (_px(HEADER_2D, "1 2 3 4 x 6"), "keine Zahl"),
        (_px(HEADER_2D, "1 2 3 4 5 inf"), "unendliche Zahl"),
        (_px(HEADER_2D, '1 2 3 4 5 "X"'), r"unbekanntes Zeichen in Anführungszeichen: «.*\"X\""),
        (_px(HEADER_2D, "1 2 3 4 5 6").replace("\n;\n", "\n"), "ohne abschliessenden Strichpunkt"),
        (_px(HEADER_2D, "1 2 3 4 5 6") + "DATA=\n", "Text nach dem Strichpunkt"),
        (HEADER_2D, r"der Teil DATA fehlt"),
        (
            _px(HEADER_2D.replace('VALUES("Spalte")="s1","s2","s3";\n', "")),
            r"VALUES fehlt für die Dimensionen «Spalte»",
        ),
        (
            _px(HEADER_2D.replace('"s1","s2","s3"', '"s1","s2","s1"')),
            r"Dimension «Spalte»: Ausprägungen doppelt: «s1»",
        ),
        (_px(HEADER_2D.replace('"s1","s2","s3"', "")), "Dimension «Spalte» hat keine Ausprägungen"),
        (_px(HEADER_2D + 'VALUES("Zeile")="z1","z2";\n'), r"VALUES\(«Zeile»\) steht zweimal"),
        (_px(HEADER_2D + 'VALUES("Anders")="x";\n'), "nicht in STUB oder HEADING stehen: «Anders»"),
        (
            _px(HEADER_2D.replace('HEADING="Spalte"', 'HEADING="Zeile"')),
            "Dimensionen doppelt.*«Zeile»",
        ),
        (
            _px(HEADER_2D.replace('STUB="Zeile";\nHEADING="Spalte";\n', "")),
            "weder STUB noch HEADING",
        ),
        (_px(HEADER_2D.replace('"z1","z2"', '"z1,"z2";\nTITLE="x')), "Kopf, Zeile"),
        (_px(HEADER_2D.replace('STUB="Zeile"', 'STUB "Zeile"')), r"Kopf, Zeile 3: «=» erwartet"),
        (
            _px(HEADER_2D.replace('STUB="Zeile"', 'STUB="Zeile" Z')),
            "Kopf, Zeile 3: unerwartetes Wort",
        ),
        (_px(HEADER_2D.replace('STUB="Zeile";', '="Zeile";')), "Kopf, Zeile 3: Schlüssel erwartet"),
        (_px(HEADER_2D + 'NOTE="ohne Ende'), "Zeichenkette ohne schliessendes Anführungszeichen"),
        (_px(HEADER_2D.replace('HEADING="Spalte";', 'HEADING="Spalte"')), "Kopf, Zeile"),
        (_px(HEADER_2D + 'VALUES("A","B")="x";\n'), "VALUES braucht genau einen Namen"),
    ],
    ids=[
        "too_few_numbers",
        "too_many_numbers",
        "no_numbers",
        "not_a_number",
        "infinite_number",
        "unknown_marker",
        "data_without_semicolon",
        "text_after_data",
        "data_missing",
        "values_missing",
        "doubled_value",
        "no_values",
        "values_twice",
        "values_of_unknown_dimension",
        "doubled_dimension",
        "no_dimensions",
        "malformed_quotes",
        "missing_equals_sign",
        "word_after_text",
        "missing_key",
        "unterminated_text",
        "missing_semicolon_in_header",
        "values_with_two_names",
    ],
)
def test_a_file_that_is_not_as_promised_is_rejected(
    tmp_path: Path, text: str, message: str
) -> None:
    with pytest.raises(PxError, match=message):
        _read(tmp_path, text)


def test_the_message_starts_with_the_file_name(tmp_path: Path) -> None:
    path = _file(tmp_path, _px(HEADER_2D, "1 2"))
    with pytest.raises(PxError, match=r"^test\.px: 2 Zahlen"):
        read_px(path)


def test_a_missing_file_is_rejected(tmp_path: Path) -> None:
    with pytest.raises(PxError, match=r"^gibt_es_nicht\.px: Datei nicht lesbar"):
        read_px(tmp_path / "gibt_es_nicht.px")


def test_an_empty_file_is_rejected(tmp_path: Path) -> None:
    with pytest.raises(PxError, match="der Teil DATA fehlt"):
        read_px(_file(tmp_path, ""))


# --------------------------------------------------------------------------------------
# The original files of the BFS (only if they are on this computer): structure, not figures
# --------------------------------------------------------------------------------------


def _original(folder: str, name: str) -> Path:
    return paths.RAW_DATA_DIR / folder / name


SCENARIO_CUBE = _original("bfs_szenarien_2025_altersklassen", "px-x-0104000000_101.px")
BALANCE_CUBE = _original("bfs_demografische_bilanz_alter", "px-x-0102020000_103.px")
INDICATOR_CUBE = _original("bfs_szenarien_2025_indikatoren", "px-x-0104000000_104.px")


@pytest.mark.skipif(not SCENARIO_CUBE.is_file(), reason="Originaldatei nicht auf diesem Rechner")
def test_original_scenario_cube_has_the_expected_structure() -> None:
    table = read_px(SCENARIO_CUBE)
    assert list(table.dimensions) == [
        "Szenario-Variante",
        "Staatsangehörigkeit (Kategorie)",
        "Geschlecht",
        "Altersklasse",
        "Jahr",
        "Beobachtungseinheit",
    ]
    assert table.values.shape == (16, 4, 3, 25, 52, 8)
    part = table.select(
        {
            "Szenario-Variante": table.dimensions["Szenario-Variante"][0],
            "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
            "Geschlecht": "Geschlecht - Total",
            "Beobachtungseinheit": "Bevölkerungsstand am 31. Dezember",
        }
    )
    assert isinstance(part, np.ndarray)
    assert part.shape == (25, 52)
    assert not np.isnan(part).any()


@pytest.mark.skipif(not BALANCE_CUBE.is_file(), reason="Originaldatei nicht auf diesem Rechner")
def test_original_balance_cube_has_the_expected_structure() -> None:
    table = read_px(BALANCE_CUBE)
    assert list(table.dimensions) == [
        "Jahr",
        "Staatsangehörigkeit (Kategorie)",
        "Geschlecht",
        "Alter",
        "Demografische Komponente",
    ]
    assert table.values.shape == (55, 3, 3, 102, 14)
    part = table.select(
        {
            "Jahr": "2020",
            "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit (Kategorie) - Total",
            "Geschlecht": "Geschlecht - Total",
            "Demografische Komponente": "Bestand am 31. Dezember",
        }
    )
    assert isinstance(part, np.ndarray)
    assert part.shape == (102,)
    assert not np.isnan(part).any()


@pytest.mark.skipif(not INDICATOR_CUBE.is_file(), reason="Originaldatei nicht auf diesem Rechner")
def test_original_indicator_cube_has_the_expected_structure() -> None:
    table = read_px(INDICATOR_CUBE)
    assert list(table.dimensions) == ["Szenario-Variante", "Jahr", "Beobachtungseinheit"]
    assert table.values.shape == (16, 52, 12)
    part = table.select({"Beobachtungseinheit": table.dimensions["Beobachtungseinheit"][0]})
    assert isinstance(part, np.ndarray)
    assert part.shape == (16, 52)
    assert not np.isnan(part).any()
