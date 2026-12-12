"use client";

/**
 * One ayah, recited: the breaths heard so far, set in their place among the
 * words, judged together, and told as the state of each word — waiting to be
 * said, being said, said right, said with a fine point to mend (laḥn khafī),
 * said wrong (laḥn jalī), or left out.
 *
 * Two things keep the ear honest. A word said again — the reciter went back
 * to mend it — is judged by its last saying, as a teacher accepts a
 * correction. And wherever the model mishears a master, it is not trusted to
 * hear the reader: the places where it marked al-Ḥuṣarī or al-Minshāwī
 * reciting the whole Qur'an, and where it marks the reader's own Qari in this
 * ayah, heard just before, are let pass.
 */

import { breath, joined, listen, opcodes, placeBreath, splitBreath, STRICT, type Hearing, type Note, type RawWord, type Ref, type Strictness, type WordVerdict } from "./judge";
import { breathsIn, hear, soundOf } from "./ear";
import { RATE } from "./mel";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// ── the references ──────────────────────────────────────────────────────────

export interface AyahRef {
  words: RawWord[];
  /** "word:rule" — where the model mishears a master. */
  unsure: Set<string>;
}

type RawAyah = RawWord[] | { w: RawWord[]; x?: [number, string][] };
const surahs = new Map<number, Promise<AyahRef[]>>();

