/// <reference lib="webworker" />
/**
 * The ear, off the page's thread: the recitation model (HisnLabs tajweed-v2,
 * Apache-2.0, int8) run by ONNX Runtime's WebAssembly build. Everything stays
 * on the device: the model and the runtime are the site's own files, and the
 * sound never leaves this worker except as the letters it heard.
 *
 * It keeps one spectrogram per recording it is asked about, so a breath heard
 * again as it grows has only its newest frames drawn.
 */
import * as ort from "onnxruntime-web/wasm";
import { LEAD, MelStream, N_MELS, RATE } from "./mel";
import { PHONEMES } from "./phonemes";

type Ask =
  | { type: "load"; base: string }
  | { type: "hear"; id: number; key: string; from: number; audio: Float32Array }
  | { type: "forget"; key: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let session: Promise<ort.InferenceSession> | null = null;
const streams = new Map<string, MelStream>();

async function open(base: string): Promise<ort.InferenceSession> {
  ort.env.wasm.wasmPaths = { wasm: `${base}/recite/ort-wasm-simd-threaded.wasm` };
  ort.env.wasm.numThreads = 1;
  const res = await fetch(`${base}/recite/tajweed-v2-int8.onnx`);
  if (!res.ok || !res.body) throw new Error(`model ${res.status}`);
  const total = Number(res.headers.get("content-length")) || 23_173_931;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  let told = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (got - told > total / 50) {
      told = got;
      scope.postMessage({ type: "progress", got, total });
    }
  }
  const model = new Uint8Array(got);
  let at = 0;
  for (const p of parts) {
    model.set(p, at);
    at += p.length;
  }
  scope.postMessage({ type: "progress", got: total, total });
  return ort.InferenceSession.create(model, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
}

async function hear(key: string, from: number, audio: Float32Array) {
  let stream = streams.get(key);
  if (!stream || from === 0) {
    stream = new MelStream();
    streams.set(key, stream);
  }
  if (from > stream.samples.length) throw new Error("gap");
  stream.push(audio.subarray(stream.samples.length - from));
  const { mel, frames, padded } = stream.spectrogram();
  if (frames < 2) return { heard: "", probs: [], times: [0] };
  const s = await session!;
  const out = await s.run({
    mel: new ort.Tensor("float32", mel, [1, N_MELS, frames]),
    riwaya: new ort.Tensor("int64", BigInt64Array.from([BigInt(0)]), [1]),
  });
  const lp = out.logprobs;
  const [, steps, classes] = lp.dims as number[];
  const data = lp.data as Float32Array;
  const step = padded / RATE / steps;
  const lead = LEAD / RATE;
  let heard = "";
  const probs: number[] = [];
  const times: number[] = [];
  let prev = 0;
  let last = -1;
  for (let t = 0; t < steps; t++) {
    let best = 0;
    let top = -Infinity;
    for (let c = 0; c < classes; c++) {
      const v = data[t * classes + c];
      if (v > top) {
        top = v;
        best = c;
      }
    }
    if (best !== prev && best !== 0) {
      heard += PHONEMES[best - 1];
      probs.push(Math.exp(top));
      times.push((t + 0.5) * step - lead);
    }
    if (best !== 0) last = t;
    prev = best;
  }
  times.push(last >= 0 ? (last + 1) * step - lead : 0);
  return { heard, probs, times };
}

scope.onmessage = async (e: MessageEvent<Ask>) => {
  const ask = e.data;
  if (ask.type === "load") {
    session ??= open(ask.base);
    try {
      await session;
      scope.postMessage({ type: "ready" });
    } catch (err) {
      session = null;
      scope.postMessage({ type: "failed", error: String(err) });
    }
  } else if (ask.type === "forget") {
    streams.delete(ask.key);
  } else {
    try {
      const hearing = await hear(ask.key, ask.from, ask.audio);
      scope.postMessage({ type: "heard", id: ask.id, hearing });
    } catch (err) {
      scope.postMessage({ type: "heard", id: ask.id, error: String(err) });
    }
  }
};
