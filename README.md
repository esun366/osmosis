# Osmosis

Five minutes a day, against the noise.

There is more noise than ever and less signal — everyone knows the feeling of surfacing from an hour of scrolling with nothing to show for it. Osmosis is built on a simple bet: five focused minutes a day, every day, is enough to genuinely learn something — a canon, a craft, a language — almost without noticing. Absorption over effort.

Each **channel** is a daily edition: a handful of pieces, each explained in about a minute of reading, listenable on a walk.

## Channels

| Channel | Status | What it is |
|---|---|---|
| **Classical** | live, daily | One painting, one piece of classical music, one classic film, one novel, one poem — and why each mattered enough to survive. |
| **Modern** | planned | The mirror image: street art, sampling, video games, internet culture — the new canon, decoded for people who didn't grow up in it. |
| **Tech** | planned | One idea, one breakthrough, one company, one paper, one tool. Signal only. |
| **Language** | planned | A phrase, a pattern, a piece of culture — daily absorption of another language. |

## How it works

- **Static site** — no build step, hosted on GitHub Pages. `index.html` is the landing page; `channel.html?c=<id>` is the generic edition reader.
- **Channel registry** (`data/channels.json`) — each channel declares its name, copy, and categories. Launching a channel = registry entry + a catalog + a workflow line. No new code.
- **Curated catalogs** (`data/<channel>/catalog.json`) — a pool of works per category. Add works to grow the rotation.
- **Daily generator** (`scripts/generate.mjs`) — picks one work per category (deterministic rotation, no repeats within a cycle) and asks Google Gemini's free tier to write the essays. Output lands in `data/<channel>/days/YYYY-MM-DD.json`.
- **Automation** (`.github/workflows/daily.yml`) — GitHub Actions runs the generator for every live channel each day at 05:23 UTC and commits the new editions. Pages redeploys automatically.
- **Audio** — the browser's built-in speech synthesis (Web Speech API). Free, on-device.
- **Newsletter** — prototype stub for now (stores signups in localStorage). To make it real, point the form at a free provider like Buttondown or a Formspree endpoint — no server needed.

## Running locally

```sh
# serve the site (fetch() doesn't work from file://)
python3 -m http.server 8000
# open http://localhost:8000
```

To generate an edition locally:

```sh
cp .env.example .env   # then paste your free key from https://aistudio.google.com/apikey
node scripts/generate.mjs                       # classical, today
node scripts/generate.mjs classical 2026-08-09  # specific channel + date
```

## Deploying

1. Push to GitHub (public repo is fine — secrets stay out of it; `.env` is gitignored).
2. Add the API key as a repo secret so the daily workflow can use it:
   ```sh
   gh secret set GEMINI_API_KEY
   ```
3. GitHub Pages serves from `main`, root folder (Settings → Pages).
4. Optionally trigger a run manually: Actions → "Daily edition" → Run workflow.

## Roadmap (not yet implemented)

- **Modern, Tech, and Language channels** — the registry and reader already support them; each needs a catalog and (for Tech) a different generation strategy since news isn't a fixed catalog.
- **Region and era filters** within Classical — Asia / Europe / Americas; Baroque vs. Romantic vs. Modernist.
- **Identify mode** — point your camera at a painting, or let it listen to a few seconds of music (Shazam-style), and get the same short "why it matters" treatment for whatever's in front of you.
- **Real newsletter delivery** and a possible mobile app.
