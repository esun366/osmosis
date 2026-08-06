/* Osmosis — Identify: point your camera at art, or let it listen to music.
 * Runs entirely in the browser against Google's free Gemini tier with a
 * bring-your-own key (stored in localStorage, sent only to Google). */

(function () {
  const KEY_STORAGE = "osmosis-gemini-key";
  const MODEL = "gemini-2.5-flash";

  const el = (id) => document.getElementById(id);
  const keyPanel = el("key-panel");
  const tools = el("identify-tools");
  const statusEl = el("identify-status");
  const resultEl = el("identify-result");

  /* ---------- key management ---------- */

  function getKey() { return localStorage.getItem(KEY_STORAGE) || ""; }

  function refreshKeyUi() {
    const has = !!getKey();
    keyPanel.hidden = has;
    tools.hidden = !has;
  }

  el("key-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const key = el("key-input").value.trim();
    if (key.length < 20) {
      el("key-note").textContent = "That doesn't look like an API key.";
      return;
    }
    localStorage.setItem(KEY_STORAGE, key);
    el("key-input").value = "";
    refreshKeyUi();
  });

  el("key-change").addEventListener("click", () => {
    localStorage.removeItem(KEY_STORAGE);
    refreshKeyUi();
  });

  refreshKeyUi();

  /* ---------- tabs ---------- */

  const tabs = { see: el("tab-see"), hear: el("tab-hear") };
  const panels = { see: el("panel-see"), hear: el("panel-hear") };

  function switchTab(which) {
    for (const k of Object.keys(tabs)) {
      tabs[k].classList.toggle("mode-on", k === which);
      tabs[k].setAttribute("aria-selected", String(k === which));
      panels[k].hidden = k !== which;
    }
  }
  tabs.see.addEventListener("click", () => switchTab("see"));
  tabs.hear.addEventListener("click", () => switchTab("hear"));

  /* ---------- photo mode ---------- */

  let photoData = null; // { mime, base64 }

  el("photo-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      photoData = await downscaleImage(file);
      el("photo-img").src = `data:${photoData.mime};base64,${photoData.base64}`;
      el("photo-preview").hidden = false;
      el("photo-go").hidden = false;
      clearResult();
    } catch (err) {
      setStatus("Couldn't read that image — try a JPEG or PNG.");
      console.error(err);
    }
  });

  el("photo-go").addEventListener("click", async () => {
    if (!photoData) return;
    await identify({
      parts: [
        { inline_data: { mime_type: photoData.mime, data: photoData.base64 } },
        { text: PHOTO_PROMPT },
      ],
      waitingText: "Looking closely…",
      kicker: "Identified from your photo",
    });
  });

  async function downscaleImage(file, maxDim = 1024) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      return { mime: "image/jpeg", base64: dataUrl.split(",")[1] };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ---------- audio mode ---------- */

  let recorder = null;
  let audioData = null; // { mime, base64 }
  const RECORD_MS = 10000;

  el("record-btn").addEventListener("click", async () => {
    if (recorder && recorder.state === "recording") {
      recorder.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
        .find((m) => MediaRecorder.isTypeSupported(m)) || "";
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType });
        audioData = {
          mime: (recorder.mimeType || "audio/webm").split(";")[0],
          base64: await blobToBase64(blob),
        };
        el("record-status").textContent = "Recorded. Ready when you are.";
        el("record-btn").innerHTML = "&#9679; Listen again";
        el("audio-go").hidden = false;
      };
      recorder.start();
      el("record-status").textContent = "Listening… (tap again to stop)";
      el("record-btn").innerHTML = "&#9632; Stop";
      el("audio-go").hidden = true;
      clearResult();
      setTimeout(() => { if (recorder && recorder.state === "recording") recorder.stop(); }, RECORD_MS);
    } catch (err) {
      el("record-status").textContent = "Microphone unavailable — check permissions.";
      console.error(err);
    }
  });

  el("audio-go").addEventListener("click", async () => {
    if (!audioData) return;
    await identify({
      parts: [
        { inline_data: { mime_type: audioData.mime, data: audioData.base64 } },
        { text: AUDIO_PROMPT },
      ],
      waitingText: "Listening back…",
      kicker: "Identified by ear",
    });
  });

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1]);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  /* ---------- Gemini ---------- */

  const RESPONSE_SHAPE = `Respond with ONLY a JSON object, no markdown fences, shaped exactly like:
{"identified": true|false, "confidence": "high"|"medium"|"low", "title": "...", "creator": "...", "year": "...", "period": "...", "essay": "...", "wiki_url": "..."}`;

  const PHOTO_PROMPT = `You are the Identify feature of Osmosis, a daily digest that explains canonical works in about a minute of reading. Identify the artwork in this photo — a painting, sculpture, building, print, or artifact. Ignore glare, frames, museum walls, and people.

If you recognize it: set identified=true, fill title/creator/year/period, and write "essay": 150–220 words in 2 paragraphs separated by a blank line — what it is, what makes it distinctive, why it mattered, one concrete memorable detail. Vivid and specific, for a curious general reader; no clichés like "masterpiece"; only facts you are confident about. Set wiki_url to the canonical English Wikipedia article if you are sure of it, else "".

If you cannot identify the exact work: identified=false, and use the essay to say what you CAN tell — style, likely era, school, subject — and what a curious viewer should look for.

${RESPONSE_SHAPE}`;

  const AUDIO_PROMPT = `You are the Identify feature of Osmosis, a daily digest that explains canonical works in about a minute of reading. This is a short phone recording of music playing nearby — expect room noise. Try to identify the piece (classical or otherwise).

If you recognize it (or have a strong candidate): identified=true, confidence honestly set, title/creator/year/period filled, and "essay": 150–220 words in 2 paragraphs separated by a blank line on why the piece matters, with one concrete detail. Set wiki_url to the canonical English Wikipedia article if sure, else "".

If not: identified=false, and use the essay to describe what you hear — instrumentation, likely era and style — and name 2–3 plausible candidates.

${RESPONSE_SHAPE}`;

  async function identify({ parts, waitingText, kicker }) {
    setStatus(waitingText);
    clearResult();
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(getKey())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 2048, responseMimeType: "application/json" },
          }),
        }
      );
      if (res.status === 400 || res.status === 403) {
        setStatus("Google rejected the API key — double-check it, or make a new one at aistudio.google.com/apikey.");
        return;
      }
      if (res.status === 429) {
        setStatus("The free tier is catching its breath (rate limit) — try again in a minute.");
        return;
      }
      if (!res.ok) throw new Error(`API error ${res.status}`);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
      const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
      renderResult(parsed, kicker);
      setStatus("");
    } catch (err) {
      setStatus("Something went wrong talking to Gemini — try again.");
      console.error(err);
    }
  }

  /* ---------- rendering ---------- */

  function setStatus(text) {
    statusEl.textContent = text;
    statusEl.hidden = !text;
  }

  function clearResult() { resultEl.innerHTML = ""; }

  function renderResult(r, kicker) {
    const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));

    const essayHtml = String(r.essay || "")
      .split(/\n\n+/)
      .map((p) => `<p>${esc(p)}</p>`)
      .join("");
    const byline = [r.creator, r.year].filter(Boolean).join(", ");
    const confidence = r.identified
      ? `${esc(r.confidence || "uncertain")} confidence`
      : "not identified — best reading";

    const wikiOk = typeof r.wiki_url === "string" && /^https:\/\/en\.wikipedia\.org\//.test(r.wiki_url);

    resultEl.innerHTML = `
      <article class="piece">
        <div class="piece-head">
          <div class="piece-kicker">
            <span class="piece-category">${esc(kicker)}</span>
          </div>
          <span class="piece-period">${esc(confidence)}</span>
        </div>
        <h2 class="piece-title">${esc(r.title || "An unidentified work")}</h2>
        ${byline ? `<p class="piece-byline">${esc(byline)}${r.period ? ` &middot; ${esc(r.period)}` : ""}</p>` : ""}
        ${wikiOk ? `<div class="piece-actions"><a class="piece-wiki" href="${esc(r.wiki_url)}" target="_blank" rel="noopener">Learn more &rarr;</a></div>` : ""}
        <div class="piece-essay">${essayHtml}</div>
      </article>
    `;

    resultEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
})();
