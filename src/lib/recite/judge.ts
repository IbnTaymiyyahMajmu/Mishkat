/**
 * The teacher's ear: what the model heard, set against how the ayah is
 * recited, word by word, the way a teacher corrects a student — «لَنَآ: the
 * munfaṣil held 2 counts instead of 4», «ٱلْغُيُوبِ: the qalqalah was not
 * heard».
 *
 * This is HisnLabs's `imam.py` (Apache-2.0), the judge that ships with the
 * model, in TypeScript and checked against it remark for remark. The heard
 * script is aligned to the expected one letter by letter; every rule the
 * phonetizer tagged is then read in what was heard (a madd by how many times
 * its long vowel repeats, and by the clock against the reciter's own natural
 * madd; a ghunnah by how long the nasal is held; ikhfāʾ, iqlāb, qalqalah,
 * idghām by their marks). What is left over — another letter, another vowel,
 * a sound dropped or added — is a clear mistake (laḥn jalī); lengths, ghunnah
 * and qalqalah are the fine points (laḥn khafī).
 *
 * A remark about a sound the model was not sure of is left out. Better to say
 * nothing than to correct a reciter who was right.
 */

// ── the phonetic script ─────────────────────────────────────────────────────

export const LONG = new Set(["ا", "ۥ", "ۦ"]);
const HARAKAT = new Set(["َ", "ُ", "ِ"]);
/** The symbols at the start of a breath where "another letter / a dropped sound" is not judged. */
const ONSET = 3;
const TIME_SIX = 8.3;
const TIME_FIVE = 7.0;

export type MaddRule =
  | "NormalMaddRule"
  | "MonfaselMaddRule"
  | "MottaselMaddRule"
  | "MottaselMaddPauseRule"
  | "LazemMaddRule"
  | "AaredMaddRule"
  | "LeenMaddRule";

/** Ḥafṣ ʿan ʿĀṣim: the lengths a teacher accepts, in counts (the ṭuruq of the Shāṭibiyyah and the Ṭayyibah). */
export const ALLOWED: Record<MaddRule, number[]> = {
  NormalMaddRule: [2],
  MonfaselMaddRule: [2, 4, 5],
  MottaselMaddRule: [4, 5, 6],
  MottaselMaddPauseRule: [4, 5, 6],
  LazemMaddRule: [6],
  AaredMaddRule: [2, 4, 6],
  LeenMaddRule: [2, 4, 6],
};

export type UnitKind = "madd" | "qalqalah" | "ikhfa" | "iqlab" | "ghunnah" | "idgham_ghunnah" | "shadda" | "idgham";

const CODES: Record<string, [UnitKind, MaddRule | ""]> = {
  n: ["madd", "NormalMaddRule"],
  f: ["madd", "MonfaselMaddRule"],
  t: ["madd", "MottaselMaddRule"],
  p: ["madd", "MottaselMaddPauseRule"],
  l: ["madd", "LazemMaddRule"],
  a: ["madd", "AaredMaddRule"],
  y: ["madd", "LeenMaddRule"],
  q: ["qalqalah", ""],
  k: ["ikhfa", ""],
  b: ["iqlab", ""],
  g: ["ghunnah", ""],
  G: ["idgham_ghunnah", ""],
  s: ["shadda", ""],
  d: ["idgham", ""],
};

/** One thing a teacher listens for, at [s, e) of the expected script. */
export interface Unit {
  s: number;
  e: number;
  kind: UnitKind;
  /** The word it belongs to, in the breath. */
  word: number;
  golden: number;
  allowed: number[];
  rule: MaddRule | "";
  char: string;
}

/** The expected script of what was recited: one breath, or several joined. */
export interface Ref {
  /** Per word of the passage as recited: its index in the ayah (a word said again after a stop is there twice). */
  index: number[];
  phonemes: string;
  spans: [number, number][];
  units: Unit[];
  /** Positions in `index` where a breath ends. */
  ends: number[];
}

