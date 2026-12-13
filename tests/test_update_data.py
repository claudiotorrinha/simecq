"""Offline tests for the business rules in update_data.py (no network access)."""
import json
import os
from collections import defaultdict

import pytest
from openpyxl import Workbook

import update_data as ud

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ------------------------------------------------------------------ times

def test_parse_time_last_block_is_unpadded_milliseconds():
    assert ud.parse_time_seconds("00:04:20:90s") == pytest.approx(260.090)
    assert ud.parse_time_seconds("00:04:39:900s") == pytest.approx(279.900)
    # the site ranks '54:70s' ahead of '54:100s'
    assert ud.parse_time_seconds("00:28:54:70s") < ud.parse_time_seconds("00:28:54:100s")


@pytest.mark.parametrize("value", [None, "", "DNF", "4:20"])
def test_parse_time_invalid(value):
    assert ud.parse_time_seconds(value) is None


# ------------------------------------------------------------------ GP keys

@pytest.mark.parametrize("slug,key", [
    ("gp-milha-de-queijas-1", "milha-queijas"),
    ("gp-milha-de-queijas", "milha-queijas"),
    ("grande-premio-milha-de-queijas", "milha-queijas"),
    ("grande-premio-da-cruz-quebrada", "cruz-quebrada"),
    ("grande-premio-ribeira-da-laje-2", "ribeira-lage"),
    ("gp-ribeira-da-lage", "ribeira-lage"),
    ("grande-premio-valejas-atletico-clube-1", "valejas"),
    ("gp-de-valejas", "valejas"),
    ("grande-premio-estadio-nacional-3", "estadio-nacional"),
])
def test_canonical_gp(slug, key):
    assert ud.canonical_gp(slug) == key


def test_every_season_has_the_same_gp_keys():
    """All slug variants of the real events index collapse to one key per GP."""
    with open(os.path.join(ROOT, "data", "events_index.json"), encoding="utf-8") as f:
        index = json.load(f)
    keys = defaultdict(set)
    for slug, ev in index.items():
        keys[ev["season"]].add(ud.canonical_gp(slug))
    assert keys["2024-25"] == keys["2025-26"]


# ------------------------------------------------------------ escalões

@pytest.mark.parametrize("escalao,gender,age", [
    ("Sub 10 - Masculinos", "M", 10),
    ("Sub 23 - Femininos", "F", 23),
    ("Seniores - Masculinos", "M", 30),
    ("M 45", "M", 45),
    ("F 70", "F", 70),
])
def test_escalao_gender_and_age(escalao, gender, age):
    assert ud.escalao_gender(escalao) == gender
    assert ud.escalao_age(escalao) == age


@pytest.mark.parametrize("escalao,band", [
    ("Sub 10 - Femininos", "400-600 m"),
    ("Sub 12 - Masculinos", "400-600 m"),
    ("Sub 14 - Masculinos", "1000-1500 m"),
    ("Sub 16 - Femininos", "2000-3000 m"),
    ("Sub 20 - Masculinos", "4000-5000 m"),
    ("Sub 23 - Femininos", "4000-5000 m"),
    ("Sub 23 - Masculinos", "7000-8500 m"),
    ("Seniores - Femininos", "4000-5000 m"),
    ("Seniores - Masculinos", "7000-8500 m"),
    ("M 55", "7000-8500 m"),
    ("M 60", "4000-5000 m"),
    ("F 35", "4000-5000 m"),
    ("Desconhecido", None),
])
def test_distance_band(escalao, band):
    assert ud.distance_band(escalao) == band


def test_same_course():
    assert ud.same_course("M 40", "M 40")
    assert ud.same_course("F 45", "F 50")                              # same band
    assert ud.same_course("Sub 10 - Masculinos", "Sub 12 - Masculinos")
    assert not ud.same_course("Sub 12 - Masculinos", "Sub 14 - Masculinos")
    assert not ud.same_course("M 55", "M 60")
    # different bands, but both ran in the same start of this GP
    shared = {"Prova 3": {"Sub 12 - Masculinos", "Sub 14 - Masculinos"}}
    assert ud.same_course("Sub 12 - Masculinos", "Sub 14 - Masculinos", {}, shared)


