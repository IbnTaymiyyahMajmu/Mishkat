"use client";

import { useEffect, useState } from "react";
import { fetchHadith, fetchSunnahIndex, sunnahFile, type Hadith } from "./data";
import { SAHIHAYN } from "./names";

/**
 * Takhrīj: where each hadith the tafsirs bring stands in the site's copy of
 * sunnah.com, as `scripts/build-takhrij.mjs` found it (public/sunnah/takhrij).
 *
 * Each report a commentator gives of what the Prophet ﷺ said or did is marked
 * where it ends with what was found for it:
 *
 *   f  found — the collections it stands in, a hadith of each;
 *   n  near — one hadith with some of its words in the same order. Often the
 *      same hadith in other words, often not: it is offered to be compared,
 *      never shown as found;
 *   x  not found in the collections held. That is not a grading: most of
 *      Aḥmad's Musnad, al-Ṭabarānī, al-Ḥākim, al-Bayhaqī and the rest are not
 *      held, and a report told in other words than a collection's is missed.
 *
 * Beside it, what the author says of where it is («رواه مسلم»), and what his
 * editor says in the note after it, each as its own voice; the page says
 * whether the copy finds it there.
 *
 * The files are made from one build of the copy and keep its numbering of
 * the hadith, so they are used only with that build: an index from another
 * is treated as no index at all.
 */

export type Standing = "f" | "n" | "x";
/** Where a report ends in a passage and what was found for it. */
export type Mark = [para: number, start: number, end: number, st: Standing, ids: number[], au: string, ed: string];

export interface WorkStats {
  reports: number;
  found: number;
  near: number;
  none: number;
  /** Found, in al-Bukhārī or Muslim. */
  sahihayn: number;
  /** Found elsewhere only, and al-Albānī grades it sound there. */
  sound: number;
  /** Found elsewhere only, and al-Albānī grades it weak there. */
  weak: number;
  otherFound: number;
  /** The author names a collection the copy holds. */
  attributed: number;
  /** …and it was found there. */
  confirmed: number;
  /** …and it was found, but not there. */
  elsewhere: number;
  /** …and it was not found. */
  unmatched: number;
  /** The author names only books the copy does not hold. */
  notHeld: number;
}

export interface TakhrijIndex {
  v: number;
  built: string;
  /** The build of the copy it was made from. */
  sunnah: string;
  backChunk: number;
  /** How many ayat to a file of ayah/. */
  ayahBlock: number;
  /** Their ids on tafsir.app, which the other files number. */
  works: string[];
  stats: Record<string, WorkStats>;
  total: WorkStats;
  gold: { items: number; right: number; sameHadithElsewhere: number; wrong: number; near: number; missed: number; notReached: number } | null;
  ayat: number;
}

/** A work bringing a report on an ayah: [work, first ayah of its passage, last, 1 where it was only near]. */
export type By = [work: number, from: number, to: number, near?: 1];
/** On one ayah: the hadith found (each once), those only near, and the reports found nowhere. */
export type AyahTakhrij = [found: [ids: number[], by: By[], au: string][], near: [id: number, by: By[], text: string][], none: [text: string, by: By[], au: string][]];
/** Where a hadith is brought: [work, surah, first ayah of the passage, last]. */
export type Brought = [work: number, surah: number, from: number, to: number];

const FORMAT = 1;

let asking: Promise<TakhrijIndex | null> | null = null;

export function fetchTakhrijIndex(): Promise<TakhrijIndex | null> {
  asking ??= Promise.all([sunnahFile<TakhrijIndex>("takhrij/index.json"), fetchSunnahIndex()])
    .then(([t, s]) => (t.v === FORMAT && t.sunnah === s.built ? t : null))
    .catch(() => {
      asking = null;
      return null;
    });
  return asking;
}