// ── the reference, from public/recite/refs ──────────────────────────────────

type RawUnit = [s: number, len: number, code: string, dWord?: number];
type Piece = [phonemes: string, units: RawUnit[]];
/** A word: [inside the ayah, its units, at a breath's start, at its end, on its own] — null where it is as inside. */
export type RawWord = [string, RawUnit[], Piece | null, Piece | null, Piece | null];

/** The expected script of words a..b-1 of an ayah, recited in one breath. */
export function breath(words: RawWord[], a: number, b: number): Ref {
  const piece = (k: number, which: 2 | 3 | 4): Piece => words[k][which] ?? [words[k][0], words[k][1]];
  const parts: [Piece, number][] =
    b - a === 1
      ? [[piece(a, 4), a]]
      : [[piece(a, 2), a], ...Array.from({ length: b - a - 2 }, (_, i): [Piece, number] => [[words[a + 1 + i][0], words[a + 1 + i][1]], a + 1 + i]), [piece(b - 1, 3), b - 1]];
  let phonemes = "";
  const spans: [number, number][] = [];
  const units: Unit[] = [];
  for (const [[ph, us], k] of parts) {
    const o = phonemes.length;
    for (const [s, len, code, dw] of us) {
      const [kind, rule] = CODES[code];
      const at = o + s;
      units.push({
        s: at,
        e: at + len,
        kind,
        word: k - a + (dw ?? 0),
        golden: kind === "madd" ? len + (rule === "LeenMaddRule" ? 1 : 0) : kind === "qalqalah" ? 0 : kind === "shadda" || kind === "idgham" ? 2 : len,
        allowed: rule ? ALLOWED[rule] : [],
        rule,
        char: "",
      });
    }
    phonemes += ph;
    spans.push([o, phonemes.length]);
  }
  for (const u of units) u.char = phonemes[u.s] ?? "";
  units.sort((x, y) => x.s - y.s);
  return { index: Array.from({ length: b - a }, (_, i) => a + i), phonemes, spans, units, ends: [b - a - 1] };
}

/** Several breaths as one passage, in the order recited. */
export function joined(parts: Ref[]): Ref {
  const out: Ref = { index: [], phonemes: "", spans: [], units: [], ends: [] };
  for (const r of parts) {
    const o = out.phonemes.length;
    const w0 = out.index.length;
    out.index.push(...r.index);
    out.spans.push(...r.spans.map(([x, y]): [number, number] => [x + o, y + o]));
    out.units.push(...r.units.map((u) => ({ ...u, s: u.s + o, e: u.e + o, word: u.word + w0 })));
    out.phonemes += r.phonemes;
    out.ends.push(out.index.length - 1);
  }
  return out;
}

// ── edit distance ───────────────────────────────────────────────────────────

export type Op = ["equal" | "replace" | "delete" | "insert", number, number, number, number];

/** Levenshtein distance. */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Uint32Array(b.length + 1);
  let cur = new Uint32Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    const c = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const sub = prev[j - 1] + (c === b.charCodeAt(j - 1) ? 0 : 1);
      const del = prev[j] + 1;
      const ins = cur[j - 1] + 1;
      cur[j] = sub < del ? (sub < ins ? sub : ins) : del < ins ? del : ins;
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/** The edits that turn `a` into `b`, grouped as python-Levenshtein's opcodes are. */
export function opcodes(a: string, b: string): Op[] {
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  const d = new Uint32Array((n + 1) * w);
  for (let i = 0; i <= n; i++) d[i * w] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++) {
    const c = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const sub = d[(i - 1) * w + j - 1] + (c === b.charCodeAt(j - 1) ? 0 : 1);
      const del = d[(i - 1) * w + j] + 1;
      const ins = d[i * w + j - 1] + 1;
      d[i * w + j] = Math.min(sub, del, ins);
    }
  }
  // Walk back from the end as rapidfuzz (python-Levenshtein) does: a deletion
  // first, then an insertion, then the diagonal — so within a run a sound
  // dropped or added is put at its end.
  const ops: ["equal" | "replace" | "delete" | "insert", number, number][] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const here = d[i * w + j];
    if (i > 0 && here === d[(i - 1) * w + j] + 1) {
      ops.push(["delete", --i, j]);
    } else if (j > 0 && here === d[i * w + j - 1] + 1) {
      ops.push(["insert", i, --j]);
    } else {
      --i;
      --j;
      ops.push([a[i] === b[j] ? "equal" : "replace", i, j]);
    }
  }
  ops.reverse();
  const out: Op[] = [];
  for (const [tag, x, y] of ops) {
    const last = out[out.length - 1];
    const di = tag === "insert" ? 0 : 1;
    const dj = tag === "delete" ? 0 : 1;
    if (last && last[0] === tag && last[2] === x && last[4] === y) {
      last[2] += di;
      last[4] += dj;
    } else {
      out.push([tag, x, x + di, y, y + dj]);
    }
  }
  return out;
}

