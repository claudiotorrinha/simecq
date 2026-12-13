# Agent Instructions: SIMECQ dashboard (Troféu CM Oeiras)

## What this project is

This is a dashboard for the athletes and the team of **SIMECQ** (Sociedade de Instrução Musical e Escolar Cruz Quebradense) in the **Troféu CM Oeiras**. The Troféu is a season of about 11 athletics GPs, raced on Sundays from December to June.

The pieces:

- `update_data.py` is a deterministic scraper. It reads `trofeu.oeiras.pt` and generates the data.
- `src/` is the React 19 + Vite 8 + Recharts app. It is a static site: each season's JSON becomes its own chunk, loaded when that season is shown.
- `.github/workflows/update.yml` runs the tests and the scraper on Sundays, commits the data and publishes to GitHub Pages. `.github/workflows/check.yml` runs tests, lint and build on `develop` and on PRs.
- The site is published at https://claudiotorrinha.github.io/simecq/.

## Structure

| Path | What it is |
|---|---|
| `update_data.py` | Scraper. Discovers events and editions, parses the Excel files and prova pages, and calculates the comparison with the previous season. |
| `src/data/seasons/<yyyy-yy>.json` | One JSON per season, bundled into the frontend. Generated, never edit by hand. |
| `src/data/seasons/index.json` | The list of seasons and which one is current. |
| `data/archive/<season>.results.json` | All athletes from all clubs, in compact form. It is the basis for the next season's comparison, and it is not bundled. |
| `data/events_index.json` | Cache of discovered events (slug → event_id, date, season, gp_key). |
| `data/athlete_aliases.json` | Optional: `{"Name as written in one year": "Canonical name"}` to join athletes across seasons. |
| `src/App.jsx` | Shell only: header, season picker, tabs, routing. |
| `src/components/` | `RaceStatsView`, `OverallStatsView`, `AthleteStatsView`, `SeasonStrip` (GP timeline that picks the race), and small shared pieces (`Delta`, `TableScroll`, `ClubFilterBar`, `Medal` → `Position` badge, `SortTh`, `AthleteName`). |
| `src/lib/format.js` | Formatting helpers (`athleteId`, `formatSeason`, `formatRaceLabel`, `formatUpdatedAt`, escalão sorting…). |
| `src/lib/seasons.js` | Loads season JSON on demand (`import.meta.glob`), `DEFAULT_SEASON` from `index.json`. |
| `src/lib/route.js` | Hash routing: `#/<season>/<etapa\|geral\|atleta>/<race id \| athlete slug>`. The athlete slug is `athlete_key` with spaces → `-`. |
| `src/index.css` | Styles and theme tokens (dark/light). Identity from the club crest: forest green, the gator's yellow (`--yellow`, for selection and focus only), Anybody for display and numbers, Atkinson Hyperlegible Next for text (fonts linked in `index.html`). Charts use the same tokens via `var(--…)`. |
| `tests/` | pytest tests for the scraper (no network). |
| `.tmp/` | Temporary Excel files. Can be deleted. |
| `skills/` | Skills for AI agents. They are not part of the app. |

## Running locally

```bash
py -3.13 -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt   # once (Python 3.13, Node 22.12+)
.venv/Scripts/python -m pytest                   # scraper tests, no network
.venv/Scripts/python update_data.py              # current season (+ previous season if its archive is missing)
.venv/Scripts/python update_data.py --season 2025-26   # rebuild one season from scratch
.venv/Scripts/python update_data.py --all        # rebuild the current and previous seasons (~2 min)
npm install && npm run dev                       # http://localhost:5173
npm run lint                                     # must stay at 0 errors (CI runs it)
npm run build                                    # -> dist/ (not committed; the workflow publishes it)
```

The default run is incremental. Races older than 21 days (`REFRESH_WINDOW_DAYS`) are reused, and races inside that window are re-scraped because results are "provisional" for a while. `updated_at` only changes when the data changes, so a run with no new data leaves the files byte-identical. The workflow relies on this.

## Automation

**Updates are manual.** Since December 2026 `trofeu.oeiras.pt` sits behind a DiamWall browser check that blocks the scraper (urllib and CI get a redirect loop or HTTP 513). A normal browser session gets through, so after each GP:
1. In the user's Chrome, open the site and collect the pages the run needs (`/classificacoes`, `/classificacoes-edicao`, each new or <21-day-old event page and its `/prova/{n}` pages, the event Excel files and the edition Excel) into one JSON `{url: {"text": html} | {"b64": bytes}}`, saved as e.g. `Downloads/trofeu-cache.json`.
2. Run `.venv/Scripts/python update_data.py --cache <file>`. Any URL missing from the file falls back to the network.
3. Commit the data and push to `develop` and `main`.

`.github/workflows/update.yml` has no schedule. It runs on a push to `main` (data commits included) and on `workflow_dispatch`. Each run does pytest → scraper → commit `data:` (only if something changed) → `npm run lint` + `npm run build` → deploy to Pages. On a push a scraper failure does not block the deploy, so the committed data is published.

**Validation:** before writing anything, `update_data.py` runs `validate_season()` on every season it built. If a season has discovered events but no races, a race has no results or no club ranking, more than 50% (`MAX_MISSING_TIMES`) of a race's athletes have no time, SIMECQ had results before and now has none, or `best_athletes` is empty, the script writes nothing and exits 1. Locally nothing is written; in a manual workflow run the run fails and the site stays as it was. Fix the scraper; don't loosen the checks to get past a real layout change.

**Dependencies:** versions are pinned (`requirements.txt`, `package-lock.json`). Dependabot (`.github/dependabot.yml`) opens monthly grouped PRs against `develop` for pip, npm and GitHub Actions. `.gitattributes` forces LF line endings, so the generated JSON diffs the same on Windows and in CI.

