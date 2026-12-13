"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, type LocaleId } from "@/lib/i18n";
import { DEFAULT_SETTINGS, useSettings } from "@/lib/store/settings";
import { PRINTS, PRINT_WORDS, isIndoPak, type PrintId } from "@/lib/quran/prints";
import { PrintSample } from "@/components/mushaf/PrintSample";
import { GLOSS_LANGUAGES, RECITERS_BY_MASJID, IMAM_OF, isIndoPakHand, type ArabicFontId } from "@/lib/quran/resources";
import { audioUrl, fetchEditionNames, fetchRecitation } from "@/lib/quran/api";
import { useCatalogue, useTranslationShelf } from "@/components/translations/useTranslationShelf";
import type { Edition, Shelf } from "@/lib/quran/translations";
import type { QariId } from "@/lib/audio/qari";
import styles from "./Welcome.module.css";

/*
 * The choices the welcome asks for after the language and the light: the
 * muṣḥaf, the reciter, and the translation. Each is the setting itself, made
 * here as it would be made on the settings page, so Skip at any point keeps
 * what was chosen and leaves the rest as it was.
 *
 * Nothing here is written in English for a reader who chose another language:
 * the reciters are named in Arabic, the translations by the names their own
 * languages give them, and a language by what the reader's language calls it.
 */

/** What one language is called in another, from the device's own tables. */
export function languageName(id: string, inLocale: LocaleId, fallback: string): string {
  try {
    const name = new Intl.DisplayNames([inLocale], { type: "language" }).of(id);
    // A language the device has no name for comes back as its code.
    return name && name.toLowerCase() !== id.toLowerCase() ? name : fallback;
  } catch {
    return fallback;
  }
}

// ── the muṣḥaf ──────────────────────────────────────────────────────────────

/**
 * The hand that comes with a print, for a reader choosing at the start the
 * muṣḥaf they know: an IndoPak print brings the IndoPak hand to the reader and
 * the muṣḥaf view, and a Madinah print takes it away again. Any other hand the
 * reader has chosen on the settings page is theirs, and stays.
 */
function handFor(print: PrintId, hand: ArabicFontId): ArabicFontId {
  if (isIndoPak(print)) return "indopak";
  return isIndoPakHand(hand) ? DEFAULT_SETTINGS.arabicFont : hand;
}

export function PrintChoice() {
  const { t } = useLocale();
  const { settings, update } = useSettings();
  return (
    <div className={styles.list} role="radiogroup" aria-label={t("print.title")}>
      {PRINTS.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={settings.print === p.id}
          className={`${styles.choice} ${styles.printChoice}`}
          data-on={settings.print === p.id ? "" : undefined}
          onClick={() => update({ print: p.id, arabicFont: handFor(p.id, settings.arabicFont) })}
        >
          <span className={styles.choiceLamp} aria-hidden="true" />
          <span className={styles.printText}>
            <span className={styles.printName}>{t(PRINT_WORDS[p.id].name)}</span>
            <span className={styles.printDetail}>{t(PRINT_WORDS[p.id].detail)}</span>
          </span>
          <PrintSample print={p.id} className={styles.printSample} />
        </button>
      ))}
    </div>
  );
}

// ── the reciter ─────────────────────────────────────────────────────────────

/**
 * The voice a word is heard in (the tajweed panel, By heart) where the same
 * reciter has one: chosen once, he is heard everywhere.
 */
const WORD_VOICE: Partial<Record<number, QariId>> = {
  7: "afasy",
  2: "abdul-basit",
  6: "husary",
  12: "husary-muallim",
  9: "minshawi",
  11: "tablawi",
};

/** The ayah each reciter is heard in when his name is pressed: al-Fātiḥah 1:2. */
const SAMPLE_AYAH = 1;

