/**
 * The ear's first step: sound into the picture of it the model reads.
 *
 * The recitation model (HisnLabs tajweed-v2) was trained on Whisper-style
 * log-mel spectrograms — 80 bands, a 25 ms window every 10 ms at 16 kHz — as
 * faster-whisper's `FeatureExtractor` makes them, and it hears well only what
 * is drawn the same way. So this is that extractor, step for step: a Hann
 * window of 400, the window centred on its frame with the edges reflected,
 * the power of each frame's spectrum, Slaney's mel bands, log10, the floor
 * 8 below the loudest, and (x + 4) / 4. It is checked against the Python to
 * within a thousandth.
 *
 * A recitation is heard again and again as it grows, so the spectrum of each
 * frame is worked out once: `MelStream` keeps the frames whose window lies
 * wholly in sound already heard, and only the newest are drawn each time.
 */

export const RATE = 16000;
const N_FFT = 400;
const HOP = 160;
const BINS = N_FFT / 2 + 1;
export const N_MELS = 80;
/** The silence the model was given before and after every recording it learned from. */
export const LEAD = Math.round(RATE * 0.4);

const WINDOW = (() => {
  const w = new Float32Array(N_FFT);
  for (let n = 0; n < N_FFT; n++) w[n] = Math.fround(0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT));
  return w;
})();

// The spectrum by a mixed-radix FFT (400 = 4 · 4 · 5 · 5), Stockham's
// autosort form: stage after stage between two buffers, the output in order.
const FACTORS = [4, 4, 5, 5];
const TW_RE = new Float64Array(N_FFT);
const TW_IM = new Float64Array(N_FFT);
for (let i = 0; i < N_FFT; i++) {
  TW_RE[i] = Math.cos((-2 * Math.PI * i) / N_FFT);
  TW_IM[i] = Math.sin((-2 * Math.PI * i) / N_FFT);
}
const BUF = [new Float64Array(N_FFT), new Float64Array(N_FFT), new Float64Array(N_FFT), new Float64Array(N_FFT)];
const A_RE = new Float64Array(5);
const A_IM = new Float64Array(5);
/** The FFT of `x` (real); the spectrum is left in the returned pair. */
function fft(x: Float32Array): Float64Array[] {
  let xr = BUF[0];
  let xi = BUF[1];
  let yr = BUF[2];
  let yi = BUF[3];
  for (let i = 0; i < N_FFT; i++) {
    xr[i] = x[i];
    xi[i] = 0;
  }
  let n = N_FFT;
  let s = 1;
  for (let f = 0; f < FACTORS.length; f++) {
    const p = FACTORS[f];
    const m = n / p;
    const step = N_FFT / n; // W_n = TW[step]
    const root = N_FFT / p; // W_p = TW[root]
    for (let q = 0; q < m; q++) {
      for (let s0 = 0; s0 < s; s0++) {
        for (let r = 0; r < p; r++) {
          const i = s0 + s * (q + m * r);
          A_RE[r] = xr[i];
          A_IM[r] = xi[i];
        }
        for (let u = 0; u < p; u++) {
          let re = 0;
          let im = 0;
          let t = 0;
          const dt = root * u;
          for (let r = 0; r < p; r++) {
            re += A_RE[r] * TW_RE[t] - A_IM[r] * TW_IM[t];
            im += A_RE[r] * TW_IM[t] + A_IM[r] * TW_RE[t];
            t += dt;
            if (t >= N_FFT) t -= N_FFT;
          }
          const w = (step * q * u) % N_FFT;
          const o = s0 + s * (p * q + u);
          yr[o] = re * TW_RE[w] - im * TW_IM[w];
          yi[o] = re * TW_IM[w] + im * TW_RE[w];
        }
      }
    }
    const tr = xr;
    xr = yr;
    yr = tr;
    const ti = xi;
    xi = yi;
    yi = ti;
    n = m;
    s *= p;
  }
  SPECTRUM[0] = xr;
  SPECTRUM[1] = xi;
  return SPECTRUM;
}
const SPECTRUM: Float64Array[] = [BUF[0], BUF[1]];