- If the workflow finds new data it commits it to `main`, so `develop` needs to merge `main` before new work.

## Data source (trofeu.oeiras.pt): verified URL patterns

- `/classificacoes` lists the GPs from **every** season as `href="/classificacoes/{slug}"`.
  - 25/26 slugs have no suffix (`gp-caxias`), while 26/27 slugs end in `-1` (`gp-milha-de-queijas-1`).
  - Seasons up to 24/25 use `grande-premio-...(-N)`.
- An event page `/classificacoes/{slug}` contains:
  - the date `dd/mm/yyyy`,
  - `/download-classificacoes-evento/{event_id}` (an Excel file with the `Atletas` and `Colectivo` sheets),
  - `/classificacoes/{slug}/prova/{n}` (HTML, one row per athlete).
- Prova page columns: Posição, Tempo, Dorsal, Atleta, Género, Entidade, Pontos.
- Editions: `/classificacoes-edicao` links to `/classificacoes-edicao-escaloes/{N}-trofeu-cm-oeiras`. The overall Excel is `/download-classificacoes-edicao/{N}-trofeu-cm-oeiras`. Edition N starts in autumn of the year `1982 + N` (43 = 25/26, 44 = 26/27).
- `Atletas` Excel sheet: escalão header rows (e.g. `Sub 10 - Masculinos`, `M 45`, `F 55`) alternate with athlete rows (Posição, Dorsal, Atleta, Clube/Equipa, Pontos). The title rows contain "Troféu".
- **Times** look like `00:04:20:90s`. The last block is milliseconds **without zero padding** (`54:70s` ranks ahead of `54:100s`). See `parse_time_seconds()`.
- The `/calendario` page returns a "not found" page with HTTP 200. Use `/eventos`.

## Data model and rules

- **Dorsals change every season.** Athlete identity is `athlete_key`, the normalized name (no accents, lowercase, collapsed spaces), plus `data/athlete_aliases.json`. The frontend uses `athleteId()` and must never use the dorsal as an identity.
- **The same GP across seasons** is matched by `gp_key = canonical_gp(slug)`, for example `gp-milha-de-queijas-1` → `milha-queijas`. Special cases go in `GP_KEY_OVERRIDES` or `GP_WORD_FIXES`.
- **Comparison with the previous season** (calculated in Python, not in React): each `simecq_results[]` entry gets `prev_season`, which is the same athlete in the same GP the previous season (even if they were in another club):
  - `delta_posicao` is `prev.posicao - posicao`. A positive value means they improved.
  - `delta_tempo_s` is `tempo - prev.tempo`. A negative value means they were faster. It is `null` only when the distance changed (`mesmo_percurso = false`).
  - `mudou_escalao` says whether the escalão changed.
  - `mesmo_percurso` (see `same_course()`): the times are comparable if the escalão is the same, **or** both escalões are in the same distance band of the Normas Gerais (`distance_band()`), **or** they ran in the same prova (the same start) of that GP in either season. The archive keeps the prova (`p`) of each result for this purpose.
  - **Course changes:** when a GP changes its course from one season to the next, add `(season, gp_key)` to `COURSE_CHANGES`. Every comparison in that GP then gets `mesmo_percurso = false`, `percurso_alterado = true` and no `delta_tempo_s`, but keeps `delta_posicao`. The race gets `percurso_alterado: true`, and the Vista da Etapa says the times aren't compared. Example: `("2026-27", "cruz-quebrada")`.
  - Normas Gerais distance bands, 44th edition (`/public/uploads/normas-gerais-trofeu.pdf`, section 4):

    | Band | Escalões |
    |---|---|
    | 400–600 m | Sub 10, Sub 12 |
    | 1 000–1 500 m | Sub 14 |
    | 2 000–3 000 m | Sub 16 |
    | 4 000–5 000 m | Sub 18, Sub 20, Sub 23 F, Seniores F, F 35+, M 60+ |
    | 7 000–8 500 m | Sub 23 M, Seniores M, M 35–M 55 |

    If the Normas change in a new edition, update `distance_band()`.
- `best_athletes[].prev_season_summary` summarizes this per athlete and adds the previous season's final classification.
- **Club vs previous season** (`add_club_prev_season()`): each race gets `club_prev_season`, which is SIMECQ in the same GP (`gp_key`) the previous season, read from the previous season's JSON (the archive has no club rankings). Fields: `posicao`, `pontos` (official Colectivo sheet), `atletas` (SIMECQ athletes in that GP), `clubes` (clubs ranked), and `delta_posicao` (`prev - cur`, positive = better rank), `delta_pontos` and `delta_atletas` (this year minus last year). It is `null` when the GP didn't exist last season or SIMECQ didn't race it. The Vista da Etapa shows it under the three club KPI cards.
- **Homonyms:** a match is rejected if the gender changes or the athlete moves *down* an age group (`_plausible_same_person`). If it is still ambiguous, there is no comparison.
- `posicao` is the position **within the escalão** at that GP.

## Conventions

- The UI is in European Portuguese (PT-PT). Code and comments are in English.
- Calculations and business rules go in `update_data.py`, which is deterministic. React only presents.
- The generated JSON is committed: it is the dashboard's history. Don't edit it by hand. Fix the scraper and run it again.
- When the site changes (new layout, new slugs), fix the scraper, test with `--all`, and update the "Data source" section above.
- `npm run lint` is at 0 errors and CI enforces it. `pytest` covers the rules in `update_data.py`: when you change a rule, change or add its test.
- Club rankings carry `simecq: true` (from `is_simecq()` in Python). The frontend uses that flag and never matches the club name itself.
- State that should be shareable (season, tab, race, athlete) lives in the URL hash (`src/lib/route.js`), not in `useState`.
