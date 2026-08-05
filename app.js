/* Osmosis — channel edition reader */

const state = {
  channel: null,   // channel config from data/channels.json
  labels: {},      // category key -> display label
  days: [],        // available edition dates, ascending
  dayIndex: -1,    // index into days of the edition being shown
  edition: null,   // loaded day data
};

/* ---------- data loading ---------- */

async function loadChannel() {
  const requested = new URLSearchParams(location.search).get("c") || "classical";
  const res = await fetch("data/channels.json", { cache: "no-cache" });
  const { channels } = await res.json();
  const channel = channels.find((ch) => ch.id === requested && ch.status === "live");
  if (!channel) throw new Error(`Unknown or unavailable channel: ${requested}`);
  state.channel = channel;
  state.labels = Object.fromEntries((channel.categories || []).map((c) => [c.key, c.label]));

  document.title = `Osmosis — ${channel.name}`;
  document.getElementById("channel-name").textContent = `${channel.name} · a daily collection`;
  document.getElementById("channel-title").innerHTML = channel.hero?.title || channel.name;
  document.getElementById("channel-sub").textContent = channel.hero?.sub || channel.description || "";
}

async function loadIndex() {
  const res = await fetch(`data/${state.channel.id}/index.json`, { cache: "no-cache" });
  const idx = await res.json();
  state.days = idx.days.slice().sort();
}

async function loadDay(date) {
  const res = await fetch(`data/${state.channel.id}/days/${date}.json`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`No edition for ${date}`);
  return res.json();
}

function pickInitialDay() {
  const requested = new URLSearchParams(location.search).get("date");
  if (requested && state.days.includes(requested)) return state.days.indexOf(requested);
  // latest edition that isn't in the future
  const today = new Date().toISOString().slice(0, 10);
  let best = state.days.length - 1;
  for (let i = state.days.length - 1; i >= 0; i--) {
    if (state.days[i] <= today) { best = i; break; }
  }
  return best;
}

/* ---------- rendering ---------- */

