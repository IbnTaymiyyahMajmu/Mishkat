"use client";

/**
 * The ear on the page's side: the worker that hears, the microphone that
 * listens, and the Qari's recording made ready to be heard the same way.
 *
 * Nothing is recorded to keep and nothing is sent: the sound is held in
 * memory while the ayah is on the screen, so the reader can hear a word of
 * their own again beside the Qari's, and is let go with the ayah.
 */

import type { Hearing } from "./judge";
import { RATE } from "./mel";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// ── the worker ──────────────────────────────────────────────────────────────

export type EarState =
  | { state: "idle" }
  | { state: "loading"; got: number; total: number }
  | { state: "ready" }
  | { state: "failed"; error: string };

let worker: Worker | null = null;
let earState: EarState = { state: "idle" };
const listeners = new Set<() => void>();
let ready: Promise<void> | null = null;
let asked = 0;
const waiting = new Map<number, { resolve: (h: Hearing) => void; reject: (e: Error) => void }>();

function setEar(next: EarState) {
  earState = next;
  for (const l of listeners) l();
}

export function earNow(): EarState {
  return earState;
}

export function onEar(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Wake the ear: the model is fetched once (about 23 MB) and kept by the browser. */
export function wakeEar(): Promise<void> {
  if (ready) return ready;
  ready = new Promise<void>((resolve, reject) => {
    // built on its own into public/recite (npm run build:ear): the same file everywhere
    worker = new Worker(`${BASE}/recite/hear.worker.js`, { type: "module" });
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === "progress") setEar({ state: "loading", got: m.got, total: m.total });
      else if (m.type === "ready") {
        setEar({ state: "ready" });
        resolve();
      } else if (m.type === "failed") {
        setEar({ state: "failed", error: m.error });
        ready = null;
        worker?.terminate();
        worker = null;
        reject(new Error(m.error));
      } else if (m.type === "heard") {
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        if (!w) return;
        if (m.error) w.reject(new Error(m.error));
        else w.resolve(m.hearing);
      }
    };
    worker.onerror = (e) => {
      setEar({ state: "failed", error: e.message || "worker" });
      ready = null;
      reject(new Error(e.message));
    };
    setEar({ state: "loading", got: 0, total: 23_173_931 });
    worker.postMessage({ type: "load", base: BASE });
  });
  return ready;
}

/**
 * What the model hears in a recording. `key` names the recording, so one heard
 * again as it grows is sent only from `from` on.
 */
export async function hear(key: string, audio: Float32Array, from = 0): Promise<Hearing> {
  await wakeEar();
  const id = ++asked;
  return new Promise<Hearing>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    const part = audio.slice(from);
    worker!.postMessage({ type: "hear", id, key, from, audio: part }, [part.buffer]);
  });
}

export function forget(key: string) {
  worker?.postMessage({ type: "forget", key });
}

// ── breaths: where a reciter paused ─────────────────────────────────────────

const FRAME = RATE / 50; // 20 ms
/** A pause this long ends a breath. */
const PAUSE = 0.42;
/** Kept before and after the voice, so its first and last sounds are whole. */
const PRE = 0.2;
const POST = 0.15;
/** The model hears at most 30 s at once: a breath longer than this is cut at its quietest place. */
const LONGEST = 27;

function rms(x: Float32Array, a: number, b: number): number {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
}

/** Decibels, for a level. */
const db = (v: number) => 20 * Math.log10(Math.max(1e-6, v));

/** The breaths in a whole recording: [start, end) in samples. */
export function breathsIn(x: Float32Array): [number, number][] {
  const n = Math.floor(x.length / FRAME);
  const level = Array.from({ length: n }, (_, i) => db(rms(x, i * FRAME, (i + 1) * FRAME)));
  const sorted = [...level].sort((a, b) => a - b);
  const floor = sorted[Math.floor(n * 0.1)] ?? -80;
  const top = sorted[Math.floor(n * 0.95)] ?? -20;
  const on = Math.max(floor + 0.35 * (top - floor), -55);
  const voiced = level.map((v) => v > on);
  const out: [number, number][] = [];
  let start = -1;
  let quiet = 0;
  for (let i = 0; i <= n; i++) {
    const v = i < n && voiced[i];
    if (v) {
      if (start < 0) start = i;
      quiet = 0;
    } else if (start >= 0) {
      quiet++;
      if (quiet * 0.02 >= PAUSE || i === n) {
        const end = i - quiet + 1;
        if ((end - start) * 0.02 > 0.15) out.push([start, end]);
        start = -1;
        quiet = 0;
      }
    }
  }
  // pad, and cut what the model could not hear at once
  const pad: [number, number][] = [];
  for (const [s, e] of out) {
    let a = Math.max(0, Math.round((s * 0.02 - PRE) * RATE));
    const b = Math.min(x.length, Math.round((e * 0.02 + POST) * RATE));
    while ((b - a) / RATE > LONGEST) {
      const cut = quietest(level, a / FRAME + 12 * 50, a / FRAME + LONGEST * 50) * FRAME;
      pad.push([a, cut]);
      a = cut;
    }
    pad.push([a, b]);
  }
  return pad;
}