def test_plausible_same_person():
    assert ud._plausible_same_person("F 55", "F 60")            # moved up
    assert ud._plausible_same_person("M 40", "M 40")
    assert not ud._plausible_same_person("F 60", "F 55")        # can't move down
    assert not ud._plausible_same_person("M 40", "F 40")        # gender change


def test_athlete_key_normalizes_and_applies_aliases():
    key = ud.make_athlete_key_fn({"Maria Joao O. Silva": "Maria João Oliveira Silva"})
    assert key("  RAFAEL   ALVES ") == key("Rafael Alves") == "rafael alves"
    assert key("Cláudio Torrinha") == "claudio torrinha"
    assert key("Maria João O. Silva") == "maria joao oliveira silva"


# ------------------------------------------------------------ Excel parsing

def _write_event_xlsx(path):
    """Minimal workbook with the real 'Atletas' / 'Colectivo' layout."""
    wb = Workbook()
    ath = wb.active
    ath.title = "Atletas"
    title = "44º Troféu CM Oeiras - GP Teste"
    ath.append([title] * 5)
    ath.append([title] * 5)
    ath.append(["Sub 10 - Masculinos"] * 5)
    ath.append(["Posição", "Dorsal", "Atleta", "Clube/Equipa", "Pontos"])
    ath.append([1, 3131, "Afonso  Rodrigues", "Grupo Musical", 15])
    ath.append([2, 3200, "Tiago Sá", ud.CLUB_NAME_MATCH, 13])
    ath.append(["M 45"] * 5)
    ath.append(["Posição", "Dorsal", "Atleta", "Clube/Equipa", "Pontos"])
    ath.append([1, 1018, "Moisés Rodrigues", "SIMECQ", None])
    col = wb.create_sheet("Colectivo")
    col.append([title] * 3)
    col.append([title] * 3)
    col.append(["Posição", "Clube/Equipa", "Pontos"])
    col.append([1, "Associação Desportiva NucleOeiras - ADNO", 786])
    col.append([2, ud.CLUB_NAME_MATCH, 147])
    wb.save(path)


def test_parse_atletas_and_colectivo(tmp_path):
    xlsx = tmp_path / "event.xlsx"
    _write_event_xlsx(xlsx)

    athletes = ud.parse_atletas(xlsx)
    assert [(a["escalao"], a["posicao"], a["dorsal"], a["nome"], a["pontos"]) for a in athletes] == [
        ("Sub 10 - Masculinos", 1, "3131", "Afonso Rodrigues", 15.0),
        ("Sub 10 - Masculinos", 2, "3200", "Tiago Sá", 13.0),
        ("M 45", 1, "1018", "Moisés Rodrigues", 0.0),
    ]

    clubs = ud.parse_colectivo(xlsx)
    assert clubs[0] == {"posicao": 1, "clube": "Associação Desportiva NucleOeiras - ADNO", "pontos": 786.0}
    assert clubs[1]["simecq"] is True and "simecq" not in clubs[0]


# ------------------------------------------------- previous-season comparison

def _res(nome, esc, pos, tempo, prova="Prova 1"):
    return {"nome": nome, "athlete_key": nome.lower(), "escalao": esc, "posicao": pos,
            "tempo": tempo, "prova": prova, "dorsal": "1", "clube": "SIMECQ", "pontos": 1.0}


def _arch(nome, esc, pos, tempo, prova="Prova 1", clube="SIMECQ"):
    return {"k": nome.lower(), "nome": nome, "clube": clube, "esc": esc, "pos": pos, "t": tempo, "p": prova}