/** Slaney-style mel filters, as `get_mel_filters` makes them; each band kept as its non-zero run. */
const FILTERS: { from: number; weights: Float32Array }[] = (() => {
  const fft = Array.from({ length: BINS }, (_, i) => (i * RATE) / N_FFT);
  const maxMel = 45.245640471924965;
  const fSp = 200 / 3;
  const minLogHz = 1000;
  const minLogMel = minLogHz / fSp;
  const logStep = Math.log(6.4) / 27;
  const freqs = Array.from({ length: N_MELS + 2 }, (_, i) => {
    const mel = (maxMel * i) / (N_MELS + 1);
    return mel >= minLogMel ? minLogHz * Math.exp(logStep * (mel - minLogMel)) : fSp * mel;
  });
  const out: { from: number; weights: Float32Array }[] = [];
  for (let m = 0; m < N_MELS; m++) {
    const enorm = 2 / (freqs[m + 2] - freqs[m]);
    const row = fft.map((f) => {
      const lower = (f - freqs[m]) / (freqs[m + 1] - freqs[m]);
      const upper = (freqs[m + 2] - f) / (freqs[m + 2] - freqs[m + 1]);
      return Math.max(0, Math.min(lower, upper)) * enorm;
    });
    let from = row.findIndex((x) => x > 0);
    if (from < 0) from = 0;
    let to = row.length;
    while (to > from && row[to - 1] <= 0) to--;
    out.push({ from, weights: Float32Array.from(row.slice(from, to)) });
  }
  return out;
})();

/** One frame's log10 mel energies, before the clip-wide floor: from padded samples centred on `centre`. */
const FRAME = new Float32Array(N_FFT);
const POWER = new Float32Array(BINS);
function frame(read: (i: number) => number, centre: number, out: Float32Array, at: number) {
  const x = FRAME;
  for (let n = 0; n < N_FFT; n++) x[n] = Math.fround(read(centre - N_FFT / 2 + n) * WINDOW[n]);
  const spectrum = fft(x);
  const re = spectrum[0];
  const im = spectrum[1];
  const power = POWER;
  for (let k = 0; k < BINS; k++) power[k] = Math.fround(re[k] * re[k] + im[k] * im[k]);
  for (let m = 0; m < N_MELS; m++) {
    const { from, weights } = FILTERS[m];
    let e = 0;
    for (let i = 0; i < weights.length; i++) e += weights[i] * power[from + i];
    out[at + m] = Math.log10(Math.max(1e-10, Math.fround(e)));
  }
}

/**
 * The model's input for a recording: LEAD of silence put before and after it,
 * then 80 × frames, band-major, frames even and at most `max`.
 */
export class MelStream {
  private audio = new Float32Array(RATE * 4);
  private length = 0;
  /** log10 mel energies of the frames already final, frame-major (80 per frame). */
  private logs = new Float32Array(0);
  private done = 0;

  get seconds(): number {
    return this.length / RATE;
  }

  get samples(): Float32Array {
    return this.audio.subarray(0, this.length);
  }

  push(chunk: Float32Array): void {
    if (this.length + chunk.length > this.audio.length) {
      const grown = new Float32Array(Math.max(this.audio.length * 2, this.length + chunk.length));
      grown.set(this.audio.subarray(0, this.length));
      this.audio = grown;
    }
    this.audio.set(chunk, this.length);
    this.length += chunk.length;
  }

  /** The spectrogram of everything heard so far, ready for the model. */
  spectrogram(max = 3000): { mel: Float32Array; frames: number; padded: number } {
    const padded = this.length + 2 * LEAD;
    const total = Math.floor(padded / HOP);
    const read = (i: number) => {
      // reflect at the edges, as np.pad(mode="reflect")
      if (i < 0) i = -i;
      if (i >= padded) i = 2 * (padded - 1) - i;
      const j = i - LEAD;
      return j >= 0 && j < this.length ? this.audio[j] : 0;
    };
    // A frame is final once its whole window lies in the lead and the sound heard.
    const final = Math.max(0, Math.min(total, Math.floor((LEAD + this.length - N_FFT / 2) / HOP) + 1));
    if (final > this.done) {
      const grown = new Float32Array(final * N_MELS);
      grown.set(this.logs.subarray(0, this.done * N_MELS));
      for (let t = this.done; t < final; t++) frame(read, t * HOP, grown, t * N_MELS);
      this.logs = grown;
      this.done = final;
    }
    const all = new Float32Array(total * N_MELS);
    all.set(this.logs.subarray(0, Math.min(this.done, total) * N_MELS));
    for (let t = this.done; t < total; t++) frame(read, t * HOP, all, t * N_MELS);

    let top = -Infinity;
    for (let i = 0; i < all.length; i++) if (all[i] > top) top = all[i];
    const floor = top - 8;
    const frames = Math.min(max, Math.floor(total / 2) * 2);
    const mel = new Float32Array(N_MELS * frames);
    for (let t = 0; t < frames; t++) {
      for (let m = 0; m < N_MELS; m++) mel[m * frames + t] = (Math.max(all[t * N_MELS + m], floor) + 4) / 4;
    }
    return { mel, frames, padded };
  }
}

/** The spectrogram of one recording, heard whole. */
export function logMel(audio: Float32Array, max = 3000) {
  const s = new MelStream();
  s.push(audio);
  return s.spectrogram(max);
}
