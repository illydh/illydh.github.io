// Drifting particles behind the page: points in 3D that turn and bob slowly,
// joined by fine lines when they come close to each other on screen.
//
// Ported to plain JavaScript from the <Particles /> background in React Bits
// (https://github.com/DavidHDev/react-bits, commit 8252a56) and trimmed to the
// settings this site uses. The shaders and the motion are theirs, under this
// licence:
//
//   MIT + Commons Clause License Condition v1.0
//
//   Copyright (c) 2026 David Haz
//
//   Permission is hereby granted, free of charge, to any person obtaining a copy
//   of this software and associated documentation files (the "Software"), to deal
//   in the Software without restriction, including without limitation the rights
//   to use, copy, modify, merge, publish, and distribute the Software as part of
//   an application, website, or product, subject to the following conditions:
//
//   The above copyright notice and this permission notice shall be included in all
//   copies or substantial portions of the Software.
//
//   Commons Clause Restriction
//
//   You may use this Software, including for any commercial purpose, so long as
//   you do not sell, sublicense, or redistribute the components themselves-whether
//   alone, in a bundle, or as a ported version.
//
//   The same restriction covers the React Bits tools (Background Studio, Texture
//   Lab, Shape Magic, Center Stage, Sound Lab and any tools added later) and the
//   sounds in the sound library. You may not sell, sublicense, or redistribute the
//   tools or the sounds themselves, or offer the tools or a substantially similar
//   copy of them as a hosted service-whether alone, in a bundle, or as a ported
//   version.
//
//   What you make with the tools is yours to use. You can use exported code,
//   images, videos, and audio files in any personal or commercial application,
//   website, or product, including paid ones. You may not sell or redistribute the
//   exports on their own, either individually or as the product itself, such as a
//   sound, texture, background, or template pack.
//
//   No Warranty
//
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
//   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
//   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
//   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
//   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
//   SOFTWARE.

const COUNT = 420;
const OPACITY = 0.45; // overall strength: faint
const SPEED = 0.08;
const SIZE = 70;
const SIZE_VARIATION = 0.5;
const GLOW = 0.2;
const TWINKLE = 0.2;
const PARALLAX = 0.5; // how far the field leans away from the mouse
const LINK_DISTANCE = 120; // px
const MAX_LINES = 9000;

// The scene: a ball of points, stretched in depth, seen by a narrow lens
const SPREAD = 10;
const DEPTH = 10;
const CAMERA = 20;
const FOCAL = 1 / Math.tan((7.5 * Math.PI) / 180);
const NEAR = 0.1;
const FAR = 100;

const float = (n) => n.toFixed(6);

const DOT_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 aPosition;
layout(location = 2) in vec4 aRandom;
uniform mat3 uRotation;
uniform vec2 uOffset;
uniform float uTime;
uniform vec2 uView;
uniform float uRatio;
out vec2 vLocal;
out float vRadius;
out float vHalo;
out float vSeed;
out float vAlpha;

vec3 bob(vec4 r, float t) {
  return vec3(
    sin(t * r.z + 6.28 * r.w) * mix(0.1, 1.5, r.x),
    sin(t * r.y + 6.28 * r.x) * mix(0.1, 1.5, r.w),
    sin(t * r.w + 6.28 * r.y) * mix(0.1, 1.5, r.z)
  );
}

void main() {
  vec3 pos = aPosition * ${float(SPREAD)};
  pos.z *= ${float(DEPTH)};
  vec3 world = uRotation * pos + vec3(uOffset, 0.0) + bob(aRandom, uTime);
  vec3 view = world - vec3(0.0, 0.0, ${float(CAMERA)});
  float dist = length(view);
  float ahead = -view.z;
  if (ahead < ${float(NEAR)} || ahead > ${float(FAR)}) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float aspect = uView.x / uView.y;
  vec2 ndc = vec2(view.x * ${float(FOCAL)} / aspect, view.y * ${float(FOCAL)}) / ahead;
  vec2 screen = (ndc * 0.5 + 0.5) * uView;

  float diameter = ${float(SIZE)} * (1.0 + ${float(SIZE_VARIATION)} * (aRandom.x - 0.5)) / dist;
  float device = diameter * uRatio;
  float radius = max(diameter, 1.0 / uRatio) * 0.5;
  float coverage = min(1.0, device * device);
  float halo = radius * 2.5 + 2.0;
  float extent = radius + halo + 1.5;

  float twinkle = 1.0 - ${float(TWINKLE * 0.6)} * (0.5 + 0.5 * sin(uTime * (6.0 + aRandom.y * 14.0) + aRandom.w * 40.0));
  float farFade = 1.0 - smoothstep(${float(FAR * 0.9)}, ${float(FAR)}, ahead);
  float nearFade = smoothstep(1.0, 4.0, ahead);

  vLocal = aCorner * extent;
  vRadius = radius;
  vHalo = halo;
  vSeed = aRandom.y;
  vAlpha = min(1.0, coverage * twinkle) * farFade * nearFade;
  gl_Position = vec4((screen + aCorner * extent) / uView * 2.0 - 1.0, 0.0, 1.0);
}`;

const DOT_FRAGMENT = `#version 300 es
precision highp float;
uniform float uRatio;
uniform float uTime;
uniform vec3 uColor;
in vec2 vLocal;
in float vRadius;
in float vHalo;
in float vSeed;
in float vAlpha;
out vec4 outColor;

