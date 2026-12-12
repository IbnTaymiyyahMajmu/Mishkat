"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { chooseLight, useLight, useSettings, type Theme } from "@/lib/store/settings";
import { useLibrary } from "@/lib/store/library";
import { useToast } from "@/components/Toast";
import { ARABIC_FONTS, GLOSS_LANGUAGES, MAX_TRANSLATIONS, RECITERS_BY_MASJID, IMAM_OF } from "@/lib/quran/resources";
import { translationName } from "@/lib/quran/translations";
import { FILED_EDITIONS, TRANSLATION_FILES } from "@/lib/quran/translationFiles";
import { TranslationLibrary } from "@/components/translations/TranslationLibrary";
import { useCatalogue } from "@/components/translations/useTranslationShelf";
import { TAFSIR_LIBRARY } from "@/lib/quran/tafsir";
import { TAFSIR_APP, TAFSIR_APP_MIRRORED_COUNT, TAFSIR_APP_WORKS } from "@/lib/quran/tafsirApp";
import { TAFSIR_CDN } from "@/lib/quran/tafsirCdn";
import { TafsirLibrary } from "@/components/tafsir/TafsirShelf";
import { useTafsirShelf } from "@/components/tafsir/useTafsirShelf";
import written from "@/content/intros-written.json";
import { LOCALES, useLocale, useT, type MessageKey } from "@/lib/i18n";
import { showWelcomeAgain } from "@/lib/store/welcome";
import { canPinLamp, pinLamp } from "@/lib/app";
import { TajweedSwatches } from "@/components/tajweed/TajweedSwatches";
import { PrintSample } from "@/components/mushaf/PrintSample";
import { PRINTS, PRINT_WORDS, isIndoPak } from "@/lib/quran/prints";
import { QARIS } from "@/lib/audio/qari";
import Link from "next/link";
import styles from "./SettingsPage.module.css";
import ulumWorks from "@/lib/quran/ulumWorks.json";

const ULUM_WORKS = ulumWorks as unknown[];

/**
 * The ayah the translations are shown rendering here, where there is no ayah
 * in front of the reader to use: "So remember Me; I will remember you." Short
 * enough to take in eight of, and translators put it eight ways.
 */
const SAMPLE_AYAH = "2:152";

const LIGHTS: { id: Theme; label: MessageKey }[] = [
  { id: "dawn", label: "light.dawn" },
  { id: "day", label: "light.day" },
  { id: "evening", label: "light.evening" },
  { id: "night", label: "light.night" },
];

const HIGHLIGHTS = [
  { id: "both", label: "settings.highlightBoth" },
  { id: "tint", label: "settings.highlightTint" },
  { id: "underline", label: "settings.highlightUnderline" },
] as const;

/** A link out to a source, for the sentences in the table that name one. */
const out = (href: string) =>
  function Out(words: string) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {words}
      </a>
    );
  };

