(() => {
  const root = document.documentElement;

  /* ---------- Liquid surface ---------- */

  const hero = document.getElementById("hero");
  const canvas = document.getElementById("surface");
  const ctx = canvas.getContext("2d");
  const under = document.createElement("canvas"); // submerged wordmark, bent when drawn
  const underCtx = under.getContext("2d");
  const skyCanvas = document.createElement("canvas");
  const sky = FluidSky.create(skyCanvas, (W, H) => W > 800
    ? [["bigDipper", 0.07, 0.12, Math.min(W * 0.24, H * 0.5)],
       ["cassiopeia", 0.46, 0.06, Math.min(W * 0.13, H * 0.24)],
       ["orion", 0.78, 0.07, Math.min(W * 0.16, H * 0.33)]]
    : [["bigDipper", 0.1, 0.08, Math.min(W * 0.62, H * 0.36)]], { meteors: true });
  const moon = FluidMoon.create();
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const styles = getComputedStyle(root);

  // Wordmark units: baseline at 0, y points down.
  const MARK = { left: -2, right: 366, stroke: 12, water: -116, dotX: 246, dotR: 11 };
  const LETTERS = new Path2D(
    "M55-190Q28-190 28-154V-13M4-87H53" + // f
    "M92-190V-13" + // l
    "M132-87V-50A37 37 0 0 0 206-50V-87" + // u
    "M246-87V-13" + // i, its dot floats
    "M360-50A37 37 0 1 1 286-50A37 37 0 1 1 360-50M360-190V-13" // d
  );

  const GAP = 8; // px between surface points
  const STEP = 1 / 120;
  const GRAVITY = 1800;

  let W = 0, H = 0, dpr = 1, scale = 1, originX = 0, waterY = 0;
  let height = new Float32Array(0), speed = new Float32Array(0), line = new Float32Array(0);
  let drops = [], bubbles = [];
  let time = 0, agitation = 0, nextRain = 3.5;
  const dot = { x: 0, y: 0, vx: 0, vy: 0, r: 0, home: 0, min: 0, max: 0, wet: false, away: false };

  function resize() {
    const oldW = W;
    W = hero.clientWidth;
    H = hero.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = under.width = Math.round(W * dpr);
    canvas.height = under.height = Math.round(H * dpr);

    scale = Math.min((W * 0.8) / (MARK.right - MARK.left), (H * 0.3) / 203);
    originX = W / 2 - ((MARK.left + MARK.right) / 2) * scale;
    waterY = H * 0.48;

    sky.resize(W, H, dpr);
    moon.resize(W, H, dpr);

    dot.r = MARK.dotR * scale;
    dot.home = originX + MARK.dotX * scale;
    dot.min = originX + 98 * scale + dot.r; // between the l and the d
    dot.max = originX + 354 * scale - dot.r;

    if (W !== oldW) {
      const n = Math.ceil(W / GAP) + 2;
      height = new Float32Array(n);
      speed = new Float32Array(n);
      line = new Float32Array(n);
      dot.x = dot.home;
      dot.vx = dot.vy = 0;
      // On first load the dot falls in from above the page.
      dot.y = oldW === 0 && !still.matches ? -dot.r * 2 : surface(dot.x) - dot.r * 0.2;
      dot.wet = dot.y > 0;
    }
    draw();
  }

  function surface(x) {
    const p = Math.max(0, Math.min(height.length - 1.001, x / GAP));
    const i = Math.floor(p), f = p - i;
    const swell = still.matches ? 0
      : Math.sin(x * 0.006 + time * 0.9) * 3 + Math.sin(x * 0.013 - time * 0.6) * 2;
    return waterY + swell + height[i] * (1 - f) + (height[i + 1] || 0) * f;
  }

  // Push the surface down (positive) or up (negative) around x.
  function splash(x, force, radius) {
    agitation = Math.max(agitation, 0.01); // so the loop sees it is not settled yet
    const from = Math.max(0, Math.floor((x - radius) / GAP));
    const to = Math.min(height.length - 1, Math.ceil((x + radius) / GAP));
    for (let i = from; i <= to; i++) {
      const d = Math.abs(i * GAP - x) / radius;
      if (d < 1) speed[i] += force * (0.5 + 0.5 * Math.cos(d * Math.PI));
    }
  }

  function floatDot() {
    const top = surface(dot.x);
    const sunk = Math.max(0, Math.min(1, (dot.y + dot.r - top) / (2 * dot.r)));
    const slope = (surface(dot.x + GAP) - surface(dot.x - GAP)) / (2 * GAP);
    dot.vy += (GRAVITY - (GRAVITY * sunk) / 0.4) * STEP;
    dot.vy -= dot.vy * 5 * sunk * STEP;
    dot.vx += (slope * GRAVITY * 0.6 + (dot.home - dot.x) * 7) * sunk * STEP;
    dot.vx -= dot.vx * (0.2 + 2 * sunk) * STEP;
    dot.x += dot.vx * STEP;
    dot.y += dot.vy * STEP;
    if (dot.x < dot.min) { dot.x = dot.min; dot.vx = Math.abs(dot.vx) * 0.7; }
    if (dot.x > dot.max) { dot.x = dot.max; dot.vx = -Math.abs(dot.vx) * 0.7; }
    if (sunk > 0 && !dot.wet && dot.vy > 60) splash(dot.x, dot.vy * 0.006, dot.r * 2);
    dot.wet = sunk > 0;
  }

  function step() {
    time += STEP;
    const n = height.length;

    let energy = 0;
    for (let i = 0; i < n; i++) {
      const l = height[i ? i - 1 : 0], r = height[i < n - 1 ? i + 1 : i];
      speed[i] = (speed[i] + 0.12 * (l + r - 2 * height[i]) - 0.0006 * height[i]) * 0.993;
      energy += Math.abs(speed[i]);
    }
    for (let i = 0; i < n; i++) {
      height[i] = Math.max(-H * 0.25, Math.min(H * 0.25, height[i] + speed[i]));
    }
    agitation += (energy / n - agitation) * 0.02;

    if (!dot.away) floatDot();

    if (!still.matches && !dot.away) {
      nextRain -= STEP;
      if (nextRain <= 0) {
        nextRain = 4.5 + Math.random() * 7.5;
        if (drops.length < 40 && W > 0) {
          drops.push({
            x: W * (0.08 + Math.random() * 0.84),
            y: -6,
            vy: 110 + Math.random() * 90,
            r: 1.7 + Math.random() * 1.2,
            rain: true,
          });
        }
      }
    }

    drops = drops.filter((d) => {
      d.vy += GRAVITY * STEP;
      d.y += d.vy * STEP;
      d.x += (d.vx || 0) * STEP;
      if (d.y < surface(d.x)) return true;
      splash(d.x, Math.min(5, 1 + d.vy * 0.004) * Math.min(1, d.r / 4), 36);
      return false;
    });
    bubbles = bubbles.filter((b) => {
      b.y -= (90 + b.r * 9) * STEP;
      b.x += Math.sin(time * 5 + b.phase) * 0.25;
      if (b.y - b.r > surface(b.x)) return true;
      splash(b.x, -b.r * 0.1, 24);
      return false;
    });
  }

  function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMark(c, color) {
    c.save();
    c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * originX, dpr * (waterY - MARK.water * scale));
    c.strokeStyle = color;
    c.lineWidth = MARK.stroke;
    c.lineCap = c.lineJoin = "round";
    c.stroke(LETTERS);
    c.restore();
  }

  function drawUnderwaterShimmer() {
    if (height.length < 3) return;
    const colW = GAP * 2;
    const grad = ctx.createLinearGradient(0, 0, 0, 1);
    grad.addColorStop(0, "rgba(242, 244, 245, 1)");
    grad.addColorStop(1, "rgba(242, 244, 245, 0)");
    ctx.save();
    ctx.fillStyle = grad;
    for (let i = 1; i < height.length - 1; i += 2) {
      const x = i * GAP;
      const sy = surface(x);
      const curv = (height[i - 1] + height[i + 1]) * 0.5 - height[i];
      const swell = still.matches ? 0 : 0.5 + 0.5 * Math.sin(x * 0.017 + time * 1.15);
      const focus = Math.max(0, curv * 0.35 + swell * 0.25);
      if (focus < 0.08) continue;
      const alpha = Math.min(0.055, (focus - 0.08) * 0.05); // from nothing, so no edges show
      const depth = 35 + Math.min(45, focus * 65);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x - colW * 0.5, sy);
      ctx.scale(1, depth);
      ctx.fillRect(0, 0, colW + 1, 1);
      ctx.restore();
    }
    ctx.restore();
  }

  function draw() {
    if (!canvas.width || !canvas.height) return; // hidden or collapsed
    const air = styles.getPropertyValue("--air").trim();
    const liquid = styles.getPropertyValue("--liquid").trim();
    const text = styles.getPropertyValue("--text").trim();
    const muted = styles.getPropertyValue("--muted").trim();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, W, H);
    sky.draw();
    ctx.drawImage(skyCanvas, 0, 0, W, H);
    moon.drawMoon(ctx);
    drawMark(ctx, text);
    for (const d of drops) {
      if (d.rain) {
        const tail = 10 + Math.min(6, d.vy * 0.015);
        const streak = ctx.createLinearGradient(d.x, d.y, d.x, d.y - tail);
        streak.addColorStop(0, text);
        streak.addColorStop(1, "rgba(242, 244, 245, 0)");
        ctx.save();
        ctx.strokeStyle = streak;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x, d.y - tail);
        ctx.stroke();
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = text;
        circle(d.x, d.y, d.r);
        ctx.restore();
      } else {
        ctx.fillStyle = text;
        circle(d.x, d.y, d.r);
      }
    }

    // Everything below the surface
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H + 1);
    for (let x = 0; x <= W + GAP; x += GAP) ctx.lineTo(x, surface(x));
    ctx.lineTo(W + GAP, H + 1);
    ctx.closePath();
    ctx.fillStyle = liquid;
    ctx.fill();
    ctx.clip();

    for (let i = 0; i < line.length; i++) line[i] = surface(i * GAP) - waterY;
    const real = moon.drawLight(ctx, { sky: skyCanvas, liquid,
      water: waterY, time, chop: Math.min(0.35, agitation * 1.4), gap: GAP, line,
      quiet: moon.x < originX + MARK.right * scale + 40 ? -MARK.water * scale : 0 });

    underCtx.clearRect(0, 0, under.width, under.height);
    if (!real) {
      // The sky's reflection, flipped at the waterline
      underCtx.save();
      underCtx.globalAlpha = 0.35;
      underCtx.setTransform(1, 0, 0, -1, 0, 2 * waterY * dpr);
      underCtx.drawImage(skyCanvas, 0, 0);
      underCtx.restore();
    }
    // Letters dim with depth, with a little of the water showing through
    const depth = underCtx.createLinearGradient(0, MARK.water, 0, 0);
    depth.addColorStop(0, muted);
    depth.addColorStop(1, "#6d757c");
    underCtx.globalAlpha = real ? 0.9 : 1;
    drawMark(underCtx, real ? depth : muted);
    underCtx.globalAlpha = 1;
    const bend = 1 + Math.min(12, agitation * 30);
    const strip = 2;
    for (let y = Math.max(0, Math.floor(waterY - H * 0.25)); y < H; y += strip) {
      const dx = (Math.sin(y * 0.045 - time * 2.2) + Math.sin(y * 0.117 + time * 1.7) * 0.4) * bend;
      ctx.drawImage(under, 0, y * dpr, under.width, strip * dpr, dx, y, W, strip);
    }
    if (!real) drawUnderwaterShimmer();
    ctx.fillStyle = muted;
    for (const b of bubbles) circle(b.x, b.y, b.r);
    ctx.restore();

    // Surface line
    ctx.beginPath();
    for (let x = 0; x <= W + GAP; x += GAP) ctx.lineTo(x, surface(x));
    ctx.strokeStyle = muted;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = text;
    if (!dot.away) circle(dot.x, dot.y, dot.r);
  }

  /* ---------- Pointer ---------- */

  let last = null;

  function local(e) {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, t: e.timeStamp };
  }

  // Under the surface the mouse connects to the reflected stars instead.
  function pointSky(p) {
    sky.point(p && { x: p.x, y: p.y < surface(p.x) ? p.y : 2 * waterY - p.y });
    if (!frame) start();
  }

  hero.addEventListener("pointermove", (e) => {
    const p = local(e);
    pointSky(p);
    if (still.matches) return;
    if (last) {
      const dt = Math.max(0.008, (p.t - last.t) / 1000);
      const vx = (p.x - last.x) / dt, vy = (p.y - last.y) / dt;
      const near = 1 - Math.abs(p.y - surface(p.x)) / 70;
      const crossed = (last.y - surface(last.x)) * (p.y - surface(p.x)) < 0;
      if (near > 0 || crossed) {
        const force = vy * 0.0012 + Math.abs(vx) * 0.0005;
        splash(p.x, Math.max(-2.5, Math.min(2.5, force)) * (crossed ? 1 : near), 44);
      }
      const dx = dot.x - p.x, dy = dot.y - p.y, dist = Math.hypot(dx, dy) || 1;
      if (!dot.away && dist < dot.r + 14) {
        const push = Math.min(900, 160 + Math.hypot(vx, vy) * 0.6);
        dot.vx = (dx / dist) * push;
        dot.vy = (dy / dist) * push;
      }
    }
    last = p;
  });
  hero.addEventListener("pointerleave", () => {
    last = null;
    pointSky(null);
  });

  hero.addEventListener("pointerdown", (e) => {
    const p = local(e);
    last = p;
    pointSky(p);
    if (!dot.away && Math.hypot(dot.x - p.x, dot.y - p.y) < dot.r + 18) {
      dot.vy = -Math.sqrt(2 * GRAVITY * waterY * 0.7);
      dot.vx += (dot.x - p.x) * 8;
    } else if (p.y < surface(p.x)) {
      if (drops.length < 40) drops.push({ x: p.x, y: p.y, vy: 0, r: 4 });
    } else if (bubbles.length < 60) {
      for (let i = 0; i < 4; i++) {
        bubbles.push({
          x: p.x + (Math.random() - 0.5) * 26,
          y: p.y + Math.random() * 26,
          r: 1.5 + Math.random() * 3,
          phase: Math.random() * 6,
        });
      }
    }
  });

  /* ---------- Loop ----------
     Runs only while the surface is on screen. With reduced motion on, nothing
     moves by itself: the mouse starts the loop and it stops once settled. */

  let frame = 0, before = 0, spare = 0, visible = true;

  function start() {
    cancelAnimationFrame(frame);
    before = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function settled() {
    return !sky.busy && !drops.length && !bubbles.length && agitation < 0.004 &&
      (dot.away || (Math.hypot(dot.vx, dot.vy) < 4 && Math.abs(dot.x - dot.home) < 1));
  }

  function rest() {
    height.fill(0);
    speed.fill(0);
    drops = [];
    bubbles = [];
    agitation = dot.vx = dot.vy = 0;
    nextRain = 3.5;
    dot.x = dot.home;
    dot.y = waterY - dot.r * 0.2;
    draw();
  }

  function tick(now) {
    sky.step(Math.min(0.05, Math.max(0, now - before) / 1000), !still.matches);
    spare = Math.min(0.05, spare + Math.max(0, now - before) / 1000);
    before = now;
    while (spare >= STEP) { step(); spare -= STEP; }
    if (still.matches && settled()) {
      stop();
      rest();
      return;
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function update() {
    stop();
    if (still.matches) rest();
    else if (visible) start();
  }

  // Lets transition.js borrow the dot for the move to and from Games.
  function settleDot() {
    dot.x = dot.home;
    dot.y = waterY - dot.r * 0.2;
    dot.vx = dot.vy = 0;
    dot.wet = true;
  }
  window.FluidDot = {
    take(atRest) {
      if (atRest) settleDot();
      dot.away = true;
      draw();
      return { x: dot.x, y: dot.y, r: dot.r, water: waterY };
    },
    splash(force, spray) {
      splash(dot.x, force, dot.r * 2.4);
      for (let i = 0; spray && i < 9; i++) {
        const side = i / 4 - 1;
        drops.push({
          x: dot.x + side * dot.r, y: surface(dot.x) - 8, r: 2 + (i % 3),
          vx: side * 170, vy: -330 - ((i * 5) % 9) * 32,
        });
      }
      if (!frame) start();
    },
    put() {
      if (!dot.away) return;
      settleDot();
      dot.away = false;
      draw();
    },
  };

  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(hero);
  still.addEventListener("change", update, { signal: window.FluidPage.signal });
  resize();
  update();
})();