function formatDate(iso) {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

function readingMinutes(edition) {
  const words = edition.items
    .map((it) => (it.essay + " " + (it.excerpt || "")).split(/\s+/).length)
    .reduce((a, b) => a + b, 0);
  return Math.max(1, Math.round(words / 200));
}

function renderEdition() {
  const { edition } = state;
  const container = document.getElementById("edition");
  stopAudio();

  document.getElementById("edition-date").textContent = formatDate(edition.date);
  document.getElementById("edition-read").textContent =
    `${readingMinutes(edition)} min read · ${edition.items.length} pieces`;
  document.getElementById("prev-day").disabled = state.dayIndex <= 0;
  document.getElementById("next-day").disabled = state.dayIndex >= state.days.length - 1;
  document.getElementById("listen-all").hidden = !("speechSynthesis" in window);

  container.innerHTML = "";
  edition.items.forEach((item, i) => {
    const el = document.createElement("article");
    el.className = "piece";
    el.id = `piece-${i}`;

    const essayHtml = item.essay
      .split(/\n\n+/)
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");

    el.innerHTML = `
      <div class="piece-head">
        <div class="piece-kicker">
          <span class="piece-number">${String(i + 1).padStart(2, "0")}</span>
          <span class="piece-category">${state.labels[item.category] || item.category}</span>
        </div>
        <span class="piece-period">${escapeHtml(item.period || "")}</span>
      </div>
      <figure class="piece-figure">
        <img src="${item.image}" alt="${escapeHtml(item.title)}" loading="lazy"
             onerror="this.closest('figure').style.display='none'">
      </figure>
      <h2 class="piece-title">${escapeHtml(item.title)}</h2>
      <p class="piece-byline">${escapeHtml(item.creator)}, ${escapeHtml(item.year)}</p>
      <div class="piece-actions">
        <button class="piece-listen" data-piece="${i}">&#9654;&#xFE0E; Listen</button>
        <a class="piece-wiki" href="${item.wiki}" target="_blank" rel="noopener">Learn more &rarr;</a>
      </div>
      ${item.excerpt ? `<blockquote class="piece-excerpt">${escapeHtml(item.excerpt)}</blockquote>` : ""}
      <div class="piece-essay">${essayHtml}</div>
    `;
    container.appendChild(el);
  });

  if (!("speechSynthesis" in window)) {
    container.querySelectorAll(".piece-listen").forEach((b) => (b.hidden = true));
  } else {
    container.querySelectorAll(".piece-listen").forEach((btn) => {
      btn.addEventListener("click", () => playFromPiece(Number(btn.dataset.piece), true));
    });
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

async function showDay(index) {
  state.dayIndex = index;
  state.edition = await loadDay(state.days[index]);
  const url = new URL(location);
  url.searchParams.set("c", state.channel.id);
  url.searchParams.set("date", state.days[index]);
  history.replaceState(null, "", url);
  renderEdition();
}

/* ---------- audio (Web Speech API) ---------- */

const audio = {
  queue: [],       // [{ piece, text, label }]
  pos: -1,
  playing: false,
  paused: false,
  onlyPiece: null, // if set, stop after this piece index
};

function buildQueue() {
  const q = [];
  state.edition.items.forEach((item, i) => {
    const label = `${item.title} — ${item.creator}`;
    q.push({
      piece: i,
      label,
      text: `${state.labels[item.category] || item.category}. ${item.title}, by ${item.creator}, ${item.year}.`,
    });
    if (item.excerpt) q.push({ piece: i, label, text: item.excerpt });
    item.essay.split(/\n\n+/).forEach((p) => q.push({ piece: i, label, text: p }));
  });
  return q;
}

function playFromPiece(pieceIndex, only = false) {
  if (!("speechSynthesis" in window)) return;
  stopAudio();
  audio.queue = buildQueue();
  audio.pos = audio.queue.findIndex((seg) => seg.piece === pieceIndex);
  audio.onlyPiece = only ? pieceIndex : null;
  audio.playing = true;
  audio.paused = false;
  speakCurrent();
  updateAudioUi();
}

function speakCurrent() {
  const seg = audio.queue[audio.pos];
  if (!seg) return stopAudio();
  const u = new SpeechSynthesisUtterance(seg.text);
  const voice = pickVoice();
  if (voice) u.voice = voice;
  u.rate = 1.0;
  u.onend = () => {
    if (!audio.playing) return;
    const next = audio.pos + 1;
    const nextSeg = audio.queue[next];
    if (!nextSeg || (audio.onlyPiece !== null && nextSeg.piece !== audio.onlyPiece)) {
      return stopAudio();
    }
    audio.pos = next;
    speakCurrent();
    updateAudioUi();
  };
  u.onerror = () => stopAudio();
  speechSynthesis.speak(u);
}

let cachedVoice;
function pickVoice() {
  if (cachedVoice) return cachedVoice;
  const voices = speechSynthesis.getVoices();
  cachedVoice =
    voices.find((v) => v.lang.startsWith("en") && /Samantha|Daniel|Google US English|Serena/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith("en")) || null;
  return cachedVoice;
}
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => { cachedVoice = null; };

function togglePause() {
  if (!audio.playing) return;
  if (audio.paused) { speechSynthesis.resume(); audio.paused = false; }
  else { speechSynthesis.pause(); audio.paused = true; }
  updateAudioUi();
}

function stopAudio() {
  audio.playing = false;
  audio.paused = false;
  audio.pos = -1;
  audio.onlyPiece = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  updateAudioUi();
}

function updateAudioUi() {
  const bar = document.getElementById("audio-bar");
  const seg = audio.queue[audio.pos];
  const active = audio.playing && seg;

  bar.hidden = !active;
  document.querySelectorAll(".piece").forEach((el) => el.classList.remove("playing-now"));
  document.querySelectorAll(".piece-listen").forEach((b) => {
    b.classList.remove("playing");
    b.innerHTML = "&#9654;&#xFE0E; Listen";
  });

  if (active) {
    document.getElementById("audio-now").textContent = seg.label;
    document.getElementById("audio-progress").textContent =
      `Piece ${seg.piece + 1} of ${state.edition.items.length}${audio.paused ? " · paused" : ""}`;
    document.getElementById("audio-toggle").innerHTML = audio.paused ? "&#9654;&#xFE0E;" : "&#10074;&#10074;";
    const pieceEl = document.getElementById(`piece-${seg.piece}`);
    if (pieceEl) pieceEl.classList.add("playing-now");
    const btn = document.querySelector(`.piece-listen[data-piece="${seg.piece}"]`);
    if (btn) { btn.classList.add("playing"); btn.innerHTML = "&#9632; Playing"; }
  }
}

/* ---------- init ---------- */

async function init() {
  document.getElementById("prev-day").addEventListener("click", () => {
    if (state.dayIndex > 0) showDay(state.dayIndex - 1);
  });
  document.getElementById("next-day").addEventListener("click", () => {
    if (state.dayIndex < state.days.length - 1) showDay(state.dayIndex + 1);
  });
  document.getElementById("listen-all").addEventListener("click", () => playFromPiece(0));
  document.getElementById("audio-toggle").addEventListener("click", togglePause);
  document.getElementById("audio-stop").addEventListener("click", stopAudio);

  try {
    await loadChannel();
    await loadIndex();
    await showDay(pickInitialDay());
  } catch (err) {
    document.getElementById("loading").textContent =
      "Couldn't load this edition. If you opened this file directly, serve it instead: python3 -m http.server";
    console.error(err);
    return;
  }
  const loading = document.getElementById("loading");
  if (loading) loading.remove();
}

init();
