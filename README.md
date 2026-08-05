# Classical

Five works. Five minutes. Every day.

Each day, Classical serves one work from each of five arts — a painting, a piece of classical music, a classic film, a classic novel, and a poem — with a short essay on why each one matters. About five minutes of reading total, or listen to it read aloud on your commute.

## How it works

- **Static site** (`index.html`, `styles.css`, `app.js`) — no build step, hosted on GitHub Pages.
- **Curated catalog** (`data/catalog.json`) — a pool of canonical works per category. Add works here to grow the rotation.
- **Daily generator** (`scripts/generate.mjs`) — picks one work per category (deterministic rotation, no repeats within a cycle) and asks Google Gemini's free tier to write the essays. Output lands in `data/days/YYYY-MM-DD.json`.
- **Automation** (`.github/workflows/daily.yml`) — GitHub Actions runs the generator every day at 05:23 UTC and commits the new edition. GitHub Pages redeploys automatically.
- **Audio** — the browser's built-in speech synthesis (Web Speech API). Free, on-device, works offline.
- **Newsletter** — prototype stub for now (stores signups in localStorage). To make it real, point the form at a free provider like Buttondown or a Formspree endpoint — no server needed.

## Running locally

```sh
# serve the site (fetch() doesn't work from file://)
python3 -m http.server 8000
# open http://localhost:8000
```

To generate a new edition locally:

```sh
cp .env.example .env   # then paste your free key from https://aistudio.google.com/apikey
node scripts/generate.mjs             # today
node scripts/generate.mjs 2026-08-09  # or a specific date
```

## Deploying

1. Push to GitHub (public repo is fine — secrets stay out of it; `.env` is gitignored).
2. Add the API key as a repo secret so the daily workflow can use it:
   ```sh
   gh secret set GEMINI_API_KEY
   ```
3. Enable GitHub Pages: Settings → Pages → deploy from `main` branch, root folder.
4. Optionally trigger the first automated run: Actions → "Daily edition" → Run workflow.

## Roadmap (not yet implemented)

- **Modern mode** — the mirror image of the pitch: younger generations struggle to read older art, but older generations struggle to read newer art too. Same format, contemporary canon.
- **Region and era filters** — Asia / Europe / Americas; Baroque vs. Romantic vs. Modernist. "Classical" is a very broad word; let people narrow it.
- **Identify mode** — point your camera at a painting, or let it listen to a few seconds of music (Shazam-style), and get the same short "why it matters" treatment for whatever's in front of you.
- **Real newsletter delivery** and a possible mobile app.