export function ReciterChoice({ active }: { active: boolean }) {
  const { t, locale, arabicScript } = useLocale();
  const { settings, update } = useSettings();
  const [playing, setPlaying] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const asked = useRef(0);

  /** Silence: what is playing is paused, and what is on its way is not played. */
  const hush = () => {
    asked.current += 1;
    audio.current?.pause();
    audio.current = null;
  };
  const stop = () => {
    hush();
    setPlaying(null);
  };

  // A voice stops when its step is left, and when the welcome is. Its bars
  // are put down by the pause itself (`onpause` below).
  useEffect(() => {
    if (!active) hush();
  }, [active]);
  useEffect(() => hush, []);

  const hear = async (id: number) => {
    stop();
    const ask = asked.current;
    setPlaying(id);
    const done = () => setPlaying((p) => (p === id ? null : p));
    try {
      const verses = await fetchRecitation(1, id);
      const url = verses[SAMPLE_AYAH]?.audio?.url;
      if (!url || ask !== asked.current) return done();
      const a = new Audio(audioUrl(url));
      audio.current = a;
      a.onended = done;
      a.onerror = done;
      a.onpause = done;
      await a.play();
    } catch {
      if (ask === asked.current) done();
    }
  };

  const choose = (id: number) => {
    const voice = WORD_VOICE[id];
    update(voice ? { reciterId: id, qari: voice } : { reciterId: id });
    if (playing === id) stop();
    else void hear(id);
  };

  // Arabic-script readers read the reciters' own names; the rest, the names
  // in Latin letters.
  const arabicNames = arabicScript;
  return (
    <div className={styles.list} role="radiogroup" aria-label={t("welcome.reciter.title")}>
      {RECITERS_BY_MASJID.map((r) => {
        const name = arabicNames ? r.labelArabic : r.label;
        return (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={settings.reciterId === r.id}
            aria-label={[name, r.imam && t(IMAM_OF[r.imam]), t("welcome.reciter.hear", { name })].filter(Boolean).join(" · ")}
            className={styles.choice}
            data-on={settings.reciterId === r.id ? "" : undefined}
            onClick={() => choose(r.id)}
          >
            <span className={styles.choiceLamp} aria-hidden="true" />
            <span className={styles.choiceLabel} data-script={arabicNames ? "arabic" : "latin"} lang={arabicNames ? "ar" : locale}>
              {name}
            </span>
            <span className={styles.hear} data-playing={playing === r.id ? "" : undefined} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {r.imam && <span className={styles.choiceSub}>{t(IMAM_OF[r.imam])}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ── the translation ─────────────────────────────────────────────────────────

/**
 * Names the corpus gives only in English, for translations into languages
 * this site speaks: how their own readers know them.
 */
const OWN_NAMES: Record<number, string> = {
  29: "حسین تاجی گله‌داری",
  135: "اسلام‌هاوس",
  118: "زکریا عبدالسلام",
  819: "مولانا وحید الدین خان",
  831: "ابو الاعلیٰ مودودی (رومن اردو)",
};

/** The translation most readers of a language know, to begin a new reader with. */
const BEST_KNOWN: Partial<Record<LocaleId, number>> = { ur: 234 };

/** The site's languages, as the corpus names its shelves. */
const SHELF_OF: Partial<Record<LocaleId, string>> = {
  en: "english",
  ur: "urdu",
  ps: "pashto",
  fa: "persian",
  es: "spanish",
};

/** The first-visit choice is made once, however often the step is come back to. */
let defaulted = false;

/**
 * `fresh`: a reader with no settings from before, whose translation is still
 * the site's default. They are given a translation into their own language,
 * or for an Arabic reader none, which is then theirs to change.
 */
export function TranslationChoice({ fresh }: { fresh: boolean }) {
  const { t, locale } = useLocale();
  const { settings, update } = useSettings();
  const { catalogue, failed, retry } = useCatalogue();
  const { lead } = useTranslationShelf();
  const [others, setOthers] = useState(false);
  const [names, setNames] = useState<Map<number, string>>(new Map());

  const own = useMemo(() => catalogue?.shelves.find((s) => s.key === SHELF_OF[locale]) ?? null, [catalogue, locale]);

  // The translations into the reader's own language, by the names it gives them.
  useEffect(() => {
    if (!own?.iso || own.key === "english") return;
    let alive = true;
    fetchEditionNames(own.iso, own.key).then(
      (found) => alive && setNames(found),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [own]);

  useEffect(() => {
    if (!fresh || defaulted || !catalogue) return;
    defaulted = true;
    if (locale === "ar") {
      update({ showTranslation: false });
      return;
    }
    if (!own || own.editions.some((e) => e.id === settings.translationIds[0])) return;
    // The one most readers of the language know; else the first written in
    // its own script, never one of it in Latin letters.
    const first =
      own.editions.find((e) => e.id === BEST_KNOWN[locale]) ?? own.editions.find((e) => !/roman/i.test(e.name)) ?? own.editions[0];
    // Their language's translation in place of the site's English default.
    if (first) update({ translationIds: [first.id], showTranslation: true });
  }, [fresh, catalogue, own, locale, update, settings.translationIds]);

  const nameOf = (e: Edition) => names.get(e.id) ?? OWN_NAMES[e.id] ?? e.name;
  const reading = settings.showTranslation ? settings.translationIds[0] : null;
  const choose = (id: number) => {
    lead(id);
    if (!settings.showTranslation) update({ showTranslation: true });
  };

  const rest = useMemo(
    () => (catalogue ? catalogue.shelves.filter((s) => s !== own).sort((a, b) => shelfName(a, locale).localeCompare(shelfName(b, locale), locale)) : []),
    [catalogue, own, locale],
  );

  return (
    <div className={styles.list}>
      <div role="radiogroup" aria-label={t("welcome.translation.title")} className={styles.group}>
        {/* For an Arabic reader the Qur'an is read in its own words. */}
        <button
          type="button"
          role="radio"
          aria-checked={reading === null}
          className={styles.choice}
          data-on={reading === null ? "" : undefined}
          onClick={() => update({ showTranslation: false })}
        >
          <span className={styles.choiceLamp} aria-hidden="true" />
          <span className={styles.choiceLabel}>{t("welcome.translation.none")}</span>
          <span className={styles.choiceSub}>{t("welcome.translation.noneNote")}</span>
        </button>

        {!catalogue && !failed && <p className={styles.waiting} aria-busy="true" />}
        {failed && (
          <p className={styles.listNote}>
            {t("welcome.translation.failed")}{" "}
            <button type="button" className={styles.textButton} onClick={retry}>
              {t("common.tryAgain")}
            </button>
          </p>
        )}

        {own?.editions.map((e) => (
          <EditionButton key={e.id} edition={e} name={nameOf(e)} on={reading === e.id} onChoose={choose} />
        ))}

        {/* A translation into another language than the site's, chosen already, is shown where it can be seen. */}
        {reading !== null && catalogue && !own?.editions.some((e) => e.id === reading) && catalogue.byId.get(reading) && (
          <EditionButton edition={catalogue.byId.get(reading)!} name={catalogue.byId.get(reading)!.name} on onChoose={choose} />
        )}
      </div>

      {catalogue && (
        <details className={styles.more} open={others} onToggle={(e) => setOthers((e.target as HTMLDetailsElement).open)}>
          <summary>{t("welcome.translation.others")}</summary>
          {others &&
            rest.map((shelf) => (
              <div key={shelf.key} className={styles.shelf} role="radiogroup" aria-label={shelfName(shelf, locale)}>
                <h3 className={styles.shelfName}>{shelfName(shelf, locale)}</h3>
                {shelf.editions.map((e) => (
                  <EditionButton key={e.id} edition={e} name={e.name} on={reading === e.id} onChoose={choose} />
                ))}
              </div>
            ))}
        </details>
      )}

      <MeaningsChoice />
    </div>
  );
}

function shelfName(shelf: Shelf, locale: LocaleId): string {
  return shelf.iso ? languageName(shelf.iso, locale, shelf.native || shelf.label) : shelf.native || shelf.label;
}

function EditionButton({ edition, name, on, onChoose }: { edition: Edition; name: string; on: boolean; onChoose: (id: number) => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      className={styles.choice}
      data-on={on ? "" : undefined}
      onClick={() => onChoose(edition.id)}
    >
      <span className={styles.choiceLamp} aria-hidden="true" />
      <span className={styles.choiceLabel} lang={edition.iso || undefined} data-script={/[؀-ۿ]/.test(name) ? "arabic" : "latin"}>
        {name}
      </span>
    </button>
  );
}

/** The language the meaning under each word is given in. */
function MeaningsChoice() {
  const { t, locale } = useLocale();
  const { settings, update } = useSettings();
  const on = settings.showWbw;
  return (
    <div className={styles.meanings} role="radiogroup" aria-label={t("welcome.meanings")}>
      <h3 className={styles.shelfName}>{t("welcome.meanings")}</h3>
      <div className={styles.pills}>
        <button type="button" role="radio" aria-checked={!on} className={styles.pill} data-on={!on ? "" : undefined} onClick={() => update({ showWbw: false })}>
          {t("welcome.meanings.off")}
        </button>
        {GLOSS_LANGUAGES.map((g) => {
          const chosen = on && settings.glossLanguage === g.id;
          // Called what the reader's language calls it, with its own name where
          // that is a different word.
          const called = languageName(g.id, locale, g.label);
          return (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              className={styles.pill}
              data-on={chosen ? "" : undefined}
              onClick={() => update({ showWbw: true, glossLanguage: g.id })}
            >
              {called}
            </button>
          );
        })}
      </div>
    </div>
  );
}
