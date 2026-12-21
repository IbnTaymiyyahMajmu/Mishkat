"use client";

import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { chooseLight, choosePalette, useLight, usePalette, useSettings, type Theme } from "@/lib/store/settings";
import {
  PALETTES,
  VISIONS,
  simulationId,
  simulationMatrix,
  type PaletteId,
  type VisionId,
} from "@/lib/theme/appearance";
import { ARABIC_FONTS, arabicFontStack, arabicWordSpace, isIndoPakHand, type ArabicFontId } from "@/lib/quran/resources";
import { PRINTS, PRINT_WORDS, isIndoPak } from "@/lib/quran/prints";
import { fetchMushaf, fetchVerseWithWords } from "@/lib/quran/api";
import { useSurahTajweed } from "@/lib/quran/tajweed";
import { INDOPAK_FAMILY, useIndoPakFace, useSurahIndoPak } from "@/lib/quran/hand";
import type { Verse } from "@/lib/quran/types";
import { arabicNumber, plainText } from "@/lib/text";
import { useLocale, type MessageKey } from "@/lib/i18n";
import { TajweedWord } from "@/components/tajweed/TajweedWord";
import { PrintSample } from "@/components/mushaf/PrintSample";
import { Chip, Part, Section } from "./parts";
import page from "./SettingsPage.module.css";
import styles from "./Appearance.module.css";

/*
 * How the Qur'an looks: the light, the colour family, the colour vision, the
 * hand — the first three parts of the settings page, with a preview of what
 * they make beside them.
 *
 * Each is its own setting and changes nothing but itself (lib/store/settings).
 * The preview is drawn in whatever is chosen, and in whatever is pointed at or
 * moved to before it is chosen: it is a corner of the page that restates the
 * colours for itself (`data-mk-scope`, globals.css), so it can be in another
 * light or family than the page around it without the page changing. The
 * family and colour-vision cards are drawn the same way, each in its own
 * colours.
 */

const LIGHTS: { id: Theme; label: MessageKey; name: MessageKey }[] = [
  { id: "dawn", label: "light.dawn", name: "welcome.light.dawn" },
  { id: "day", label: "light.day", name: "welcome.light.day" },
  { id: "evening", label: "light.evening", name: "welcome.light.evening" },
  { id: "night", label: "light.night", name: "welcome.light.night" },
];

/** What each hand is called, and the line that says where it comes from. */
const HAND_WORDS: Record<ArabicFontId, { name: MessageKey; note: MessageKey }> = {
  madinah: { name: "hand.madinah", note: "hand.madinahNote" },
  "amiri-quran": { name: "hand.amiri", note: "hand.amiriNote" },
  indopak: { name: "hand.indopak", note: "hand.indopakNote" },
  scheherazade: { name: "hand.scheherazade", note: "hand.scheherazadeNote" },
  "noto-naskh": { name: "hand.noto", note: "hand.notoNote" },
};

/**
 * Al-Fātiḥah 1:2, for the hand cards: in the Uthmānī spelling, and in the
 * spelling of the subcontinent for the IndoPak hand, which is drawn from its
 * own text and not from the other's letters (lib/quran/hand.ts).
 */
const SAMPLE = "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ";
const SAMPLE_INDOPAK = "اَلۡحَمۡدُ لِلّٰهِ رَبِّ الۡعٰلَمِيۡنَۙ";

/** The ayah the preview shows as the reader shows it, and the word lit in it. */
const PREVIEW_AYAH = "1:2";
const LIT_WORD = 2;
/** How much of al-Fātiḥah the preview's muṣḥaf shows, and the ayah chosen in it. */
const MUSHAF_AYAT = 4;
const CHOSEN_AYAH = 2;

/** The colours that carry a meaning, as a colour-vision card shows them. */
const TAJWEED_TOKENS = ["madd2", "madd246", "madd45", "madd6", "nasal", "bounce", "merge"] as const;
const STATUS_TOKENS = ["right", "caution", "weak"] as const;

