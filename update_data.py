"""
SIMECQ dashboard data updater.

Scrapes https://trofeu.oeiras.pt (Troféu CM Oeiras) and writes one JSON per season
for the React dashboard, plus a compact archive of *all* athletes' results so that
next season can compare SIMECQ athletes against their previous-season performance
(even if they were in another club last year).

Usage:
    python update_data.py                    # current season (+ previous season if missing)
    python update_data.py --season 2025-26   # (re)build one season from scratch
    python update_data.py --all              # (re)build current and previous seasons from scratch

Outputs:
    src/data/seasons/<season>.json     -> bundled into the frontend
    src/data/seasons/index.json        -> list of seasons + current season
    data/archive/<season>.results.json -> all athletes, used for season-over-season comparison
    data/events_index.json             -> cache of discovered events (slug -> event_id, date, ...)
Config:
    data/athlete_aliases.json          -> {"Name as written one year": "Canonical name"}
"""
import argparse
import base64
import json
import os
import re
import sys
import time
import unicodedata
import urllib.request
from datetime import date, datetime, timedelta, timezone

import pandas as pd
from bs4 import BeautifulSoup

BASE_URL = "https://trofeu.oeiras.pt"
CLUB_NAME_MATCH = "Sociedade de Instrução Musical e Escolar Cruz Quebradense (SIMECQ)"

ROOT = os.path.dirname(os.path.abspath(__file__))
TMP_DIR = os.path.join(ROOT, ".tmp")
DATA_DIR = os.path.join(ROOT, "data")
ARCHIVE_DIR = os.path.join(DATA_DIR, "archive")
EVENTS_INDEX_PATH = os.path.join(DATA_DIR, "events_index.json")
ALIASES_PATH = os.path.join(DATA_DIR, "athlete_aliases.json")
SEASONS_DIR = os.path.join(ROOT, "src", "data", "seasons")

# Races older than this are reused from the existing JSON instead of re-scraped
# (results are "provisional" for a little while after each GP).
REFRESH_WINDOW_DAYS = 21

# Edition N of the trophy starts in autumn of year 1982 + N (43 -> 2025/26, 44 -> 2026/27).
EDITION_YEAR_OFFSET = 1982

# Event slugs that canonical_gp() can't map on its own. slug -> gp_key
GP_KEY_OVERRIDES = {}

# GPs whose course changed from the previous season: (season, gp_key). Times
# are not compared with the previous season there; positions still are.
COURSE_CHANGES = {
    ("2026-27", "cruz-quebrada"),
}

# Words ignored when building the canonical GP key from a slug.
GP_STOPWORDS = {"gp", "grande", "premio", "atletismo", "de", "da", "do", "das", "dos", "atletico", "clube"}
# Spelling variants seen across seasons (e.g. 'ribeira-da-laje' vs 'ribeira-da-lage').
GP_WORD_FIXES = {"laje": "lage"}


# --------------------------------------------------------------------------- utils

def log(msg):
    print(msg, flush=True)


# Optional saved copies of pages, for when the site blocks automated requests:
# {url: {"text": "..."} | {"b64": "..."}}, loaded with --cache. A URL missing
# from it falls back to the network.
CACHE = {}


def load_cache(path):
    CACHE.update(read_json(path, {}))
    log(f"Using {len(CACHE)} saved pages from {path}")


def fetch(url, retries=3):
    """GET a URL and return the body as text ('' on failure)."""
    if "text" in CACHE.get(url, {}):
        return CACHE[url]["text"]
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            return urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
        except Exception as e:  # noqa: BLE001 - any network error -> retry
            log(f"  ! fetch failed ({attempt}/{retries}) {url}: {e}")
            time.sleep(2 * attempt)
    return ""


def download(url, path, retries=3):
    if "b64" in CACHE.get(url, {}):
        with open(path, "wb") as f:
            f.write(base64.b64decode(CACHE[url]["b64"]))
        return True
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=60) as r, open(path, "wb") as f:
                f.write(r.read())
            return True
        except Exception as e:  # noqa: BLE001
            log(f"  ! download failed ({attempt}/{retries}) {url}: {e}")
            time.sleep(2 * attempt)
    return False