void main() {
  float soft = 0.7 / uRatio;
  float d = length(vLocal);
  float shape = 1.0 - smoothstep(vRadius - soft, vRadius + soft, d);
  float halo = exp(-d / (vHalo * 0.35)) * ${float(GLOW * 0.4)};
  float alpha = clamp(shape + halo * (1.0 - shape), 0.0, 1.0) * vAlpha * ${float(OPACITY)};
  if (alpha < 0.002) discard;
  vec2 uv = vLocal / max(vRadius * 2.0, 0.0001) + 0.5;
  vec3 color = clamp(uColor + 0.2 * sin(uv.yxx + uTime + vSeed * 6.28), 0.0, 1.0);
  outColor = vec4(color * alpha, alpha);
}`;

const LINE_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aEnds;
layout(location = 2) in float aAlpha;
uniform vec2 uView;
uniform float uRatio;
out float vAcross;
out float vAlpha;

void main() {
  vec2 a = aEnds.xy;
  vec2 b = aEnds.zw;
  vec2 along = b - a;
  float span = max(length(along), 0.0001);
  vec2 normal = vec2(-along.y, along.x) / span;
  float reach = 0.5 + 1.0 / uRatio;
  vec2 point = mix(a, b, aCorner.x * 0.5 + 0.5) + normal * aCorner.y * reach;
  vAcross = aCorner.y * reach;
  vAlpha = aAlpha;
  gl_Position = vec4(point / uView * 2.0 - 1.0, 0.0, 1.0);
}`;

