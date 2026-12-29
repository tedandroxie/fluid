// The move between home and Games, carried by the dot of the "i".
// Opening Games: the dot leaps into the air and dives through the surface, the
// camera follows it down, then on the games page it splits into droplets that
// open into the panels. Going home plays it in reverse.
// Loaded in <head> so an arriving page never flashes before it animates.
(() => {
  const root = document.documentElement;
  const { signal } = window.FluidPage; // fires when this page is swapped out
  const KEY = "fluid-arriving";
  const R = 14; // radius of a droplet between pages, matched in styles.css
  const isHome = root.classList.contains("home");
  const { SPEED, gentle } = window.FluidMotion; // set in motion.js

  let running = [], frame = 0, layer = null, busy = false;

  let arriving = false;
  try {
    arriving = sessionStorage.getItem(KEY) === "yes";
    sessionStorage.removeItem(KEY);
  } catch {}
  if (arriving) root.classList.add("arriving");

  /* ---------- Helpers ---------- */

  const all = (selector) => [...document.querySelectorAll(selector)];
  const centre = () => ({ x: root.clientWidth / 2, y: innerHeight / 2, r: R });
  const at = (p) => ({ transform: `translate(${p.x}px, ${p.y}px) scale(${p.r / R})` });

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

  // Calls draw(0 to 1) every frame, starting right away.
  function play(ms, draw) {
    return new Promise((resolve) => {
      let start = null;
      const tick = (now) => {
        if (signal.aborted) return;
        start ??= now;
        const progress = Math.min(1, ((now - start) * SPEED) / ms);
        draw(progress);
        if (progress < 1) frame = requestAnimationFrame(tick);
        else resolve();
      };
      draw(0);
      frame = requestAnimationFrame(tick);
    });
  }

  function droplet() {
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "droplets";
      document.body.append(layer);
    }
    const el = document.createElement("span");
    layer.append(el);
    return el;
  }

  function reset() {
    if (signal.aborted) return;
    cancelAnimationFrame(frame);
    running.forEach((a) => a.cancel());
    layer?.remove();
    running = [];
    layer = null;
    busy = false;
    root.classList.remove("arriving", "diving");
    all(".game").forEach((panel) => { panel.style.visibility = ""; });
    if (isHome) {
      document.getElementById("hero").style.transform = "";
      document.getElementById("upper-sky").style.transform = "";
      FluidDepths.dive(1, 0); // no light left on
      FluidDot.put();
    } else {
      FluidDepths.settle(true);
      dispatchEvent(new Event("scroll")); // puts the top bar back if need be
    }
  }

  const fade = (selector, from, to, options) =>
    Promise.all(all(selector).map((el) => run(el, [{ opacity: from }, { opacity: to }], options)));

  /* ---------- Home ---------- */

  const DIVE = 1800;
  const JUMP_END = 0.27, FALL_END = 0.54; // as fractions of the dive

  // Plots the whole dive in advance: the dot's height in the world (y down, 0 at
  // the top of the home page) and a camera that chases it. Played backwards, the
  // same path brings the dot home.
  function plot(dot) {
    const H = innerHeight, steps = 240;
    const jump = Math.min(H * 0.42, dot.y - dot.r * 2);
    const deep = H * 1.58;
    const height = (t) => {
      if (t < JUMP_END) return dot.y - jump * (1 - (1 - t / JUMP_END) ** 2);
      if (t < FALL_END) return dot.y - jump * (1 - ((t - JUMP_END) / (FALL_END - JUMP_END)) ** 2);
      return dot.y + (deep - dot.y) * (1 - (1 - (t - FALL_END) / (1 - FALL_END)) ** 1.5);
    };
    const path = [];
    let camera = 0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, y = height(t);
      // It only half follows the leap, so the sea stays in view.
      const lift = y - dot.y;
      camera += ((lift < 0 ? lift * 0.4 : lift) - camera) * 0.075;
      // Ease the last of the lag away so the dot ends in the middle of the screen.
      const k = Math.max(0, (t - 0.65) / 0.35), settle = k * k * (3 - 2 * k);
      path.push({ y, camera: camera + (y - H / 2 - camera) * settle });
    }
    return (t) => {
      const p = Math.min(steps - 0.001, Math.max(0, t * steps)), i = Math.floor(p), f = p - i;
      const mix = (key) => path[i][key] * (1 - f) + path[i + 1][key] * f;
      return { y: mix("y"), camera: mix("camera"), speed: ((path[i + 1].y - path[i].y) * steps) / H };
    };
  }

  function travel(backwards) {
    const dot = FluidDot.take(backwards);
    if (gentle) return travelGently(dot, backwards);

    const scenery = [document.getElementById("hero"), document.getElementById("upper-sky")];
    const follow = plot(dot), end = centre(), H = innerHeight;
    root.classList.add("diving");
    if (backwards) fade("[data-corner]", 0, 1, { duration: 400, delay: DIVE * 0.75 });
    else fade("[data-corner]", 1, 0, { duration: 300 });

    // Bubbles hang in the water, so the camera sweeps past them.
    const bubbles = Array.from({ length: 18 }, (_, i) => {
      const el = droplet();
      el.className = "bubble";
      return {
        el,
        x: end.x + Math.sin(i * 2.4) * Math.min(260, root.clientWidth * 0.4) * (0.25 + ((i * 7) % 10) / 13),
        y: dot.water + H * (0.12 + i * 0.085),
        r: 2 + ((i * 5) % 7) * 0.8,
      };
    });
    const ball = droplet();
    let wasUnder = backwards;

    return play(DIVE, (progress) => {
      const t = backwards ? 1 - progress : progress;
      const { y, camera, speed } = follow(t);
      const sunk = Math.max(0, (t - FALL_END) / (1 - FALL_END));
      const across = sunk * sunk * (3 - 2 * sunk);
      const r = dot.r + (R - dot.r) * across;
      const stretch = Math.min(0.28, Math.abs(speed) * 0.07);

      for (const el of scenery) el.style.transform = `translateY(${-camera}px)`;
      ball.style.transform = `translate(${dot.x + (end.x - dot.x) * across}px, ${y - camera}px) ` +
        `scale(${(r / R) * (1 - stretch * 0.6)}, ${(r / R) * (1 + stretch)})`;

      const show = Math.min(1, sunk * 6) * Math.min(1, (1 - sunk) * 4);
      for (const b of bubbles) {
        b.el.style.opacity = show * 0.55;
        b.el.style.transform = `translate(${b.x}px, ${b.y - camera - sunk * 70}px) scale(${b.r / R})`;
      }

      // Moonlight, from the moment the dot is under
      const lit = Math.min(1, sunk / 0.3);
      FluidDepths.dive((dot.water - camera) / H, lit * lit * (3 - 2 * lit));

      const under = y > dot.water;
      if (under !== wasUnder) FluidDot.splash(under ? 6 : -4, true);
      wasUnder = under;
    }).then(() => { if (backwards) FluidDot.splash(2); });
  }

  // No jump and no camera: home fades while the dot slips to or from the middle.
  function travelGently(dot, backwards) {
    const order = (frames) => (backwards ? frames.reverse() : frames);
    fade("[data-scene], [data-corner]", backwards ? 0 : 1, backwards ? 1 : 0, { duration: 500 });
    return run(droplet(), order([at(dot), at(centre())]), { duration: 600, easing: "ease-in-out" });
  }

  /* ---------- Games ---------- */

  const TRAVEL = 620, OPEN = 520, STAGGER = 70;

  // Where a panel sits, and its two shapes: a droplet, then the full panel.
  function shapes(panel) {
    const art = panel.querySelector(".game-art");
    const box = art.getBoundingClientRect(), style = getComputedStyle(art);
    return {
      art,
      inner: [...art.children, panel.querySelector(".game-title")], // picture and name
      middle: { x: box.left + box.width / 2, y: box.top + box.height / 2, r: R },
      small: {
        clipPath: `inset(${box.height / 2 - R}px ${box.width / 2 - R}px round ${R}px)`,
        backgroundColor: style.color,
      },
      full: { clipPath: `inset(0px 0px round ${style.borderRadius})`, backgroundColor: style.backgroundColor },
    };
  }

  function visiblePanels() {
    const panels = all(".game");
    const visible = panels.filter((el) => {
      const b = el.getBoundingClientRect();
      return b.bottom > 0 && b.top < innerHeight;
    });
    return (visible.length ? visible : panels.slice(0, 12)).slice(0, 40);
  }

  function split() {
    FluidDepths.settle(true);
    const allPanels = all(".game");
    const panels = visiblePanels();
    const animated = new Set(panels);
    fade("[data-scene]:not(.shelf), [data-corner], .more", 0, 1, { duration: 700, delay: 250 });
    if (!panels.length) {
      fade(".shelf", 0, 1, { duration: 500 });
      return run(droplet(), [at(centre()), at({ ...centre(), r: 0 })], { duration: 400 });
    }
    for (const panel of allPanels) {
      if (!animated.has(panel)) panel.style.visibility = "hidden";
    }
    const step = Math.min(STAGGER, Math.floor(420 / Math.max(1, panels.length)));
    return Promise.all(panels.map(async (panel, i) => {
      const { art, inner, middle, small, full } = shapes(panel);
      const drop = droplet();
      panel.style.visibility = "hidden";
      await run(drop, [at(centre()), at(middle)], {
        duration: TRAVEL, delay: 120 + i * step, easing: "cubic-bezier(0.6, 0, 0.2, 1)",
      });
      const text = inner.map((el) =>
        run(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: OPEN * 0.6 }));
      const open = run(art, [small, full], { duration: OPEN, easing: "cubic-bezier(0.3, 0, 0.1, 1)" });
      panel.style.visibility = "";
      drop.remove();
      await Promise.all([open, ...text]);
    }));
  }

  function merge() {
    FluidDepths.settle(false);
    root.classList.remove("scrolled"); // clear the top bar, so the light isn't cut off
    const allPanels = all(".game");
    const panels = visiblePanels();
    const animated = new Set(panels);
    fade("[data-scene]:not(.shelf), [data-corner], .more", 1, 0, { duration: 500 });
    if (!panels.length) {
      fade(".shelf", 1, 0, { duration: 300 });
      return run(droplet(), [at({ ...centre(), r: 0 }), at(centre())], { duration: 400 });
    }
    for (const panel of allPanels) {
      if (!animated.has(panel)) panel.style.visibility = "hidden";
    }
    const step = Math.min(STAGGER * 0.6, Math.floor(260 / Math.max(1, panels.length)));
    return Promise.all(panels.map(async (panel, i) => {
      const { art, inner, middle, small, full } = shapes(panel);
      for (const el of inner) run(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 140 });
      await run(art, [full, small], {
        duration: OPEN * 0.7, delay: i * step, easing: "cubic-bezier(0.6, 0, 0.3, 1)",
      });
      const drop = droplet();
      const joined = run(drop, [at(middle), at(centre())], {
        duration: TRAVEL * 0.75, easing: "cubic-bezier(0.6, 0, 0.3, 1)",
      });
      panel.style.visibility = "hidden";
      await joined;
    }));
  }

  /* ---------- Start and finish ---------- */

  addEventListener("DOMContentLoaded", () => {
    if (arriving) {
      busy = true;
      const done = isHome ? travel(true) : split();
      root.classList.remove("arriving");
      done.then(reset, () => {});
    }

    document.querySelector("a[data-corner]").addEventListener("click", (e) => {
      // Leave new-tab clicks alone, and skip the show if one is already playing.
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const href = e.currentTarget.href;
      if (busy) {
        window.FluidPage.go(href);
        return;
      }
      busy = true;
      (isHome ? travel(false) : merge()).then(() => {
        try { sessionStorage.setItem(KEY, "yes"); } catch {}
        window.FluidPage.go(href);
      }, () => {});
    });
  }, { signal });

  // Coming back with the browser's Back button can restore the page mid-exit.
  addEventListener("pageshow", (e) => { if (e.persisted) reset(); }, { signal });
})();
