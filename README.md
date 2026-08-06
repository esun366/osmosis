# Osmosis

Five minutes a day, against the noise.

There is more noise than ever and less signal — everyone knows the feeling of surfacing from an hour of scrolling with nothing to show for it. Osmosis is built on a simple bet: five focused minutes a day, every day, is enough to genuinely learn something — a canon, a craft, a language — almost without noticing. Absorption over effort.

Each **channel** is a daily edition: a handful of pieces, each explained in about a minute of reading, listenable on a walk.

## Channels

| Channel | Status | What it is |
|---|---|---|
| **Classical** | live, daily | One painting, one piece of classical music, one classic film, one novel, one poem — and why each mattered enough to survive. |
| **Modern** | live, daily | The mirror image: contemporary art, landmark music, modern film, video games, internet culture — the new canon, decoded. |
| **Tech** | live, daily | One idea, one breakthrough, one company, one paper, one tool — the permanent canon of technology, not the hype cycle. |
| **Language** | live, daily | A phrase worth borrowing, an untranslatable word, a pattern in how language works, a root hiding inside English, a piece of culture carried by speech. |

## How it works

- **Static site** — no build step, hosted on GitHub Pages. `index.html` is both the landing page and the edition reader: it opens straight onto today's Classical edition, and `?c=<id>` switches channels. Every masthead carries the same five tabs — Today, Channels (`channels.html`), Archive (`archive.html?c=<id>`, with category / era / region filters), Newsletter (`newsletter.html`), About (`about.html`). `identify.html` is Identify mode (currently unlinked); `channel.html` survives only as a redirect for old links.
- **Channel registry** (`data/channels.json`) — each channel declares its name, copy, and categories. Launching a channel = registry entry + a catalog + a workflow line. No new code.
- **Curated catalogs** (`data/<channel>/catalog.json`) — a pool of works per category. Classical works also carry `region` and `era` fields (these power the archive filters), and poems carry public-domain `excerpt`s that flow into editions automatically.
- **Daily generator** (`scripts/generate.mjs`) — picks one work per category (deterministic rotation, no repeats within a cycle) and asks Google Gemini's free tier to write the essays. Output lands in `data/<channel>/days/YYYY-MM-DD.json`.
- **Automation** (`.github/workflows/daily.yml`) — GitHub Actions runs the generator for every live channel each day at 05:23 UTC and commits the new editions. Pages redeploys automatically. A failing channel doesn't block the others.
- **Audio** — the browser's built-in speech synthesis (Web Speech API). Free, on-device.
- **Identify mode** (`identify.html`, currently unlinked from the nav while its formatting gets rethought) — photograph a painting, or record ten seconds of music, and get the same "why it matters" treatment on the spot. Runs against Gemini's free tier straight from the browser with a bring-your-own key (stored in `localStorage`, sent only to Google — a static site can't hide a shared secret).
- **Newsletter** — set `BUTTONDOWN_USERNAME` at the top of `newsletter.js` to your [Buttondown](https://buttondown.com) username (free tier) and the form posts to their embed endpoint, no server needed. Left empty it falls back to an honest localStorage stub.
- **PWA** — `manifest.webmanifest` + `sw.js` make it installable on a phone; the shell is cached for instant loads and the last-fetched editions read fine offline.

## Design notes

The look is a deliberate editorial broadsheet, informed by a research pass on what makes sites read as "AI-generated" (pill buttons, uniform cards, tracked-caps labels everywhere, Inter) versus hand-set print:

- Typography: Cormorant Garamond for display, **Newsreader** for text (book-style indented paragraphs, drop caps, tombstone ❦ at each edition's end), Libre Franklin only for tiny UI labels.
- A newspaper nameplate masthead with a double rule; datelines like *Vol. I, No. 2*.
- A generated impressionist pond (`background.svg`, after Monet's water lilies — green-blue washes, lily pads, turbulence-displaced painterly edges) sits fixed under the page at low opacity, with a paper-grain overlay; the page scrolls over still water.
- Page-to-page navigation and prev/next edition paging use the **View Transitions API** for slide transitions (cross-document `@view-transition` + same-document `startViewTransition`), degrading to instant navigation in unsupporting browsers and respecting `prefers-reduced-motion`.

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
node scripts/generate.mjs language 2026-08-09   # specific channel + date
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

- **Era/region metadata for the other channels** — the archive filters light up automatically once catalog entries carry `era`/`region` fields.
- **Newsletter delivery content** — the Buttondown form collects subscribers; wiring the daily edition into an automated email is a next step.
- **A richer Identify** — proper music fingerprinting (the current listen mode is honest about being experimental).