def read_json(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data, compact=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        if compact:  # archive files are big and only machine-read: no indentation
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def strip_accents(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def clean_name(s):
    return re.sub(r"\s+", " ", str(s)).strip()


def make_athlete_key_fn(aliases):
    """Athlete identity across seasons = normalized name (dorsals change every year)."""
    norm_aliases = {_norm(k): _norm(v) for k, v in aliases.items()}

    def athlete_key(name):
        k = _norm(name)
        return norm_aliases.get(k, k)

    return athlete_key


def _norm(name):
    return re.sub(r"\s+", " ", strip_accents(str(name)).lower()).strip()


def canonical_gp(slug):
    """'gp-milha-de-queijas-1' / 'grande-premio-milha-de-queijas' -> 'milha-queijas'."""
    if slug in GP_KEY_OVERRIDES:
        return GP_KEY_OVERRIDES[slug]
    parts = slug.lower().split("-")
    if parts and parts[-1].isdigit():
        parts = parts[:-1]
    return "-".join(GP_WORD_FIXES.get(p, p) for p in parts if p not in GP_STOPWORDS)


def parse_time_seconds(t):
    """'00:04:20:90s' -> 260.09. The last block is *unpadded milliseconds*
    (on the site '54:70s' is ranked before '54:100s')."""
    if not t:
        return None
    m = re.match(r"^(\d+):(\d+):(\d+):(\d+)s?$", str(t).strip())
    if not m:
        return None
    h, mi, s, ms = (int(x) for x in m.groups())
    return round(h * 3600 + mi * 60 + s + ms / 1000, 3)


def season_for_edition(edition):
    y = EDITION_YEAR_OFFSET + edition
    return f"{y}-{(y + 1) % 100:02d}"


def season_for_date(d):
    """dd/mm/yyyy -> '2026-27' (season runs September -> August)."""
    dt = datetime.strptime(d, "%d/%m/%Y")
    y = dt.year if dt.month >= 9 else dt.year - 1
    return f"{y}-{(y + 1) % 100:02d}"


def edition_for_season(season):
    return int(season[:4]) - EDITION_YEAR_OFFSET


def previous_season(season):
    y = int(season[:4]) - 1
    return f"{y}-{(y + 1) % 100:02d}"


def is_simecq(club):
    c = str(club).lower()
    return c == CLUB_NAME_MATCH.lower() or "simecq" in c


# ------------------------------------------------------------------- discovery

def discover_events(index):
    """Find every GP on /classificacoes; fetch the event page only for unknown slugs."""
    html = fetch(f"{BASE_URL}/classificacoes")
    slugs = sorted(set(re.findall(r'href="/classificacoes/((?:gp|grande-premio)-[a-z0-9-]+)"', html)))
    if not slugs:
        raise RuntimeError("No events found on /classificacoes - did the site layout change?")
    for slug in slugs:
        if slug in index and index[slug].get("event_id"):
            continue
        page = fetch(f"{BASE_URL}/classificacoes/{slug}")
        m_id = re.search(r"/download-classificacoes-evento/(\d+)", page)
        m_date = re.search(r"\b(\d{2}/\d{2}/\d{4})\b", BeautifulSoup(page, "html.parser").get_text(" ", strip=True))
        if not m_id or not m_date:
            log(f"  ? could not read event id/date for {slug} (results not published yet?)")
            continue
        index[slug] = {
            "event_id": int(m_id.group(1)),
            "date": m_date.group(1),
            "season": season_for_date(m_date.group(1)),
            "gp_key": canonical_gp(slug),
        }
        log(f"  + discovered {slug}: event {index[slug]['event_id']} on {index[slug]['date']} ({index[slug]['season']})")
    for slug, ev in index.items():  # keep keys in sync if canonical_gp() rules change
        ev["gp_key"] = canonical_gp(slug)
    return index


def discover_edition_slugs():
    """/classificacoes-edicao -> {44: '44-trofeu-cm-oeiras', ...}"""
    html = fetch(f"{BASE_URL}/classificacoes-edicao")
    found = {}
    for slug in re.findall(r'/classificacoes-edicao-escaloes/((\d+)-[a-z0-9-]+)"', html):
        found[int(slug[1])] = slug[0]
    return found


# --------------------------------------------------------------------- parsing

def parse_colectivo(xlsx):
    rows = []
    df = pd.read_excel(xlsx, sheet_name="Colectivo", header=2)
    club_col = next((c for c in df.columns if "Clube" in str(c)), None)
    for _, row in df.dropna(subset=["Posição", "Pontos"]).iterrows():
        club = clean_name(row.get(club_col, "")) if club_col else ""
        if club:
            entry = {"posicao": int(row["Posição"]), "clube": club, "pontos": float(row["Pontos"])}
            if is_simecq(club):
                entry["simecq"] = True  # the frontend relies on this flag instead of matching names
            rows.append(entry)
    return rows


def parse_atletas(xlsx):
    """'Atletas' sheet: escalão header rows interleaved with athlete rows
    (Posição, Dorsal, Atleta, Clube/Equipa, Pontos)."""
    out = []
    df = pd.read_excel(xlsx, sheet_name="Atletas", header=None)
    escalao = "Desconhecido"
    for _, row in df.iterrows():
        val = str(row[0]).strip()
        if val in ("nan", "") or "Posição" in val:
            continue
        if val.isdigit():
            out.append({
                "escalao": escalao,
                "posicao": int(val),
                "dorsal": str(row[1]).strip(),
                "nome": clean_name(row[2]),
                "clube": clean_name(row[3]),
                "pontos": float(row[4]) if not pd.isna(row[4]) else 0.0,
            })
        elif "Troféu" not in val:
            escalao = val
    return out


def fetch_times(slug):
    """Event page -> prova pages -> {dorsal: {'tempo', 'prova'}}."""
    soup = BeautifulSoup(fetch(f"{BASE_URL}/classificacoes/{slug}"), "html.parser")
    times = {}
    for a in soup.find_all("a", href=re.compile(r"/prova/\d+")):
        tr = a.find_parent("tr")
        first_td = tr.find("td") if tr else None
        prova = clean_name(first_td.get_text()) if first_td else "Desconhecida"
        href = a["href"]
        p_soup = BeautifulSoup(fetch(BASE_URL + href if href.startswith("/") else href), "html.parser")
        for row in p_soup.find_all("tr"):
            tds = row.find_all("td")
            if len(tds) >= 3:
                dorsal = tds[2].get_text(strip=True)
                if dorsal.isdigit():
                    times[dorsal] = {"tempo": tds[1].get_text(strip=True), "prova": prova}
    return times


def process_race(slug, event):
    """Return (all_athletes, club_rankings) for one GP, or (None, None) on failure."""
    os.makedirs(TMP_DIR, exist_ok=True)
    xlsx = os.path.join(TMP_DIR, f"{slug}.xlsx")
    if not download(f"{BASE_URL}/download-classificacoes-evento/{event['event_id']}", xlsx):
        return None, None
    try:
        clubs = parse_colectivo(xlsx)
        athletes = parse_atletas(xlsx)
    except Exception as e:  # noqa: BLE001
        log(f"  ! error parsing Excel for {slug}: {e}")
        return None, None
    finally:
        if os.path.exists(xlsx):
            os.remove(xlsx)

    times = fetch_times(slug)
    for a in athletes:
        t = times.get(a["dorsal"], {})
        a["tempo"] = t.get("tempo")
        a["prova"] = t.get("prova", "Desconhecida")
    return athletes, clubs


def process_overall(edition_slug):
    """Edition-wide Excel -> (club_rankings, all_athletes with pontos_falta_proximo)."""
    os.makedirs(TMP_DIR, exist_ok=True)
    xlsx = os.path.join(TMP_DIR, "overall.xlsx")
    if not download(f"{BASE_URL}/download-classificacoes-edicao/{edition_slug}", xlsx):
        return [], []
    try:
        clubs = parse_colectivo(xlsx)
        athletes = parse_atletas(xlsx)
    finally:
        if os.path.exists(xlsx):
            os.remove(xlsx)
    # Points needed to reach the next distinct points value above in the same escalão.
    seen = {}
    for a in athletes:
        pts_seen = seen.setdefault(a["escalao"], set())
        pts_seen.add(a["pontos"])
        higher = [p for p in pts_seen if p > a["pontos"]]
        a["pontos_falta_proximo"] = (min(higher) - a["pontos"]) if higher else 0
    return clubs, athletes


# ----------------------------------------------------------- season building

def build_season(season, index, edition_slugs, athlete_key, full_refresh):
    """Scrape one season. Returns (season_json_without_comparison, archive_json)."""
    events = sorted(
        ((slug, ev) for slug, ev in index.items() if ev["season"] == season),
        key=lambda x: datetime.strptime(x[1]["date"], "%d/%m/%Y"),
    )
    existing = read_json(os.path.join(SEASONS_DIR, f"{season}.json"), {})
    existing_archive = read_json(os.path.join(ARCHIVE_DIR, f"{season}.results.json"), {})
    old_races = {r["id"]: r for r in existing.get("races", [])}
    old_arch = {r["race_id"]: r for r in existing_archive.get("races", [])}
    cutoff = date.today() - timedelta(days=REFRESH_WINDOW_DAYS)

    races, arch_races = [], []
    for slug, ev in events:
        ev_date = datetime.strptime(ev["date"], "%d/%m/%Y").date()
        if not full_refresh and slug in old_races and slug in old_arch and ev_date < cutoff:
            log(f"  = {slug}: reusing (older than {REFRESH_WINDOW_DAYS} days)")
            races.append({**old_races[slug], "gp_key": ev["gp_key"]})
            arch_races.append({**old_arch[slug], "gp_key": ev["gp_key"]})
            continue
        log(f"  > processing {slug} (event {ev['event_id']})")
        athletes, clubs = process_race(slug, ev)
        if athletes is None:
            if slug in old_races and slug in old_arch:
                log(f"  ! {slug}: keeping previous data")
                races.append(old_races[slug])
                arch_races.append(old_arch[slug])
            continue
        for a in athletes:
            a["athlete_key"] = athlete_key(a["nome"])
        races.append({
            "id": slug,
            "gp_key": ev["gp_key"],
            "event_id": ev["event_id"],
            "event_date": ev["date"],
            "simecq_results": [
                {k: a[k] for k in ("escalao", "posicao", "dorsal", "nome", "athlete_key", "clube", "pontos", "tempo", "prova")}
                for a in athletes if is_simecq(a["clube"])
            ],
            "club_rankings": clubs,
        })
        arch_races.append({
            "race_id": slug,
            "gp_key": ev["gp_key"],
            "event_date": ev["date"],
            "results": [
                {"k": a["athlete_key"], "nome": a["nome"], "clube": a["clube"], "esc": a["escalao"],
                 "pos": a["posicao"], "t": a["tempo"], "p": a["prova"]}
                for a in athletes
            ],
        })

    # Edition-wide standings
    edition = edition_for_season(season)
    edition_slug = edition_slugs.get(edition, f"{edition}-trofeu-cm-oeiras")
    log(f"  > overall standings ({edition_slug})")
    overall_clubs, overall_athletes = process_overall(edition_slug)
    if not overall_athletes and existing:
        log("  ! overall standings unavailable, keeping previous")
        overall_clubs = existing.get("overall_club_rankings", [])

    best = {}
    for a in overall_athletes:
        if not is_simecq(a["clube"]):
            continue
        k = athlete_key(a["nome"])
        if k not in best:
            best[k] = {
                "athlete_key": k, "dorsal": a["dorsal"], "nome": a["nome"], "pontos": a["pontos"],
                "participacoes": 0, "escalao": a["escalao"], "posicao_escalao": a["posicao"],
                "pontos_falta_proximo": a["pontos_falta_proximo"],
            }
    if not overall_athletes and existing:
        best = {b["athlete_key"]: {**b, "participacoes": 0} for b in existing.get("best_athletes", [])}
    for r in races:
        for a in r["simecq_results"]:
            k = a["athlete_key"]
            if k not in best:  # in a race but not in the overall top
                best[k] = {
                    "athlete_key": k, "dorsal": a["dorsal"], "nome": a["nome"], "pontos": a["pontos"],
                    "participacoes": 0, "escalao": a["escalao"], "posicao_escalao": 9999,
                    "pontos_falta_proximo": 0,
                }
            best[k]["participacoes"] += 1

    season_json = {
        "season": season,
        "edition": edition_slug,
        "races": races,
        "overall_club_rankings": overall_clubs,
        "best_athletes": sorted(best.values(), key=lambda x: (x["posicao_escalao"], x["nome"])),
    }
    archive_json = {
        "season": season,
        "races": arch_races,
        "overall": {
            athlete_key(a["nome"]): {"esc": a["escalao"], "pos": a["posicao"], "pts": a["pontos"], "clube": a["clube"]}
            for a in reversed(overall_athletes)  # reversed -> first occurrence wins
        } if overall_athletes else existing_archive.get("overall", {}),
    }
    return season_json, archive_json


# ------------------------------------------------------- season comparison

def escalao_gender(escalao):
    """'Sub 10 - Femininos' -> 'F', 'M 45' -> 'M', unknown -> ''."""
    e = escalao.strip()
    if " - " in e:
        g = e.split(" - ")[-1].strip().lower()
        return "M" if g.startswith("masc") else "F" if g.startswith("fem") else ""
    return e[0].upper() if re.match(r"^[MF]\s*\d+", e) else ""


def escalao_age(escalao):
    """Rough age order: 'Sub 10' -> 10, 'Seniores' -> 30, 'M 45' -> 45 (None if unknown)."""
    e = escalao.strip()
    m = re.match(r"^(?:Sub\s*(\d+)|[MF]\s*(\d+))", e, re.IGNORECASE)
    if m:
        return int(m.group(1) or m.group(2))
    return 30 if e.lower().startswith("senior") else None


# Distance band per escalão, from the trophy's "Normas Gerais" (section 4, 44th edition):
#   400-600 m      Sub 10, Sub 12
#   1000-1500 m    Sub 14
#   2000-3000 m    Sub 16
#   4000-5000 m    Sub 18, Sub 20, Sub 23 F, Seniores F, F 35+, M 60+
#   7000-8500 m    Sub 23 M, Seniores M, M 35 - M 55
# Within a GP, escalões in the same band run the same course.
def distance_band(escalao):
    age, gender = escalao_age(escalao), escalao_gender(escalao)
    if age is None:
        return None
    if age <= 12:
        return "400-600 m"
    if age <= 14:
        return "1000-1500 m"
    if age <= 16:
        return "2000-3000 m"
    if age <= 20:
        return "4000-5000 m"
    if gender == "F":
        return "4000-5000 m"
    if gender == "M":
        return "7000-8500 m" if age < 60 else "4000-5000 m"
    return None


def _escaloes_by_prova(results):
    """{prova: {escalões}} for one race (each prova is a single start = one distance)."""
    by_prova = {}
    for r in results:
        prova = r.get("p")
        if prova and prova != "Desconhecida":
            by_prova.setdefault(prova, set()).add(r["esc"])
    return by_prova


def same_course(prev_esc, cur_esc, *provas_maps):
    """True if both escalões run the same distance: same escalão, same distance band
    (Normas Gerais), or they ran in the same prova of this GP in either season
    (covers special GPs where the usual bands don't apply)."""
    if prev_esc == cur_esc:
        return True
    band_prev, band_cur = distance_band(prev_esc), distance_band(cur_esc)
    if band_prev and band_prev == band_cur:
        return True
    return any(prev_esc in escs and cur_esc in escs for m in provas_maps for escs in m.values())


def _plausible_same_person(prev_esc, cur_esc):
    """Nobody changes gender or moves *down* an age group between seasons:
    if that happens, it's a different athlete with the same name."""
    gp, gc = escalao_gender(prev_esc), escalao_gender(cur_esc)
    if gp and gc and gp != gc:
        return False
    ap, ac = escalao_age(prev_esc), escalao_age(cur_esc)
    return not (ap is not None and ac is not None and ap > ac)


def _pick_candidate(cands, escalao):
    """Several people can share a normalized name: drop impossible matches,
    prefer the same escalão, and give up if still ambiguous."""
    cands = [c for c in cands if _plausible_same_person(c["esc"], escalao)]
    same = [c for c in cands if c["esc"] == escalao]
    if len(same) == 1:
        return same[0]
    return cands[0] if len(cands) == 1 else None


def add_prev_season(season_json, prev_archive, cur_archive):
    """Attach `prev_season` (same GP, previous season) to every SIMECQ result and a
    `prev_season_summary` to every athlete in best_athletes."""
    if not prev_archive:
        season_json["prev_season"] = None
        return season_json
    season_json["prev_season"] = prev_archive["season"]
    prev_by_gp = {}
    for r in prev_archive["races"]:
        idx = {}
        for res in r["results"]:
            idx.setdefault(res["k"], []).append(res)
        prev_by_gp[r["gp_key"]] = (r, idx, _escaloes_by_prova(r["results"]))
    cur_provas = {r["race_id"]: _escaloes_by_prova(r["results"]) for r in cur_archive["races"]}
    prev_participations = {}
    for r in prev_archive["races"]:
        for res in r["results"]:
            prev_participations[res["k"]] = prev_participations.get(res["k"], 0) + 1

    per_athlete = {}
    for race in season_json["races"]:
        prev_race, idx, prev_provas = prev_by_gp.get(race.get("gp_key"), (None, {}, {}))
        course_changed = (season_json.get("season"), race.get("gp_key")) in COURSE_CHANGES
        race.pop("percurso_alterado", None)
        if course_changed and prev_race:
            race["percurso_alterado"] = True  # the UI explains why there are no time deltas
        for a in race["simecq_results"]:
            a["prev_season"] = None
            if not prev_race:
                continue
            p = _pick_candidate(idx.get(a["athlete_key"], []), a["escalao"])
            if not p:
                continue
            mudou = p["esc"] != a["escalao"]
            mesmo_percurso = not course_changed and same_course(
                p["esc"], a["escalao"], prev_provas, cur_provas.get(race["id"], {}))
            cur_s, prev_s = parse_time_seconds(a["tempo"]), parse_time_seconds(p["t"])
            delta_t = round(cur_s - prev_s, 3) if (cur_s is not None and prev_s is not None and mesmo_percurso) else None
            a["prev_season"] = {
                "race_id": prev_race["race_id"],
                "event_date": prev_race["event_date"],
                "escalao": p["esc"],
                "posicao": p["pos"],
                "tempo": p["t"],
                "clube": p["clube"],
                "delta_posicao": p["pos"] - a["posicao"],  # > 0 -> better position this year
                "delta_tempo_s": delta_t,                  # < 0 -> faster; null if the distance changed
                "mudou_escalao": mudou,
                "mesmo_percurso": mesmo_percurso,
            }
            if course_changed:
                a["prev_season"]["percurso_alterado"] = True  # new course, not a new distance band
            per_athlete.setdefault(a["athlete_key"], []).append(a["prev_season"])

    for b in season_json["best_athletes"]:
        k = b["athlete_key"]
        comps = per_athlete.get(k, [])
        prev_overall = prev_archive.get("overall", {}).get(k)
        if prev_overall and not _plausible_same_person(prev_overall["esc"], b["escalao"]):
            prev_overall = None
        if not comps and not prev_overall and k not in prev_participations:
            b["prev_season_summary"] = None
            continue
        deltas_t = [c["delta_tempo_s"] for c in comps if c["delta_tempo_s"] is not None]
        b["prev_season_summary"] = {
            "gps_comparaveis": len(comps),
            "melhorou_posicao": sum(1 for c in comps if c["delta_posicao"] > 0),
            "piorou_posicao": sum(1 for c in comps if c["delta_posicao"] < 0),
            "media_delta_posicao": round(sum(c["delta_posicao"] for c in comps) / len(comps), 2) if comps else None,
            "media_delta_tempo_s": round(sum(deltas_t) / len(deltas_t), 3) if deltas_t else None,
            "participacoes": prev_participations.get(k, 0),
            "escalao": prev_overall["esc"] if prev_overall else None,
            "posicao_escalao": prev_overall["pos"] if prev_overall else None,
            "pontos": prev_overall["pts"] if prev_overall else None,
            "clube": prev_overall["clube"] if prev_overall else None,
        }
    return season_json


def club_race_summary(race):
    """SIMECQ's result in one GP: official club ranking (Colectivo sheet) plus how
    many SIMECQ athletes took part. None if SIMECQ didn't race that GP."""
    club = next((c for c in race.get("club_rankings", []) if c.get("simecq")), None)
    athletes = len(race.get("simecq_results", []))
    if not club and not athletes:
        return None
    return {
        "posicao": club["posicao"] if club else None,
        "pontos": club["pontos"] if club else sum(a["pontos"] for a in race["simecq_results"]),
        "atletas": athletes,
        "clubes": len(race.get("club_rankings", [])),
    }


def add_club_prev_season(season_json, prev_season_json):
    """Attach `club_prev_season` to every race: SIMECQ in the same GP (gp_key) the
    previous season, with deltas. Positive delta_posicao = better rank this year;
    delta_pontos / delta_atletas = this year minus last year."""
    prev_by_gp = {r.get("gp_key"): r for r in (prev_season_json or {}).get("races", [])}
    for race in season_json["races"]:
        race["club_prev_season"] = None
        prev_race = prev_by_gp.get(race.get("gp_key"))
        cur = club_race_summary(race)
        prev = club_race_summary(prev_race) if prev_race else None
        if not cur or not prev:
            continue
        both_ranked = cur["posicao"] is not None and prev["posicao"] is not None
        race["club_prev_season"] = {
            "race_id": prev_race["id"],
            "event_date": prev_race["event_date"],
            **prev,
            "delta_posicao": prev["posicao"] - cur["posicao"] if both_ranked else None,
            "delta_pontos": round(cur["pontos"] - prev["pontos"], 2),
            "delta_atletas": cur["atletas"] - prev["atletas"],
        }
    return season_json


# --------------------------------------------------------------- validation

# A race where more than this share of athletes has no time means the prova
# pages could not be read (site layout change?).
MAX_MISSING_TIMES = 0.5


def validate_season(season_json, archive_json, previous_json, expected_events):
    """Sanity checks before anything is written. Returns a list of problems;
    if it is not empty, nothing is saved and the run fails (so a broken scrape
    never reaches the published site)."""
    problems = []
    season = season_json["season"]
    races = season_json["races"]
    if expected_events and not races:
        problems.append(f"{season}: {expected_events} events discovered but no race could be processed")

    prev_simecq = {r["id"]: len(r["simecq_results"]) for r in (previous_json or {}).get("races", [])}
    by_id = {r["id"]: r for r in races}
    for arch in archive_json["races"]:
        rid = arch["race_id"]
        results = arch["results"]
        if not results:
            problems.append(f"{season}/{rid}: no athletes parsed")
            continue
        if not by_id.get(rid, {}).get("club_rankings"):
            problems.append(f"{season}/{rid}: empty club rankings")
        missing = sum(1 for r in results if not r.get("t"))
        if missing / len(results) > MAX_MISSING_TIMES:
            problems.append(f"{season}/{rid}: {missing}/{len(results)} athletes without time")
        if prev_simecq.get(rid) and not by_id.get(rid, {}).get("simecq_results"):
            problems.append(f"{season}/{rid}: had {prev_simecq[rid]} SIMECQ results, now 0")

    if races and not season_json["best_athletes"]:
        problems.append(f"{season}: races exist but no SIMECQ athletes in the standings")
    return problems


# ------------------------------------------------------------------- output

def save_season(season_json, archive_json):
    """Write files; `updated_at` only changes when the data itself changed
    (so the scheduled workflow doesn't commit/deploy when nothing is new)."""
    season = season_json["season"]
    path = os.path.join(SEASONS_DIR, f"{season}.json")
    old = read_json(path, {})
    old_cmp = {k: v for k, v in old.items() if k != "updated_at"}
    if old_cmp == season_json and "updated_at" in old:
        season_json["updated_at"] = old["updated_at"]
        log(f"  = {season}: no changes")
    else:
        season_json["updated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        log(f"  * {season}: updated")
    write_json(path, season_json)
    write_json(os.path.join(ARCHIVE_DIR, f"{season}.results.json"), archive_json, compact=True)


def write_seasons_index():
    seasons = sorted(
        f[:-5] for f in os.listdir(SEASONS_DIR)
        if re.match(r"^\d{4}-\d{2}\.json$", f)
    )
    write_json(os.path.join(SEASONS_DIR, "index.json"), {"seasons": seasons, "current": seasons[-1] if seasons else None})


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", help="season to (re)build from scratch, e.g. 2025-26")
    ap.add_argument("--all", action="store_true", help="rebuild current and previous season from scratch")
    ap.add_argument("--cache", help="JSON file with saved pages ({url: {text|b64}}), used before the network")
    args = ap.parse_args()
    if args.cache:
        load_cache(args.cache)

    log("Discovering events...")
    index = discover_events(read_json(EVENTS_INDEX_PATH, {}))
    write_json(EVENTS_INDEX_PATH, dict(sorted(index.items())))
    edition_slugs = discover_edition_slugs()
    athlete_key = make_athlete_key_fn(read_json(ALIASES_PATH, {}))

    current = max(ev["season"] for ev in index.values())
    prev = previous_season(current)

    if args.season:
        plan = [(args.season, True)]
        # also refresh the season after it, so its comparison uses the new archive
        nxt = f"{int(args.season[:4]) + 1}-{(int(args.season[:4]) + 2) % 100:02d}"
        if os.path.exists(os.path.join(SEASONS_DIR, f"{nxt}.json")):
            plan.append((nxt, False))
    elif args.all:
        plan = [(prev, True), (current, True)]
    else:
        plan = []
        if not os.path.exists(os.path.join(ARCHIVE_DIR, f"{prev}.results.json")):
            plan.append((prev, True))
        plan.append((current, False))

    # Build and validate everything first; write only if every season is sane.
    built, archives, season_jsons, problems = [], {}, {}, []
    for season, full in plan:
        log(f"Season {season} ({'full rebuild' if full else 'incremental'})")
        season_json, archive_json = build_season(season, index, edition_slugs, athlete_key, full)
        prev_season_id = previous_season(season)
        prev_archive = archives.get(prev_season_id) or read_json(
            os.path.join(ARCHIVE_DIR, f"{prev_season_id}.results.json"), None)
        add_prev_season(season_json, prev_archive, archive_json)
        add_club_prev_season(season_json, season_jsons.get(prev_season_id) or read_json(
            os.path.join(SEASONS_DIR, f"{prev_season_id}.json"), None))
        archives[season] = archive_json
        season_jsons[season] = season_json
        expected = sum(1 for ev in index.values() if ev["season"] == season)
        problems += validate_season(season_json, archive_json,
                                    read_json(os.path.join(SEASONS_DIR, f"{season}.json"), None), expected)
        built.append((season_json, archive_json))

    if problems:
        log("VALIDATION FAILED - nothing was written:")
        for p in problems:
            log(f"  x {p}")
        sys.exit(1)

    for season_json, archive_json in built:
        save_season(season_json, archive_json)
    write_seasons_index()
    log("Done.")


if __name__ == "__main__":
    main()
