# SIMECQ — Troféu CM Oeiras Dashboard

A React/Vite dashboard that follows the athletes and the team of SIMECQ in the Troféu CM Oeiras. It has a season selector, and compares each athlete with the same GP in the previous season, by position and by time.

Site: https://claudiotorrinha.github.io/simecq/

## How it updates

The **"Atualizar dados e publicar"** workflow (`.github/workflows/update.yml`) runs on GitHub's servers, so you don't need your PC switched on:

- on Sundays at 12h, 15h and 18h (UTC);
- by hand: **Actions → Atualizar dados e publicar → Run workflow**;
- on every push to `main`.

Each run discovers new GPs on its own, updates `src/data/`, commits only if there is new data, and publishes to GitHub Pages. New seasons are detected automatically.

## Running locally

```bash
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt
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
