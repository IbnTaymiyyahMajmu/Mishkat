"use client";

import { useEffect, useMemo, useState } from "react";
import type { Verse } from "@/lib/quran/types";
import { plainText } from "@/lib/text";
import { passage } from "@/lib/ulum/books";
import { fetchMorph, lemmaOf, rootOf, tags, type SurahMorph } from "@/lib/ulum/corpus";
import { readJadwal, waznOf, type Jadwal } from "@/lib/ulum/read";
import { citations, local, type Read, type Sentence, type StudyCtx, type StudyWord } from "./study";

/**
 * What the study of an ayah stands on, read once and handed to every section.
 *
 * Every section is the books of a science, read on this ayah and set out — the
 * grammarians' parsing under the words they parse, the readings over the words
 * they are read on, the reports under the phrase they explain — and nothing in
 * it is the site's own claim about the ayah. A sentence about the language is
 * a book's sentence, in its own Arabic, under its own name. What is the site's
 * own is the arrangement, the counts, and the English names of the
 * grammarians' terms (`terms.ts`).
 *
 * Nothing is fetched until a section that needs it is open (`wanted`): reading
 * one work of tafsir should not cost the corpus and a book of iʿrāb.
 */

/** The sentence the page is grouped by, from the sentences al-Ṣāfī gives no place in the iʿrāb. */
function buildSentences(words: Omit<StudyWord, "j">[], jadwal: { j: Jadwal; read: Read } | null): Sentence[] {
  const n = words.length;
  const starts = new Map<number, Sentence["jumla"]>();
  if (jadwal) {
    for (const jumla of jadwal.j.jumal) {
      if (!jumla.main) continue;
      const l = local(jumla.at, jadwal.read, n);
      if (!l || jumla.at!.from < jadwal.read.at0) continue;
      if (!starts.has(l.from)) starts.set(l.from, jumla);
    }
  }
  const firsts = [...starts.keys()].sort((a, b) => a - b);
  if (!firsts.length || firsts[0] !== 1) firsts.unshift(1);
  return firsts.map((from, k) => {
    const to = (firsts[k + 1] ?? n + 1) - 1;
    return { n: k + 1, from, to, jumla: starts.get(from) ?? null, kind: kindOf(words.slice(from - 1, to)) };
  });
}

/**
 * Nominal or verbal, by the grammarians' rule: what the sentence opens with
 * once the particles before it are set aside — a verb, or anything else.
 */
function kindOf(words: Omit<StudyWord, "j">[]): "nominal" | "verbal" {
  for (const w of words) {
    for (const seg of w.segs) {
      const a = tags(seg[2]);
      if (a.includes("PREF")) continue;
      if (seg[1] === "V") return "verbal";
      if (seg[1] === "N") return "nominal";
      // An inna or its sisters makes the sentence after it nominal.
      if (a.some((t) => t.startsWith("FAM:إِنّ"))) return "nominal";
      break; // a particle standing alone; read on to the next word
    }
  }
  return "nominal";
}

export type JadwalRead = { j: Jadwal; read: Read } | null;

export function useAyahStudy({
  verseKey: key,
  verse: v,
  total,
  word,
  pick,
  scholar,
  seen,
  wanted,
}: {
  verseKey: string;
  /** The ayah with its words, or null while it is fetched or where it could not be. */
  verse: Verse | null;
  /** How many ayat the surah has. */
  total: number;
  /** The word in hand, from 1. */
  word: number;
  pick: (i: number) => void;
  scholar: boolean;
  /** Whether a section has come into view, which is what starts its drawing. */
  seen: (id: string) => boolean;
  wanted: boolean;
}) {
  const [surah, ayah] = key.split(":").map(Number);
  const [morph, setMorph] = useState<{ surah: number; m: SurahMorph } | null>(null);
  const [jadwal, setJadwal] = useState<{ key: string; j: Jadwal; read: Read } | null>(null);
  const [failed, setFailed] = useState(0);
  const [booksDown, setBooksDown] = useState<string | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    fetchMorph(surah)
      .then((m) => alive && setMorph({ surah, m }))
      .catch(() => alive && setFailed(surah));
    return () => {
      alive = false;
    };
  }, [surah, wanted]);

  const m = morph?.surah === surah ? morph.m : null;
  useEffect(() => {
    if (!m || !wanted) return;
    let alive = true;
    passage("aljadwal", surah, ayah)
      .then((p) => {
        if (!alive) return;
        if (!p) {
          setJadwal(null);
          return;
        }
        const words: string[] = [];
        let at0 = 0;
        for (let a = p.from; a <= p.to; a++) {
          if (a === ayah) at0 = words.length;
          for (const segs of m.ayat[a - 1] ?? []) words.push(segs.map(([f]) => f).join(""));
        }
        const read: Read = { loading: false, failed: false, p, words, at0 };
        setJadwal({ key, j: readJadwal(p.text, words), read });
      })
      .catch(() => {
        if (!alive) return;
        setJadwal(null);
        setBooksDown(key);
      });
    return () => {
      alive = false;
    };
  }, [m, surah, ayah, key, wanted]);

  const jd: JadwalRead = jadwal?.key === key ? jadwal : null;

  const words: StudyWord[] = useMemo(() => {
    if (!m) return [];
    const corpus = m.ayat[ayah - 1] ?? [];
    const shown = (v?.words ?? []).filter((w) => w.char_type_name === "word");
    const base = corpus.map((segs, k) => ({
      i: k + 1,
      ar: shown[k]?.text_uthmani ?? segs.map(([f]) => f).join(""),
      tr: shown[k]?.transliteration?.text ?? "",
      en: shown[k]?.translation?.text ?? "",
      segs,
      root: rootOf(segs),
      lemma: lemmaOf(segs),
    }));
    const sentences = buildSentences(base, jd);
    return base.map((w) => ({ ...w, j: sentences.find((s) => s.from <= w.i && w.i <= s.to)?.n ?? 1 }));
  }, [m, ayah, v, jd]);

  const sentences = useMemo(() => (words.length ? buildSentences(words, jd) : []), [words, jd]);

  const sel = Math.max(1, Math.min(words.length || 1, word || 1));
  const cur = words[sel - 1];
  const sentence = sentences.find((s) => cur && s.from <= cur.i && cur.i <= s.to) ?? sentences[0];
  const translation = plainText(v?.translations?.[0]?.text ?? "");

  // A fresh colophon for every ayah. Made here rather than cleared in an
  // effect, because the sections' own effects run first and would be wiped.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new one for each ayah
  const cited = useMemo(() => citations(), [key]);

  const ctx: StudyCtx | null = useMemo(() => {
    if (!m || !cur || !sentence) return null;
    return {
      key,
      surah,
      ayah,
      total,
      words,
      sentences,
      sel,
      pick,
      cur,
      sentence,
      scholar,
      booksDown: booksDown === key,
      morph: m,
      translation,
      seen,
      cite: cited.cite,
    };
  }, [m, cur, sentence, key, surah, ayah, total, words, sentences, sel, pick, scholar, booksDown, translation, seen, cited]);

  /** The pattern the word is weighed by, where al-Ṣāfī weighs it. */
  const wazn = useMemo(() => {
    if (!jd || !cur) return "";
    const r = jd.j.sarf.find((x) => {
      const l = local(x.at, jd.read, words.length);
      return l && l.from <= cur.i && cur.i <= l.to;
    });
    return r ? (waznOf(r.text) ?? "") : "";
  }, [jd, cur, words.length]);

  return { ctx, jd, wazn, cited, failed: failed === surah };
}