export function SettingsPage() {
  const { settings, update, reset } = useSettings();
  const lit = useLight();
  const { notes, bookmarks, exportJson, importJson, clearAll } = useLibrary();
  const toast = useToast();
  const { t, rich, chosen, setLocale, arabicScript } = useLocale();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);


  const tafsir = useTafsirShelf();
  // Read for the names in the table of sources below: the library asks for
  // the catalogue, and this is how the table hears that it has arrived.
  useCatalogue();
  const fromCorpus = TAFSIR_LIBRARY.filter((w) => w.id.startsWith("q:")).length;

  const download = () => {
    const blob = new Blob([exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mishkat-library-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast(t("common.exported"));
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const added = importJson(await file.text(), "merge");
      toast(t("toast.imported", { notes: added.notes, bookmarks: added.bookmarks }));
    } catch {
      toast(t("toast.importFailed"));
    } finally {
      e.target.value = "";
    }
  };

  const shelved = settings.translationIds
    .map((id) => translationName(id) || t("translations.unnamed", { id }))
    .join(" · ");

  return (
    <div className="page-shell">
      <div className={styles.body}>
        <header className={styles.head}>
          <div className="kicker">{t("settings.kicker")}</div>
          <h1 className={styles.title}>{t("settings.title")}</h1>
        </header>

        {/* The language of the site's own words, and of nothing else. It is
            here and not in the bar at the top because it is a setting; and it
            is first, because a reader who cannot read the page cannot be asked
            to scroll it looking for the setting that would let them. Each
            language is named in itself, for the same reason. */}
        <Section title={t("language.title")} note={t("language.note")}>
          <div className={styles.chips}>
            {LOCALES.map((l) => (
              <Chip key={l.id} on={chosen === l.id} onClick={() => setLocale(l.id)} title={l.name}>
                <span lang={l.id}>{l.label}</span>
              </Chip>
            ))}
          </div>
        </Section>

        {/* The welcome, opened again; and in the Android app, the lamp for
            the home screen (components/welcome). */}
        <Section title={t("welcome.settingsTitle")} note={t("welcome.settingsNote")}>
          <div className={styles.chips}>
            <Chip on={false} onClick={showWelcomeAgain}>
              {t("welcome.again")}
            </Chip>
            <PinLamp />
          </div>
        </Section>

        <Section title={t("settings.translation")} note={t("settings.translationNote", { max: MAX_TRANSLATIONS })}>
          <div className={styles.tafsirLibrary}>
            <TranslationLibrary verseKey={SAMPLE_AYAH} showAyah />
          </div>
        </Section>

        <Section title={t("settings.light")} note={t("settings.lightNote")}>
          <div className={styles.chips}>
            {LIGHTS.map((light) => (
              <Chip
                key={light.id}
                on={lit === light.id}
                onClick={() => chooseLight(light.id)}
              >
                {t(light.label)}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title={t("settings.typography")}>
          <div className={styles.grid}>
            <div className="field">
              <label htmlFor="arabic-size">{t("settings.arabicSize", { px: settings.arabicSize })}</label>
              <input
                id="arabic-size"
                type="range"
                min={26}
                max={72}
                step={2}
                value={settings.arabicSize}
                onChange={(e) => update({ arabicSize: +e.target.value })}
                className={styles.range}
              />
              <div dir="rtl" className={styles.arabicSample}>
                ٱلْحَمْدُ لِلَّهِ
              </div>
            </div>

            <div className="field">
              <label htmlFor="trans-size">{t("settings.transSize", { px: settings.transSize })}</label>
              <input
                id="trans-size"
                type="range"
                min={12}
                max={26}
                step={1}
                value={settings.transSize}
                onChange={(e) => update({ transSize: +e.target.value })}
                className={styles.range}
              />
              <div className={styles.transSample} style={{ fontSize: `${settings.transSize}px` }}>
                {t("settings.transSample")}
              </div>
            </div>

            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>{t("settings.typeface")}</label>
              <div className={styles.chips}>
                {ARABIC_FONTS.map((f) => (
                  <Chip key={f.id} on={settings.arabicFont === f.id} onClick={() => update({ arabicFont: f.id })}>
                    {f.label}
                  </Chip>
                ))}
              </div>
            </div>

            {/* The printed muṣḥaf: the page view's lines, and the muṣḥaf view's hand. */}
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label id="print-label">{t("print.title")}</label>
              <p className={styles.fieldNote}>{t("print.note")}</p>
              <div className={styles.prints} role="radiogroup" aria-labelledby="print-label">
                {PRINTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.print === p.id}
                    className={styles.print}
                    data-on={settings.print === p.id ? "" : undefined}
                    onClick={() => update({ print: p.id })}
                  >
                    <span className={styles.printName}>{t(PRINT_WORDS[p.id].name)}</span>
                    <span className={styles.printDetail}>{t(PRINT_WORDS[p.id].detail)}</span>
                    <PrintSample print={p.id} className={styles.printSample} />
                  </button>
                ))}
              </div>
              <p className={styles.fieldNote}>
                {isIndoPak(settings.print) || settings.print === "madinah-1405" ? `${t("print.colourMadinah")} ` : ""}
                {t("print.later")}
              </p>
            </div>

            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="reader-width">{t("settings.width", { px: settings.readerWidth })}</label>
              <input
                id="reader-width"
                type="range"
                min={640}
                max={1100}
                step={20}
                value={settings.readerWidth}
                onChange={(e) => update({ readerWidth: +e.target.value })}
                className={styles.range}
              />
            </div>
          </div>
        </Section>

        <Section title={t("settings.wbw")}>
          <div className={styles.toggles}>
            <Toggle on={settings.showTranslit} onClick={() => update({ showTranslit: !settings.showTranslit })}>
              {t("settings.translit")}
            </Toggle>
            <Toggle on={settings.showWbw} onClick={() => update({ showWbw: !settings.showWbw })}>
              {t("settings.meanings")}
            </Toggle>
            <Toggle on={settings.showTranslation} onClick={() => update({ showTranslation: !settings.showTranslation })}>
              {t("settings.fullTranslation")}
            </Toggle>
          </div>

          {/* The meanings under the words are a translation too, and the corpus
              has them in more languages than English. */}
          <div style={{ marginTop: 22 }}>
            <div className="field">
              <label>{t("settings.meaningsIn")}</label>
            </div>
            <div className={styles.chips}>
              {GLOSS_LANGUAGES.map((g) => (
                <Chip
                  key={g.id}
                  on={settings.glossLanguage === g.id}
                  onClick={() => update({ glossLanguage: g.id })}
                  title={"name" in g ? g.name : undefined}
                >
                  <span lang={g.id}>{g.label}</span>
                </Chip>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 22 }}>
            <div className="field">
              <label>{t("settings.layout")}</label>
            </div>
            <div className={styles.chips}>
              <Chip on={settings.layout === "rows"} onClick={() => update({ layout: "rows" })}>
                {t("settings.layoutFlowing")}
              </Chip>
              <Chip on={settings.layout === "stacked"} onClick={() => update({ layout: "stacked" })}>
                {t("settings.layoutSpaced")}
              </Chip>
            </div>
          </div>

          <div style={{ marginTop: 22 }}>
            <div className="field">
              <label>{t("settings.highlight")}</label>
            </div>
            <div className={styles.chips}>
              {HIGHLIGHTS.map((h) => (
                <Chip key={h.id} on={settings.wordHighlight === h.id} onClick={() => update({ wordHighlight: h.id })}>
                  {t(h.label)}
                </Chip>
              ))}
            </div>
          </div>
        </Section>

        {/* The rules of recitation in colour, read in both the reader and the
            muṣḥaf. */}
        <Section title={t("settings.tajweed")} note={t("settings.tajweedNote")}>
          <div className={styles.toggles}>
            <Toggle on={settings.tajweed} onClick={() => update({ tajweed: !settings.tajweed })}>
              {t("settings.tajweedOn")}
            </Toggle>
          </div>
          <TajweedSwatches />

          {/* Whose voice a word is heard in, in the tajweed panel. */}
          <div style={{ marginTop: 22 }}>
            <div className="field">
              <label>{t("settings.qari")}</label>
            </div>
            <div className={styles.chips}>
              {QARIS.map((q) => (
                <Chip key={q.id} on={settings.qari === q.id} onClick={() => update({ qari: q.id })} title={q.arabic}>
                  {arabicScript ? q.arabic : q.name}
                </Chip>
              ))}
            </div>
          </div>
          <Link href="/tajweed/" className={styles.guide}>
            {t("settings.tajweedGuide")}
          </Link>
        </Section>

        {/* How the ear hears a recitation in By heart. */}
        <Section title={t("settings.ear")} note={t("settings.earNote")}>
          <div className={styles.chips} role="radiogroup" aria-label={t("settings.ear")}>
            <Chip on={settings.reciteStrict} onClick={() => update({ reciteStrict: true })}>
              {t("settings.earStrict")}
            </Chip>
            <Chip on={!settings.reciteStrict} onClick={() => update({ reciteStrict: false })}>
              {t("settings.earGentle")}
            </Chip>
          </div>
          <p className={styles.fieldNote}>{settings.reciteStrict ? t("settings.earStrictNote") : t("settings.earGentleNote")}</p>
        </Section>

        <Section title={t("settings.reciter")} note={t("settings.reciterNote")}>
          <div className={styles.chips}>
            {RECITERS_BY_MASJID.map((r) => (
              <Chip key={r.id} on={settings.reciterId === r.id} onClick={() => update({ reciterId: r.id })} title={r.imam ? t(IMAM_OF[r.imam]) : undefined}>
                {arabicScript ? r.labelArabic : r.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title={t("settings.tafsir")} note={t("settings.tafsirNote")}>
          <div className={styles.tafsirLibrary}>
            <TafsirLibrary shelf={tafsir.shelf} onToggle={tafsir.toggle} />
          </div>
          <p className={styles.sectionNote} style={{ marginTop: 14 }}>
            {t("settings.tafsirCredit", {
              name: TAFSIR_APP.name,
              nameArabic: TAFSIR_APP.nameArabic,
              by: TAFSIR_APP.by,
              cdn: TAFSIR_CDN.name,
            })}
          </p>
        </Section>

        <Section title={t("settings.library")} note={t("settings.libraryNote")}>
          <p className={styles.stat}>
            {t("common.notes", { count: notes.length })} · {t("common.bookmarks", { count: bookmarks.length })}
          </p>
          <div className={styles.chips}>
            <button className="btn btn-secondary" onClick={download} disabled={!notes.length && !bookmarks.length}>
              {t("settings.exportAll")}
            </button>
            <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
              {t("settings.importFile")}
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} hidden />
            {confirmClear ? (
              <>
                <span className={styles.confirm}>{t("settings.clearAsk")}</span>
                <button className="btn btn-ghost" onClick={() => setConfirmClear(false)}>
                  {t("common.keep")}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    clearAll();
                    setConfirmClear(false);
                    toast(t("toast.libraryCleared"));
                  }}
                >
                  {t("common.delete")}
                </button>
              </>
            ) : (
              <button className="btn btn-ghost" onClick={() => setConfirmClear(true)}>
                {t("settings.clear")}
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => { reset(); toast(t("toast.settingsReset")); }}>
              {t("settings.reset")}
            </button>
          </div>
          {/* Where the library is kept is the reader's first question about
              their privacy; the page that answers the rest is one step away. */}
          <Link href="/privacy/" className={styles.guide}>
            {t("settings.privacy")}
          </Link>
        </Section>

        <Section title={t("settings.sources")}>
          <table className="table">
            <thead>
              <tr>
                <th>{t("settings.layer")}</th>
                <th>{t("settings.source")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={styles.layer}>{t("settings.src.text")}</td>
                <td className={styles.source}>
                  {rich("settings.src.textValue", { link: out("https://quran.foundation") })}
                </td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.pages")}</td>
                <td className={styles.source}>
                  {rich("settings.src.pagesValue", { link: out("https://quran.foundation") })}
                </td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.translation")}</td>
                <td className={styles.source}>
                  {FILED_EDITIONS.length > 0
                    ? rich(
                        "settings.src.translationFiled",
                        { link: out(TRANSLATION_FILES.href) },
                        {
                          names: shelved,
                          filed: FILED_EDITIONS.map((e) => e.name).join(", "),
                          from: TRANSLATION_FILES.name,
                        },
                      )
                    : t("settings.src.translationValue", { names: shelved })}
                </td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.wbw")}</td>
                <td className={styles.source}>{t("settings.src.wbwValue")}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.tafsir")}</td>
                <td className={styles.source}>
                  {rich(
                    "settings.src.tafsirValue",
                    { link: out(TAFSIR_CDN.href) },
                    { count: fromCorpus, cdn: TAFSIR_CDN.name },
                  )}
                </td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.classical")}</td>
                <td className={styles.source}>
                  {rich(
                    TAFSIR_APP_MIRRORED_COUNT === TAFSIR_APP_WORKS.length
                      ? "settings.src.classicalAll"
                      : "settings.src.classicalSome",
                    { link: out(TAFSIR_APP.href) },
                    {
                      count: TAFSIR_APP_WORKS.length,
                      kept: TAFSIR_APP_MIRRORED_COUNT,
                      name: TAFSIR_APP.name,
                      nameArabic: TAFSIR_APP.nameArabic,
                      by: TAFSIR_APP.by,
                    },
                  )}
                </td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.morphology")}</td>
                <td className={styles.source}>{t("settings.src.morphologyValue")}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.lexicons")}</td>
                <td className={styles.source}>{t("settings.src.lexiconsValue")}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.ulum")}</td>
                <td className={styles.source}>{t("settings.src.ulumValue", { count: ULUM_WORKS.length })}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.hadith")}</td>
                <td className={styles.source}>{t("settings.src.hadithValue")}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.fiqh")}</td>
                <td className={styles.source}>{t("settings.src.fiqhValue")}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.recitation")}</td>
                <td className={styles.source}>{t("settings.src.recitationValue")}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.qari")}</td>
                <td className={styles.source}>{t("settings.src.qariValue")}</td>
              </tr>
              <tr>
                <td className={styles.layer}>{t("settings.src.intros")}</td>
                <td className={styles.source}>
                  {t("settings.src.introsValue", { count: (written as number[]).length })}
                </td>
              </tr>
            </tbody>
          </table>
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {note && <p className={styles.sectionNote}>{note}</p>}
      {children}
    </section>
  );
}

function Chip({
  on,
  onClick,
  title,
  children,
}: {
  on: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button className={`btn ${styles.chip} ${on ? styles.chipOn : ""}`} onClick={onClick} aria-pressed={on} title={title}>
      {children}
    </button>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={styles.toggle} onClick={onClick} aria-pressed={on}>
      <span className={`${styles.track} ${on ? styles.trackOn : ""}`}>
        <span className={styles.knob} />
      </span>
      {children}
    </button>
  );
}

/** Puts the lamp on the home screen, where the launcher can be asked to (Android 8+). */
function PinLamp() {
  const t = useT();
  const can = useSyncExternalStore(
    () => () => {},
    canPinLamp,
    () => false,
  );
  if (!can) return null;
  return (
    <Chip on={false} onClick={pinLamp}>
      {t("welcome.lamp.title")}
    </Chip>
  );
}