interface Look {
  theme: Theme;
  palette: PaletteId;
  vision: VisionId;
  hand: ArabicFontId;
}

/** A light, family, vision or hand pointed at or moved to, and not yet chosen. */
type Peek = Partial<Look> | null;

export function AppearanceSettings() {
  const { t } = useLocale();
  const { settings, update } = useSettings();
  const lit = useLight();
  const palette = usePalette();
  const [peek, setPeek] = useState<Peek>(null);
  const indopakFace = useIndoPakFace(true);

  const shown: Look = {
    theme: peek?.theme ?? lit,
    palette: peek?.palette ?? palette,
    vision: peek?.vision ?? settings.vision,
    hand: peek?.hand ?? settings.arabicFont,
  };

  /*
   * A pointer resting on a choice, or the keyboard arriving at one, shows it
   * in the preview. A finger does not: a tap is a choice, and the preview
   * would only flash what the page is about to become.
   */
  const peekAt = (p: Partial<Look>) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setPeek(p),
    onPointerLeave: () => setPeek(null),
    onFocus: () => setPeek(p),
    onBlur: () => setPeek(null),
  });

  return (
    <div className={styles.look}>
      <SeenFilters />
      <Preview look={shown} />

      <div className={styles.choices}>
        <Part title={t("settings.appearance")}>
          <Section sub title={t("settings.light")} note={t("settings.lightNote")}>
            <div className={page.chips}>
              {LIGHTS.map((light) => (
                <Chip key={light.id} on={lit === light.id} onClick={() => chooseLight(light.id)} {...peekAt({ theme: light.id })}>
                  {t(light.label)}
                </Chip>
              ))}
            </div>
          </Section>

          <Section sub title={t("settings.family")} note={t("settings.familyNote")}>
            <div className={styles.families} role="radiogroup" aria-label={t("settings.family")}>
              {PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={palette === p.id}
                  className={styles.family}
                  data-on={palette === p.id ? "" : undefined}
                  data-mk-scope=""
                  data-theme={lit}
                  data-palette={p.id}
                  onClick={() => choosePalette(p.id)}
                  {...peekAt({ palette: p.id })}
                >
                  <span className={styles.familyHead}>
                    <span className={styles.familyName}>{t(p.name)}</span>
                    <span className={styles.familyQuran} lang="ar" dir="rtl" aria-hidden="true">
                      ٱلْحَمْدُ لِلَّهِ
                    </span>
                  </span>
                  <span className={styles.familyNote}>{t(p.note)}</span>
                  {/* The family in each of the four lights, the one the page is in marked. */}
                  <span className={styles.strip} aria-hidden="true">
                    {LIGHTS.map((l) => (
                      <span
                        key={l.id}
                        className={styles.stripLight}
                        data-mk-scope=""
                        data-theme={l.id}
                        data-palette={p.id}
                        data-now={l.id === lit ? "" : undefined}
                        title={t(l.name)}
                      >
                        <i />
                      </span>
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </Section>
        </Part>

        <Part title={t("settings.vision")} note={t("settings.visionNote")}>
          <div className={styles.visions} role="radiogroup" aria-label={t("settings.vision")}>
            {VISIONS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={settings.vision === v.id}
                className={styles.vision}
                data-on={settings.vision === v.id ? "" : undefined}
                onClick={() => update({ vision: v.id })}
                {...peekAt({ vision: v.id })}
              >
                <span className={styles.visionName}>{t(v.name)}</span>
                <span className={styles.visionNote}>{t(v.note)}</span>
                {v.id === "typical" ? (
                  <Swatches theme={lit} palette={palette} />
                ) : (
                  <>
                    <span className={styles.seenRow}>
                      <span className={styles.seenLabel}>{t("settings.visionUsual")}</span>
                      <Swatches theme={lit} palette={palette} seenBy={v.id} />
                    </span>
                    <span className={styles.seenRow}>
                      <span className={styles.seenLabel}>{t("settings.visionMode")}</span>
                      <Swatches theme={lit} palette={palette} mode={v.id} seenBy={v.id} />
                    </span>
                  </>
                )}
              </button>
            ))}
          </div>
        </Part>

        <Part title={t("settings.script")} note={t("settings.scriptNote")}>
          <div className={styles.hands} role="radiogroup" aria-label={t("settings.script")}>
            {ARABIC_FONTS.map((f) => {
              const indopak = isIndoPakHand(f.id);
              const drawn = indopak && indopakFace;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={settings.arabicFont === f.id}
                  className={styles.hand}
                  data-on={settings.arabicFont === f.id ? "" : undefined}
                  onClick={() => update({ arabicFont: f.id })}
                  {...peekAt({ hand: f.id })}
                >
                  <span className={styles.handName}>{t(HAND_WORDS[f.id].name)}</span>
                  <span className={styles.handNote}>{t(HAND_WORDS[f.id].note)}</span>
                  <span
                    className={styles.handSample}
                    lang="ar"
                    dir="rtl"
                    style={{
                      fontFamily: drawn ? `"${INDOPAK_FAMILY}", ${arabicFontStack(f.id)}` : arabicFontStack(f.id),
                      wordSpacing: arabicWordSpace(f.id),
                    }}
                  >
                    {drawn ? SAMPLE_INDOPAK : SAMPLE}
                  </span>
                </button>
              );
            })}
          </div>
          <p className={page.fieldNote}>
            {isIndoPakHand(settings.arabicFont) && settings.tajweed ? `${t("settings.scriptTajweed")} ` : ""}
            {t("settings.scriptSA")}
          </p>

          <div className={`field ${styles.size}`}>
            <label htmlFor="arabic-size">{t("settings.arabicSize", { px: settings.arabicSize })}</label>
            <input
              id="arabic-size"
              type="range"
              min={26}
              max={72}
              step={2}
              value={settings.arabicSize}
              onChange={(e) => update({ arabicSize: +e.target.value })}
              className={page.range}
            />
            <div dir="rtl" lang="ar" className={page.arabicSample}>
              {isIndoPakHand(settings.arabicFont) && indopakFace && !settings.tajweed ? (
                <span style={{ fontFamily: `"${INDOPAK_FAMILY}", var(--arabic-font)` }}>{SAMPLE_INDOPAK}</span>
              ) : (
                SAMPLE
              )}
            </div>
          </div>

          {/* The printed muṣḥaf: the page view's lines. */}
          <Section sub title={t("print.title")} note={t("print.note")}>
            <div className={page.prints} role="radiogroup" aria-label={t("print.title")}>
              {PRINTS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={settings.print === p.id}
                  className={page.print}
                  data-on={settings.print === p.id ? "" : undefined}
                  onClick={() => update({ print: p.id })}
                >
                  <span className={page.printName}>{t(PRINT_WORDS[p.id].name)}</span>
                  <span className={page.printDetail}>{t(PRINT_WORDS[p.id].detail)}</span>
                  <PrintSample print={p.id} className={page.printSample} />
                </button>
              ))}
            </div>
            <p className={page.fieldNote}>
              {isIndoPak(settings.print) || settings.print === "madinah-1405" ? `${t("print.colourMadinah")} ` : ""}
              {t("print.later")}
            </p>
          </Section>

          {/* How the page view falls into pages: each surah whole, or as printed. */}
          <Section sub title={t("print.pagesBy")} note={t(settings.pagesBy === "print" ? "print.pagesByPrintNote" : "print.pagesBySurahNote")}>
            <div className={page.chips}>
              <Chip on={settings.pagesBy === "surah"} onClick={() => update({ pagesBy: "surah" })}>
                {t("print.pagesBySurah")}
              </Chip>
              <Chip on={settings.pagesBy === "print"} onClick={() => update({ pagesBy: "print" })}>
                {t("print.pagesByPrint")}
              </Chip>
            </div>
          </Section>
        </Part>
      </div>
    </div>
  );
}