const LINE_FRAGMENT = `#version 300 es
precision highp float;
uniform float uRatio;
uniform vec3 uColor;
in float vAcross;
in float vAlpha;
out vec4 outColor;

void main() {
  float edge = 0.6 / uRatio;
  float cover = 1.0 - smoothstep(0.5 - edge, 0.5 + edge, abs(vAcross));
  float alpha = cover * vAlpha * ${float(OPACITY)};
  outColor = vec4(uColor * alpha, alpha);
}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const ease = (t) => t * t * (3 - 2 * t);

// The same layout on every visit: a seeded generator, not Math.random
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Points spread through a unit ball, each with four random numbers
function makeCloud() {
  const next = seeded(1);
  const positions = new Float32Array(COUNT * 3);
  const randoms = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    let x, y, z, length;
    do {
      x = next() * 2 - 1;
      y = next() * 2 - 1;
      z = next() * 2 - 1;
      length = x * x + y * y + z * z;
    } while (length > 1 || length === 0);
    const r = Math.cbrt(next());
    positions.set([x * r, y * r, z * r], i * 3);
    randoms.set([next(), next(), next(), next()], i * 4);
    next(); // the original draws a colour here; kept so the layout matches it
  }
  return { positions, randoms };
}

function link(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const at = (name) => gl.getUniformLocation(program, name);
  return { program, at };
}

// Everything that lives on the GPU (rebuilt if the browser drops the context)
function createRenderer(gl, cloud, color, lineData) {
  const dots = link(gl, DOT_VERTEX, DOT_FRAGMENT);
  const lines = link(gl, LINE_VERTEX, LINE_FRAGMENT);
  if (!dots || !lines) return null;

  const buffer = (data, usage = gl.STATIC_DRAW) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return b;
  };
  // One attribute of the bound vertex array; divisor 1 means one per instance
  const attribute = (b, location, size, { stride = 0, offset = 0, divisor = 1 } = {}) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(location, divisor);
  };

  const corners = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const positions = buffer(cloud.positions);
  const randoms = buffer(cloud.randoms);
  const lineBuffer = buffer(lineData, gl.DYNAMIC_DRAW);

  const dotArray = gl.createVertexArray();
  gl.bindVertexArray(dotArray);
  attribute(corners, 0, 2, { divisor: 0 });
  attribute(positions, 1, 3);
  attribute(randoms, 2, 4);

  const lineArray = gl.createVertexArray();
  gl.bindVertexArray(lineArray);
  attribute(corners, 0, 2, { divisor: 0 });
  attribute(lineBuffer, 1, 4, { stride: 20 });
  attribute(lineBuffer, 2, 1, { stride: 20, offset: 16 });
  gl.bindVertexArray(null);

  return ({ view, rotation, offsetX, offsetY, clock, lineCount }) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    if (lineCount) {
      gl.useProgram(lines.program);
      gl.bindVertexArray(lineArray);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData.subarray(0, lineCount * 5));
      gl.uniform2f(lines.at("uView"), view.width, view.height);
      gl.uniform1f(lines.at("uRatio"), view.ratio);
      gl.uniform3fv(lines.at("uColor"), color);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lineCount);
    }

    gl.useProgram(dots.program);
    gl.bindVertexArray(dotArray);
    gl.uniformMatrix3fv(dots.at("uRotation"), false, rotation);
    gl.uniform2f(dots.at("uOffset"), offsetX, offsetY);
    gl.uniform1f(dots.at("uTime"), clock);
    gl.uniform2f(dots.at("uView"), view.width, view.height);
    gl.uniform1f(dots.at("uRatio"), view.ratio);
    gl.uniform3fv(dots.at("uColor"), color);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, COUNT);
    gl.bindVertexArray(null);
  };
}

/**
 * Draw the particles on `canvas`. They hold still while `cover` hides them,
 * while the tab is hidden, after `pauseButton` is pressed and under reduced
 * motion. Without WebGL 2 nothing is drawn and the button stays hidden.
 */
export function mountParticles(canvas, { cover, pauseButton } = {}) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return;

  // Colour: the page's accent (a six-digit hex token)
  const hex = getComputedStyle(canvas).getPropertyValue("--accent").trim();
  const color = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  const cloud = makeCloud();
  const lineData = new Float32Array(MAX_LINES * 5);
  let render = createRenderer(gl, cloud, color, lineData);
  if (!render) return;

  // The value is kept here and updated from the change event only: reading
  // .matches on every frame can stop Chrome from firing that event.
  const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = motionQuery.matches;
  const view = { width: 1, height: 1, ratio: 1 };
  const pointer = { x: 0, y: 0, inside: false };
  // Where each point lands on screen, for joining neighbours
  const screen = {
    x: new Float32Array(COUNT),
    y: new Float32Array(COUNT),
    ahead: new Float32Array(COUNT),
    alpha: new Float32Array(COUNT),
  };
  let clock = 0;
  let spin = 0;
  let offsetX = 0;
  let offsetY = 0;
  let paused = false;
  let covered = false;
  let lost = false;
  let frameId = 0;
  let last = 0;

  // A gentle wobble on two axes and a slow turn on the third (column-major)
  function rotationMatrix() {
    const elapsed = clock * 1000;
    const x = Math.sin(elapsed * 0.0002) * 0.1;
    const y = Math.cos(elapsed * 0.0005) * 0.15;
    const [sx, cx, sy, cy, sz, cz] = [Math.sin(x), Math.cos(x), Math.sin(y), Math.cos(y), Math.sin(spin), Math.cos(spin)];
    return [
      cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz,
      -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz,
      sy * cx, -sx, cy * cx,
    ];
  }

  // The vertex shader's projection, repeated here to find each point on screen
  function project(m) {
    const aspect = view.width / view.height;
    const { positions, randoms } = cloud;
    for (let i = 0; i < COUNT; i++) {
      const px = positions[i * 3] * SPREAD;
      const py = positions[i * 3 + 1] * SPREAD;
      const pz = positions[i * 3 + 2] * SPREAD * DEPTH;
      const r0 = randoms[i * 4];
      const r1 = randoms[i * 4 + 1];
      const r2 = randoms[i * 4 + 2];
      const r3 = randoms[i * 4 + 3];
      const wx = m[0] * px + m[3] * py + m[6] * pz + offsetX + Math.sin(clock * r2 + 6.28 * r3) * (0.1 + 1.4 * r0);
      const wy = m[1] * px + m[4] * py + m[7] * pz + offsetY + Math.sin(clock * r1 + 6.28 * r0) * (0.1 + 1.4 * r3);
      const wz = m[2] * px + m[5] * py + m[8] * pz + Math.sin(clock * r3 + 6.28 * r1) * (0.1 + 1.4 * r2);
      const ahead = CAMERA - wz;
      if (ahead < NEAR || ahead > FAR) {
        screen.alpha[i] = 0;
        continue;
      }
      screen.x[i] = ((wx * FOCAL) / aspect / ahead) * 0.5 * view.width + view.width / 2;
      screen.y[i] = ((wy * FOCAL) / ahead) * 0.5 * view.height + view.height / 2;
      screen.ahead[i] = ahead;
      screen.alpha[i] = ease(clamp((FAR - ahead) / (FAR * 0.1), 0, 1)) * ease(clamp((ahead - 1) / 3, 0, 1));
    }
  }

  // Join points that are close on screen and at a similar depth. Points are
  // bucketed into a grid so each is only compared with its neighbours.
  function joinNeighbours() {
    const reach = LINK_DISTANCE;
    const columns = Math.max(1, Math.ceil(view.width / reach) + 2);
    const buckets = new Map();
    for (let i = 0; i < COUNT; i++) {
      if (screen.alpha[i] < 0.02) continue;
      const key = (Math.floor(screen.y[i] / reach) + 1) * columns + Math.floor(screen.x[i] / reach) + 1;
      const bucket = buckets.get(key);
      if (bucket) bucket.push(i);
      else buckets.set(key, [i]);
    }
    let count = 0;
    for (const [key, members] of buckets) {
      for (const step of [0, 1, columns - 1, columns, columns + 1]) {
        const others = step === 0 ? members : buckets.get(key + step);
        if (!others) continue;
        for (let a = 0; a < members.length; a++) {
          const i = members[a];
          for (let b = step === 0 ? a + 1 : 0; b < others.length; b++) {
            const j = others[b];
            const dx = screen.x[i] - screen.x[j];
            const dy = screen.y[i] - screen.y[j];
            const gap = dx * dx + dy * dy;
            if (gap > reach * reach) continue;
            const layer = clamp(1 - Math.abs(screen.ahead[i] - screen.ahead[j]) / 18, 0, 1);
            if (layer <= 0) continue;
            if (count >= MAX_LINES) return count;
            const fade = 1 - Math.sqrt(gap) / reach;
            const alpha = fade * fade * layer * 0.7 * Math.min(screen.alpha[i], screen.alpha[j]);
            lineData.set([screen.x[i], screen.y[i], screen.x[j], screen.y[j], alpha], count * 5);
            count++;
          }
        }
      }
    }
    return count;
  }

  function draw() {
    if (lost) return;
    const rotation = rotationMatrix();
    project(rotation);
    render({ view, rotation, offsetX, offsetY, clock, lineCount: joinNeighbours() });
  }

  const moving = () => !paused && !reduced && !covered && !document.hidden && !lost;

  function tick(now) {
    frameId = 0;
    if (!moving()) return;
    const dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
    last = now;
    clock += dt * SPEED;
    spin += dt * SPEED * 0.6;
    // Lean away from the mouse, easing there
    const follow = 1 - Math.exp(-dt / 0.35);
    const lean = pointer.inside ? PARALLAX : 0;
    offsetX += (-pointer.x * lean - offsetX) * follow;
    offsetY += (-pointer.y * lean - offsetY) * follow;
    draw();
    frameId = requestAnimationFrame(tick);
  }

  // Start or stop the loop to match the current state
  function update() {
    if (moving() && !frameId) {
      last = 0;
      frameId = requestAnimationFrame(tick);
    } else if (!moving() && frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
  }

  function resize() {
    view.width = Math.max(1, canvas.clientWidth);
    view.height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(view.width * ratio);
    canvas.height = Math.round(view.height * ratio);
    view.ratio = canvas.width / view.width;
    draw();
    update();
  }

  function checkCover() {
    covered = !!cover && cover.getBoundingClientRect().bottom >= innerHeight - 1;
    update();
  }

  addEventListener("scroll", checkCover, { passive: true });
  addEventListener("resize", checkCover, { passive: true });
  addEventListener(
    "pointermove",
    (e) => {
      pointer.x = (e.clientX / view.width) * 2 - 1;
      pointer.y = 1 - (e.clientY / view.height) * 2;
      pointer.inside = true;
    },
    { passive: true }
  );
  for (const type of ["pointerup", "pointercancel"]) {
    addEventListener(type, (e) => e.pointerType !== "mouse" && (pointer.inside = false), { passive: true });
  }
  document.documentElement.addEventListener("pointerleave", () => (pointer.inside = false));
  document.addEventListener("visibilitychange", () => {
    update();
    if (!document.hidden) draw();
  });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    update();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    render = createRenderer(gl, cloud, color, lineData);
    lost = !render;
    resize();
  });

  // Anything that moves for more than five seconds needs a way to stop it.
  // Under reduced motion nothing moves, so there is nothing to offer.
  if (pauseButton) {
    pauseButton.hidden = reduced;
    pauseButton.addEventListener("click", () => {
      paused = !paused;
      pauseButton.setAttribute("aria-pressed", String(paused));
      pauseButton.setAttribute("aria-label", paused ? "Play the background animation" : "Pause the background animation");
      update();
    });
  }
  motionQuery.addEventListener("change", (e) => {
    reduced = e.matches;
    if (pauseButton) pauseButton.hidden = reduced;
    update();
    draw();
  });

  checkCover();
  new ResizeObserver(resize).observe(canvas);
}