@pytest.fixture
def comparison():
    current = [
        _res("Ana", "M 40", 10, "00:05:00:0s", "Prova 2"),          # improved, faster
        _res("Bea", "F 50", 7, "00:08:00:0s", "Prova 3"),           # moved up, same band
        _res("Rui", "Sub 14 - Masculinos", 3, "00:04:00:0s", "Prova 5"),  # moved up, new distance
        _res("Eva", "F 55", 20, "00:09:00:0s", "Prova 3"),          # homonym: was F 60
        _res("Nova", "M 45", 30, "00:06:00:0s", "Prova 2"),         # not there last year
    ]
    season_json = {
        "season": "2026-27",
        "races": [{"id": "gp-x-1", "gp_key": "x", "simecq_results": current}],
        "best_athletes": [{"athlete_key": a["athlete_key"], "escalao": a["escalao"]} for a in current],
    }
    prev_archive = {
        "season": "2025-26",
        "races": [{"race_id": "gp-x", "gp_key": "x", "event_date": "01/12/2025", "results": [
            _arch("Ana", "M 40", 20, "00:05:10:0s", "Prova 2"),
            _arch("Bea", "F 45", 5, "00:07:50:0s", "Prova 3", clube="Outro Clube"),
            _arch("Rui", "Sub 12 - Masculinos", 1, "00:02:00:0s", "Prova 6"),
            _arch("Eva", "F 60", 1, "00:09:30:0s", "Prova 3"),
        ]}],
        "overall": {"ana": {"esc": "M 40", "pos": 17, "pts": 25.0, "clube": "SIMECQ"}},
    }
    cur_archive = {"races": [{"race_id": "gp-x-1", "results": [
        _arch(a["nome"], a["escalao"], a["posicao"], a["tempo"], a["prova"]) for a in current]}]}
    ud.add_prev_season(season_json, prev_archive, cur_archive)
    return {a["nome"]: a["prev_season"] for a in current}, season_json


def test_prev_season_same_escalao(comparison):
    prev, _ = comparison
    assert prev["Ana"]["delta_posicao"] == 10            # 20th -> 10th
    assert prev["Ana"]["delta_tempo_s"] == pytest.approx(-10.0)
    assert prev["Ana"]["mudou_escalao"] is False


def test_prev_season_moved_up_same_band_keeps_time(comparison):
    prev, _ = comparison
    assert prev["Bea"]["mudou_escalao"] is True
    assert prev["Bea"]["mesmo_percurso"] is True
    assert prev["Bea"]["delta_posicao"] == -2
    assert prev["Bea"]["delta_tempo_s"] == pytest.approx(10.0)
    assert prev["Bea"]["clube"] == "Outro Clube"         # matched across clubs


def test_prev_season_new_distance_hides_time(comparison):
    prev, _ = comparison
    assert prev["Rui"]["mesmo_percurso"] is False
    assert prev["Rui"]["delta_tempo_s"] is None
    assert prev["Rui"]["delta_posicao"] == -2


def test_prev_season_rejects_homonym_and_unknown(comparison):
    prev, _ = comparison
    assert prev["Eva"] is None
    assert prev["Nova"] is None


def test_prev_season_summary(comparison):
    _, season_json = comparison
    summary = {b["athlete_key"]: b["prev_season_summary"] for b in season_json["best_athletes"]}
    assert summary["ana"]["melhorou_posicao"] == 1
    assert summary["ana"]["posicao_escalao"] == 17
    assert summary["nova"] is None
    assert season_json["prev_season"] == "2025-26"


# ------------------------------------------------------------- validation

def _valid_season():
    season_json = {
        "season": "2026-27",
        "races": [{"id": "gp-x-1", "club_rankings": [{"posicao": 1}],
                   "simecq_results": [_res("Ana", "M 40", 1, "00:05:00:0s")]}],
        "best_athletes": [{"athlete_key": "ana"}],
    }
    archive = {"races": [{"race_id": "gp-x-1", "results": [
        _arch("Ana", "M 40", 1, "00:05:00:0s"), _arch("Rui", "M 40", 2, "00:05:10:0s")]}]}
    return season_json, archive


def test_validate_ok():
    season_json, archive = _valid_season()
    assert ud.validate_season(season_json, archive, season_json, expected_events=1) == []


def test_validate_flags_broken_scrapes():
    season_json, archive = _valid_season()
    previous = json.loads(json.dumps(season_json))

    season_json["races"][0]["simecq_results"] = []
    season_json["races"][0]["club_rankings"] = []
    for r in archive["races"][0]["results"]:
        r["t"] = None
    problems = ud.validate_season(season_json, archive, previous, expected_events=1)
    assert any("empty club rankings" in p for p in problems)
    assert any("without time" in p for p in problems)
    assert any("now 0" in p for p in problems)

    empty = {"season": "2026-27", "races": [], "best_athletes": []}
    assert ud.validate_season(empty, {"races": []}, None, expected_events=3)


# ---------------------------------------------------------- club vs previous season

