// Builds the panels on the games page from games.js.
(() => {
  const BATCH = 60;
  const PALETTE = [
    "#34102A",
    "#111A4A",
    "#3A1808",
    "#0D2B2A",
    "#1F143A",
    "#2B1C0E",
    "#0F2438",
    "#2E121B",
    "#14291A",
    "#261830",
    "#1B2436",
    "#301A14",
  ];

  const root = document.documentElement;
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

  function liquidFor(game) {
    if (game.liquid) return game.liquid;
    let hash = 0;
    const text = game.title || "";
    for (let i = 0; i < text.length; i++) {
      hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    }
    return PALETTE[hash % PALETTE.length];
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

  function createItem(game) {
    const row = document.createElement(game.href ? "a" : "div");
    row.className = "game";
    if (game.href) row.href = game.href;
    row.dataset.liquid = liquidFor(game);

    const title = document.createElement("span");
    title.className = "game-title";
    title.textContent = game.title;
    row.append(title);

    if (game.about) {
      const about = document.createElement("span");
      about.className = "game-about";
      about.textContent = game.about;
      row.append(about);
    }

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
      fragment.append(createItem(filtered[i].game));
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
    root.style.removeProperty("--liquid");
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

  // Event delegation keeps listeners O(1) across thousands of games.
  const applyTint = (event) => {
    const panel = event.target.closest(".game");
    if (!panel || !list.contains(panel)) return;
    if (event.relatedTarget && panel.contains(event.relatedTarget)) return;
    if (panel.dataset.liquid) {
      root.style.setProperty("--liquid", panel.dataset.liquid);
    }
  };

  const clearTint = (event) => {
    const panel = event.target.closest(".game");
    if (!panel || !list.contains(panel)) return;
    if (event.relatedTarget && panel.contains(event.relatedTarget)) return;
    root.style.removeProperty("--liquid");
  };

  list.addEventListener("pointerover", applyTint);
  list.addEventListener("pointerout", clearTint);
  list.addEventListener("focusin", applyTint);
  list.addEventListener("focusout", clearTint);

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

  resetList();
})();