// ── the remarks ─────────────────────────────────────────────────────────────

export type Severity = "jali" | "khafi";

export type NoteKind =
  | "madd_short"
  | "madd_long"
  | "madd_missing"
  | "madd_added"
  | "madd_uneven"
  | "ghunnah_short"
  | "ikhfa_izhar"
  | "ikhfa_short"
  | "iqlab_missed"
  | "idgham_missed"
  | "idgham_ghunnah_short"
  | "shadda_missing"
  | "qalqalah_missing"
  | "letter"
  | "vowel"
  | "dropped"
  | "added"
  | "word_missing";

export interface Note {
  /** The rule judged: a madd's class, a unit's kind, or letter / vowel / dropped / added / word. */
  rule: string;
  severity: Severity;
  kind: NoteKind;
  /** Where in the expected script (for the passage), if it is at one place. */
  pos: number | null;
  /** What was wanted and what was heard, in the phonetic script or in counts. */
  want?: string;
  got?: string;
  /** A madd's class, for its name. */
  madd?: MaddRule;
  /** Counts: heard, and wanted. */
  heard?: number;
  wanted?: number;
  lengths?: number[];
  letter?: string;
}

export interface WordVerdict {
  /** The word's index in the ayah. */
  index: number;
  /** The reciter stopped on it (and so it was judged in its pausal form). */
  stop: boolean;
  ok: boolean;
  notes: Note[];
  /** Every madd other than the natural one, with the counts it was heard at. */
  madd: { rule: MaddRule; heard: number }[];
}

export interface Hearing {
  /** The phonetic script the model wrote. */
  heard: string;
  /** Its confidence in each symbol. */
  probs: number[];
  /** The time of each symbol, in seconds, and the end of the last. */
  times: number[];
}

export interface Strictness {
  /** A remark about sounds the model is less sure of than this is left out. */
  minProb: number;
  /** And for a clear mistake (another letter, vowel or sound). */
  minProbJali: number;
}

export const STRICT: Strictness = { minProb: 0.3, minProbJali: 0.5 };
export const GENTLE: Strictness = { minProb: 0.7, minProbJali: 0.7 };

function boundaries(ref: string, heard: string): number[] {
  const b = new Array<number>(ref.length + 1).fill(0);
  for (const [, i1, i2, j1, j2] of opcodes(ref, heard)) {
    for (let k = i1; k <= i2; k++) b[k] = j1 + (i2 > i1 ? pyRound(((k - i1) * (j2 - j1)) / (i2 - i1)) : 0);
  }
  b[ref.length] = heard.length;
  return b;
}

