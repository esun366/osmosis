/* Osmosis — shared site behavior: dateline, landing channel grid, service worker. */

(function () {
  // ---------- dateline ----------
  const dateline = document.getElementById("dateline");
  if (dateline) {
    const now = new Date();
    const date = now.toLocaleDateString("en-US", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
    });
    // "Vol." counts months since launch (August 2026 = Vol. I); "No." counts days.
    const vol = Math.max(1, (now.getFullYear() - 2026) * 12 + (now.getMonth() - 7) + 1);
    const no = Math.max(1, Math.floor((now - new Date(2026, 7, 5)) / 86400000) + 1);
    dateline.textContent = `Vol. ${toRoman(vol)}, No. ${no} · ${date}`;
  }

  function toRoman(n) {
    const table = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
      [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
    let out = "";
    for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
    return out;
  }

  // ---------- landing page: channel directory ----------
  const grid = document.getElementById("channel-grid");
  if (grid) {
    fetch("data/channels.json", { cache: "no-cache" })
      .then((r) => r.json())
      .then(({ channels }) => {
        grid.innerHTML = "";
        channels.forEach((ch, i) => {
          const live = ch.status === "live";
          const el = document.createElement(live ? "a" : "div");
          el.className = `channel-row ${live ? "is-live" : "is-soon"}`;
          if (live) el.href = `./?c=${ch.id}`;
          const status = live ? "" : '<span class="channel-status">Arriving soon</span>';
          el.innerHTML = `
            <span class="channel-no">${toRoman(i + 1)}.</span>
            <div class="channel-main">
              <h3>${ch.name}</h3>
              <p class="channel-tagline">${ch.tagline}</p>
              <p class="channel-desc">${ch.description}</p>
            </div>
            ${status}
          `;
          grid.appendChild(el);
        });
      })
      .catch(() => {
        grid.innerHTML = `<p class="loading">Couldn&rsquo;t load channels. If you opened this file directly, serve it instead: <code>python3 -m http.server</code></p>`;
      });
  }

  // ---------- page-slide direction ----------
  // Cross-document transitions slide toward the page you're going to:
  // rightward tabs slide in from the right, leftward tabs from the left.
  // The direction is decided here on the outgoing page (pageswap) and read
  // pre-paint by the inline <head> script on the incoming page.
  const NAV_ORDER = {
    "": 0, "index.html": 0, "channel.html": 0,
    "channels.html": 1, "archive.html": 2, "newsletter.html": 3, "about.html": 4,
  };
  const navIndex = (url) => {
    try { return NAV_ORDER[new URL(url, location.href).pathname.split("/").pop()] ?? 0; }
    catch { return 0; }
  };
  window.addEventListener("pageswap", (e) => {
    if (!e.viewTransition || !e.activation?.entry?.url) return;
    const dir = navIndex(e.activation.entry.url) < navIndex(location.href) ? "back" : "forward";
    try { sessionStorage.setItem("osmosis-slide", dir); } catch { /* private mode */ }
  });

  // ---------- theme toggle ----------
  // Default is the single paper theme; a corner button switches to dark.
  // The choice persists in localStorage and is applied pre-paint by a tiny
  // inline script in each page's <head>.
  const headerInner = document.querySelector(".header-inner");
  if (headerInner) {
    const btn = document.createElement("button");
    btn.className = "theme-toggle";
    const setLabel = () => {
      const dark = document.documentElement.dataset.theme === "dark";
      btn.textContent = dark ? "Light mode" : "Dark mode";
    };
    setLabel();
    btn.addEventListener("click", () => {
      const dark = document.documentElement.dataset.theme === "dark";
      if (dark) {
        delete document.documentElement.dataset.theme;
        localStorage.setItem("osmosis-theme", "light");
      } else {
        document.documentElement.dataset.theme = "dark";
        localStorage.setItem("osmosis-theme", "dark");
      }
      setLabel();
    });
    headerInner.appendChild(btn);
  }

  // ---------- service worker (PWA) ----------
  // On localhost, stay service-worker-free (and clean up any old one) so
  // local previews always show the latest files.
  if ("serviceWorker" in navigator) {
    if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
      if (window.caches) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k)));
    } else if (location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }
})();
