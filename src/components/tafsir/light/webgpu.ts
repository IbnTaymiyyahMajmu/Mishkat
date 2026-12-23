import { UNIFORMS, type Painter } from "./scene";

/**
 * The light drawn with WebGPU: the fretwork and its shafts in a fragment
 * shader, and in the air a few hundred motes of dust, each moved by a compute
 * shader that remembers where it was. They drift, and are swept round when the
 * lamp turns; and each is as bright as the shaft it happens to be in.
 *
 * None is ever drawn behind the text. Arabic letters are told apart by their
 * dots, and a speck of light beside one could be taken for a dot it has not got.
 *
 * TypeScript's own library does not describe WebGPU yet, so what is used of it
 * is described here.
 */
type Buffer = { destroy(): void };
type Pass = {
  setPipeline(p: unknown): void;
  setBindGroup(i: number, g: unknown): void;
  end(): void;
};
type Device = {
  lost: Promise<{ reason?: string }>;
  queue: { writeBuffer(b: Buffer, at: number, data: Float32Array<ArrayBuffer>): void; submit(c: unknown[]): void };
  createBuffer(d: object): Buffer;
  createShaderModule(d: object): unknown;
  createBindGroupLayout(d: object): unknown;
  createPipelineLayout(d: object): unknown;
  createBindGroup(d: object): unknown;
  createRenderPipelineAsync(d: object): Promise<unknown>;
  createComputePipelineAsync(d: object): Promise<unknown>;
  createCommandEncoder(): {
    beginComputePass(): Pass & { dispatchWorkgroups(n: number): void };
    beginRenderPass(d: object): Pass & { draw(vertices: number, instances?: number): void };
    finish(): unknown;
  };
  destroy(): void;
};
type Adapter = { isFallbackAdapter?: boolean; info?: { isFallbackAdapter?: boolean }; requestDevice(): Promise<Device> };
type Gpu = { requestAdapter(o?: object): Promise<Adapter | null>; getPreferredCanvasFormat(): string };
type Context = { configure(d: object): void; unconfigure(): void; getCurrentTexture(): { createView(): unknown } };

const SCENE = /* wgsl */ `
struct Scene {
  size: vec2f, time: f32, paper: f32,
  lamp: vec2f, depth: f32, turn: f32,
  text: vec4f,
  word: vec4f,
  light: vec3f, strength: f32,
  pale: vec3f, angle: f32,
  dt: f32, stir: f32, fine: f32, spare: f32,
}
@group(0) @binding(0) var<uniform> s: Scene;

const HALF = 0.70710678;

// Which hole of the lamp the light on this spot of the wall came through.
fn aim(p: vec2f) -> vec2f {
  let r = p - s.lamp;
  return vec2f(atan2(r.x, s.depth) + s.turn, atan2(r.y, length(vec2f(r.x, s.depth)))) * s.fine;
}

// The lattice: squares set between octagons, and in each the lines that leave
// the middle of every edge at one angle. Below nought is inside a star.
fn star(at: vec2f) -> f32 {
  var q = abs(fract(at) - 0.5);
  let c = cos(s.angle);
  let n = sin(s.angle);
  let g = vec2f((q.x + q.y) * HALF, abs(q.x - q.y) * HALF);
  if (g.x < 0.5) {
    let m = vec2f(max(q.x, q.y), min(q.x, q.y));
    let f = select(g, m, m.x > g.x);
    return (f.x - 0.5) * c + f.y * n;
  }
  q = 0.5 - q;
  return ((q.x + q.y) * HALF - 0.20710678) * c + abs(q.x - q.y) * HALF * n;
}

fn hole(p: vec2f, soft: f32) -> f32 {
  return 1.0 - smoothstep(-soft, soft, star(aim(p)) + 0.045);
}

// Every shaft that crosses this spot on its way to the wall beyond it.
fn shafts(p: vec2f, jitter: f32) -> f32 {
  let r = p - s.lamp;
  var sum = 0.0;
  var weight = 0.0;
  for (var i = 0; i < 9; i++) {
    let k = (f32(i) + 0.25 + 0.5 * jitter) / 9.0;
    let w = 1.0 - 0.7 * k;
    sum += hole(s.lamp + r * (1.0 + 1.5 * k), 0.13) * w;
    weight += w;
  }
  return sum / weight;
}

fn fall(p: vec2f) -> f32 {
  let r = length(p - s.lamp) / (s.depth * 1.15);
  return pow(1.0 / (1.0 + r * r), 1.1);
}

// Nought in the midst of the text, one well clear of it.
fn clear(p: vec2f) -> f32 {
  let d = abs(p - s.text.xy) - s.text.zw;
  return smoothstep(6.0, 130.0, length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0));
}

fn foot(p: vec2f) -> f32 {
  return 1.0 - smoothstep(0.62, 1.0, p.y / s.size.y);
}
`;

