// Opening and closing a game. The panel you pick grows to fill the screen and
// clears to show the game; going back shrinks it into the same spot in the list.
// Loaded in <head> of games.html and play.html, so a page never flashes before
// it animates. Both pages have a .stage element: the panel in mid-flight.
(() => {
  const root = document.documentElement;
  const { signal } = window.FluidPage; // fires when this page is swapped out
  const { SPEED, gentle } = window.FluidMotion;
  const KEY = "fluid-game";
  const GROW = 620, SHRINK = 620, DIM = 0.28; // DIM is matched in styles.css
  const onPlay = root.classList.contains("play");

  // { href, image, query, pos, scrollY, opening, closing }
  let state = null;
  try { state = JSON.parse(sessionStorage.getItem(KEY)); } catch {}
  const save = (next) => {
    state = next;
    try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  };
  const showArt = (image) =>
    root.style.setProperty("--art", image ? `url(${JSON.stringify(new URL(image, location.href).href)})` : "none");

  let running = [];
  function run(el, frames, options) {
    const a = el.animate(frames, {
      fill: "both",
      ...options,
      duration: options.duration / SPEED,
      delay: (options.delay || 0) / SPEED,
    });
    running.push(a);
    return a.finished;
  }
  const stage = () => document.querySelector(".stage");
  const plainClick = (e) => !(e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

  if (onPlay) playPage();
  else gamesPage();

  /* ---------- Games page ---------- */

  function gamesPage() {
    const type = window.FluidPage.type;
    const landing = !!state?.closing;
    // list.js uses this to put the search, panels and scroll back as they were.
    const returning = state && (landing || type === "back_forward") ? state : null;
    window.FluidOpen = { returning };
    if (returning) {
      history.scrollRestoration = "manual";
      save({ ...state, closing: false });
    }
    if (landing) {
      showArt(state.image);
      root.classList.add("landing");
    }

    // One screen-sized veil hides the page: fading the list itself is slow, as it
    // can be hundreds of panels tall.
    const veil = (from, to, options) =>
      run(document.querySelector(".veil"), [{ opacity: from }, { opacity: to }], options);
    const placed = (box, radius) => ({
      left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, borderRadius: radius,
    });
    const whole = () => placed({ left: 0, top: 0, width: root.clientWidth, height: innerHeight }, "0px");

    function reset() {
      running.forEach((a) => a.cancel());
      running = [];
      root.classList.remove("landing", "opening");
      document.body.style.paddingRight = "";
      document.querySelectorAll(".game-art").forEach((frame) => { frame.style.visibility = ""; });
    }

    // Moves the stage between a panel's place in the list and the full screen.
    function fly(panel, opening) {
      const order = (frames) => (opening ? frames : frames.reverse());
      const el = stage(), art = el.querySelector(".stage-art");
      const duration = opening ? GROW : SHRINK;
      const easing = "cubic-bezier(0.65, 0, 0.1, 1)";
      const frame = panel?.querySelector(".game-art");
      const home = frame ? placed(frame.getBoundingClientRect(), getComputedStyle(frame).borderRadius) : null;
      if (gentle || !home) {
        run(art, [{ opacity: DIM }, { opacity: DIM }], { duration: 1 });
        return run(el, order([{ opacity: 0 }, { opacity: 1 }]), { duration: 300 });
      }
      // Start from, or end on, however bright the picture is in the list.
      const picture = frame.querySelector(".game-thumb");
      const quiet = picture ? getComputedStyle(picture).filter : "none";
      const full = "saturate(1) brightness(1)";
      frame.style.visibility = "hidden";
      run(art, order([{ opacity: 1, filter: quiet === "none" ? full : quiet }, { opacity: DIM, filter: full }]), { duration, easing });
      return run(el, order([home, whole()]), { duration, easing });
    }

    addEventListener("DOMContentLoaded", () => {
      const panels = () => [...document.querySelectorAll(".game")];

      if (landing) {
        const panel = panels()[returning.pos];
        const box = panel?.getBoundingClientRect();
        if (box && (box.bottom < 80 || box.top > innerHeight - 80)) panel.scrollIntoView({ block: "center" });
        const done = fly(panel, false);
        veil(1, 0, { duration: 450, delay: 170 });
        done.then(() => {
          reset();
          if (returning.keyboard) panel?.focus({ preventScroll: true });
        }, () => {});
      }

      document.getElementById("games").addEventListener("click", (e) => {
        const panel = e.target.closest("a.game");
        if (!panel || !plainClick(e)) return;
        e.preventDefault();
        reset();
        const url = new URL(panel.href);
        const image = panel.querySelector(".game-thumb")?.getAttribute("src") || "";
        save({
          href: url.searchParams.get("game"), image,
          query: document.getElementById("search").value,
          pos: panels().indexOf(panel), scrollY, keyboard: e.detail === 0, opening: true,
        });
        showArt(image);
        // Hide the scrollbar without the page jumping sideways.
        document.body.style.paddingRight = `${innerWidth - root.clientWidth}px`;
        root.classList.add("opening");
        veil(0, 1, { duration: 350 });
        fly(panel, true).then(() => window.FluidPage.go(url.href), () => {});
      });
    }, { signal });

    // The browser's Back button can bring the page back mid-flight.
    addEventListener("pageshow", (e) => { if (e.persisted) reset(); }, { signal });
  }

  /* ---------- Player page ---------- */

  function playPage() {
    const href = new URLSearchParams(location.search).get("game");
    const known = state?.href === href;
    const arriving = known && state.opening;
    if (known) {
      showArt(state.image);
      if (arriving) save({ ...state, opening: false });
    }

    let cover;
    window.FluidOpen = {
      // For a game opened straight from a link, with no panel before it.
      use(game) {
        if (known) return;
        showArt(game.image);
        save({ href: game.href, image: game.image || "", query: "", pos: -1, scrollY: null });
      },
      // The game is ready, or there is nothing to wait for: clear the stage.
      ready() {
        if (signal.aborted) return;
        cover ??= run(stage(), [{ opacity: 1 }, { opacity: 0 }], { duration: 450 });
      },
    };

    addEventListener("DOMContentLoaded", () => {
      const bar = document.querySelector(".play-bar");
      const slide = [{ transform: "translateY(-100%)" }, { transform: "none" }];
      if (arriving && !gentle) run(bar, slide, { duration: 380, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
      setTimeout(window.FluidOpen.ready, 8000); // never leave a slow game covered

      bar.querySelector(".back-link").addEventListener("click", (e) => {
        if (!plainClick(e) || state?.href !== href) return;
        e.preventDefault();
        root.classList.add("closing");
        const back = e.currentTarget.href;
        if (!gentle) run(bar, [...slide].reverse(), { duration: 260, easing: "ease-in" });
        const from = getComputedStyle(stage()).opacity;
        run(stage(), [{ opacity: from }, { opacity: 1 }], { duration: 260 }).then(() => {
          save({ ...state, closing: true });
          window.FluidPage.go(back);
          // Some games ask before you leave. If you stay, show the game again.
          setTimeout(uncover, 3000);
        }, () => {});
      });
    }, { signal });

    function uncover() {
      if (signal.aborted) return;
      save({ ...state, closing: false });
      running.forEach((a) => a.cancel());
      running = [];
      root.classList.remove("closing");
      stage().style.opacity = 0;
    }
    addEventListener("pageshow", (e) => { if (e.persisted) uncover(); }, { signal });
  }
})();