export async function fetchWorkMarks(work: string): Promise<Record<string, Mark[]>> {
  const index = await fetchTakhrijIndex();
  if (!index?.works.includes(work)) return {};
  return (await sunnahFile<{ marks: Record<string, Mark[]> }>(`takhrij/w/${work}.json.gz`)).marks;
}

export async function fetchAyahTakhrij(surah: number, ayah: number): Promise<AyahTakhrij | null> {
  const index = await fetchTakhrijIndex();
  if (!index) return null;
  const k = Math.floor((ayah - 1) / index.ayahBlock);
  // A block where no work brings a hadith is not written at all.
  const file = await sunnahFile<{ first: number; ayat: (AyahTakhrij | 0)[] }>(`takhrij/ayah/${surah}-${k}.json.gz`).catch(() => null);
  return file?.ayat[ayah - file.first] || [[], [], []];
}

export async function fetchBroughtOn(id: number): Promise<Brought[]> {
  const index = await fetchTakhrijIndex();
  if (!index) return [];
  const chunk = Math.floor(id / index.backChunk);
  const file = await sunnahFile<Record<string, Brought[]>>(`takhrij/back/${chunk}.json.gz`).catch(() => ({}) as Record<string, Brought[]>);
  return file[id] ?? [];
}

/** The tafsir.app id of a work of the library ("app:qurtubi" → "qurtubi"), where it is one. */
export const appId = (workId: string) => (workId.startsWith("app:") ? workId.slice(4) : null);

// ── what the author names ───────────────────────────────────────────────────

/**
 * The books an author or his editor may say a report is in, by the letter the
 * build gives each: lower case for those the copy holds, upper case for those
 * it does not. Aḥmad is held only in part (1,359 of his some 27,000), so a
 * report he is named for and the copy does not find is no surprise.
 */
export const NAMED_HELD: Record<string, string> = { b: "bukhari", m: "muslim", d: "abudawud", t: "tirmidhi", n: "nasai", j: "ibnmajah", a: "ahmad" };
export const NAMED_NOT_HELD: Record<string, [latin: string, arabic: string]> = {
  M: ["Mālik", "مالك"],
  T: ["al-Ṭabarānī", "الطبراني"],
  H: ["al-Ḥākim", "الحاكم"],
  B: ["al-Bayhaqī", "البيهقي"],
  Q: ["al-Dāraquṭnī", "الدارقطني"],
  I: ["Ibn Ḥibbān", "ابن حبان"],
  K: ["Ibn Khuzayma", "ابن خزيمة"],
  D: ["al-Dārimī", "الدارمي"],
  Y: ["Abū Yaʿlā", "أبو يعلى"],
  Z: ["al-Bazzār", "البزار"],
  R: ["ʿAbd al-Razzāq", "عبد الرزاق"],
  S: ["Ibn Abī Shayba", "ابن أبي شيبة"],
  W: ["Ibn Mardawayh", "ابن مردويه"],
  A: ["Ibn Abī Ḥātim", "ابن أبي حاتم"],
  J: ["Ibn Jarīr", "ابن جرير"],
  F: ["Saʿīd ibn Manṣūr", "سعيد بن منصور"],
  N: ["Ibn al-Mundhir", "ابن المنذر"],
  U: ["Abū Nuʿaym", "أبو نعيم"],
  E: ["Ibn ʿAdī", "ابن عدي"],
};

/** What the copy makes of what was named: there, elsewhere, or not found. */
export type Verdict = { held: string[]; there: string[]; missing: string[]; notHeld: string[] };

export function verdictOf(codes: string, found: string[]): Verdict | null {
  if (!codes) return null;
  const held = [...new Set([...codes].filter((c) => NAMED_HELD[c]).map((c) => NAMED_HELD[c]))];
  const notHeld = [...new Set([...codes].filter((c) => NAMED_NOT_HELD[c]))];
  if (!held.length && !notHeld.length) return null;
  return { held, there: held.filter((c) => found.includes(c)), missing: held.filter((c) => !found.includes(c)), notHeld };
}