export function ayahRef(surah: number, ayah: number): Promise<AyahRef | null> {
  if (!surahs.has(surah)) {
    const p = fetch(`${BASE}/recite/refs/${surah}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`refs ${r.status}`);
        return r.json() as Promise<RawAyah[]>;
      })
      .then((rows) =>
        rows.map((row) =>
          Array.isArray(row)
            ? { words: row, unsure: new Set<string>() }
            : { words: row.w, unsure: new Set((row.x ?? []).map(([w, rule]) => `${w}:${group(rule)}`)) },
        ),
      );
    p.catch(() => surahs.delete(surah));
    surahs.set(surah, p);
  }
  return surahs.get(surah)!.then((all) => all[ayah - 1] ?? null);
}

/** Every ayah of a surah, for finding which one a reader recited instead. */
export function surahRefs(surah: number): Promise<AyahRef[]> {
  return ayahRef(surah, 1).then(() => surahs.get(surah)!);
}

/**
 * Which ayah of the surah a breath that was not the one asked for most
 * likely was: the one whose script holds what was heard most closely,
 * anywhere in it. An ayah taken for one like it is how a ḥāfiẓ most often
 * goes astray, and naming it is the quickest way back.
 */
export function whichAyah(all: AyahRef[], heard: string, not: number): number | null {
  if (heard.length < 8) return null;
  let best: { ayah: number; cost: number } | null = null;
  const cols = heard.length + 1;
  let prev = new Uint32Array(cols);
  let cur = new Uint32Array(cols);
  all.forEach((ref, i) => {
    if (i + 1 === not) return;
    const ph = breath(ref.words, 0, ref.words.length).phonemes;
    // heard whole, against any stretch of the ayah
    for (let j = 0; j < cols; j++) prev[j] = j;
    let low = Infinity;
    for (let r = 1; r <= ph.length; r++) {
      cur[0] = 0;
      const c = ph.charCodeAt(r - 1);
      for (let j = 1; j < cols; j++) {
        const sub = prev[j - 1] + (c === heard.charCodeAt(j - 1) ? 0 : 1);
        const del = prev[j] + 1;
        const ins = cur[j - 1] + 1;
        cur[j] = sub < del ? (sub < ins ? sub : ins) : del < ins ? del : ins;
      }
      if (cur[cols - 1] < low) low = cur[cols - 1];
      [prev, cur] = [cur, prev];
    }
    if (!best || low < best.cost) best = { ayah: i + 1, cost: low };
  });
  const found = best as { ayah: number; cost: number } | null;
  return found && found.cost <= heard.length * 0.3 ? found.ayah : null;
}

/** Clear mistakes are one family: the model that mishears a letter of a master may call the reader's a dropped sound. */
export function group(rule: string): string {
  return rule === "letter" || rule === "vowel" || rule === "dropped" || rule === "added" ? "clear" : rule;
}

// ── the Qari, heard first ───────────────────────────────────────────────────

const qariHeard = new Map<string, Promise<Set<string>>>();

/**
 * Where the model mishears the reader's Qari in this ayah: his recording,
 * heard breath by breath and judged as strictly as the reader will be.
 */
export function qariUnsure(url: string, words: RawWord[]): Promise<Set<string>> {
  if (!qariHeard.has(url)) {
    const p = (async () => {
      const sound = await soundOf(url);
      const breaths = breathsIn(sound);
      const done: Placed[] = [];
      for (let i = 0; i < breaths.length; i++) {
        const [s, e] = breaths[i];
        const hearing = await hear(`qari:${url}:${i}`, sound.subarray(s, e));
        place(done, { id: i, start: s / RATE, hearing, open: false }, words);
      }
      const { verdicts } = judgeAll(done, words, STRICT, new Set());
      const out = new Set<string>();
      // a word left out is never let pass on the strength of one recording
      for (const v of verdicts) for (const n of v.notes) if (n.rule !== "word") out.add(`${v.index}:${group(n.rule)}`);
      return out;
    })();
    p.catch(() => qariHeard.delete(url));
    qariHeard.set(url, p);
  }
  return qariHeard.get(url)!;
}

// ── breaths, placed ─────────────────────────────────────────────────────────

export interface Heard {
  id: number;
  /** Where it began in the recording, in seconds. */
  start: number;
  hearing: Hearing;
  /** Still being said. */
  open: boolean;
}

interface Placed extends Heard {
  /** The words it held: one range, or more where the reader took a breath the ear did not hear as a pause. */
  parts: [number, number][];
}

/** Sets the breath among the words; false if it was not these words at all. */
function place(done: Placed[], h: Heard, words: RawWord[]): boolean {
  const i = done.findIndex((p) => p.id === h.id);
  if (i >= 0) done.splice(i, 1);
  const before = done.filter((p) => p.id < h.id);
  const from = before.length ? before[before.length - 1].parts[before[before.length - 1].parts.length - 1][1] : 0;
  const spot = placeBreath(words, h.hearing.heard, from, { open: h.open });
  if (!spot) return false;
  // a breath that is mostly not these words (a cough, a word to someone) is not part of the recitation
  const said = breath(words, spot.a, spot.b).phonemes.length;
  if (spot.cost > Math.max(6, 0.7 * Math.max(said, h.hearing.heard.length))) return false;
  const parts = h.open ? [[spot.a, spot.b] as [number, number]] : splitBreath(words, spot.a, spot.b, h.hearing.heard);
  done.push({ ...h, parts });
  done.sort((x, y) => x.id - y.id);
  return true;
}

function judgeAll(done: Placed[], words: RawWord[], strict: Strictness, unsure: Set<string>) {
  const refs: Ref[] = [];
  let heard = "";
  const probs: number[] = [];
  const times: number[] = [];
  for (const p of done) {
    for (const [a, b] of p.parts) refs.push(breath(words, a, b));
    heard += p.hearing.heard;
    probs.push(...p.hearing.probs);
    times.push(...p.hearing.times.slice(0, -1).map((t) => t + p.start));
  }
  const last = done[done.length - 1];
  times.push(last ? (last.hearing.times[last.hearing.times.length - 1] ?? 0) + last.start : 0);
  const ref = joined(refs);
  const hearing: Hearing = { heard, probs, times };
  const verdicts = listen(ref, hearing, strict, []).map((v) => ({
    ...v,
    notes: v.notes.filter((n) => !unsure.has(`${v.index}:${group(n.rule)}`)),
  }));
  for (const v of verdicts) v.ok = v.notes.length === 0;
  return { ref, hearing, verdicts };
}

// ── the state of each word ──────────────────────────────────────────────────

export type WordState = "waiting" | "current" | "right" | "khafi" | "jali" | "missing";

export interface WordResult {
  state: WordState;
  notes: Note[];
  madd: WordVerdict["madd"];
  /** Said wrong first, then said again right. */
  corrected: boolean;
  /** Where it was said in the recording, in seconds, to hear it again. */
  at: [number, number] | null;
  /** The reader stopped on it. */
  stop: boolean;
}

export interface Progress {
  words: WordResult[];
  /** How far the recitation has come: the words before this one have been said or passed. */
  reached: number;
  /** Every word said and the last breath over. */
  done: boolean;
}

export class Recitation {
  private placed: Placed[] = [];
  private tempo: number[] = [];
  /** Breaths that were not this ayah: another one recited, perhaps one like it. */
  strayed = 0;
  /** Whether the last breath heard was this ayah. */
  lastStrayed = false;
  constructor(
    private words: RawWord[],
    private unsure: Set<string>,
    private strict: Strictness = STRICT,
  ) {}

  /** The Qari's ear, once heard, joins the masters'. */
  trust(more: Set<string>) {
    for (const k of more) this.unsure.add(k);
  }

  heard(h: Heard): Progress {
    const ok = place(this.placed, h, this.words);
    if (!h.open) {
      this.lastStrayed = !ok && h.hearing.heard.length > 6;
      if (this.lastStrayed) this.strayed++;
    }
    return this.progress();
  }

  /** The last breath was nothing to do with the ayah, or the reader starts over. */
  reset() {
    this.placed = [];
    this.tempo = [];
    this.strayed = 0;
    this.lastStrayed = false;
  }

  get breaths(): number {
    return this.placed.length;
  }

  progress(): Progress {
    const n = this.words.length;
    const out: WordResult[] = Array.from({ length: n }, () => ({ state: "waiting", notes: [], madd: [], corrected: false, at: null, stop: false }));
    if (!this.placed.length) return { words: out, reached: 0, done: false };
    const { ref, hearing, verdicts } = judgeAll(this.placed, this.words, this.strict, this.unsure);
    const at = wordTimes(ref, hearing);
    const open = this.placed[this.placed.length - 1].open;
    const lastPart = this.placed[this.placed.length - 1].parts;
    const reached = Math.max(...this.placed.flatMap((p) => p.parts.map(([, b]) => b)));
    verdicts.forEach((v, k) => {
      const w = out[v.index];
      const wasWrong = w.state === "jali" || w.state === "khafi" || w.state === "missing";
      const missing = v.notes.some((x) => x.kind === "word_missing");
      w.state = missing ? "missing" : v.notes.some((x) => x.severity === "jali") ? "jali" : v.notes.length ? "khafi" : "right";
      w.corrected = wasWrong && w.state === "right";
      w.notes = v.notes;
      w.madd = v.madd;
      w.at = at[k];
      w.stop = v.stop;
    });
    // words passed over between breaths were left out
    for (let i = 0; i < reached; i++) if (out[i].state === "waiting") out[i] = { ...out[i], state: "missing" };
    if (open) {
      // the word being said is not judged until it is over
      const cur = lastPart[lastPart.length - 1][1] - 1;
      if (cur >= 0) out[cur] = { ...out[cur], state: "current", notes: [], madd: [] };
    }
    return { words: out, reached, done: !open && reached >= n };
  }
}

/** Where each word of the passage was said, in seconds, or null if it was not. */
function wordTimes(ref: Ref, hearing: Hearing): ([number, number] | null)[] {
  const { heard, times } = hearing;
  const b = new Array<number>(ref.phonemes.length + 1).fill(0);
  for (const [, i1, i2, j1, j2] of opcodes(ref.phonemes, heard)) {
    for (let k = i1; k <= i2; k++) b[k] = j1 + (i2 > i1 ? Math.round(((k - i1) * (j2 - j1)) / (i2 - i1)) : 0);
  }
  b[ref.phonemes.length] = heard.length;
  return ref.spans.map(([a, z]) => {
    if (b[z] <= b[a] || !times.length) return null;
    const s = times[Math.max(0, b[a] - 1)] ?? 0;
    const e = times[Math.min(times.length - 1, b[z])] ?? s;
    return [Math.max(0, s - 0.05), e + 0.1];
  });
}

// ── how it went ─────────────────────────────────────────────────────────────

export type Suggested = "knew" | "faltered" | "forgot";

/**
 * What the recitation says about how well the ayah is held: a word left out
 * or prompted is memory failing; a clear mistake or a word mended is a
 * falter; in the strict way of hearing, so is a fine point of tajwīd.
 */
export function suggest(p: Progress, prompted: number, strictFine: boolean): Suggested {
  const n = p.words.length || 1;
  const missing = p.words.filter((w) => w.state === "missing" || w.state === "waiting").length;
  const jali = p.words.filter((w) => w.state === "jali").length;
  if (missing + prompted >= Math.max(2, Math.ceil(n * 0.25))) return "forgot";
  if (missing || prompted || jali || p.words.some((w) => w.corrected)) return "faltered";
  if (strictFine && p.words.some((w) => w.state === "khafi")) return "faltered";
  return "knew";
}