function quietest(level: number[], from: number, to: number): number {
  let best = Math.floor(from);
  let low = Infinity;
  for (let i = Math.floor(from); i < Math.min(level.length - 7, to); i++) {
    let s = 0;
    for (let k = 0; k < 8; k++) s += level[i + k];
    if (s < low) {
      low = s;
      best = i + 4;
    }
  }
  return best;
}

// ── the Qari's recording ────────────────────────────────────────────────────

/** A recording, fetched and made into 16 kHz mono, as the model hears. */
export async function soundOf(url: string, signal?: AbortSignal): Promise<Float32Array> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`audio ${res.status}`);
  const bytes = await res.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, RATE);
  const buf = await ctx.decodeAudioData(bytes);
  if (buf.numberOfChannels === 1) return buf.getChannelData(0).slice();
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += ch[i] / buf.numberOfChannels;
  }
  return out;
}

// ── the microphone ──────────────────────────────────────────────────────────

export interface MicEvents {
  /** The voice's level, 0–1, about 25 times a second. */
  level(v: number): void;
  /** A breath so far (`open`), or ended: its id, its sound, and where it began in the recording, in seconds. */
  breath(id: number, audio: Float32Array, open: boolean, start: number): void;
  /** Silence since the last breath, in seconds. */
  quiet(seconds: number): void;
}

const CAPTURE = `
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor("mishkat-capture", Capture);
`;

/**
 * The microphone, heard in breaths. Asking for it is the reader's choice, made
 * by pressing Recite; it is let go as soon as the recitation is over.
 */
export class Microphone {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | ScriptProcessorNode | null = null;
  /** Everything heard since the start, at 16 kHz. */
  private all = new Float32Array(RATE * 30);
  private length = 0;
  private pending = new Float32Array(0);
  private floor = -60;
  private loud = -30;
  private breathId = 0;
  private start = -1;
  private quietFrames = 0;
  private lastVoice = 0;
  private resample: ((x: Float32Array) => Float32Array) | null = null;

  constructor(private on: MicEvents) {}

  get recording(): Float32Array {
    return this.all.subarray(0, this.length);
  }

  async open(): Promise<void> {
    // In development, a recording can stand in for the microphone, fed at the
    // pace of speech: `window.__mishkatMicFile = url`.
    const stand = process.env.NODE_ENV !== "production" ? (window as { __mishkatMicFile?: string }).__mishkatMicFile : undefined;
    if (stand) {
      const x = await soundOf(stand);
      const tail = new Float32Array(RATE * 4);
      const all = new Float32Array(x.length + tail.length);
      all.set(x);
      let at = 0;
      const step = RATE / 25;
      this.standIn = window.setInterval(() => {
        // the recording, then silence for as long as the page listens
        this.take(at < all.length ? all.slice(at, at + step) : new Float32Array(step));
        at += step;
      }, 40);
      return;
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    });
    try {
      this.ctx = new AudioContext({ sampleRate: RATE });
    } catch {
      this.ctx = new AudioContext();
    }
    if (this.ctx.sampleRate !== RATE) this.resample = downsampler(this.ctx.sampleRate);
    const src = this.ctx.createMediaStreamSource(this.stream);
    if (this.ctx.audioWorklet) {
      const url = URL.createObjectURL(new Blob([CAPTURE], { type: "text/javascript" }));
      await this.ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(this.ctx, "mishkat-capture");
      node.port.onmessage = (e: MessageEvent<Float32Array>) => this.take(e.data);
      src.connect(node);
      this.node = node;
    } else {
      const node = this.ctx.createScriptProcessor(1024, 1, 1);
      node.onaudioprocess = (e) => this.take(e.inputBuffer.getChannelData(0).slice());
      src.connect(node);
      node.connect(this.ctx.destination);
      this.node = node;
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }

  private standIn = 0;

  close() {
    window.clearInterval(this.standIn);
    this.node?.disconnect();
    this.node = null;
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.stream = null;
    void this.ctx?.close();
    this.ctx = null;
    // a breath still open is closed by the silence that follows
    if (this.start >= 0) this.endBreath();
  }

  private take(raw: Float32Array) {
    const x = this.resample ? this.resample(raw) : raw;
    const joined = new Float32Array(this.pending.length + x.length);
    joined.set(this.pending);
    joined.set(x, this.pending.length);
    let at = 0;
    while (joined.length - at >= FRAME) {
      this.frame(joined.subarray(at, at + FRAME));
      at += FRAME;
    }
    this.pending = joined.slice(at);
  }

  private frame(f: Float32Array) {
    if (this.length + f.length > this.all.length) {
      const grown = new Float32Array(this.all.length * 2);
      grown.set(this.all.subarray(0, this.length));
      this.all = grown;
    }
    this.all.set(f, this.length);
    this.length += f.length;
    const v = db(rms(f, 0, f.length));
    // the room's floor follows the quietest moments; the voice's level its loudest
    this.floor = v < this.floor ? v : this.floor + 0.02 * (v - this.floor) * (v < this.floor + 6 ? 1 : 0.05);
    this.loud = Math.max(v, this.loud - 0.02);
    const on = Math.max(this.floor + Math.max(8, 0.3 * (this.loud - this.floor)), -58);
    const voiced = v > on;
    this.on.level(Math.min(1, Math.max(0, (v - this.floor) / 40)));
    const frames = this.length / FRAME;
    if (voiced) {
      if (this.start < 0) {
        this.breathId++;
        this.start = Math.max(0, this.length - f.length - Math.round(PRE * RATE));
      }
      this.quietFrames = 0;
      this.lastVoice = this.length;
      if ((this.length - this.start) / RATE > LONGEST) this.endBreath();
    } else if (this.start >= 0) {
      this.quietFrames++;
      if (this.quietFrames * 0.02 >= PAUSE) this.endBreath();
    } else {
      this.on.quiet((this.length - this.lastVoice) / RATE);
    }
    // the breath so far, every fifth of a second, for the page to hear as it goes
    if (this.start >= 0 && frames % 10 === 0) this.on.breath(this.breathId, this.all.slice(this.start, this.length), true, this.start / RATE);
  }

  private endBreath() {
    const end = Math.min(this.length, this.lastVoice + Math.round(POST * RATE));
    const audio = this.all.slice(this.start, end);
    const start = this.start / RATE;
    this.start = -1;
    this.quietFrames = 0;
    if (audio.length / RATE > 0.3) this.on.breath(this.breathId, audio, false, start);
  }
}

/** From the device's rate down to 16 kHz: a windowed-sinc low-pass, then read off at the new rate. */
function downsampler(from: number): (x: Float32Array) => Float32Array {
  const ratio = from / RATE;
  const taps = 32;
  const cutoff = 0.9 / ratio / 2;
  const h = new Float32Array(taps * 2 + 1);
  let sum = 0;
  for (let i = -taps; i <= taps; i++) {
    const sinc = i === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * i) / (Math.PI * i);
    const w = 0.42 + 0.5 * Math.cos((Math.PI * i) / taps) + 0.08 * Math.cos((2 * Math.PI * i) / taps);
    h[i + taps] = sinc * w;
    sum += sinc * w;
  }
  for (let i = 0; i < h.length; i++) h[i] /= sum;
  let hist = new Float32Array(0);
  let phase = 0;
  return (x) => {
    const buf = new Float32Array(hist.length + x.length);
    buf.set(hist);
    buf.set(x, hist.length);
    const out: number[] = [];
    let t = phase + taps;
    while (t + taps + 1 < buf.length) {
      const i = Math.floor(t);
      const f = t - i;
      let a = 0;
      let b = 0;
      for (let k = -taps; k <= taps; k++) {
        a += buf[i + k] * h[k + taps];
        b += buf[i + 1 + k] * h[k + taps];
      }
      out.push(a + (b - a) * f);
      t += ratio;
    }
    const keep = Math.floor(t) - taps;
    phase = t - Math.floor(t);
    hist = buf.slice(keep);
    return Float32Array.from(out);
  };
}