def _race(rid, gp_key, rank, pts, athletes, clubs=10):
    rankings = [{"posicao": i, "clube": f"Clube {i}", "pontos": 100.0 - i} for i in range(1, clubs + 1)]
    if rank is not None:
        rankings[rank - 1] = {"posicao": rank, "clube": "SIMECQ", "pontos": pts, "simecq": True}
    return {"id": rid, "gp_key": gp_key, "event_date": "01/12/2025", "club_rankings": rankings,
            "simecq_results": [_res(f"A{i}", "M 40", i + 1, "00:05:00:0s") for i in range(athletes)]}


def test_club_prev_season_same_gp():
    prev = {"races": [_race("gp-caxias", "caxias", 8, 120.0, 30, clubs=38),
                      _race("gp-leiao", "leiao", 5, 90.0, 20)]}
    cur = {"races": [_race("gp-caxias-1", "caxias", 6, 145.0, 40, clubs=41),
                     _race("gp-leiao-1", "leiao", 7, 80.0, 18),
                     _race("gp-novo-1", "novo", 3, 50.0, 10)]}
    ud.add_club_prev_season(cur, prev)
    caxias, leiao, novo = (r["club_prev_season"] for r in cur["races"])

    assert caxias == {"race_id": "gp-caxias", "event_date": "01/12/2025", "posicao": 8, "pontos": 120.0,
                      "atletas": 30, "clubes": 38, "delta_posicao": 2, "delta_pontos": 25.0, "delta_atletas": 10}
    assert (leiao["delta_posicao"], leiao["delta_pontos"], leiao["delta_atletas"]) == (-2, -10.0, -2)
    assert novo is None  # GP didn't exist last season


def test_club_prev_season_missing_data():
    # SIMECQ absent last season; no previous season at all
    prev = {"races": [_race("gp-caxias", "caxias", None, 0, 0)]}
    cur = {"races": [_race("gp-caxias-1", "caxias", 6, 145.0, 40)]}
    assert ud.add_club_prev_season(cur, prev)["races"][0]["club_prev_season"] is None
    assert ud.add_club_prev_season(cur, None)["races"][0]["club_prev_season"] is None

    # athletes raced but SIMECQ isn't in the Colectivo sheet: points from athletes, no rank delta
    prev = {"races": [_race("gp-caxias", "caxias", None, 0, 3)]}
    for a in prev["races"][0]["simecq_results"]:
        a["pontos"] = 2.0
    got = ud.add_club_prev_season(cur, prev)["races"][0]["club_prev_season"]
    assert (got["posicao"], got["pontos"], got["delta_posicao"], got["delta_atletas"]) == (None, 6.0, None, 37)


def test_cache_serves_pages_and_files(tmp_path, monkeypatch):
    import base64
    monkeypatch.setattr(ud, "CACHE", {
        "https://x/page": {"text": "<html>ok</html>"},
        "https://x/file.xlsx": {"b64": base64.b64encode(b"PK\x03\x04").decode()},
    })
    assert ud.fetch("https://x/page", retries=0) == "<html>ok</html>"
    out = tmp_path / "f.xlsx"
    assert ud.download("https://x/file.xlsx", str(out), retries=0)
    assert out.read_bytes() == b"PK\x03\x04"


def test_course_change_hides_times_keeps_positions(comparison, monkeypatch):
    _, season_json = comparison
    monkeypatch.setattr(ud, "COURSE_CHANGES", {("2026-27", "x")})
    prev_archive = {"season": "2025-26", "races": [{"race_id": "gp-x", "gp_key": "x", "event_date": "01/12/2025",
                    "results": [_arch("Ana", "M 40", 20, "00:05:10:0s", "Prova 2")]}]}
    cur_archive = {"races": [{"race_id": "gp-x-1", "results": [
        _arch("Ana", "M 40", 10, "00:05:00:0s", "Prova 2")]}]}
    ud.add_prev_season(season_json, prev_archive, cur_archive)
    race = season_json["races"][0]
    ana = next(a for a in race["simecq_results"] if a["nome"] == "Ana")["prev_season"]
    assert race["percurso_alterado"] is True
    assert ana["mesmo_percurso"] is False and ana["percurso_alterado"] is True
    assert ana["delta_tempo_s"] is None
    assert ana["delta_posicao"] == 10
    summary = next(b for b in season_json["best_athletes"] if b["athlete_key"] == "ana")["prev_season_summary"]
    assert summary["media_delta_tempo_s"] is None and summary["melhorou_posicao"] == 1
