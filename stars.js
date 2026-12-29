// Night sky shared by both pages: faint scattered stars plus real constellations.
// Everything drifts slowly, and stars near the mouse lean in and connect to it.
(() => {
  // Star positions within each figure (0 to 1, y down) and the lines joining them.
  const FIGURES = {
    bigDipper: {
      stars: [[0, 0.24], [0.2, 0.08], [0.35, 0.13], [0.52, 0.2], [0.57, 0.42], [0.91, 0.46], [0.96, 0.14]],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
    },
    cassiopeia: {
      stars: [[0, 0], [0.26, 0.28], [0.5, 0.16], [0.72, 0.46], [1, 0.2]],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4]],
    },
    orion: {
      stars: [[0.2, 0.15], [0.72, 0.2], [0.56, 0.5], [0.47, 0.54], [0.38, 0.58], [0.3, 0.95], [0.82, 0.9], [0.47, 0]],
      lines: [[0, 7], [7, 1], [0, 4], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [5, 6]],
    },
    cygnus: {
      stars: [[0.1, 0.1], [0.32, 0.33], [0.6, 0.62], [0.95, 0.95], [0.12, 0.72], [0.62, 0.12]],
      lines: [[0, 1], [1, 2], [2, 3], [4, 1], [1, 5]],
    },
  };

  // The same sky every visit.
  function seeded(seed) {
    return () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  }

  const REACH = 190; // how close the mouse must be to connect, in px
  const PULL = 22; // how far a star leans towards the mouse, in px

  // layout(W, H) returns [name, left, top, size] for each figure: left and top
  // as fractions of the area, size in px.
  function create(canvas, layout, options = {}) {
    const ctx = canvas.getContext("2d");
    const allowMeteors = !!options.meteors;
    const waver = options.waver || 0; // px, for stars seen through water
    let W = 0, H = 0, dpr = 1, time = 0;
    let stars = [], lines = [];
    let mouse = { x: 0, y: 0 }, inside = false, strength = 0;
    let meteor = null, nextMeteor = 5 + Math.random() * 5;

    function spawnMeteor() {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const angle = (18 + Math.random() * 18) * (Math.PI / 180);
      const speed = 520 + Math.random() * 260;
      meteor = {
        x: W * (0.12 + Math.random() * 0.76),
        y: H * (0.04 + Math.random() * 0.24),
        vx: Math.cos(angle) * speed * dir,
        vy: Math.sin(angle) * speed,
        len: 75 + Math.random() * 55,
        age: 0,
        life: 0.55 + Math.random() * 0.3,
      };
    }

    const sky = {
      busy: false, // still easing towards or away from the mouse

      resize(width, height, ratio) {
        W = width;
        H = height;
        dpr = ratio;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        stars = [];
        lines = [];
        meteor = null;

        const add = (star) => stars.push({ ...star, x: star.homeX, y: star.homeY, leanX: 0, leanY: 0 });
        const random = seeded(4127);
        for (let n = (W * H) / 9000; n > 0; n--) {
          add({
            homeX: random() * W, homeY: random() * H,
            r: 0.4 + random() * 0.6, alpha: 0.12 + random() * 0.4,
            vx: (random() - 0.5) * 9, vy: (random() - 0.5) * 9,
          });
        }
        layout(W, H).forEach(([name, left, top, size], f) => {
          const first = stars.length;
          FIGURES[name].stars.forEach(([x, y], n) => add({
            homeX: left * W + x * size, homeY: top * H + y * size,
            r: n % 3 ? 1.4 : 2, alpha: 0.9, figure: f + 1, phase: n * 1.7,
          }));
          for (const [a, b] of FIGURES[name].lines) lines.push([first + a, first + b]);
        });
        place(0);
      },

      // Tell the sky where the mouse is, or null once it has gone.
      point(at) {
        if (at) mouse = { x: at.x, y: at.y };
        inside = !!at;
        sky.busy = true;
      },

      step(dt, drifting) {
        if (drifting) {
          time += dt;
          for (const s of stars) {
            if (s.figure) continue;
            s.homeX = (s.homeX + s.vx * dt + W) % W;
            s.homeY = (s.homeY + s.vy * dt + H) % H;
          }
          if (allowMeteors && W > 0 && H > 0) {
            if (meteor) {
              meteor.age += dt;
              meteor.x += meteor.vx * dt;
              meteor.y += meteor.vy * dt;
              if (meteor.age >= meteor.life) {
                meteor = null;
                nextMeteor = 9 + Math.random() * 11;
              }
            } else {
              nextMeteor -= dt;
              if (nextMeteor <= 0) spawnMeteor();
            }
          }
        }
        place(1 - Math.exp(-dt * 6));
      },

      draw() {
        const text = getComputedStyle(document.documentElement).getPropertyValue("--text").trim();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = ctx.strokeStyle = text;
        ctx.lineWidth = 1;

        for (const [a, b] of lines) join(stars[a], stars[b], 0.22, true);
        for (const s of stars) {
          const near = strength * Math.max(0, 1 - Math.hypot(mouse.x - s.x, mouse.y - s.y) / REACH);
          if (near > 0.01) join(s, mouse, Math.min(0.5, near * 0.75), false);
          ctx.globalAlpha = Math.min(1, s.alpha + near * 0.6);
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r + near * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        if (meteor) {
          const fade = Math.sin((meteor.age / meteor.life) * Math.PI);
          const mag = Math.hypot(meteor.vx, meteor.vy) || 1;
          const tailX = meteor.x - (meteor.vx / mag) * meteor.len;
          const tailY = meteor.y - (meteor.vy / mag) * meteor.len;
          const grad = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
          grad.addColorStop(0, text);
          grad.addColorStop(1, "rgba(242, 244, 245, 0)");
          ctx.save();
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.25;
          ctx.lineCap = "round";
          ctx.globalAlpha = fade * 0.75;
          ctx.beginPath();
          ctx.moveTo(meteor.x, meteor.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
          ctx.fillStyle = text;
          ctx.globalAlpha = fade * 0.9;
          ctx.beginPath();
          ctx.arc(meteor.x, meteor.y, 1.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      },
    };

    function place(ease) {
      let moved = Math.abs((inside ? 1 : 0) - strength);
      strength += ((inside ? 1 : 0) - strength) * ease;
      for (const s of stars) {
        let x = s.homeX, y = s.homeY;
        if (s.figure) {
          // The figure floats as one, with a little play in each star.
          x += Math.sin(time * 0.22 + s.figure * 2) * 18 + Math.sin(time * 0.6 + s.phase) * 4;
          y += (Math.sin(time * 0.17 + s.figure) - Math.sin(s.figure)) * 12 + Math.cos(time * 0.5 + s.phase) * 4;
        }
        if (waver) {
          x += (Math.sin(y * 0.021 + time * 1.1) + Math.sin(y * 0.047 - time * 0.7) * 0.5) * waver;
          y += Math.sin(x * 0.026 + time * 0.8) * waver * 0.6;
        }
        const dx = mouse.x - x, dy = mouse.y - y, d = Math.hypot(dx, dy) || 1;
        const lean = inside && d < REACH ? Math.min(d * 0.5, (1 - d / REACH) * PULL * 2) : 0;
        const toX = (dx / d) * lean - s.leanX, toY = (dy / d) * lean - s.leanY;
        moved = Math.max(moved, Math.abs(toX) * 0.1, Math.abs(toY) * 0.1);
        s.leanX += toX * ease;
        s.leanY += toY * ease;
        s.x = x + s.leanX;
        s.y = y + s.leanY;
      }
      sky.busy = moved > 0.01;
    }

    // A line that stops just short of its first star, and of its second if asked.
    function join(a, b, alpha, both) {
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1) return;
      const gap = Math.min(7, len * 0.25) / len;
      const dx = (b.x - a.x) * gap, dy = (b.y - a.y) * gap;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(a.x + dx, a.y + dy);
      ctx.lineTo(both ? b.x - dx : b.x, both ? b.y - dy : b.y);
      ctx.stroke();
    }

    return sky;
  }

  window.FluidSky = { create };

  // The games page has its own full-page sky. The home page runs one in fluid.js.
  const canvas = document.getElementById("sky");
  if (!canvas) return;

  // The figures sit in the margins beside the panels, clear of the names. On
  // screens with no margin to spare there are only loose stars.
  const { signal } = window.FluidPage; // fires when this page is swapped out
  const sky = create(canvas, (W, H) => {
    const margin = (W - 1024) / 2;
    if (margin < 130) return [];
    const size = Math.min(margin * 0.56, 300), middle = (margin - size) / 2 / W;
    const right = 1 - margin / W + middle;
    return [
      ["cassiopeia", middle, 0.24, size],
      ["cygnus", middle, 0.6, size],
      ["orion", right, 0.36, size],
    ];
  }, { waver: 2.5 });

  // With reduced motion on, nothing drifts: the loop runs only while stars
  // are answering the mouse.
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, before = 0;

  function tick(now) {
    if (signal.aborted) return;
    sky.step(Math.min(0.05, Math.max(0, now - before) / 1000), !still.matches);
    before = now;
    sky.draw();
    frame = !still.matches || sky.busy ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (frame) return;
    before = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function point(e) {
    const box = canvas.getBoundingClientRect();
    sky.point(e && { x: e.clientX - box.left, y: e.clientY - box.top });
    wake();
  }

  new ResizeObserver(() => {
    sky.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio || 1, 2));
    sky.draw();
  }).observe(canvas);
  addEventListener("pointermove", point, { signal });
  addEventListener("pointerdown", point, { signal });
  document.documentElement.addEventListener("pointerleave", () => point(null), { signal });
  still.addEventListener("change", wake, { signal });
  wake();
})();
