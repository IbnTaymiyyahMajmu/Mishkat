"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { useLocale } from "../i18n";
import { isLocale, localeInfo, type LocaleId } from "../i18n/locales";
import type { Intro } from "./types";

/**
 * An introduction in the reader's language.
 *
 * The introductions are written in English and the pages are exported in
 * English, so a reader who has chosen another language on the settings page is
 * sent the same page and then given their language's words for it: one file,
 * `public/intros/<language>/<surah>.json`, fetched by that reader alone. It
 * maps a place in the English — `lede`, `names.0.note`, `occasions.2.story.1`
 * — to what stands there in their language, and each string is put where the
 * English one stood. Everything that is not written is not in the file at all:
 * the numbers, the scholars' Arabic, which work said it, how a report stands.
 * A translation can change the words a reader reads and nothing else.
 *
 * The rule the translations were made to is the owner's: the meaning of every
 * word true to the English, nothing added and nothing taken away. How that is
 * checked is in scripts/intro-i18n.mjs.
 *
 * Arabic differs in three places, because an Arabic reader has the Arabic in
 * front of them already: al-Mukhtaṣar's aim is printed in his own words above
 * its English and so has no translation; the line saying what a quoted scholar
 * says sits over his own words and is left out; and so is what each name of
 * the surah means, the name itself being Arabic. In every Arabic-script
 * language the Latin spelling of a name is left out too, as the surah names
 * are everywhere else on the site.
 *
 * A file that cannot be fetched leaves the English on the page, as it was
 * before there were translations, rather than an empty one.
 */

type Strings = Record<string, string>;

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/intros`;

/** `ur/18` → its strings, or null where the file could not be had. */
const held = new Map<string, Strings | null>();
const asking = new Set<string>();
const listeners = new Set<() => void>();
let arrivals = 0;

function load(lang: LocaleId, surah: number) {
  const key = `${lang}/${surah}`;
  if (held.get(key) || asking.has(key)) return;
  asking.add(key);
  fetch(`${BASE}/${key}.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`${key}: ${res.status}`);
      return res.json() as Promise<Strings>;
    })
    .then((strings) => held.set(key, strings))
    // Remembered as missing for now, so the English is shown; asked again the
    // next time the page is opened.
    .catch(() => held.set(key, null))
    .finally(() => {
      asking.delete(key);
      arrivals += 1;
      listeners.forEach((l) => l());
    });
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};

// Asked for as soon as this file is, before the page has hydrated, so that the
// words are usually here by the time the page turns to the reader's language.
if (typeof window !== "undefined") {
  try {
    const here = /\/read\/(\d{1,3})\/about\/?$/.exec(window.location.pathname);
    const stored = JSON.parse(localStorage.getItem("mishkat.settings.v1") || "{}") as { locale?: unknown };
    if (here && isLocale(stored.locale) && stored.locale !== "en") load(stored.locale, Number(here[1]));
  } catch {
    /* private mode: asked for when the page wants it */
  }
}

/** Put each string where the English one stood. A place the English does not have is passed over. */
function apply(intro: Intro, strings: Strings): Intro {
  const out = structuredClone(intro) as unknown as Record<string, unknown>;
  for (const [path, text] of Object.entries(strings)) {
    if (typeof text !== "string") continue;
    const steps = path.split(".");
    let at: unknown = out;
    for (const step of steps.slice(0, -1)) at = at && typeof at === "object" ? (at as Record<string, unknown>)[step] : undefined;
    const last = steps[steps.length - 1];
    if (at && typeof at === "object" && typeof (at as Record<string, unknown>)[last] === "string") {
      (at as Record<string, unknown>)[last] = text;
    }
  }
  return out as unknown as Intro;
}

export interface Written {
  /** The introduction to show: the reader's language where there is a translation, else the English. */
  intro: Intro | null;
  /** What the written parts are in, for `lang` and `dir` on them. */
  lang: string;
  dir: "ltr" | "rtl";
  /** Waiting for the reader's language: the written parts are held back rather than shown in English first. */
  pending: boolean;
  /** Whether the parts an Arabic reader has in Arabic already are left out. See above. */
  arabic: boolean;
  /** Whether a name's Latin spelling is left out. */
  arabicScript: boolean;
}

const ENGLISH = { lang: "en", dir: "ltr" as const, pending: false, arabic: false, arabicScript: false };

export function useWrittenIntro(english: Intro | null, surah: number): Written {
  const { locale } = useLocale();
  useSyncExternalStore(
    subscribe,
    () => arrivals,
    () => 0,
  );
  const wanted = !!english && locale !== "en";
  const key = `${locale}/${surah}`;
  const strings = wanted ? held.get(key) : undefined;

  useEffect(() => {
    if (wanted && !held.get(key)) load(locale, surah);
  }, [wanted, key, locale, surah]);

  return useMemo(() => {
    if (!wanted || strings === null) return { intro: english, ...ENGLISH };
    const info = localeInfo(locale);
    if (strings === undefined) return { intro: english, ...ENGLISH, pending: true };
    return {
      intro: apply(english as Intro, strings),
      lang: locale,
      dir: info.dir,
      pending: false,
      arabic: locale === "ar",
      arabicScript: info.script === "arabic",
    };
  }, [wanted, strings, english, locale]);
}

/** What the written parts are in, for the pieces of the page that are drawn apart from it. */
export const WrittenLang = createContext<{ lang: string; dir: "ltr" | "rtl" }>({ lang: "en", dir: "ltr" });

export function useWrittenLang() {
  return useContext(WrittenLang);
}