/** Python's round: halves to even. */
function pyRound(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

/** The run of c in heard[a:b], grown over its neighbours (an inserted extra count belongs to the run). */
function run(heard: string, a: number, b: number, c: string): [number, number, number] {
  let k = -1;
  for (let x = a; x < b; x++) {
    if (heard[x] === c) {
      k = x;
      break;
    }
  }
  if (k < 0) return [0, a, a];
  let s = k;
  let e = k;
  while (s > 0 && heard[s - 1] === c) s--;
  while (e < heard.length && heard[e] === c) e++;
  return [e - s, s, e];
}

/** Seconds of the long vowel heard[s:e] (its short vowel included) up to the next sound. */
function dur(heard: string, times: number[], s: number, e: number): number {
  const a = s && HARAKAT.has(heard[s - 1]) ? times[s - 1] : times[s];
  return Math.max(0, times[Math.min(e, times.length - 1)] - a);
}

/**
 * Seconds per count: half the median natural madd of this passage (not at the
 * end of a breath, where a madd may be held as ʿāriḍ), or of the sitting when
 * the passage has fewer than two.
 */
function tempoOf(ref: Ref, heard: string, b: number[], times: number[] | undefined, tempo: number[] | undefined): number | null {
  if (!times || times.length !== heard.length + 1) return null;
  const ends = new Set(ref.ends.length ? ref.ends : [ref.index.length - 1]);
  let nat: number[] = [];
  for (const u of ref.units) {
    if (u.kind === "madd" && u.rule === "NormalMaddRule" && !ends.has(u.word)) {
      const [n, s, e] = run(heard, Math.max(0, b[u.s] - 1), Math.min(heard.length, b[u.e] + 1), u.char);
      if (n >= 1 && n <= 3) nat.push(dur(heard, times, s, e));
    }
  }
  nat = nat.filter((d) => d > 0.08 && d < 2.0);
  if (tempo) {
    tempo.push(...nat);
    tempo.splice(0, Math.max(0, tempo.length - 40));
  }
  const src = nat.length >= 2 ? nat : tempo && tempo.length >= 3 ? tempo : [];
  if (!src.length) return null;
  const sorted = [...src].sort((x, y) => x - y);
  return sorted[Math.floor(sorted.length / 2)] / 2;
}

/** A sound without its length: runs collapsed, the marks of madd, ghunnah and qalqalah removed. */
export function stripLength(s: string): string {
  let out = "";
  for (const c of s) if (out[out.length - 1] !== c) out += c;
  return [...out].filter((c) => !LONG.has(c) && c !== "ں" && c !== "ڇ" && c !== "۾").join("");
}

const NEAR_SET = new Set([...LONG, "ڇ", "ں", "۾", "ن", "م"]);

/**
 * The remarks on a recitation: one verdict per word of the passage as it was
 * recited (a word said twice, after going back, has two).
 */
export function listen(ref: Ref, hearing: Hearing, strict: Strictness = STRICT, tempo?: number[]): WordVerdict[] {
  const heard = hearing.heard;
  const probs = hearing.probs;
  const times = hearing.times;
  const ph = ref.phonemes;
  const b = boundaries(ph, heard);
  const notes: Note[][] = ref.index.map(() => []);
  const covered = new Array<boolean>(ph.length).fill(false);
  let span: [number, number] = [0, 0];

  const unsure = (hs: number, he: number, thr = strict.minProb) => {
    if (!probs.length) return false;
    const seg = probs.slice(Math.max(0, hs - 1), Math.min(probs.length, he + 1));
    return seg.length > 0 && Math.min(...seg) < thr;
  };
  const add = (w: number, note: Note) => {
    if (unsure(span[0], span[1])) return;
    notes[w].push(note);
  };
  const moreNun = (u: Unit, hs: number, he: number) =>
    count(heard.slice(Math.max(0, hs - 2), he), "ن") > count(ph.slice(Math.max(0, u.s - 2), u.e), "ن");

  const maddSeen = new Map<MaddRule, [number, number][]>();
  const maddHeard: { rule: MaddRule; heard: number }[][] = ref.index.map(() => []);
  const unit = tempoOf(ref, heard, b, times, tempo);

  for (const u of ref.units) {
    for (let x = u.s; x < u.e; x++) covered[x] = true;
    const hs = b[u.s];
    const he = b[u.e];
    span = [hs, he];
    if (u.kind === "madd") {
      const rule = u.rule as MaddRule;
      const [n0, rs, re] = run(heard, Math.max(0, hs - 1), Math.min(heard.length, he + 1), u.char);
      let n = n0;
      if (rule === "LeenMaddRule" && n > 0) n += 1;
      const sym = n;
      let shown = n ? (n <= 3 ? 2 : n <= 5 ? 4 : 6) : 0;
      if (unit && (n === 4 || n === 5)) {
        // the symbols stop at 4: the clock says 4, 5 or 6
        const tc = dur(heard, times, rs, re) / unit;
        n = tc >= TIME_SIX ? 6 : tc >= TIME_FIVE ? 5 : 4;
        shown = tc >= TIME_SIX ? 6 : 4;
      }
      const near = u.allowed.reduce((best, a) => (Math.abs(a - n) < Math.abs(best - n) ? a : best), u.allowed[0]);
      if (!maddSeen.has(rule)) maddSeen.set(rule, []);
      maddSeen.get(rule)!.push([u.word, sym]);
      if (shown && rule !== "NormalMaddRule") maddHeard[u.word].push({ rule, heard: shown });
      if (n === 0 && rule !== "LeenMaddRule") {
        add(u.word, { rule, severity: "jali", kind: "madd_missing", pos: u.s, madd: rule, wanted: u.golden, heard: 0 });
      } else if (Math.abs(n - near) > 1 && !unsure(hs, he)) {
        notes[u.word].push({
          rule,
          severity: "khafi",
          kind: n > near ? "madd_long" : "madd_short",
          pos: u.s,
          madd: rule,
          heard: n,
          wanted: u.allowed.includes(u.golden) ? u.golden : near,
        });
      }
    } else if (u.kind === "qalqalah") {
      if (!heard.slice(Math.max(0, hs - 1), he + 1).includes("ڇ")) {
        add(u.word, { rule: "qalqalah", severity: "khafi", kind: "qalqalah_missing", pos: u.s, letter: u.s ? ph[u.s - 1] : "" });
      }
    } else if (u.kind === "ikhfa") {
      const [n] = run(heard, hs, Math.max(he, hs + 1), "ں");
      if (n === 0 && heard.slice(hs, he + 1).includes("ن")) add(u.word, { rule: "ikhfa", severity: "khafi", kind: "ikhfa_izhar", pos: u.s });
      else if (n && n < u.golden - 1) add(u.word, { rule: "ikhfa", severity: "khafi", kind: "ikhfa_short", pos: u.s, heard: n, wanted: u.golden });
    } else if (u.kind === "iqlab") {
      if (!heard.slice(Math.max(0, hs - 1), he + 1).includes("۾")) add(u.word, { rule: "iqlab", severity: "khafi", kind: "iqlab_missed", pos: u.s });
    } else if (u.kind === "ghunnah" || u.kind === "idgham_ghunnah") {
      const [n] = run(heard, Math.max(0, hs - 1), Math.min(heard.length, he + 1), u.char);
      if (u.kind === "idgham_ghunnah" && u.char !== "ن" && moreNun(u, hs, he)) {
        add(u.word, { rule: "idgham", severity: "khafi", kind: "idgham_missed", pos: u.s, letter: u.char });
      } else if (n < u.golden) {
        add(u.word, {
          rule: u.kind,
          severity: "khafi",
          kind: u.kind === "ghunnah" ? "ghunnah_short" : "idgham_ghunnah_short",
          pos: u.s,
          heard: n,
          wanted: u.golden,
        });
      }
    } else if (u.kind === "shadda" || u.kind === "idgham") {
      const [n] = run(heard, Math.max(0, hs - 1), Math.min(heard.length, he + 1), u.char);
      if (u.kind === "idgham" && moreNun(u, hs, he)) add(u.word, { rule: "idgham", severity: "khafi", kind: "idgham_missed", pos: u.s, letter: u.char });
      else if (n === 1) add(u.word, { rule: "shadda", severity: "jali", kind: "shadda_missing", pos: u.s, letter: u.char });
    }
  }

  // whatever the rules did not explain: other letters, other vowels, dropped or added sounds (clear mistakes)
  const wordAt = (i: number) => {
    const k = ref.spans.findIndex(([a, z]) => a <= i && i < z);
    return k < 0 ? ref.index.length - 1 : k;
  };
  for (const [tag, i1, i2, j1, j2] of opcodes(ph, heard)) {
    if (tag === "equal") continue;
    const exp = ph.slice(i1, i2);
    const got = heard.slice(j1, j2);
    if (i2 > i1 && covered.slice(i1, i2).every(Boolean) && (!got || [...got].every((c) => exp.includes(c) || NEAR_SET.has(c)))) continue;
    if (tag === "insert" && ref.units.some((u) => u.kind === "madd" && u.s <= i1 && i1 <= u.e && [...got].every((c) => c === u.char))) continue;
    const w = wordAt(i1);
    span = [j1, j2];
    if (i1 < ONSET) continue;
    const eCore = stripLength(exp);
    const gCore = stripLength(got);
    if (eCore === gCore) continue;
    if (unsure(j1, j2, strict.minProbJali)) continue;
    if (tag === "replace" && eCore.length === 1 && gCore.length === 1 && HARAKAT.has(eCore) && HARAKAT.has(gCore)) {
      notes[w].push({ rule: "vowel", severity: "jali", kind: "vowel", pos: i1, want: eCore, got: gCore });
    } else if (tag === "replace") {
      add(w, { rule: "letter", severity: "jali", kind: "letter", pos: i1, want: exp, got });
    } else if (tag === "delete") {
      if (exp.length === 1 && (LONG.has(exp) || HARAKAT.has(exp))) continue; // one vowel sign: within the model's noise
      add(w, { rule: "dropped", severity: "jali", kind: "dropped", pos: i1, want: exp });
    } else {
      if (i1 === 0 || i1 === ph.length) continue; // before the first or after the last word: not this passage
      if ([...got].every((c) => LONG.has(c))) {
        if (got.length >= 2) add(w, { rule: "madd_added", severity: "khafi", kind: "madd_added", pos: i1, got });
        continue;
      }
      if (got.length === 1 && HARAKAT.has(got)) continue;
      add(w, { rule: "added", severity: "jali", kind: "added", pos: i1, got });
    }
  }

  // a word whose sounds are (almost) all missing was skipped
  ref.spans.forEach(([a, z], k) => {
    if (z > a && b[z] - b[a] <= Math.max(0, Math.floor((z - a) / 4))) {
      notes[k] = [{ rule: "word", severity: "jali", kind: "word_missing", pos: a, want: ph.slice(a, z), got: heard.slice(b[a], b[z]) }];
    }
  });

  // the same kind of madd must keep the same length through the recitation (munfaṣil 4 → always 4)
  for (const [rule, seen] of maddSeen) {
    if (!["MonfaselMaddRule", "MottaselMaddRule", "AaredMaddRule"].includes(rule) || seen.length < 2) continue;
    const lens = seen.map(([, n]) => n).filter(Boolean);
    if (lens.length && Math.max(...lens) - Math.min(...lens) >= 2) {
      const mean = pyRound(lens.reduce((x, y) => x + y, 0) / lens.length);
      const w = seen.reduce((best, x) => (Math.abs(x[1] - mean) > Math.abs(best[1] - mean) ? x : best), seen[0])[0];
      notes[w].push({ rule: `${rule}:uneven`, severity: "khafi", kind: "madd_uneven", pos: null, madd: rule, lengths: lens });
    }
  }

  const stops = new Set(ref.ends.slice(0, -1));
  return ref.index.map((index, k) => ({ index, stop: stops.has(k), ok: notes[k].length === 0, notes: notes[k], madd: maddHeard[k] }));
}

function count(s: string, c: string): number {
  let n = 0;
  for (const x of s) if (x === c) n++;
  return n;
}

// ── which words a breath held ───────────────────────────────────────────────

/**
 * The words a breath of `heard` most likely covered, starting from `from`
 * (where the last breath ended) or up to `back` words before it (a reciter
 * who goes back to join), or up to `skip` after it. With `open`, the breath is
 * still going: its end is not yet a stop.
 */
export function placeBreath(
  words: RawWord[],
  heard: string,
  from: number,
  { back = 4, skip = 3, open = false } = {},
): { a: number; b: number; cost: number } | null {
  const n = words.length;
  if (!heard.length || from >= n) return null;
  let best: { a: number; b: number; cost: number } | null = null;
  for (let a = Math.max(0, from - back); a <= Math.min(n - 1, from + skip); a++) {
    // One pass over the words from a with their inside forms gives the cost of every end at once.
    const head = breath(words, a, n);
    const ph = head.phonemes;
    const cols = heard.length + 1;
    let prev = new Uint32Array(cols);
    let cur = new Uint32Array(cols);
    for (let j = 0; j < cols; j++) prev[j] = j;
    const endCost = new Map<number, number>();
    const cutAt = new Map(head.spans.map(([, z], k) => [z, k + 1]));
    for (let i = 1; i <= ph.length; i++) {
      cur[0] = i;
      const c = ph.charCodeAt(i - 1);
      for (let j = 1; j < cols; j++) {
        const sub = prev[j - 1] + (c === heard.charCodeAt(j - 1) ? 0 : 1);
        const del = prev[j] + 1;
        const ins = cur[j - 1] + 1;
        cur[j] = sub < del ? (sub < ins ? sub : ins) : del < ins ? del : ins;
      }
      const k = cutAt.get(i);
      if (k !== undefined) {
        let v = cur[cols - 1];
        // a breath still going may end inside a word: the best place within it counts
        if (open) for (let j = 0; j < cols; j++) v = Math.min(v, cur[j] + (cols - 1 - j));
        endCost.set(a + k, v);
      }
      [prev, cur] = [cur, prev];
    }
    // the few best ends, measured again with their true breath forms
    const ends = [...endCost.entries()].sort((x, y) => x[1] - y[1]).slice(0, open ? 1 : 3);
    for (const [b] of ends) {
      const cost = open ? endCost.get(b)! : distance(breath(words, a, b).phonemes, heard);
      // a breath that starts somewhere other than where the last one ended has to earn it
      const moved = cost + (a === from ? 0 : 1.5);
      if (!best || moved < best.cost) best = { a, b, cost: moved };
    }
  }
  return best;
}

/**
 * A breath the reciter took without a pause long enough to hear (or the ear
 * missed): split it wherever that brings the expected script clearly closer
 * to what was heard, as `recited()` does.
 */
export function splitBreath(words: RawWord[], a: number, b: number, heard: string, margin = 3, back = 4): [number, number][] {
  const cache = new Map<string, string>();
  const script = (x: number, y: number) => {
    const key = `${x}:${y}`;
    if (!cache.has(key)) cache.set(key, breath(words, x, y).phonemes);
    return cache.get(key)!;
  };
  const cost = (parts: [number, number][]) => distance(parts.map(([x, y]) => script(x, y)).join(""), heard);
  let parts: [number, number][] = [[a, b]];
  let best = cost(parts);
  for (let round = 0; round < 6; round++) {
    let found: { c: number; parts: [number, number][] } | null = null;
    parts.forEach(([x, y], i) => {
      for (let k = x + 1; k < y; k++) {
        for (let j = Math.max(x + 1, k - back); j <= k; j++) {
          const next: [number, number][] = [...parts.slice(0, i), [x, k], [j, y], ...parts.slice(i + 1)];
          const c = cost(next);
          if (!found || c < found.c) found = { c, parts: next };
        }
      }
    });
    if (!found || (found as { c: number }).c > best - margin) break;
    best = (found as { c: number }).c;
    parts = (found as { parts: [number, number][] }).parts;
  }
  return parts;
}
