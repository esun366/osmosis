/*
 * Daily edition generator.
 *
 * Picks one work per category from data/catalog.json (deterministic daily
 * rotation) and asks a free-tier LLM (Google Gemini) to write a short
 * "why it matters" essay for each. Writes data/days/YYYY-MM-DD.json and
 * updates data/index.json.
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/generate.mjs [YYYY-MM-DD]
 *
 * Locally you can put GEMINI_API_KEY in a .env file (gitignored).
 * In CI it comes from the repo's Actions secrets.
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// --- minimal .env loader (no dependencies) ---
const envPath = join(ROOT, ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const CATEGORY_PROMPT_NAMES = {
  art: "painting",
  music: "piece of classical music",
  movie: "classic film",
  novel: "classic novel",
  poem: "classical poem",
};

const date = process.argv[2] || new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error(`Invalid date: ${date}`);
  process.exit(1);
}

const dayPath = join(ROOT, "data", "days", `${date}.json`);
if (existsSync(dayPath)) {
  console.log(`Edition for ${date} already exists — nothing to do.`);
  process.exit(0);
}

if (!API_KEY) {
  console.error("GEMINI_API_KEY is not set. Get a free key at https://aistudio.google.com/apikey");
  process.exit(1);
}

const catalog = JSON.parse(readFileSync(join(ROOT, "data", "catalog.json"), "utf8"));

// Deterministic daily rotation: each category cycles through its pool with a
// different offset, so the same date always yields the same combination and
// no work repeats within a cycle.
const dayNumber = Math.floor(Date.parse(date + "T00:00:00Z") / 86400000);
const OFFSETS = { art: 0, music: 3, movie: 5, novel: 1, poem: 6 };

function pickWork(category) {
  const pool = catalog[category];
  return pool[(dayNumber + (OFFSETS[category] || 0)) % pool.length];
}

async function generateEssay(category, work) {
  const prompt = `You write for "Classical", a daily digest that teaches one canonical work from each art form in about a minute of reading.

Write an essay about the ${CATEGORY_PROMPT_NAMES[category]} "${work.title}" (${work.creator}, ${work.year}).

Requirements:
- 230 to 290 words, in 2–3 paragraphs separated by blank lines.
- Explain what the work is, what makes it distinctive, and why it mattered — its influence, context, and one or two memorable concrete details or anecdotes.
- Written for a curious general reader with no background. No jargon without explanation.
- Engaging, vivid, specific. No clichés like "masterpiece" or "stood the test of time". Do not use bullet points, headings, or markdown.
- Only include facts you are confident are true.

Return only the essay text.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 2048 },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini API error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
  const essay = text.trim();
  if (essay.split(/\s+/).length < 120) {
    throw new Error(`Essay for "${work.title}" came back too short (${essay.length} chars).`);
  }
  return essay;
}

async function withRetry(fn, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      console.warn(`  attempt ${i + 1} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
    }
  }
  throw lastErr;
}

const categories = ["art", "music", "movie", "novel", "poem"];
const items = [];

for (const category of categories) {
  const work = pickWork(category);
  console.log(`[${category}] ${work.title} — generating essay…`);
  const essay = await withRetry(() => generateEssay(category, work));
  items.push({ category, ...work, essay });
}

writeFileSync(dayPath, JSON.stringify({ date, items }, null, 2) + "\n");

const indexPath = join(ROOT, "data", "index.json");
const index = JSON.parse(readFileSync(indexPath, "utf8"));
if (!index.days.includes(date)) index.days.push(date);
index.days.sort();
writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n");

console.log(`Wrote data/days/${date}.json`);