const WALL = /* wgsl */ `
${SCENE}
@vertex fn corner(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}

@group(0) @binding(2) var<uniform> px: vec4f;

@fragment fn wall(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = at.xy * px.x;
  let jitter = fract(52.9829189 * fract(dot(at.xy, vec2f(0.06711056, 0.00583715))));
  let open = clear(p);
  let far = fall(p);
  let d = star(aim(p));
  let soft = 0.035 + 0.06 * (1.0 - far);
  let lit = 1.0 - smoothstep(-soft, soft, d + 0.045);
  let rim = 1.0 - smoothstep(0.008, 0.034, abs(d + 0.005));
  let air = shafts(p, jitter);
  let end = foot(p);

  // On paper there is no brighter than the page, so what is drawn is the shade
  // between the stars, and none of it behind the words.
  let shade = far * end * mix(0.05, 1.0, open) * ((1.0 - lit) * 0.2 + rim * 0.2 + (1.0 - air) * 0.13);

  let w = (p - s.word.xy) / vec2f(s.word.z + 46.0, 54.0);
  // Round the word and not behind it, where it would take from the letters.
  let about = 1.0 - exp(-dot(w, w) * 3.5);
  let pool = exp(-dot(w, w) * 1.5) * about * s.word.w;
  let along = clamp((p.y - s.lamp.y) / max(s.word.y - s.lamp.y, 1.0), 0.0, 1.0);
  let off = (p.x - mix(s.lamp.x, s.word.x, along)) / (10.0 + (s.word.z + 16.0) * along);
  let shaft = exp(-off * off * 1.6) * about * s.word.w * step(p.y, s.word.y + 40.0) * (1.0 - smoothstep(s.word.y - 30.0, s.word.y + 40.0, p.y));
  let glow = far * far * 0.2 * mix(0.6, 1.0, open);
  let light = end * (glow + far * mix(0.1, 1.0, open) * (lit * 0.27 + rim * 0.24 + air * 0.32)) + pool * 0.2 + shaft * 0.1;

  // However much falls on it, the wall behind the text is never lighter than
  // this: measured, in every light and colour family, to leave the ayah at
  // seven to one or better and the smallest line under it above four and a half.
  let a = clamp(mix(light, shade + pool * 0.12 + shaft * 0.05, s.paper) * s.strength, 0.0, mix(0.08, 0.6, open)) + (jitter - 0.5) / 255.0;
  let tint = mix(s.light, s.pale, clamp(light * 1.5, 0.0, 1.0) * (1.0 - s.paper));
  return vec4f(tint, 1.0) * max(a, 0.0);
}
`;

const DUST = /* wgsl */ `
${SCENE}
struct Mote { at: vec2f, going: vec2f, life: f32, seed: f32, spare: vec2f }
@group(0) @binding(1) var<storage, read_write> motes: array<Mote>;

fn hash(n: f32) -> f32 { return fract(sin(n) * 43758.5453); }

@compute @workgroup_size(64) fn drift(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&motes)) { return; }
  var m = motes[id.x];
  let t = s.time;
  if (m.life <= 0.0) {
    let n = f32(id.x) * 1.37 + t * 0.71;
    m.at = vec2f(hash(n), hash(n + 7.3)) * s.size;
    m.going = vec2f(0.0);
    m.seed = hash(n + 3.1);
    // The first of them are caught in the midst of their lives, not all born at once.
    m.life = (6.0 + 9.0 * hash(n + 5.9)) * select(1.0, hash(n + 1.7), t < 1.0);
  }
  let k = m.at * 0.0075;
  let air = vec2f(sin(k.y * 1.7 + t * 0.23 + m.seed * 6.0) + sin(k.y * 0.6 - k.x + t * 0.11), cos(k.x * 1.4 - t * 0.19 + m.seed * 4.0) - 0.35);
  var want = air * (5.0 + 6.0 * m.seed);

  // Round the lamp, when it turns.
  let r = m.at - s.lamp;
  want += vec2f(-r.y, r.x) / max(length(r), 1.0) * s.stir * (120.0 + 120.0 * m.seed);

  m.going += (want - m.going) * min(1.0, s.dt * 2.2);
  m.at += m.going * s.dt;
  m.life -= s.dt;
  if (any(m.at < vec2f(-20.0)) || any(m.at > s.size + 20.0)) { m.life = 0.0; }
  motes[id.x] = m;
}
`;

const MOTE = /* wgsl */ `
${SCENE}
struct Mote { at: vec2f, going: vec2f, life: f32, seed: f32, spare: vec2f }
@group(0) @binding(1) var<storage, read> motes: array<Mote>;
struct Out { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) shine: f32 }

@vertex fn place(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let m = motes[i];
  let uv = vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0;
  let size = 1.1 + 1.9 * m.seed * m.seed;
  let p = m.at + uv * size;
  let age = smoothstep(0.0, 1.4, m.life) * (1.0 - smoothstep(9.0, 15.0, m.life));
  var o: Out;
  o.pos = vec4f(p / s.size * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0);
  o.uv = uv;
  o.shine = age * foot(m.at) * (0.16 + 1.6 * pow(shafts(m.at, 0.5), 1.6) * sqrt(fall(m.at))) * clear(m.at) * mix(1.0, 0.45, s.paper);
  return o;
}
@fragment fn speck(o: Out) -> @location(0) vec4f {
  let a = smoothstep(1.0, 0.15, length(o.uv)) * clamp(o.shine, 0.0, 0.9) * s.strength;
  return vec4f(mix(s.pale, s.light, s.paper), 1.0) * a;
}
`;

