"use client";

import { classOf, stemOf } from "@/lib/ulum/corpus";
import { useLocale } from "@/lib/i18n";
import { Section } from "./Chapter";
import type { JadwalRead } from "./useAyahStudy";
import { alone, type StudyCtx } from "./study";
import { POS_ARABIC } from "./terms";
import styles from "./AyahStudy.module.css";

/**
 * The word in hand, set in the niche it is lit in: how it is written, how it
 * is said, what it means here — and beside it the sentence it stands in, each
 * word of which can be taken up in its turn, and what the word is at a glance.
 */

const NICHE_OUTER = "M1 119V61A60 60 0 0 1 50 2.02A60 60 0 0 1 99 61V119Z";
const NICHE_INNER = "M7 113V61A54 54 0 0 1 50 8.13A54 54 0 0 1 93 61V113Z";
const NICHE_LAMP =
  "M45.8 18.1H54.2Q52.6 20.7 52.4 23.4C56.6 24.7 57 29.5 53.1 31.3L52 32.8H48L46.9 31.3C43 29.5 43.4 24.7 47.6 23.4Q47.4 20.7 45.8 18.1Z";

const ORDINAL_AR = ["", "الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة"];

export function WordHead({ ctx, wazn, jd }: { ctx: StudyCtx; wazn: string; jd: JadwalRead }) {
  const { t, n: num } = useLocale();
  const { cur, sentence, sentences, words } = ctx;
  const sw = words.filter((w) => w.j === sentence.n);
  const place = sentence.jumla?.place ?? "";
  const stem = stemOf(cur.segs);
  const posAr = stem ? (POS_ARABIC[classOf(stem)] ?? "") : "";

  return (
    <Section id="word" sub={t("ulum.wordOf", { i: num(cur.i), n: num(words.length), s: num(sentence.n), all: num(sentences.length) })}>
      <div className={styles.wordGrid}>
        <div className={styles.niche}>
          <svg viewBox="0 0 100 120" preserveAspectRatio="none" className={styles.nicheSvg} aria-hidden>
            <defs>
              <radialGradient id="ulumNicheGlow" cx="50%" cy="18%" r="80%">
                <stop offset="0" stopColor="var(--mk-gold)" stopOpacity="0.34" />
                <stop offset="0.55" stopColor="var(--mk-gold)" stopOpacity="0.08" />
                <stop offset="1" stopColor="var(--mk-gold)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path d={NICHE_INNER} fill="url(#ulumNicheGlow)" className={styles.nicheInner} vectorEffect="non-scaling-stroke" />
            <path d={NICHE_OUTER} fill="none" className={styles.nicheOuter} vectorEffect="non-scaling-stroke" />
            <path d="M50 8.4V18.1" fill="none" className={styles.nicheOuter} vectorEffect="non-scaling-stroke" />
            <path d={NICHE_LAMP} className={styles.nicheLamp} />
          </svg>
          <div className={styles.nicheWord} lang="ar">
            {alone(cur.ar)}
          </div>
          <div className={styles.nicheTr}>{cur.tr}</div>
          <div className={styles.nicheEn} dir="auto">
            {cur.en}
          </div>
        </div>
        <div className={styles.wordSide}>
          <dl className={styles.glance}>
            {(
              [
                [t("ulum.g.root"), cur.root ? [...cur.root].join(" ") : "—", true],
                [t("ulum.g.lemma"), cur.lemma || "—", true],
                [t("ulum.g.pos"), posAr || "—", true],
                [t("ulum.g.pattern"), wazn || "—", true],
              ] as const
            ).map(([k, value, arabic], idx) => (
              <div key={idx} className={styles.glanceCell}>
                <dt>{k}</dt>
                <dd lang={arabic ? "ar" : undefined}>{value}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.wordKickRow}>
            <span className={styles.sentenceKind}>{t(sentence.kind === "verbal" ? "ulum.verbal" : "ulum.nominal")}</span>
            <span className={styles.wordKickAr} lang="ar">
              {sentence.kind === "verbal" ? "جملة فعلية" : "جملة اسمية"}
              {sentence.n <= 10 && sentences.length > 1 ? ` · الجملة ${ORDINAL_AR[sentence.n]}` : ""}
            </span>
          </div>
          <div className={styles.ribbon} dir="rtl" lang="ar">
            {sw.map((w) => (
              <button
                key={w.i}
                type="button"
                className={w.i === cur.i ? styles.ribbonOn : styles.ribbonWord}
                aria-pressed={w.i === cur.i}
                onClick={() => ctx.pick(w.i)}
              >
                <span>{w.ar}</span>
                <span className={styles.ribbonGloss} lang="" dir="auto">
                  {w.en}
                </span>
              </button>
            ))}
          </div>
          {place && ctx.scholar && (
            <p className={styles.sentencePlace} dir="rtl" lang="ar">
              {sentence.jumla?.quote ? `«${sentence.jumla.quote}» ` : ""}
              {place}
            </p>
          )}
          {jd && place && ctx.scholar && <p className={styles.fromBook}>{t("ulum.placeFrom")}</p>}
        </div>
      </div>
    </Section>
  );
}
