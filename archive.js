/* Osmosis — archive: past editions + the filterable collection */

(async function () {
  const channelId = new URLSearchParams(location.search).get("c") || "classical";

  const el = {
    channel: document.getElementById("archive-channel"),
    sub: document.getElementById("archive-sub"),
    editionList: document.getElementById("edition-list"),
    filters: document.getElementById("filters"),
    grid: document.getElementById("collection-grid"),
    count: document.getElementById("collection-count"),
    navEdition: document.getElementById("nav-edition"),
  };

  let channel, catalog, days;
  try {
    const { channels } = await (await fetch("data/channels.json", { cache: "no-cache" })).json();
    channel = channels.find((ch) => ch.id === channelId && ch.status === "live");
    if (!channel) throw new Error(`Unknown channel: ${channelId}`);
    [catalog, days] = await Promise.all([
      (await fetch(`data/${channelId}/catalog.json`, { cache: "no-cache" })).json(),
      (await fetch(`data/${channelId}/index.json`, { cache: "no-cache" })).json().then((i) => i.days.slice().sort()),
    ]);
  } catch (err) {
    el.editionList.innerHTML = "<li class='loading'>Couldn&rsquo;t load the archive. If you opened this file directly, serve it instead: <code>python3 -m http.server</code></li>";
    console.error(err);
    return;
  }

  document.title = `Osmosis — ${channel.name} archive`;
  el.channel.textContent = `${channel.name} · archive`;
  el.navEdition.href = `channel.html?c=${channel.id}`;

  const labels = Object.fromEntries((channel.categories || []).map((c) => [c.key, c.label]));

  /* ---------- editions ---------- */

  function formatDate(iso) {
    return new Date(iso + "T12:00:00").toLocaleDateString("en-US", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
    });
  }

  const today = new Date().toISOString().slice(0, 10);
  const published = days.filter((d) => d <= today);
  el.editionList.innerHTML = published
    .slice()
    .reverse()
    .map((d, i) => {
      const n = published.length - i;
      return `<li>
        <a class="edition-link" href="channel.html?c=${channel.id}&date=${d}">
          <span class="edition-no">No. ${n}</span>
          <span class="edition-when">${formatDate(d)}</span>
        </a>
      </li>`;
    })
    .join("") || "<li class='loading'>No editions yet.</li>";

  /* ---------- collection + filters ---------- */

  // flatten catalog in channel-category order
  const works = [];
  (channel.categories || []).forEach((c) => {
    (catalog[c.key] || []).forEach((w) => works.push({ ...w, category: c.key }));
  });

  const ERA_ORDER = ["Renaissance & Before", "Baroque", "Enlightenment", "Romantic", "Victorian", "Modern"];
  const REGION_ORDER = ["Europe", "Asia", "Americas", "Middle East", "Africa"];

  const facets = [
    { key: "category", label: "Category", values: (channel.categories || []).map((c) => c.key), display: (v) => labels[v] || v },
    { key: "era", label: "Era", values: distinct("era", ERA_ORDER), display: (v) => v },
    { key: "region", label: "Region", values: distinct("region", REGION_ORDER), display: (v) => v },
  ].filter((f) => f.values.length > 1);

  function distinct(field, order) {
    const seen = [...new Set(works.map((w) => w[field]).filter(Boolean))];
    return seen.sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia === -1 ? order.length : ia) - (ib === -1 ? order.length : ib) || a.localeCompare(b);
    });
  }

  const active = {}; // facet key -> value or null

  function renderFilters() {
    el.filters.innerHTML = facets
      .map(
        (f) => `<div class="filter-group" role="group" aria-label="${f.label}">
          <span class="filter-label">${f.label}</span>
          <button class="chip ${!active[f.key] ? "chip-on" : ""}" data-facet="${f.key}" data-value="">All</button>
          ${f.values
            .map(
              (v) =>
                `<button class="chip ${active[f.key] === v ? "chip-on" : ""}" data-facet="${f.key}" data-value="${escapeAttr(v)}">${f.display(v)}</button>`
            )
            .join("")}
        </div>`
      )
      .join("");
    el.filters.querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        active[chip.dataset.facet] = chip.dataset.value || null;
        rerender();
      });
    });
  }

  function matches(w) {
    return facets.every((f) => !active[f.key] || w[f.key] === active[f.key]);
  }

  function renderGrid() {
    const shown = works.filter(matches);
    el.count.textContent = `${shown.length} of ${works.length} works`;
    el.grid.innerHTML = shown
      .map((w) => {
        const byline = [w.creator, w.year].filter(Boolean).join(", ");
        const tags = [labels[w.category] || w.category, w.era, w.region].filter(Boolean);
        const thumb = w.image
          ? `<img src="${w.image}" alt="" loading="lazy" onerror="this.parentElement.classList.add('no-image'); this.remove()">`
          : "";
        return `<a class="work-card ${w.image ? "" : "no-image"}"${w.wiki ? ` href="${w.wiki}" target="_blank" rel="noopener"` : ""}>
          <div class="work-thumb" data-initial="${escapeAttr((w.title || "?")[0])}">${thumb}</div>
          <div class="work-info">
            <span class="work-title">${escapeHtml(w.title)}</span>
            ${byline ? `<span class="work-byline">${escapeHtml(byline)}</span>` : ""}
            <span class="work-tags">${tags.map(escapeHtml).join(" · ")}</span>
          </div>
        </a>`;
      })
      .join("") || "<p class='loading'>Nothing matches those filters.</p>";
  }

  function rerender() {
    const update = () => { renderFilters(); renderGrid(); };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.startViewTransition(update);
    } else {
      update();
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }
  function escapeAttr(s) { return escapeHtml(s); }

  renderFilters();
  renderGrid();
})();