const UNIFORM = 0x40 | 0x8; // GPUBufferUsage.UNIFORM | COPY_DST
const STORAGE = 0x80; // GPUBufferUsage.STORAGE
const VERTEX = 1;
const FRAGMENT = 2;
const COMPUTE = 4;

/** Undefined where this browser, or this machine, has no real WebGPU to give. */
export async function webgpu(canvas: HTMLCanvasElement, motes: number, onLost: () => void): Promise<Painter | undefined> {
  const gpu = (navigator as Navigator & { gpu?: Gpu }).gpu;
  if (!gpu) return undefined;
  const adapter = await gpu.requestAdapter({ powerPreference: "low-power" });
  // A processor pretending to be a graphics card would spend the battery on this.
  if (!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter) return undefined;
  const device = await adapter.requestDevice();
  let over = false;
  void device.lost.then(() => {
    if (!over) onLost();
  });

  try {
    const shader = (label: string, code: string) => device.createShaderModule({ label, code });
    const bindings = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: VERTEX | FRAGMENT | COMPUTE, buffer: { type: "uniform" } },
        { binding: 2, visibility: FRAGMENT, buffer: { type: "uniform" } },
      ],
    });
    const moved = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: COMPUTE, buffer: { type: "uniform" } },
        { binding: 1, visibility: COMPUTE, buffer: { type: "storage" } },
      ],
    });
    const shown = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: "uniform" } },
        { binding: 1, visibility: VERTEX, buffer: { type: "read-only-storage" } },
      ],
    });
    const format = gpu.getPreferredCanvasFormat();
    const over_ = { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" };
    const targets = [{ format, blend: { color: over_, alpha: over_ } }];
    const layout = (group: unknown) => device.createPipelineLayout({ bindGroupLayouts: [group] });
    const wall = shader("wall", WALL);
    const mote = shader("mote", MOTE);
    const [wallPipe, dustPipe, motePipe] = await Promise.all([
      device.createRenderPipelineAsync({ layout: layout(bindings), vertex: { module: wall, entryPoint: "corner" }, fragment: { module: wall, entryPoint: "wall", targets }, primitive: { topology: "triangle-list" } }),
      device.createComputePipelineAsync({ layout: layout(moved), compute: { module: shader("dust", DUST), entryPoint: "drift" } }),
      device.createRenderPipelineAsync({ layout: layout(shown), vertex: { module: mote, entryPoint: "place" }, fragment: { module: mote, entryPoint: "speck", targets }, primitive: { topology: "triangle-strip" } }),
    ]);

    const scene = device.createBuffer({ size: UNIFORMS * 4, usage: UNIFORM });
    const pixel = device.createBuffer({ size: 16, usage: UNIFORM });
    const store = device.createBuffer({ size: motes * 32, usage: STORAGE });
    const wallGroup = device.createBindGroup({ layout: bindings, entries: [{ binding: 0, resource: { buffer: scene } }, { binding: 2, resource: { buffer: pixel } }] });
    const group = (l: unknown) => device.createBindGroup({ layout: l, entries: [{ binding: 0, resource: { buffer: scene } }, { binding: 1, resource: { buffer: store } }] });
    const dustGroup = group(moved);
    const moteGroup = group(shown);

    // The canvas is taken last: once it has a context of one kind it can never
    // have another, and everything before this could still have failed.
    const context = canvas.getContext("webgpu") as unknown as Context | null;
    if (!context) throw new Error("no webgpu context");
    context.configure({ device, format, alphaMode: "premultiplied" });

    return {
      kind: "webgpu",
      resize(width, height) {
        canvas.width = width;
        canvas.height = height;
      },
      draw(data) {
        device.queue.writeBuffer(scene, 0, data);
        // How many CSS pixels one of the canvas's is.
        device.queue.writeBuffer(pixel, 0, new Float32Array([data[0] / canvas.width, 0, 0, 0]));
        const encoder = device.createCommandEncoder();
        const air = encoder.beginComputePass();
        air.setPipeline(dustPipe);
        air.setBindGroup(0, dustGroup);
        air.dispatchWorkgroups(Math.ceil(motes / 64));
        air.end();
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 0] }] });
        pass.setPipeline(wallPipe);
        pass.setBindGroup(0, wallGroup);
        pass.draw(3);
        pass.setPipeline(motePipe);
        pass.setBindGroup(0, moteGroup);
        pass.draw(4, motes);
        pass.end();
        device.queue.submit([encoder.finish()]);
      },
      destroy() {
        over = true;
        context.unconfigure();
        device.destroy();
      },
    };
  } catch (error) {
    over = true;
    device.destroy();
    throw error;
  }
}
