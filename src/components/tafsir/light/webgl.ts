import type { Painter } from "./scene";

/**
 * The same light drawn with WebGL 2, for the browsers and the app's web views
 * that have no WebGPU. The wall is the same, line for line. The dust is not
 * remembered from one frame to the next, there being nothing here to remember
 * it with: where each mote is follows from the time alone, so it drifts and is
 * lit by the shafts, and is not swept round when the lamp turns.
 */
const SCENE = `#version 300 es
precision highp float;
uniform vec4 u[7];
#define SIZE u[0].xy
#define TIME u[0].z
#define PAPER u[0].w
#define LAMP u[1].xy
#define DEPTH u[1].z
#define TURN u[1].w
#define TEXT u[2]
#define WORD u[3]
#define LIGHT u[4].rgb
#define STRENGTH u[4].w
#define PALE u[5].rgb
#define ANGLE u[5].w
#define FINE u[6].z
const float HALF = 0.70710678;

vec2 aim(vec2 p) {
  vec2 r = p - LAMP;
  return vec2(atan(r.x, DEPTH) + TURN, atan(r.y, length(vec2(r.x, DEPTH)))) * FINE;
}
float star(vec2 at) {
  vec2 q = abs(fract(at) - 0.5);
  float c = cos(ANGLE), n = sin(ANGLE);
  vec2 g = vec2((q.x + q.y) * HALF, abs(q.x - q.y) * HALF);
  if (g.x < 0.5) {
    vec2 m = vec2(max(q.x, q.y), min(q.x, q.y));
    vec2 f = m.x > g.x ? m : g;
    return (f.x - 0.5) * c + f.y * n;
  }
  q = 0.5 - q;
  return ((q.x + q.y) * HALF - 0.20710678) * c + abs(q.x - q.y) * HALF * n;
}
float hole(vec2 p, float soft) {
  return 1.0 - smoothstep(-soft, soft, star(aim(p)) + 0.045);
}
float shafts(vec2 p, float jitter) {
  vec2 r = p - LAMP;
  float sum = 0.0, weight = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float k = (float(i) + 0.25 + 0.5 * jitter) / float(TAPS);
    float w = 1.0 - 0.7 * k;
    sum += hole(LAMP + r * (1.0 + 1.5 * k), 0.13) * w;
    weight += w;
  }
  return sum / weight;
}
float fall(vec2 p) {
  float r = length(p - LAMP) / (DEPTH * 1.15);
  return pow(1.0 / (1.0 + r * r), 1.1);
}
float clear(vec2 p) {
  vec2 d = abs(p - TEXT.xy) - TEXT.zw;
  return smoothstep(6.0, 130.0, length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0));
}
float foot(vec2 p) {
  return 1.0 - smoothstep(0.62, 1.0, p.y / SIZE.y);
}
`;