// ── the colours that carry a meaning, as an eye sees them ────────────────────

/**
 * The seven colours of tajweed and the three of right, caution and wrong, in
 * the page's light and family, in a colour-vision mode or the usual colours,
 * and seen through an eye's simulation or as drawn.
 */
function Swatches({
  theme,
  palette,
  mode,
  seenBy,
}: {
  theme: Theme;
  palette: PaletteId;
  mode?: Exclude<VisionId, "typical">;
  seenBy?: Exclude<VisionId, "typical">;
}) {
  return (
    <span
      className={styles.swatches}
      data-mk-scope=""
      data-theme={theme}
      data-palette={palette}
      data-cvd={mode}
      style={seenBy ? { filter: `url(#${simulationId(seenBy)})` } : undefined}
      aria-hidden="true"
    >
      {TAJWEED_TOKENS.map((k) => (
        <i key={k} className={styles.dot} style={{ "--c": `var(--tj-${k})` } as CSSProperties} />
      ))}
      <b className={styles.gap} />
      {STATUS_TOKENS.map((k) => (
        <i key={k} className={styles.square} style={{ "--c": `var(--mk-${k})` } as CSSProperties} />
      ))}
    </span>
  );
}

/** The three simulations, once for the page, as SVG filters the swatches are drawn through. */
function SeenFilters() {
  return (
    <svg className={styles.filters} aria-hidden="true" focusable="false">
      {(["deutan", "protan", "tritan"] as const).map((v) => (
        <filter key={v} id={simulationId(v)} colorInterpolationFilters="linearRGB">
          <feColorMatrix type="matrix" values={simulationMatrix(v)} />
        </filter>
      ))}
    </svg>
  );
}

