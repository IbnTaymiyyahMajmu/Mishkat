"use client";

import { useMemo, useRef } from "react";
import { ornate, readAysar, readDarwish } from "@/lib/ulum/read";
import { useLocale } from "@/lib/i18n";
import { BookText, Cite, Line, Section, Silent } from "./Chapter";
import { alone, inAyah, on, useBook, useNear, type StudyCtx } from "./study";
import styles from "./AyahStudy.module.css";

/**
 * What the word means where it stands.
 *
 * The books of gharīb were written to answer exactly this: a word of the
 * Qurʾān, and what is meant by it in that ayah. Each is shown under the word it
 * glosses, with Darwīsh's note on the word beside them. The lexicons, which
 * take a root through all its uses, are the section after.
 */

const GHARIB = ["ghareeb-ibn-qutaybah", "altibyan-ghreeb", "siraaj-ghareeb", "almuyassar-ghareeb"];

export function Gloss({ ctx }: { ctx: StudyCtx }) {
  const { t } = useLocale();
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const { cur } = ctx;
  const n = ctx.words.length;

  const darwish = useBook("iraab-aldarweesh", ctx, near);
  const aysar = useBook("aysar-altafasir", ctx, near);
  const gharib = [useBook(GHARIB[0], ctx, near), useBook(GHARIB[1], ctx, near), useBook(GHARIB[2], ctx, near), useBook(GHARIB[3], ctx, near)];

  const dLughah = useMemo(() => (darwish.p ? readDarwish(darwish.p.text, darwish.words).lughah : []), [darwish]);
  const dOnWord = on(dLughah, darwish, n, cur.i);
  const aysarWords = useMemo(() => (aysar.p ? readAysar(aysar.p.text).words : []), [aysar]);
  const onWord = gharib
    .map((g, k) => ({ id: GHARIB[k], read: g, r: g.p ? on(ornate(g.p.text, g.words, true), g, n, cur.i)[0] : undefined }))
    .filter((g) => g.r);
  const wide = inAyah(dLughah, darwish, n);

  return (
    <Section id="gloss" sub={t("ulum.gloss.title", { word: alone(cur.ar) })} arabic="غريب القرآن" innerRef={ref}>
      {onWord.length || dOnWord.length ? (
        <div className={styles.cards2}>
          {onWord.map((g) => (
            <article key={g.id} className={styles.card}>
              <Line text={`﴿${g.r!.quote}﴾: ${g.r!.text}`} className={styles.cardArText} />
              <Cite id={g.id} ctx={ctx} range={g.read.p} />
            </article>
          ))}
          {dOnWord.map((r, k) => (
            <article key={`d${k}`} className={styles.card}>
              <Line text={`(${r.quote}) ${r.text}`} className={styles.cardArText} />
              <Cite id="iraab-aldarweesh" ctx={ctx} range={darwish.p} />
            </article>
          ))}
        </div>
      ) : (
        <Silent>{gharib.some((g) => g.loading) ? t("ulum.loading") : t("ulum.gloss.none")}</Silent>
      )}
      {aysarWords.length > 0 && ctx.scholar && (
        <div className={styles.subBlock}>
          <div className={styles.kicker}>{t("ulum.gloss.aysar")}</div>
          <BookText lines={aysarWords.map((w) => `${w.quote}: ${w.text}`)} />
          <Cite id="aysar-altafasir" ctx={ctx} range={aysar.p} />
        </div>
      )}
      {ctx.scholar && wide.length > 0 && (
        <div className={styles.subBlock}>
          <div className={styles.kicker}>{t("ulum.gloss.darwish")}</div>
          <BookText lines={wide.map(({ r }) => `(${r.quote}) ${r.text}`)} />
          <Cite id="iraab-aldarweesh" ctx={ctx} range={darwish.p} />
        </div>
      )}
    </Section>
  );
}