const CORNER = `#version 300 es
void main() {
  gl_Position = vec4(float(gl_VertexID & 1) * 4.0 - 1.0, float(gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;

const WALL = `${SCENE}
uniform vec2 px;
out vec4 colour;
void main() {
  vec2 p = vec2(gl_FragCoord.x, px.y - gl_FragCoord.y) * px.x;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float open = clear(p), far = fall(p), end = foot(p);
  float d = star(aim(p));
  float soft = 0.035 + 0.06 * (1.0 - far);
  float lit = 1.0 - smoothstep(-soft, soft, d + 0.045);
  float rim = 1.0 - smoothstep(0.008, 0.034, abs(d + 0.005));
  float air = shafts(p, jitter);
  float shade = far * end * mix(0.05, 1.0, open) * ((1.0 - lit) * 0.2 + rim * 0.2 + (1.0 - air) * 0.13);
  vec2 w = (p - WORD.xy) / vec2(WORD.z + 46.0, 54.0);
  float about = 1.0 - exp(-dot(w, w) * 3.5);
  float pool = exp(-dot(w, w) * 1.5) * about * WORD.w;
  float along = clamp((p.y - LAMP.y) / max(WORD.y - LAMP.y, 1.0), 0.0, 1.0);
  float off = (p.x - mix(LAMP.x, WORD.x, along)) / (10.0 + (WORD.z + 16.0) * along);
  float shaft = exp(-off * off * 1.6) * about * WORD.w * (1.0 - smoothstep(WORD.y - 30.0, WORD.y + 40.0, p.y));
  float glow = far * far * 0.2 * mix(0.6, 1.0, open);
  float light = end * (glow + far * mix(0.1, 1.0, open) * (lit * 0.27 + rim * 0.24 + air * 0.32)) + pool * 0.2 + shaft * 0.1;
  float a = clamp(mix(light, shade + pool * 0.12 + shaft * 0.05, PAPER) * STRENGTH, 0.0, mix(0.08, 0.6, open)) + (jitter - 0.5) / 255.0;
  vec3 tint = mix(LIGHT, PALE, clamp(light * 1.5, 0.0, 1.0) * (1.0 - PAPER));
  colour = vec4(tint, 1.0) * max(a, 0.0);
}`;

const PLACE = `${SCENE}
out vec2 uv;
flat out float shine;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float i = float(gl_InstanceID);
  float seed = hash(i * 1.37 + 3.1);
  float span = 9.0 + 8.0 * hash(i + 5.9);
  float clock = TIME / span + hash(i + 1.7);
  float turn = floor(clock), age = fract(clock);
  vec2 at = vec2(hash(i * 1.37 + turn * 7.7), hash(i * 2.11 + turn * 3.3)) * SIZE;
  float t = age * span;
  at += vec2(sin(t * 0.31 + seed * 6.0) * 26.0, -t * (2.0 + 4.0 * seed) + cos(t * 0.27 + seed * 4.0) * 14.0);
  uv = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  float size = 1.1 + 1.9 * seed * seed;
  gl_Position = vec4((at + uv * size) / SIZE * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  shine = smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(0.75, 1.0, age)) * foot(at)
    * (0.16 + 1.6 * pow(shafts(at, 0.5), 1.6) * sqrt(fall(at))) * clear(at) * mix(1.0, 0.45, PAPER);
}`;

const SPECK = `${SCENE}
in vec2 uv;
flat in float shine;
out vec4 colour;
void main() {
  float a = smoothstep(1.0, 0.15, length(uv)) * clamp(shine, 0.0, 0.9) * STRENGTH;
  colour = vec4(mix(PALE, LIGHT, PAPER), 1.0) * a;
}`;

/** Undefined where there is no WebGL 2, or only one drawn by the processor. */
export function webgl(canvas: HTMLCanvasElement, motes: number, onLost: () => void): Painter | undefined {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
  if (!gl) return undefined;

  const program = (vertex: string, fragment: string, taps: number) => {
    const p = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (!shader) return undefined;
      gl.shaderSource(shader, source.replaceAll("TAPS", String(taps)));
      gl.compileShader(shader);
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : undefined;
  };
  const wall = program(CORNER, WALL, 9);
  const dust = program(PLACE, SPECK, 5);
  if (!wall || !dust) {
    if (!gl.isContextLost()) console.warn("The light over the ayah could not be built:", gl.getError());
    return undefined;
  }
  const wallScene = gl.getUniformLocation(wall, "u");
  const wallPixel = gl.getUniformLocation(wall, "px");
  const dustScene = gl.getUniformLocation(dust, "u");
  gl.bindVertexArray(gl.createVertexArray());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const lost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);

  return {
    kind: "webgl2",
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    },
    draw(data) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(wall);
      gl.uniform4fv(wallScene, data);
      gl.uniform2f(wallPixel, data[0] / canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(dust);
      gl.uniform4fv(dustScene, data);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, motes);
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", lost);
      gl.deleteProgram(wall);
      gl.deleteProgram(dust);
    },
  };
}
