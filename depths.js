// Moonlight falling through the water. Beams fan out from where the moon hangs
// over the home page, sway, and fade with depth. They appear as the dot dives,
// carry on into the games page, and stay faint behind the games. There they take
// on the page's tint, and stir when the mouse moves.
// Loaded in <head>, and started right after its canvas, so that one page picks up
// the light exactly where the other left it.
(() => {
  const root = document.documentElement;
  const { signal } = window.FluidPage; // fires when this page is swapped out
  const isHome = root.classList.contains("home");
  const KEY = "fluid-light"; // hands the time over, so the beams don't jump

  let canvas = null, gl = null;

  const VERTEX = `#version 300 es
    void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

  const FRAGMENT = `#version 300 es
    precision highp float;
    uniform vec2 size;     // of the page, in px
    uniform float ratio;   // canvas pixels per page px
    uniform float time;
    uniform vec2 mouse;
    uniform float stir;    // how much the mouse has disturbed the water, 0 to 1
    uniform float depth;   // how far down the page is scrolled, in screens
    uniform float column;  // half the width of the games
    uniform float show;    // overall strength
    uniform float hold;    // 1 to hold back behind the games, 0 for open water
    uniform vec3 tint;
    out vec4 color;

    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }

    void main() {
      vec2 at = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
      float down = at.y / size.y + depth;
      color = vec4(0);
      if (show <= 0.0 || down < -0.012) return; // no light, or above the waterline

      // The mouse sends a soft ring through the light around it.
      vec2 off = at - mouse;
      float far = length(off), near = exp(-far * far / 60000.0) * stir;
      float x = at.x + sin(far * 0.035 - time * 4.0) * near * 16.0;

      // Which beam this is: the angle from a point high above the surface.
      vec2 source = vec2(size.x * 0.72, -size.y * 0.75);
      float reach = (down * size.y - source.y) / size.y;
      float beam = (x - source.x) / size.y / reach;
      beam += 0.014 * sin(time * 0.21 + down * 1.3) + 0.006 * sin(time * 0.47 + down * 3.1);

      // Beams of several widths. The thin ones blur away first as they sink.
      float wide = noise(vec2(beam * 7.0, time * 0.06));
      float middle = noise(vec2(beam * 19.0 + 40.0, time * 0.1));
      float thin = noise(vec2(beam * 52.0 + 90.0, time * 0.16));
      float sharp = exp(-down * 1.6);
      float shaft = wide * 0.55 + middle * 0.33 + mix(0.5, thin, sharp) * 0.12;
      shaft = smoothstep(0.38, 0.86, shaft);
      float fan = exp(-beam * beam * 1.05);

      // Waves passing overhead make the light flicker softly near the surface.
      vec2 skin = vec2(x * 5.0 / size.y, down * 4.0);
      float flicker = noise(skin + vec2(time * 0.25, -time * 0.18)) + noise(skin * 2.3 - time * 0.31) * 0.5 - 0.75;

      float light = (shaft * 0.85 + 0.16) * fan * exp(-down * 1.5);
      light *= 1.0 + flicker * 0.7 * exp(-down * 3.5);
      light += near * 0.05 * exp(-down);

      // Hold back behind the games, so names and pictures stay clear.
      float beside = smoothstep(column - 60.0, column + 130.0, abs(at.x - size.x * 0.5));
      float above = 1.0 - smoothstep(0.0, 0.16, down);
      // In open water, on the way down or up, it can shine.
      light *= mix(2.2, mix(0.42, 1.0, max(beside, above * 0.8)), hold);
      light *= show * smoothstep(-0.012, 0.0, down); // nothing above the waterline

      // Silver, leaning towards the colour of the game being pointed at.
      float strongest = max(tint.r, max(tint.g, tint.b)) + 0.001;
      vec3 shade = mix(vec3(0.86, 0.94, 1.0), tint / strongest, 0.45);
      vec3 glow = shade * light * 0.235;
      // Fine grain, different in each colour, hides the steps between dark shades.
      vec2 grain = gl_FragCoord.xy + fract(time) * 61.0;
      vec3 speck = vec3(hash(grain), hash(grain + 17.3), hash(grain + 41.9))
                 - vec3(hash(grain + 73.1), hash(grain + 97.7), hash(grain + 129.3));
      glow = max(vec3(0), glow + speck / 255.0);
      color = vec4(glow, max(glow.r, max(glow.g, glow.b)));
    }`;

  let at = null;
  function build() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.warn("Underwater light is off:", gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);
    at = {};
    for (const name of ["size", "ratio", "time", "mouse", "stir", "depth", "column", "show", "hold", "tint"]) {
      at[name] = gl.getUniformLocation(program, name);
    }
  }

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let page = null;
  let W = 0, H = 0, column = 0;
  let ratio = 1;
  let time = 40, stir = 0, push = 0, sink = 0, late = 0;
  let show = 1, drawn = false; // overall strength, and whether anything is drawn yet
  let hold = 1, holdTo = 1; // how far the light is held back behind the games
  let leaving = false, moving = 0; // until when to keep moving, whatever the settings
  let mouse = { x: -999, y: -999 }, last = null;
  let frame = 0, before = 0;

  const scrolled = () => (leaving ? 0 : Math.min(1.1, (scrollY / (H || 1)) * 0.22));

  function measure() {
    W = innerWidth; // scrollbar included, so both pages line up
    H = innerHeight;
    column = (document.querySelector(".shelf")?.clientWidth || 0) / 2;
  }

  function draw() {
    if (!at || !W || !H) return;
    const w = Math.max(1, Math.round(W * ratio)), h = Math.max(1, Math.round(H * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(at.size, W, H);
    gl.uniform1f(at.ratio, ratio);
    gl.uniform1f(at.time, time);
    gl.uniform2f(at.mouse, mouse.x, mouse.y);
    gl.uniform1f(at.stir, stir);
    gl.uniform1f(at.depth, sink);
    gl.uniform1f(at.column, column);
    gl.uniform1f(at.show, show);
    gl.uniform1f(at.hold, hold);
    // Read from the page as it fades between tints, so the light fades with it.
    const [r, g, b] = page.backgroundColor.match(/[\d.]+/g).map(Number);
    gl.uniform3f(at.tint, r / 255, g / 255, b / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Moves time on, and does less work if frames keep arriving late.
  function pass(now) {
    const wait = now - before, dt = Math.min(0.05, Math.max(0, wait) / 1000);
    before = now;
    if (wait < 100) late = wait > 24 ? late + 1 : Math.max(0, late - 1);
    if (late > 40 && ratio > 0.4) {
      ratio *= 0.75;
      late = 0;
    }
    return dt;
  }

  /* ---------- Games page: runs by itself ---------- */

  // With reduced motion on, the light moves only while it is being stirred, or
  // while the page is arriving or leaving.
  function tick(now) {
    if (signal.aborted) return;
    const dt = pass(now), carried = now < moving;
    push *= Math.exp(-dt * 1.8);
    stir += (push - stir) * (1 - Math.exp(-dt * 5));
    sink += (scrolled() - sink) * (1 - Math.exp(-dt * 6));
    hold += (holdTo - hold) * (1 - Math.exp(-dt * (holdTo ? 2.5 : 5)));
    time += dt * (still.matches && !carried ? Math.min(1, stir * 3) : 1);
    draw();
    const busy = carried || push > 0.01 || stir > 0.01 ||
      Math.abs(scrolled() - sink) > 0.001 || Math.abs(holdTo - hold) > 0.002;
    frame = !still.matches || busy ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (frame) return;
    before = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function runAlone() {
    addEventListener("pointermove", (e) => {
      if (last) push = Math.min(1, push + Math.hypot(e.clientX - last.x, e.clientY - last.y) / 700);
      last = mouse = { x: e.clientX, y: e.clientY };
      wake();
    }, { signal });
    addEventListener("scroll", wake, { passive: true, signal });
    // Pointing at a game with the keyboard changes the tint too.
    addEventListener("focusin", () => { push = Math.max(push, 0.25); wake(); }, { signal });
    new ResizeObserver(() => {
      measure();
      if (!frame) sink = scrolled();
      draw();
    }).observe(canvas);
    // The games may not have been there to measure yet.
    addEventListener("DOMContentLoaded", () => { measure(); draw(); }, { signal });
    still.addEventListener("change", wake, { signal });
    wake();
  }

  /* ---------- Used by the pages and transition.js ---------- */

  window.FluidDepths = {
    start() {
      canvas = document.getElementById("depths");
      page = getComputedStyle(document.body);
      gl = canvas.getContext("webgl2", { antialias: false, depth: false });
      if (!gl) return; // the plain dark water is still there underneath
      canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); at = null; });
      canvas.addEventListener("webglcontextrestored", () => { build(); draw(); });
      build();
      measure();
      const arriving = root.classList.contains("arriving");
      if (arriving) {
        try { time = Number(sessionStorage.getItem(KEY)) || time; } catch {}
      }
      const handOver = () => { try { sessionStorage.setItem(KEY, time); } catch {} };
      addEventListener("pagehide", handOver, { signal });
      signal.addEventListener("abort", () => {
        handOver();
        at = null;
        gl.getExtension("WEBGL_lose_context")?.loseContext(); // free the graphics memory
      });
      if (isHome) {
        // Otherwise draw it unlit, so the graphics card has it ready before the
        // first dive. The layer stays in place, clear, and never has to switch on.
        if (arriving) FluidDepths.dive(-1, 1);
        else FluidDepths.dive(1, 0);
      } else {
        if (arriving) hold = holdTo = 0;
        draw();
        runAlone();
      }
    },

    // One frame of the dive. surface is where the waterline is, in screens from
    // the top. The beams hang from it, and once it has gone they stay with you.
    dive(surface, strength) {
      if (!at || (strength <= 0 && show <= 0 && drawn)) return; // already clear
      drawn = true;
      measure();
      time += pass(performance.now());
      const s = 0.1;
      sink = -s * Math.log(1 + Math.exp(surface / s));
      show = strength;
      hold = 0;
      draw();
    },

    // The games have arrived, or are about to go.
    settle(present) {
      if (!at) return;
      leaving = !present;
      holdTo = present ? 1 : 0;
      moving = performance.now() + 2500;
      wake();
    },
  };
})();
