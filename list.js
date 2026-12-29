// Builds the panels on the games page from games.js.
(() => {
  const BATCH = 60;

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
    if (search) search.parentElement.hidden = true;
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

  function createItem(game, pos) {
    const row = document.createElement(game.href ? "a" : "div");
    row.className = "game";
    if (game.href) {
      row.href = `play.html?game=${encodeURIComponent(game.href)}&title=${encodeURIComponent(game.title)}`;
    }

    if (game.image) {
      const thumb = document.createElement("img");
      thumb.className = "game-thumb";
      thumb.src = game.image;
      thumb.alt = "";
      thumb.decoding = "async";
      thumb.loading = pos < 12 ? "eager" : "lazy";
      row.append(thumb);
    }

    const meta = document.createElement("span");
    meta.className = "game-meta";

    const title = document.createElement("span");
    title.className = "game-title";
    title.textContent = game.title;
    meta.append(title);

    if (game.about) {
      const about = document.createElement("span");
      about.className = "game-about";
      about.textContent = game.about;
      meta.append(about);
    }

    row.append(meta);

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

  if (search) {
    let timer = 0;
    search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const query = search.value.trim().toLowerCase();
        filtered = query ? index.filter((entry) => entry.haystack.includes(query)) : index;
        resetList();
      }, 100);
    });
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
})();
