// Moves between the site's pages without loading a new one. The next page is
// fetched ahead of time and swapped in within a single frame. Loading it the
// usual way leaves a gap, which Firefox fills with a flash of empty screen in the
// middle of the animations. Addresses, the Back button and direct links work as
// usual, and if anything is missing the browser simply loads the page itself.
(() => {
  const PAGES = ["index.html", "games.html", "play.html"];
  const files = new Map(); // address -> promise of { body, url }, or null

  // Scripts tie their listeners, loops and timers to this signal. It fires when
  // their page is swapped out.
  let life = new AbortController();
  window.FluidPage = {
    signal: life.signal,
    type: performance.getEntriesByType("navigation")[0]?.type, // how we got here
    go,
  };

  function read(url) {
    if (!files.has(url)) {
      files.set(url, fetch(url)
        .then(async (r) => (r.ok ? { body: await r.text(), url: r.url } : null))
        .catch(() => null)
        .then((file) => {
          if (!file) files.delete(url); // try again next time
          return file;
        }));
    }
    return files.get(url);
  }

  const parse = (html) => new DOMParser().parseFromString(html, "text/html");

  // A page and the text of its scripts, in order. Null if any part is missing.
  async function load(name) {
    const file = await read(new URL(name, location.href).href);
    if (!file) return null;
    const scripts = await Promise.all([...parse(file.body).scripts]
      .filter((s) => !s.src.endsWith("/page.js"))
      .map((s) => (s.src ? read(s.src) : { body: s.textContent, url: "" })));
    return scripts.every(Boolean) ? { ...file, scripts } : null;
  }

  function nameOf(url) {
    if (url.origin !== location.origin) return null;
    const last = url.pathname.split("/").pop().replace(/\.html$/, "") || "index";
    return PAGES.find((name) => name === `${last}.html`);
  }

  async function go(href, { type = "navigate", push = true } = {}) {
    const to = new URL(href, location.href), name = nameOf(to);
    const page = name && await load(name);
    if (!page) {
      if (push) location.href = to.href;
      else location.reload();
      return;
    }
    // Games often save as they close. Removing a frame skips that event.
    for (const frame of document.querySelectorAll("iframe")) {
      try { frame.contentWindow.dispatchEvent(new Event("beforeunload")); } catch {}
    }
    life.abort();
    life = new AbortController();
    FluidPage.signal = life.signal;
    FluidPage.type = type;

    history.scrollRestoration = "manual";
    if (push) history.pushState(null, "", new URL(page.url).pathname + to.search);

    // From here to the end runs in one go, so nothing half-built is ever shown.
    const next = parse(page.body), root = document.documentElement;
    root.className = next.documentElement.className;
    root.removeAttribute("style");
    document.title = next.title;
    const colour = (doc) => doc.querySelector('meta[name="theme-color"]');
    colour(document).content = colour(next).content;
    document.body.replaceWith(document.adoptNode(next.body));
    scrollTo(0, 0);
    for (const { body, url } of page.scripts) {
      const script = document.createElement("script");
      script.textContent = url ? `${body}\n//# sourceURL=${url}` : body;
      document.head.append(script);
      script.remove();
    }
    document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
  }

  addEventListener("popstate", () => go(location.href, { type: "back_forward", push: false }));

  // Once this page has settled, get the others ready.
  addEventListener("load", () => {
    const later = window.requestIdleCallback || ((f) => setTimeout(f, 300));
    later(() => PAGES.forEach(load));
  });
})();