// ── the classical letters ───────────────────────────────────────────────────

/**
 * The letters a takhrīj writes for the collections, as al-Suyūṭī set them in
 * al-Jāmiʿ al-ṣaghīr and al-Albānī kept them in his Ṣaḥīḥ and Ḍaʿīf al-Jāmiʿ:
 * خ al-Bukhārī, م Muslim, ق the two together, د Abū Dāwūd, ت al-Tirmidhī,
 * ن al-Nasāʾī, هـ Ibn Mājah, حم Aḥmad's Musnad, خد al-Bukhārī's al-Adab
 * al-mufrad. The books that gather hadith from those, which have no letter of
 * their own there, are given by a word of their name.
 */
export const SIGLA: Record<string, string> = {
  bukhari: "خ",
  muslim: "م",
  abudawud: "د",
  tirmidhi: "ت",
  nasai: "ن",
  ibnmajah: "هـ",
  ahmad: "حم",
  adab: "خد",
  malik: "ط",
  shamail: "الشمائل",
  mishkat: "المشكاة",
  riyadussalihin: "الرياض",
  bulugh: "البلوغ",
  nawawi40: "الأربعون",
  forty: "الأربعينات",
  hisn: "الحصن",
  virtues: "الفضائل",
  thulathiyyat: "الثلاثيات",
  qudsi40: "القدسية",
  shahwaliullah40: "الأربعون",
};
export const BOTH_SIGLUM = "ق";

/** How a hadith of a collection stands, for the colour of its letter: as the collection is, or by al-Albānī. */
export type Light = "sahih" | "sound" | "weak" | "plain";

export function lightOf(h: Hadith): Light {
  if (SAHIHAYN.has(h.collection)) return "sahih";
  const g = h.grades.find((x) => x[0] === "albani");
  if (!g) return "plain";
  return g[3] === "s" ? "sound" : g[3] === "w" || g[3] === "m" ? "weak" : "plain";
}

/** The letters of a report's takhrīj, al-Bukhārī and Muslim together as one where both have it. */
export function siglaOf(hadith: Hadith[]): { siglum: string; light: Light; collections: string[] }[] {
  const keys = hadith.map((h) => h.collection);
  const out: { siglum: string; light: Light; collections: string[] }[] = [];
  const both = keys.includes("bukhari") && keys.includes("muslim");
  if (both) out.push({ siglum: BOTH_SIGLUM, light: "sahih", collections: ["bukhari", "muslim"] });
  for (const h of hadith) {
    if (both && SAHIHAYN.has(h.collection)) continue;
    out.push({ siglum: SIGLA[h.collection] ?? h.collection, light: lightOf(h), collections: [h.collection] });
  }
  return out;
}

// ── hooks ───────────────────────────────────────────────────────────────────

/** The marks of one work's passage, and every hadith they name; null until read, or where there are none. */
export function usePassageTakhrij(workId: string, surah: number, from: number | null, enabled: boolean) {
  const id = appId(workId);
  const key = `${id}|${surah}:${from}`;
  const [held, setHeld] = useState<{ key: string; marks: Mark[]; hadith: Map<number, Hadith> } | null>(null);
  useEffect(() => {
    if (!enabled || !id || from === null) return;
    let alive = true;
    (async () => {
      const all = await fetchWorkMarks(id);
      const marks = all[`${surah}:${from}`] ?? [];
      const hadith = marks.length ? await fetchHadith([...new Set(marks.flatMap((m) => m[4]))]) : new Map<number, Hadith>();
      if (alive) setHeld({ key, marks, hadith });
    })().catch(() => alive && setHeld({ key, marks: [], hadith: new Map() }));
    return () => {
      alive = false;
    };
  }, [key, id, surah, from, enabled]);
  return held?.key === key && held.marks.length ? held : null;
}
