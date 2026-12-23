"use client";

import { useEffect, useMemo, useState } from "react";
import type { LexiconEntry, RootProfile, RootVerse, Segment } from "@/lib/quran/types";
import { fetchOccurrences } from "@/lib/quran/api";
import { fetchAyahMorphology, fetchLexicon, fetchRoot, fetchRootVerses } from "@/lib/quran/lexicon";
import { stripDiacritics } from "@/lib/text";

/**
 * What the lexicons and the corpus hold on one word: its segments, and — where
 * it has a root — the root's profile, the lexicons with an entry on it, and the
 * ayat that carry it. Read once for the word and handed to its sections, which
 * between them ask for the same root four ways.
 */

/** A slot answers only for the thing it was fetched for. */
type Slot<T> = { key: string; value: T } | undefined;
const stamped = <T,>(s: Slot<T>, key: string): T | undefined => (s && s.key === key ? s.value : undefined);

export interface WordRoot {
  /** The word's segments: undefined while they are read, null where the corpus has none. */
  parts: Segment[] | null | undefined;
  /** As the lexicons address the root, in Buckwalter; "" for a word that has none. */
  rootKey: string;
  rootSpaced: string;
  profile: RootProfile | null | undefined;
  lexicons: LexiconEntry[] | undefined;
  occurrences: { verses: RootVerse[]; total: number } | undefined;
  /** In how many ayat this exact form stands. */
  formCount: number | undefined;
  more: () => void;
  fetchingMore: boolean;
}

export function useWordRoot(verseKey: string, position: number, form: string, wanted: boolean): WordRoot {
  const target = `${verseKey}:${position}`;
  const [segments, setSegments] = useState<Slot<Segment[] | null>>();
  const [root, setRoot] = useState<Slot<RootProfile | null>>();
  const [works, setWorks] = useState<Slot<LexiconEntry[]>>();
  const [spread, setSpread] = useState<Slot<{ verses: RootVerse[]; total: number }>>();
  const [sameForm, setSameForm] = useState<Slot<number>>();
  const [fetchingMore, setFetchingMore] = useState(false);

  useEffect(() => {
    if (!wanted || !position) return;
    let alive = true;
    fetchAyahMorphology(verseKey)
      .then((words) => alive && setSegments({ key: target, value: words.find((w) => w.position === position)?.segments ?? null }))
      .catch(() => alive && setSegments({ key: target, value: null }));
    return () => {
      alive = false;
    };
  }, [verseKey, position, target, wanted]);

  const parts = stamped(segments, target);
  const stem = parts?.find((s) => s.rootKey);
  const rootKey = stem?.rootKey ?? "";

  useEffect(() => {
    if (!rootKey) return;
    let alive = true;
    fetchRoot(rootKey)
      .then((r) => alive && setRoot({ key: rootKey, value: r }))
      .catch(() => alive && setRoot({ key: rootKey, value: null }));
    fetchLexicon(rootKey)
      .then((rows) => alive && setWorks({ key: rootKey, value: rows }))
      .catch(() => alive && setWorks({ key: rootKey, value: [] }));
    fetchRootVerses(rootKey)
      .then((p) => alive && setSpread({ key: rootKey, value: p }))
      .catch(() => alive && setSpread({ key: rootKey, value: { verses: [], total: 0 } }));
    return () => {
      alive = false;
    };
  }, [rootKey]);

  // How often this exact form occurs, as against how often the root does. The
  // two numbers together are the interesting thing: رَبِّ is one shape of a root
  // that takes many, and the gap between the counts is that fact.
  const bare = useMemo(() => stripDiacritics(form), [form]);
  useEffect(() => {
    if (!wanted || !bare) return;
    let alive = true;
    fetchOccurrences(bare, 1)
      .then((r) => alive && setSameForm({ key: bare, value: r.total }))
      .catch(() => alive && setSameForm({ key: bare, value: 0 }));
    return () => {
      alive = false;
    };
  }, [bare, wanted]);

  const occurrences = stamped(spread, rootKey);
  const more = () => {
    if (!occurrences || fetchingMore) return;
    setFetchingMore(true);
    fetchRootVerses(rootKey, occurrences.verses.length)
      .then((p) => setSpread({ key: rootKey, value: { verses: [...occurrences.verses, ...p.verses], total: p.total } }))
      .catch(() => undefined)
      .finally(() => setFetchingMore(false));
  };

  return {
    parts,
    rootKey,
    rootSpaced: stem?.rootSpaced ?? "",
    profile: stamped(root, rootKey),
    lexicons: stamped(works, rootKey),
    occurrences,
    formCount: stamped(sameForm, bare),
    more,
    fetchingMore,
  };
}
