# SIMECQ — Troféu CM Oeiras Dashboard

A React/Vite dashboard that follows the athletes and the team of SIMECQ in the Troféu CM Oeiras. It has a season selector, and compares each athlete with the same GP in the previous season, by position and by time.

Site: https://claudiotorrinha.github.io/simecq/

## How it updates

The **"Atualizar dados e publicar"** workflow (`.github/workflows/update.yml`) runs on GitHub's servers, so you don't need your PC switched on:

- on Sundays at 12h, 15h and 18h (UTC);
- by hand: **Actions → Atualizar dados e publicar → Run workflow**;
- on every push to `main`.

Each run tests the scraper, discovers new GPs on its own, updates `src/data/`, commits only if there is new data, and publishes to GitHub Pages. New seasons are detected automatically.

If the council's site changes and the scraped data looks broken (no races, no times, SIMECQ vanished…), the run fails **without writing anything**: GitHub emails you and the site stays as it was.

## Links

Every view has its own address, so you can share or bookmark it:

- `#/2026-27/etapa/gp-milha-de-queijas-1`: one race
- `#/2026-27/geral`: the season overview
- `#/2026-27/atleta/claudio-torrinha`: one athlete (the athlete view has a **Copiar link** button)

## Running locally

Needs Python 3.13 and Node 22.12+.

```bash
py -3.13 -m venv .venv
.venv/Scripts/pip install -r requirements-dev.txt
.venv/Scripts/python -m pytest             # scraper tests (no network)
.venv/Scripts/python update_data.py        # update the current season
npm install
npm run dev
```

More options (`--season`, `--all`) and the details of the data source and the data model are in [AGENTS.md](AGENTS.md).

## When the same athlete appears under two names

If someone's name is written differently from one season to the next, add it to `data/athlete_aliases.json`:

```json
{ "Maria Joao O. Silva": "Maria João Oliveira Silva" }
```
