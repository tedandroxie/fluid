// Builds the panels on the games page from games.js.
(() => {
  const BATCH = 60;
  const { signal } = window.FluidPage; // fires when this page is swapped out

  const list = document.getElementById("games");
  const search = document.getElementById("search");
  const count = document.getElementById("count");
  const more = document.getElementById("more");
  const games = window.FLUID_GAMES || [];

  if (!games.length) {
    const notice = document.createElement("p");
    notice.className = "notice";
    notice.textContent = "No games yet. The first one is on its way.";
    list.replaceWith(notice);
    if (search) search.hidden = true;
    if (more) more.hidden = true;
    return;
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  const index = games.map((game) => ({
    game,
    haystack: `${game.title || ""} ${game.about || ""} ${safeDecode(game.href || "")}`.toLowerCase(),
  }));

  let filtered = index;
  let rendered = 0;
  let emptyNotice = null;

  function updateCount() {
    if (!count) return;
    const total = index.length.toLocaleString();
    if (filtered.length === index.length) {
      count.textContent = `${total} ${index.length === 1 ? "game" : "games"}`;
    } else {
      count.textContent = `${filtered.length.toLocaleString()} of ${total} games`;
    }
  }

  /* ---------- Page tint: a very dark shade of the game being pointed at ---------- */

  const root = document.documentElement;
  const sample = document.createElement("canvas");
  sample.width = sample.height = 12;
  const sampleCtx = sample.getContext("2d", { willReadFrequently: true });

  function darkShade(image) {
    sampleCtx.clearRect(0, 0, 12, 12);
    sampleCtx.drawImage(image, 0, 0, 12, 12);
    const px = sampleCtx.getImageData(0, 0, 12, 12).data;
    // Find the strongest colour rather than the average, which turns to mud.
    const votes = new Float32Array(24), east = new Float32Array(24), north = new Float32Array(24);
    let vivid = 0;
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const high = Math.max(r, g, b), spread = high - Math.min(r, g, b);
      if (spread < 24) continue;
      const hue = ((high === r ? (g - b) / spread : high === g ? 2 + (b - r) / spread : 4 + (r - g) / spread) + 6) % 6;
      const slot = Math.floor(hue * 4) % 24, vote = (spread / 255) ** 1.5;
      votes[slot] += vote;
      east[slot] += Math.cos((hue * Math.PI) / 3) * vote;
      north[slot] += Math.sin((hue * Math.PI) / 3) * vote;
      vivid += vote;
    }
    if (vivid < 3) return "#16191c"; // a black and white picture
    let best = 0, most = -1;
    const near = (list, k) => list[(k + 23) % 24] + list[k] + list[(k + 1) % 24];
    for (let k = 0; k < 24; k++) if (near(votes, k) > most) most = near(votes, (best = k));
    const hue = (Math.atan2(near(north, best), near(east, best)) * 180) / Math.PI;
    // Dark yellows look dirty, so they are held closer to grey.
    const yellow = Math.max(0, 1 - Math.abs(((hue + 360) % 360) - 56) / 32);
    return `hsl(${Math.round((hue + 360) % 360)} ${Math.round(46 - yellow * 26)}% ${9.5 - yellow * 1.5}%)`;
  }

  function tintFrom(row, image) {
    let shade = null;
    const on = (e) => {
      if (e.pointerType === "touch" || !image.complete || !image.naturalWidth) return;
      try { shade ??= darkShade(image); } catch { return; }
      root.style.setProperty("--liquid", shade);
    };
    const off = () => root.style.removeProperty("--liquid");
    row.addEventListener("pointerenter", on);
    row.addEventListener("focus", on);
    row.addEventListener("pointerleave", off);
    row.addEventListener("blur", off);
  }

  function createItem(game, pos) {
    const row = document.createElement(game.href ? "a" : "div");
    row.className = "game";

    const art = document.createElement("span");
    art.className = "game-art";
    row.append(art);
    if (game.href) {
      row.href = `play.html?game=${encodeURIComponent(game.href)}&title=${encodeURIComponent(game.title)}`;
    }

    if (game.image) {
      const thumb = document.createElement("img");
      thumb.className = "game-thumb";
      thumb.src = game.image;
      thumb.alt = "";
      thumb.crossOrigin = "anonymous"; // so its colour can be read for the tint
      thumb.decoding = "async";
      thumb.loading = pos < 12 ? "eager" : "lazy";
      art.append(thumb);
      tintFrom(row, thumb);
    }

    const title = document.createElement("span");
    title.className = "game-title";
    title.textContent = game.title;
    title.title = game.title;
    row.append(title);

    const item = document.createElement("li");
    item.append(row);
    return item;
  }

  function renderMore() {
    if (rendered >= filtered.length) {
      if (more) more.hidden = true;
      return;
    }
    const end = Math.min(rendered + BATCH, filtered.length);
    const fragment = document.createDocumentFragment();
    for (let i = rendered; i < end; i++) {
      fragment.append(createItem(filtered[i].game, i));
    }
    list.append(fragment);
    rendered = end;
    if (more) more.hidden = rendered >= filtered.length;
  }

  function resetList() {
    rendered = 0;
    list.textContent = "";
    if (emptyNotice) {
      emptyNotice.remove();
      emptyNotice = null;
    }
    updateCount();

    if (!filtered.length) {
      emptyNotice = document.createElement("p");
      emptyNotice.className = "notice";
      emptyNotice.textContent = "No matching games.";
      list.after(emptyNotice);
      if (more) more.hidden = true;
      return;
    }

    renderMore();
  }

  if (more) {
    more.addEventListener("click", renderMore);
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            renderMore();
          }
        },
        { rootMargin: "400px" }
      );
      observer.observe(more);
    }
  }

  const markScroll = () => root.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", markScroll, { passive: true, signal });

  if (search) {
    let timer = 0;
    search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (signal.aborted) return;
        const query = search.value.trim().toLowerCase();
        filtered = query ? index.filter((entry) => entry.haystack.includes(query)) : index;
        resetList();
        scrollTo(0, 0);
      }, 100);
    });

    // Start typing anywhere to search. Escape clears it.
    addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === "Escape" && document.activeElement === search) {
        search.value = "";
        search.dispatchEvent(new Event("input"));
        search.blur();
      } else if (e.key.length === 1 && e.key !== " " && document.activeElement !== search) {
        search.focus({ preventScroll: true });
        if (e.key === "/") e.preventDefault();
      }
    }, { signal });
  }

  // Coming back from a game: same search, same panels, same scroll position.
  const returning = window.FluidOpen?.returning;
  if (returning?.query && search) {
    search.value = returning.query;
    const query = returning.query.trim().toLowerCase();
    if (query) filtered = index.filter((entry) => entry.haystack.includes(query));
  }
  resetList();
  if (returning) {
    if (filtered[returning.pos]?.game.href !== returning.href) {
      returning.pos = filtered.findIndex((entry) => entry.game.href === returning.href);
    }
    while (rendered <= returning.pos && rendered < filtered.length) renderMore();
    if (returning.scrollY != null) scrollTo(0, returning.scrollY);
  }
  markScroll();
})();
