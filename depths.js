// Moonlight falling through the water on the games page. Beams fan out from where
// the moon hangs over the home page, sway, and fade with depth. They stay faint
// behind the games, take on the page's tint, and stir when the mouse moves.
(() => {
  const canvas = document.getElementById("depths");
  const gl = canvas?.getContext("webgl2", { antialias: false, depth: false });
  if (!gl) return; // the plain dark page is still there underneath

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
      light *= mix(0.42, 1.0, max(beside, above * 0.8));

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
    for (const name of ["size", "ratio", "time", "mouse", "stir", "depth", "column", "tint"]) {
      at[name] = gl.getUniformLocation(program, name);
    }
  }

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const page = getComputedStyle(document.body);
  const shelf = document.querySelector(".shelf");
  let W = 0, H = 0, column = 0;
  let ratio = 1;
  let time = 40, stir = 0, push = 0, sink = 0, late = 0;
  let mouse = { x: -999, y: -999 }, last = null;
  let frame = 0, before = 0;

  const scrolled = () => Math.min(1.1, (scrollY / (H || 1)) * 0.22);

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
    // Read from the page as it fades between tints, so the light fades with it.
    const [r, g, b] = page.backgroundColor.match(/[\d.]+/g).map(Number);
    gl.uniform3f(at.tint, r / 255, g / 255, b / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // With reduced motion on, the light moves only while it is being stirred.
  function tick(now) {
    const wait = now - before, dt = Math.min(0.05, Math.max(0, wait) / 1000);
    before = now;
    if (wait < 100) late = wait > 24 ? late + 1 : Math.max(0, late - 1);
    if (late > 40 && ratio > 0.25) { // a slow computer: do less work
      ratio *= 0.75;
      late = 0;
    }
    push *= Math.exp(-dt * 1.8);
    stir += (push - stir) * (1 - Math.exp(-dt * 5));
    sink += (scrolled() - sink) * (1 - Math.exp(-dt * 6));
    time += dt * (still.matches ? Math.min(1, stir * 3) : 1);
    draw();
    const busy = push > 0.01 || stir > 0.01 || Math.abs(scrolled() - sink) > 0.001;
    frame = !still.matches || busy ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (frame) return;
    before = performance.now();
    frame = requestAnimationFrame(tick);
  }

  addEventListener("pointermove", (e) => {
    if (last) push = Math.min(1, push + Math.hypot(e.clientX - last.x, e.clientY - last.y) / 700);
    last = mouse = { x: e.clientX, y: e.clientY };
    wake();
  });
  addEventListener("scroll", wake, { passive: true });
  // Pointing at a game with the keyboard changes the tint too.
  addEventListener("focusin", () => { push = Math.max(push, 0.25); wake(); });

  new ResizeObserver(() => {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    column = shelf.clientWidth / 2;
    if (!frame) sink = scrolled();
    draw();
  }).observe(canvas);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); at = null; });
  canvas.addEventListener("webglcontextrestored", () => { build(); draw(); });
  still.addEventListener("change", wake);
  build();
  wake();
})();