// ── the preview ──────────────────────────────────────────────────────────────

function Preview({ look }: { look: Look }) {
  const { t } = useLocale();
  const { settings } = useSettings();
  const tajweedOn = settings.tajweed;
  // The IndoPak hand gives way to the Uthmānī spelling while the colours are
  // on, as it does in the reader: the colours are marked on that spelling.
  const indopak = isIndoPakHand(look.hand) && !tajweedOn;
  const face = useIndoPakFace(indopak);
  const handWords = useSurahIndoPak(1, indopak);
  const tajweed = useSurahTajweed(1, tajweedOn);
  const ayah = usePreviewAyah(settings.translationId, settings.glossLanguage);
  const surah = usePreviewSurah();
  const drawnIndoPak = indopak && face;

  const family = PALETTES.find((p) => p.id === look.palette)!;
  const light = LIGHTS.find((l) => l.id === look.theme)!;
  const vision = VISIONS.find((v) => v.id === look.vision)!;
  const said = [t(family.name), t(light.name), t(HAND_WORDS[look.hand].name)];
  if (look.vision !== "typical") said.push(t(vision.name));

  const stage = {
    "--arabic-font": arabicFontStack(look.hand),
    "--arabic-word-space": arabicWordSpace(look.hand),
  } as CSSProperties;
  const indoPakFont: CSSProperties | undefined = drawnIndoPak
    ? { fontFamily: `"${INDOPAK_FAMILY}", var(--arabic-font)` }
    : undefined;

  const words = (ayah?.words ?? []).filter((w) => w.char_type_name === "word");
  const translation = plainText(ayah?.translations?.[0]?.text);

  return (
    <aside className={styles.preview} aria-label={t("settings.preview")}>
      <div className={styles.previewHead}>
        <span className="kicker">{t("settings.preview")}</span>
        <span className={styles.previewSaid} aria-live="polite">
          {said.join(" · ")}
        </span>
      </div>
      <div
        className={styles.stage}
        data-mk-scope=""
        data-theme={look.theme}
        data-palette={look.palette}
        data-cvd={look.vision === "typical" ? undefined : look.vision}
        style={stage}
      >
        <figure className={styles.view}>
          <figcaption className={styles.caption}>{t("settings.previewAyah")}</figcaption>
          <div className={styles.words} dir="rtl" lang="ar" data-hl={settings.wordHighlight}>
            {words.length > 0 ? (
              words.map((w) => {
                const markup = tajweedOn ? tajweed?.get(PREVIEW_AYAH)?.[w.position] : undefined;
                const hand = drawnIndoPak ? handWords?.get(PREVIEW_AYAH)?.[w.position] : undefined;
                return (
                  <span key={w.position} className={styles.word} data-lit={w.position === LIT_WORD ? "" : undefined}>
                    <span className={styles.arabic} style={hand ? indoPakFont : undefined}>
                      {markup ? <TajweedWord markup={markup} /> : hand || w.text_uthmani || w.text}
                    </span>
                    {settings.showTranslit && w.transliteration?.text && (
                      <span className={styles.translit} lang="en">
                        {w.transliteration.text}
                      </span>
                    )}
                    {settings.showWbw && w.translation?.text && (
                      <span className={styles.gloss} lang={settings.glossLanguage}>
                        {w.translation.text}
                      </span>
                    )}
                  </span>
                );
              })
            ) : (
              <span className={styles.word}>
                <span className={styles.arabic}>{SAMPLE}</span>
              </span>
            )}
            <span className={styles.end} aria-hidden="true">
              {arabicNumber(2)}
            </span>
          </div>
          {settings.showTranslation && translation && <p className={styles.translation}>{translation}</p>}
        </figure>

        <figure className={styles.view}>
          <figcaption className={styles.caption}>{t("settings.previewMushaf")}</figcaption>
          <p className={styles.mushaf} dir="rtl" lang="ar" style={indoPakFont}>
            {surah
              ? surah
                  .filter((v) => v.verse_number <= MUSHAF_AYAT)
                  .map((v) => {
                    const marked = tajweedOn ? tajweed?.get(v.verse_key) : undefined;
                    return (
                      <span key={v.verse_key} className={v.verse_number === CHOSEN_AYAH ? styles.chosen : undefined}>
                        {drawnIndoPak && v.text_indopak
                          ? v.text_indopak
                          : marked
                            ? marked.filter(Boolean).map((m, i) => (
                                <Fragment key={i}>
                                  {i > 0 && " "}
                                  <TajweedWord markup={m} />
                                </Fragment>
                              ))
                            : v.text_uthmani}
                        <span className={styles.marker} aria-hidden="true">
                          {arabicNumber(v.verse_number)}
                        </span>{" "}
                      </span>
                    );
                  })
              : SAMPLE}
          </p>
        </figure>
      </div>
      <p className={styles.previewNote}>{t("settings.previewNote")}</p>
    </aside>
  );
}

/** Al-Fātiḥah 1:2 with its words, in the reader's translation and the language of its meanings. */
function usePreviewAyah(translationId: number, glossLanguage: string): Verse | null {
  // While a new translation is on its way the last one stays, rather than the ayah blinking out.
  const [verse, setVerse] = useState<Verse | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchVerseWithWords(PREVIEW_AYAH, translationId, glossLanguage).then((v) => {
      if (alive && v) setVerse(v);
    });
    return () => {
      alive = false;
    };
  }, [translationId, glossLanguage]);
  return verse;
}

/** Al-Fātiḥah as the muṣḥaf view reads it, in both spellings. */
function usePreviewSurah(): Verse[] | null {
  const [verses, setVerses] = useState<Verse[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetchMushaf(1, true).then(
      (v) => alive && setVerses(v),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);
  return verses;
}
