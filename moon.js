// The moon on the home page, and the surface of the water under it.
// The moon is painted once from a map of its real seas and craters. The water is
// worked out per pixel, as a rippled plane running to the horizon: each spot
// mirrors a piece of sky or shows the dark below depending on how it is tilted,
// and shines when its slope would bounce the moon towards the viewer.
(() => {
  /* ---------- The moon ---------- */

  // Dark seas: x, y, radius x, radius y, depth. The disc runs from -1 to 1, y down.
  const SEAS = [
    [-0.3, -0.52, 0.29, 0.25, 1], // Imbrium
    [0.27, -0.44, 0.18, 0.17, 1], // Serenitatis
    [0.45, -0.14, 0.24, 0.19, 1], // Tranquillitatis
    [0.79, -0.29, 0.085, 0.12, 1], // Crisium
    [0.72, 0.1, 0.12, 0.2, 0.8], // Fecunditatis
    [0.53, 0.26, 0.1, 0.1, 0.8], // Nectaris
    [-0.68, -0.22, 0.2, 0.44, 0.85], // Procellarum
    [-0.4, -0.08, 0.24, 0.17, 0.6], // Insularum
    [-0.26, 0.33, 0.24, 0.17, 0.75], // Nubium
    [-0.6, 0.41, 0.12, 0.12, 0.9], // Humorum
    [0.0, -0.83, 0.42, 0.05, 0.55], // Frigoris
    [0.06, -0.2, 0.12, 0.08, 0.5], // Vaporum
  ];
  // Bright young craters: x, y, core, length of rays, strength.
  const CRATERS = [
    [-0.13, 0.69, 0.035, 0.75, 1], // Tycho
    [-0.33, -0.16, 0.035, 0.2, 0.8], // Copernicus
    [-0.6, -0.14, 0.022, 0.13, 0.7], // Kepler
    [-0.67, -0.4, 0.024, 0.08, 0.9], // Aristarchus
  ];

  const smooth = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const hash = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy);
    const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
    const low = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
    return top * (1 - fy) + low * fy;
  }
  function rough(x, y) {
    let sum = 0, size = 0.5;
    for (let i = 0; i < 5; i++) {
      sum += noise(x, y) * size;
      x = x * 2.03 + 11.3;
      y = y * 2.03 + 5.7;
      size *= 0.5;
    }
    return sum;
  }

  const HALO = 7; // how far the glow reaches, in moon radii

  function paintMoon(canvas, r) {
    const size = Math.ceil(r * HALO * 2);
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(size, size), px = image.data;
    const tilt = -0.3, cos = Math.cos(tilt), sin = Math.sin(tilt);

    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const sx = (i + 0.5 - size / 2) / r, sy = (j + 0.5 - size / 2) / r;
        const d = Math.hypot(sx, sy);

        // Glow, with a grain too fine to see that stops it showing as rings.
        const reach = Math.max(0, 1 - Math.max(0, d - 1) / (HALO - 1));
        let light = 225, alpha = 0.15 * Math.exp(-Math.max(0, d - 1) * 1.7) + 0.05 * reach ** 3;
        alpha = Math.max(0, alpha + (hash(i, j) - 0.5) / 160 * Math.min(1, reach * 4));

        const inside = Math.min(1, Math.max(0, (1 - d) * r + 0.5));
        if (inside > 0) {
          const x = sx * cos + sy * sin, y = sy * cos - sx * sin;
          const wx = x + (rough(x * 3 + 3, y * 3) - 0.48) * 0.42, wy = y + (rough(x * 3, y * 3 + 9) - 0.48) * 0.42;
          let land = 1;
          for (const [cx, cy, rx, ry, depth] of SEAS) {
            land *= 1 - depth * 0.95 * (1 - smooth(0.45, 1.5, Math.hypot((wx - cx) / rx, (wy - cy) / ry)));
          }
          const sea = (1 - land) * (0.8 + 0.4 * rough(x * 5 + 20, y * 5));
          let shade = 0.93 - sea * 0.38 + (rough(x * 9, y * 9) - 0.48) * 0.2 + (rough(x * 26, y * 26) - 0.48) * 0.12;
          for (const [cx, cy, core, rays, strength] of CRATERS) {
            const dx = x - cx, dy = y - cy, far = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
            const spokes = smooth(0.5, 0.8, noise(a * 3.2 + 40, cx * 9)) * Math.max(0, 1 - far / rays) ** 1.6;
            shade += strength * (0.2 * Math.exp(-((far / core) ** 2)) + 0.09 * spokes);
          }
          // A day or two short of full. The shadowed edge is see-through, so it
          // melts into the glow and the sky.
          const z = Math.sqrt(Math.max(0, 1 - d * d));
          const lit = smooth(-0.1, 0.42, sx * 0.36 - sy * 0.13 + z * 0.92);
          shade *= 0.8 + 0.2 * z;
          const edge = inside * lit;
          light = light * (1 - edge) + 255 * Math.min(1, shade) * edge;
          alpha = alpha * (1 - edge) + edge;
        }
        const k = (j * size + i) * 4;
        px[k] = light * 0.985;
        px[k + 1] = light * 0.99;
        px[k + 2] = light;
        px[k + 3] = alpha * 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  /* ---------- The water ---------- */

  const VERTEX = `#version 300 es
    void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

  const FRAGMENT = `#version 300 es
    precision highp float;
    uniform vec2 size;      // of the page, in px
    uniform float ratio;    // canvas pixels per page px
    uniform vec3 moon;      // x, height above the waterline, radius
    uniform float water;    // waterline
    uniform float time;
    uniform float chop;     // extra roughness after a splash
    uniform float quiet;    // px of water below the line to keep dim
    uniform float gap;      // px between surface points
    uniform vec3 liquid;    // the water's own colour
    uniform highp sampler2D line; // the moving waterline, as offsets in px
    uniform sampler2D sky;  // stars and constellations
    out vec4 color;

    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    // Slope of smooth noise at p
    vec2 slope(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
      float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
      return du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx);
    }
    float level(float x) {
      float p = clamp(x / gap, 0.0, float(textureSize(line, 0).x) - 1.001);
      int i = int(p);
      return mix(texelFetch(line, ivec2(i, 0), 0).r, texelFetch(line, ivec2(i + 1, 0), 0).r, fract(p));
    }

    void main() {
      vec2 at = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
      float here = level(at.x);
      float below = at.y - water - here;
      color = vec4(0);
      if (below <= 0.0) return;
      // A wave lifts the water beside it, and less and less of what lies deeper.
      float down = max(0.75, at.y - water - here * exp(-below / max(45.0, abs(here) * 2.0)));

      // Where this pixel's line of sight meets the water, eye one unit above it.
      float focal = size.y;
      float side = at.x - moon.x;
      float away = focal / down;
      vec2 spot = vec2(side * away / focal, away);
      vec2 foot = vec2(away / focal, away * away / focal); // the water one pixel covers

      // The slope that would show the moon here. Too steep for any wave: stay dark.
      vec3 view = normalize(vec3(side, -down, focal));
      vec3 light = normalize(vec3(0.0, moon.y, focal));
      vec3 h = normalize(light - view);
      vec2 need = h.xz / h.y;
      float inReach = 1.0 - smoothstep(0.3, 0.45, abs(need.x));

      // Add up waves from swell to ripple. Any too small to see at this distance
      // are left out of the shape and counted as roughness instead.
      vec2 tilt = vec2(0);
      vec2 blur = vec2(pow(moon.z / focal * 0.5, 2.0) + 0.00012);
      float len = 2.6, steep = 0.026 * (1.0 + chop);
      mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
      vec2 p = spot;
      for (int i = 0; i < 9; i++) {
        float speed = sqrt(len) * 0.42;
        vec2 cells = foot / len;
        float seen = 1.0 - smoothstep(0.5, 9.0, max(cells.x * 6.0, cells.y));
        vec2 s = slope(p / len + vec2(0.35, 1.0) * time * speed / len)
               + slope(p / len * 1.13 + vec2(-0.6, 0.55) * time * speed / len + 17.0);
        s *= steep;
        tilt += s * seen;
        blur += steep * steep * 0.9 * (1.0 - seen * seen);
        p = turn * p + 3.7;
        len *= 0.56;
        steep *= i < 5 ? 1.16 : 0.92;
      }
      // Ripples from splashes and the mouse, fading with depth.
      tilt.x += (level(at.x + gap * 2.0) - level(at.x - gap * 2.0)) / gap * 0.12 * exp(-below / 60.0);

      vec2 miss = tilt + need; // the slope there is, against the slope needed
      float fresnel = 0.02 + 0.98 * pow(1.0 - dot(light, h), 5.0);
      // Sharp glints, and the wide faint sheen that surrounds them.
      vec2 wide = blur * 3.0 + 0.0022;
      float glint = exp(-0.5 * dot(miss * miss / blur, vec2(1))) / sqrt(blur.x * blur.y);
      float sheen = exp(-0.5 * dot(miss * miss / wide, vec2(1))) / sqrt(wide.x * wide.y);
      float shine = (glint * 0.034 + sheen * 0.045) * fresnel;

      // The furthest water sinks into haze, the nearest into the dark.
      shine *= mix(0.3, 1.0, smoothstep(0.0, 70.0, down));
      // Where the path runs behind the wordmark, hold it back so the letters read.
      shine *= mix(0.16, 1.0, smoothstep(quiet * 0.75, quiet * 1.35 + 0.01, down));
      float glow = 0.92 * (1.0 - exp(-shine));
      glow *= inReach;
      glow *= 1.0 - smoothstep(0.52, 0.98, at.y / size.y);

      // The surface itself. A face seen at a glancing angle mirrors the sky, which
      // is palest low down and near the moon; one seen from above shows the depths.
      vec3 normal = normalize(vec3(-tilt.x, 1.0, -tilt.y));
      // Faces turned away hide behind the crest in front, so they roll off gently
      // instead of all stopping at one shade. Unseen ripples soften it further.
      float facing = dot(normal, -view), soft = 0.16 + sqrt(blur.x + blur.y);
      facing = 0.5 * (facing + sqrt(facing * facing + soft * soft));
      float mirror = 0.02 + 0.98 * pow(max(0.0, 1.0 - facing), 5.0);
      float height = max(0.0, view.y + 2.0 * facing * normal.y); // of the sky it mirrors
      float around = (side / focal) * (side / focal);
      float air = (0.25 + 1.2 * exp(-height * 4.0)) * (0.45 + 0.75 * exp(-around * 2.6));
      float relief = dot(tilt, vec2(-side / focal * 0.6, 1.0)) * -1.7;
      float shade = 0.6 + mirror * air * 4.2 + relief;
      shade *= mix(0.62, 1.0, smoothstep(0.0, 55.0, down)); // far water fades into the night

      // Stars: the mirrored sky, pushed about by the slopes and drawn out downwards.
      vec2 from = vec2(at.x, 2.0 * water - at.y + here);
      vec2 push = tilt * vec2(26.0, 44.0) * smoothstep(0.0, 160.0, down);
      vec3 stars = vec3(0);
      for (int i = 0; i < 4; i++) {
        vec2 q = (from + push * (0.55 + 0.3 * float(i))) / size;
        stars += texture(sky, q).rgb * step(0.0, q.y) * 0.25;
      }

      // Towards the bottom it settles into plain liquid, for the dive into Games.
      float settle = smoothstep(0.62, 0.98, at.y / size.y);
      shade = max(shade, 0.25);
      // Highlights lean to silver rather than deepening the liquid's blue.
      float grey = dot(liquid, vec3(0.3, 0.6, 0.1));
      vec3 tone = mix(liquid, grey * vec3(0.96, 1.0, 1.07), clamp(shade - 1.0, 0.0, 1.0) * 0.8);
      vec3 body = mix(tone * shade, liquid, settle);
      body += stars * 0.9 * (1.0 - settle) + vec3(0.93, 0.965, 1.0) * glow;
      body += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * (1.0 - settle);
      color = vec4(body, 1.0);
    }`;

  function createLight() {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
    if (!gl) return null;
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
        if (!gl.isContextLost()) console.warn("Water surface is off:", gl.getProgramInfoLog(program));
        at = null;
        return;
      }
      gl.useProgram(program);
      ["line", "sky"].forEach((name, i) => {
        const filter = i ? gl.LINEAR : gl.NEAREST;
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, filter);
        for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
        gl.uniform1i(gl.getUniformLocation(program, name), i);
      });
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      at = {};
      for (const name of ["size", "ratio", "moon", "water", "time", "chop", "quiet", "gap", "liquid"]) {
        at[name] = gl.getUniformLocation(program, name);
      }
    }
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); at = null; });
    canvas.addEventListener("webglcontextrestored", build);
    window.FluidPage.signal.addEventListener("abort", () => {
      at = null;
      gl.getExtension("WEBGL_lose_context")?.loseContext(); // free the graphics memory
    });
    build();

    return {
      canvas,
      // Returns false if there is nothing to show.
      render({ W, H, ratio, moon, water, time, chop, quiet, gap, line, sky, liquid }) {
        if (!at) return false;
        const w = Math.round(W * ratio), h = Math.round(H * ratio);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, 0, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT);
        // Only the water needs working out.
        gl.scissor(0, 0, w, Math.min(h, Math.ceil((H - water - Math.min(...line)) * ratio) + 2));
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sky);
        gl.activeTexture(gl.TEXTURE0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, line.length, 1, 0, gl.RED, gl.FLOAT, line);
        gl.uniform2f(at.size, W, H);
        gl.uniform1f(at.ratio, ratio);
        gl.uniform3f(at.moon, moon.x, water - moon.y, moon.r);
        gl.uniform1f(at.water, water);
        gl.uniform1f(at.time, time);
        gl.uniform1f(at.chop, chop);
        gl.uniform1f(at.quiet, quiet);
        gl.uniform1f(at.gap, gap);
        gl.uniform3fv(at.liquid, liquid);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return true;
      },
    };
  }

  /* ---------- Both together ---------- */

  window.FluidMoon = {
    create() {
      const disc = document.createElement("canvas");
      const light = createLight();
      const small = document.createElement("canvas"); // the sky at half size, to mirror
      const smallCtx = small.getContext("2d");
      const moon = { x: 0, y: 0, r: 0 };
      let W = 0, H = 0, ratio = 1, painted = 0;

      // If frames keep arriving late, work the water out at a lower resolution.
      let quality = 1, late = 0, last = 0;
      function keepUp() {
        const now = performance.now(), wait = now - last;
        last = now;
        if (wait > 100) return; // the page was idle or hidden, not slow
        late = wait > 24 ? late + 1 : Math.max(0, late - 1);
        if (late > 40 && quality > 0.5) {
          quality *= 0.8;
          late = 0;
        }
      }

      return {
        get x() { return moon.x; },
        resize(width, height, dpr) {
          W = width;
          H = height;
          ratio = Math.min(dpr, 1.5);
          const wide = W > 800;
          moon.r = Math.max(17, Math.min(38, Math.min(W, H) * 0.036));
          moon.x = W * (wide ? 0.74 : 0.8);
          moon.y = H * (wide ? 0.17 : 0.29);
          if (moon.r * dpr !== painted) {
            painted = moon.r * dpr;
            paintMoon(disc, painted);
          }
        },
        drawMoon(ctx) {
          const s = moon.r * HALO;
          ctx.drawImage(disc, moon.x - s, moon.y - s, s * 2, s * 2);
        },
        // Paints the water. Returns false if this browser can't, so that a
        // plainer version can be drawn instead.
        drawLight(ctx, scene) {
          if (!light || !scene.sky) return false;
          keepUp();
          const w = Math.ceil(W / 2), h = Math.ceil(H / 2);
          if (small.width !== w || small.height !== h) {
            small.width = w;
            small.height = h;
          }
          smallCtx.clearRect(0, 0, w, h);
          smallCtx.drawImage(scene.sky, 0, 0, w, h);
          const liquid = scene.liquid.match(/[\da-f]{2}/gi).map((v) => parseInt(v, 16) / 255);
          if (!light.render({ W, H, ratio: ratio * quality, moon, ...scene, sky: small, liquid })) return false;
          ctx.drawImage(light.canvas, 0, 0, W, H);
          return true;
        },
      };
    },
  };
})();
