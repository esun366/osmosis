/*
 * Osmosis — daily edition generator.
 *
 * Picks one work per category from a channel's catalog (deterministic daily
 * rotation) and asks a free-tier LLM (Google Gemini) to write a short
 * "why it matters" essay for each. Writes data/<channel>/days/YYYY-MM-DD.json
 * and updates data/<channel>/index.json.
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/generate.mjs [channel] [YYYY-MM-DD]
 *
 * Defaults: channel "classical", today's date. Locally you can put
 * GEMINI_API_KEY in a .env file (gitignored); in CI it comes from the
 * repo's Actions secrets.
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
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const channelId = process.argv[2] || "classical";
const date = process.argv[3] || new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error(`Invalid date: ${date}`);
  process.exit(1);
}

const { channels } = JSON.parse(readFileSync(join(ROOT, "data", "channels.json"), "utf8"));
const channel = channels.find((ch) => ch.id === channelId);
if (!channel || !channel.categories) {
  console.error(`Unknown channel or channel has no categories: ${channelId}`);
  process.exit(1);
}

const dayPath = join(ROOT, "data", channelId, "days", `${date}.json`);
if (existsSync(dayPath)) {
  console.log(`[${channelId}] edition for ${date} already exists — nothing to do.`);
  process.exit(0);
}

if (!API_KEY) {
  console.error("GEMINI_API_KEY is not set. Get a free key at https://aistudio.google.com/apikey");
  process.exit(1);
}

const catalog = JSON.parse(readFileSync(join(ROOT, "data", channelId, "catalog.json"), "utf8"));

// Deterministic daily rotation: each category cycles through its pool with a
// different offset (from channels.json), so the same date always yields the
// same combination and no work repeats within a cycle.
const dayNumber = Math.floor(Date.parse(date + "T00:00:00Z") / 86400000);

function pickWork(cat) {
  const pool = catalog[cat.key];
  return pool[(dayNumber + (cat.offset || 0)) % pool.length];
}

async function generateEssay(cat, work) {
  const prompt = `You write for "Osmosis: ${channel.name}", a daily digest built on the idea that five focused minutes a day is enough to genuinely learn a subject. Each piece teaches one canonical work in about a minute of reading.

Write an essay about the ${cat.noun} "${work.title}" (${work.creator}, ${work.year}).

Structure — exactly three paragraphs separated by blank lines, 230 to 290 words total:
1. What it is and what is actually going on in it. Describe the work concretely: the subject, what you see, hear, or read, how it is put together, the details a first-time viewer or reader would notice.
2. What ${work.creator} was trying to do. The goal or problem behind the work, the specific choices and techniques used to get there, and the context they were working in.
3. What to take away. What knowing this work gives you right now: how to recognize it, what to notice the next time you meet it or its influence, why it is still worth your five minutes.

Style:
- Plain, direct, and concrete, for a curious general reader with no background. No jargon without explanation.
- Explain rather than perform: no poetic or "artsy" flourishes, no dramatic scene-setting, no rhetorical questions.
- No clichés like "masterpiece" or "stood the test of time". Do not use bullet points, headings, numbering, or markdown.
- Only include facts you are confident are true.

Return only the essay text.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        // Newer Gemini models spend "thinking" tokens inside maxOutputTokens; 2048 left
        // ~80 tokens for the essay and truncated it (finishReason MAX_TOKENS).
        generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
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

async function withRetry(fn, tries = 5) {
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

const items = [];
for (const cat of channel.categories) {
  const work = pickWork(cat);
  console.log(`[${channelId}/${cat.key}] ${work.title} — generating essay…`);
  const essay = await withRetry(() => generateEssay(cat, work));
  items.push({ category: cat.key, ...work, essay });
}

writeFileSync(dayPath, JSON.stringify({ date, items }, null, 2) + "\n");

const indexPath = join(ROOT, "data", channelId, "index.json");
const index = JSON.parse(readFileSync(indexPath, "utf8"));
if (!index.days.includes(date)) index.days.push(date);
index.days.sort();
writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n");

console.log(`Wrote data/${channelId}/days/${date}.json`);
