"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchVerse } from "@/lib/quran/api";
import { fetchAyahXrefs, type XrefLink } from "@/lib/quran/xref";
import { useSettings } from "@/lib/store/settings";
import { book } from "@/lib/ulum/books";
import { fetchSahih, type Collection, type SahihItem } from "@/lib/ulum/corpus";
import { noteGrade, weakOf } from "@/lib/ulum/grades";
import { readDurr, readReports, readTabari, type Report } from "@/lib/ulum/read";
import { tafsirHref } from "@/lib/tafsirHref";
import { useLocale, type MessageKey } from "@/lib/i18n";
import { BookText, Chapter, Cite, Deck, Leaves, Line, Silent } from "./Chapter";
import { ar, local, useBook, useNear, type Read, type StudyCtx } from "./study";
import { WeakNote } from "./Weak";
import styles from "./AyahStudy.module.css";
import { HadithCard } from "@/components/sunnah/HadithCard";
import sunnahStyles from "@/components/sunnah/Sunnah.module.css";
import { CITES, FILED, hasNumber, sunnahUrl, type Hadith } from "@/lib/sunnah/data";
import { SAHIHAYN } from "@/lib/sunnah/names";
import { useAyahHadith } from "@/lib/sunnah/useAyahHadith";

/**
 * 07 · Bil-maʾthūr — what the Qurʾān, the Prophet ﷺ, the Companions and the
 * Followers said of it, in that order.
 *
 *   The Qurʾān     the ayat the commentators on the shelf brought in to
 *                  explain this one, each under the names of those who did
 *                  (the cross-references the tafsir page reads);
 *   The Sunnah     the reports Ibn Kathīr quotes on this ayah that his
 *                  editor finds in the two Ṣaḥīḥs or the Sunan, by number,
 *                  each checked against the site's copy of sunnah.com
 *                  (src/lib/sunnah); then what the collectors themselves
 *                  filed under the ayah, or that quotes it — from the two
 *                  Ṣaḥīḥs, and from the Sunan where al-Albānī graded it,
 *                  with his grading alone. Every other report attributed to
 *                  the Prophet ﷺ is left in the books it stands in, a link
 *                  away on /hadith/; this tier carries nothing that would
 *                  need a grading the page cannot give;
 *   Companions     Ibn Abī Ḥātim's reports, with their chains, ending at a
 *   Followers      Companion or at a Follower, under the phrase of the ayah
 *                  he gives them under. Tafsir.app's copy of him has only
 *                  surahs 1–13 and 23–29, so where it has none on an ayah the
 *                  tiers are al-Ṭabarī's, also with chains, and where he has
 *                  none either, al-Durr al-manthūr's, which gives no chains.
 *                  A report said to be weak says so plainly, with why and by
 *                  whom (`src/lib/ulum/grades.ts`). The rest are not graded
 *                  here, and each says that.
 */

const GENERATIONS = new Set(["sahabah", "tabiun", "atba"]);

/** The corpus's letters for the collections, as sunnah.com names them. */
const SUNNAH_KEY: Record<Collection, string> = { b: "bukhari", m: "muslim", d: "abudawud", t: "tirmidhi", n: "nasai", j: "ibnmajah" };
/** The Sunan whose al-Albānī gradings sunnah.com does not carry: the page has them from the open corpus only. */
const CORPUS_GRADED = new Set<Collection>(["t", "n", "j"]);

/** Al-Albānī's grading as the corpus words it, for the label and whether it is a weak one. */
function gradeOf(raw: string): { key: "sahih" | "hasan" | "daif" | "veryDaif" | "mawdu" | "munkar" | "shadh"; weak: boolean } {
  if (/^mawdu/i.test(raw)) return { key: "mawdu", weak: true };
  if (/^munkar/i.test(raw)) return { key: "munkar", weak: true };
  if (/^shadh/i.test(raw)) return { key: "shadh", weak: true };
  if (/^very/i.test(raw)) return { key: "veryDaif", weak: true };
  if (/^da.?if/i.test(raw)) return { key: "daif", weak: true };
  if (/^hasan(?!\s+sahih)/i.test(raw)) return { key: "hasan", weak: false };
  return { key: "sahih", weak: false };
}

export function Mathur({ ctx }: { ctx: StudyCtx }) {
  const { t, n: num, arrows, locale } = useLocale();
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const { sentence } = ctx;
  const n = ctx.words.length;
  const lit = ctx.seen("mathur");
  const [whole, setWhole] = useState(false);
  const translationId = useSettings().settings.translationId;

  const speaks = (list: Report[], read: Read) => list.some((r) => GENERATIONS.has(r.tier) && local(r.at, read, n));

  // The first of the three books with a report of these generations on this ayah.
  const hatim = useBook("ibn-abi-hatim", ctx, near);
  const hatimReports = useMemo(() => (hatim.p ? readReports(hatim.p.text, hatim.words) : []), [hatim]);
  const needTabari = !hatim.loading && !speaks(hatimReports, hatim);
  const tabari = useBook("tabari", ctx, near);
  const tabariReports = useMemo(() => (tabari.p ? readTabari(tabari.p.text, tabari.words) : []), [tabari]);
  const needDurr = needTabari && !tabari.loading && !speaks(tabariReports, tabari);
  const durr = useBook("aldur-almanthoor", ctx, near && needDurr);
  const durrReports = useMemo(() => (durr.p ? readDurr(durr.p.text, durr.words) : []), [durr]);
  const [bookId, read, reports] = needDurr
    ? (["aldur-almanthoor", durr, durrReports] as const)
    : needTabari
      ? (["tabari", tabari, tabariReports] as const)
      : (["ibn-abi-hatim", hatim, hatimReports] as const);
  const reading = hatim.loading || (needTabari && tabari.loading) || (needDurr && durr.loading);
  const found = speaks(reports, read);

  const kathir = useBook("ibn-katheer", ctx, near);
  const qatada = useBook("qatada", ctx, near && ctx.scholar);

  const [links, setLinks] = useState<{ key: string; list: XrefLink[]; texts: Record<string, string> } | null>(null);
  useEffect(() => {
    if (!near) return;
    let alive = true;
    fetchAyahXrefs(ctx.key)
      .then(async ({ brought }) => {
        const top = brought.slice(0, 6);
        const texts: Record<string, string> = {};
        await Promise.all(
          top.map(async (l) => {
            const v = await fetchVerse(l.key, translationId).catch(() => null);
            if (v) texts[l.key] = v.text_uthmani;
          }),
        );
        if (alive) setLinks({ key: ctx.key, list: brought, texts });
      })
      .catch(() => alive && setLinks({ key: ctx.key, list: [], texts: {} }));
    return () => {
      alive = false;
    };
  }, [near, ctx.key, translationId]);
  const xref = links?.key === ctx.key ? links : null;

  const [hadith, setHadith] = useState<{ surah: number; items: SahihItem[] } | null>(null);
  useEffect(() => {
    if (!near) return;
    let alive = true;
    fetchSahih(ctx.surah)
      .then((f) => alive && setHadith({ surah: ctx.surah, items: f.items }))
      .catch(() => alive && setHadith({ surah: ctx.surah, items: [] }));
    return () => {
      alive = false;
    };
  }, [near, ctx.surah]);
  const sahih = (hadith?.surah === ctx.surah ? hadith.items : []).filter(([from, to]) => from <= ctx.ayah && ctx.ayah <= to);

  // The site's copy of sunnah.com: each of Ibn Kathīr's reports found in it by
  // number, and what the collectors themselves set on this ayah.
  const held = useAyahHadith(ctx.surah, ctx.ayah, near);
  const traced: (Hadith | undefined)[] = sahih.map(
    ([, , b, no]) => held?.entries.find((e) => e.hadith.collection === SUNNAH_KEY[b] && hasNumber(e.hadith, parseInt(no, 10)))?.hadith,
  );
  const shown = new Set(traced.flatMap((h) => (h ? [h.id] : [])));
  const books = (held?.entries ?? []).filter(
    ({ hadith: h, how }) => how & (FILED | CITES) && !shown.has(h.id) && (SAHIHAYN.has(h.collection) || h.grades.some((g) => g[0] === "albani")),
  );
  const collectionOf = (key: string) => held?.index?.collections.find((c) => c.key === key);

  /** Reports in this ayah, on the sentence being studied unless the whole ayah is asked for. */
  const scoped = (r: Report, from: Read = read) => {
    const l = local(r.at, from, n);
    if (!l) return false;
    return whole || (l.from <= sentence.to && l.to >= sentence.from);
  };
  const sahabah = reports.filter((r) => r.tier === "sahabah" && scoped(r));
  const tabiun = reports.filter((r) => (r.tier === "tabiun" || r.tier === "atba") && scoped(r));
  const unknown = reports.filter((r) => r.tier === "unknown" && scoped(r));
  // Ibn Abī Ḥātim's reports the page could not place stay, whoever fills the tiers.
  const hatimUnknown = needTabari ? hatimReports.filter((r) => r.tier === "unknown" && scoped(r, hatim)) : [];
  const inAyah = reports.filter((r) => local(r.at, read, n) && r.tier !== "marfu").length + hatimUnknown.length;

  const card = (r: Report, k: number, from: Read = read, id: string = bookId) => {
    const weak = weakOf(r.text);
    return (
      <div key={r.n + k} className={styles.tierItem}>
        <div className={styles.tierItemHead}>
          <span className={styles.tierWho} lang="ar">
            {r.who || "—"}
          </span>
          <span className={styles.tierScope}>
            {(() => {
              const l = local(r.at, from, n);
              return l && l.from <= sentence.from && l.to >= sentence.to && sentence.to - sentence.from < n - 1
                ? t("ulum.scope.sentence")
                : l && l.from === 1 && l.to === n
                  ? t("ulum.scope.ayah")
                  : t("ulum.scope.phrase");
            })()}
          </span>
        </div>
        {r.named && <div className={styles.tierNamed}>{t("ulum.named", { name: r.named })}</div>}
        {r.phrase && (
          <div className={styles.tierPhrase} lang="ar" dir="rtl">
            ﴿{r.phrase}﴾
          </div>
        )}
        {ctx.scholar && <Leaves lines={[r.text]} lineClass={styles.tierAr} />}
        {r.also && ctx.scholar && <Line text={r.also} className={styles.cardArNote} />}
        {weak && <WeakNote weak={weak} ctx={ctx} />}
        <div className={styles.tierFoot}>
          <span className={styles.citeWhere}>{r.n ? t("ulum.hatim.n", { n: r.n }) : book(id)?.short}</span>
          {r.tier === "atba" && <span className={styles.tagOutline}>{t("ulum.tier.atba")}</span>}
          {id === "aldur-almanthoor" && <span className={styles.tagOutline}>{t("ulum.noChain")}</span>}
          {!weak && <span className={styles.tagOutline}>{t("ulum.ungraded")}</span>}
        </div>
      </div>
    );
  };

  /** Prophetic reports from al-Ṭabarī that the editor grades. Ungraded ones stay out. */
  const raised = tabariReports
    .filter((r) => r.tier === "marfu" && local(r.at, tabari, n))
    .map((r) => ({ r, grade: noteGrade(r.text) }))
    .filter((x) => x.grade);

  const COLLECTIONS: Record<Collection, MessageKey> = {
    b: "ulum.bukhari",
    m: "ulum.muslim",
    d: "ulum.abudawud",
    t: "ulum.tirmidhi",
    n: "ulum.nasai",
    j: "ulum.ibnmajah",
  };

  const sunnah = [
    ...sahih.map(([from, to, b, num2, arabic, english, grade], i) => {
      const found = traced[i];
      // sunnah.com's own record of al-Albānī's grading where it carries one (Abū
      // Dāwūd); for the other Sunan the open corpus's, marked as such.
      const own = found?.grades.find((x) => x[0] === "albani" && x[4] !== "c" && x[1]);
      const g = own ? gradeOf(own[1]) : grade ? gradeOf(grade) : null;
      const doubt = !own && !!grade && CORPUS_GRADED.has(b);
      const label = g && t("ulum.grade.albani", { grade: t(`ulum.grade.${g.key}`) });
      return (
        <div key={`${b}${num2}`} className={styles.tierItem}>
          <div className={styles.tierItemHead}>
            <span className={styles.tierWho}>{t(COLLECTIONS[b], { n: num2 })}</span>
            <span className={styles.tierScope}>{from === to ? t("ulum.scope.ayah") : `${ctx.surah}:${from}–${to}`}</span>
          </div>
          {ctx.scholar && <Leaves lines={[arabic]} />}
          {english && (
            <Leaves
              lines={[english]}
              render={(line, k) => (
                <p key={k} className={styles.tierEn} dir="ltr" lang="en">
                  {line}
                </p>
              )}
            />
          )}
          <div className={styles.tierFoot}>
            {g ? (
              <span className={g.weak ? styles.gradeWeak : styles.tagAccent}>
                {doubt ? <span className={sunnahStyles.doubted}>{label}</span> : label}
                {doubt && (
                  <span className={sunnahStyles.doubt} tabIndex={0} aria-label={t("hadith.grade.corpus")} title={t("hadith.grade.corpus")}>
                    ?
                  </span>
                )}
              </span>
            ) : (
              <span className={styles.tagAccent}>{t("ulum.sahih")}</span>
            )}
            {found && (
              <a href={sunnahUrl(found)} target="_blank" rel="noopener noreferrer" className={sunnahStyles.out}>
                {t("ulum.sunnah.checked")} <span aria-hidden>↗</span>
              </a>
            )}
            {english && (b === "b" || b === "m") && <span className={styles.tierBy}>{t("ulum.trBy", { name: b === "b" ? "Muḥsin Khān" : "ʿAbd al-Ḥamīd Ṣiddīqī" })}</span>}
          </div>
        </div>
      );
    }),
    ...raised.map(({ r, grade }, k) => (
      <div key={`raised${k}`} className={styles.tierItem}>
        <div className={styles.tierItemHead}>
          <span className={styles.tierWho} lang="ar">
            {book("tabari")?.short}
          </span>
          <span className={styles.tierScope}>{t("ulum.scope.phrase")}</span>
        </div>
        {ctx.scholar && <Leaves lines={[r.text]} lineClass={styles.tierAr} />}
        {grade!.sound ? (
          <p className={styles.gradeWords} dir="rtl" lang="ar">
            «{grade!.words}»
          </p>
        ) : (
          <WeakNote weak={weakOf(r.text)!} ctx={ctx} />
        )}
        <div className={styles.tierFoot}>
          {grade!.sound && <span className={styles.tagAccent}>{t("ulum.grade.editor")}</span>}
        </div>
      </div>
    )),
  ];

  const tiers = [
    {
      en: t("ulum.tier.quran"),
      ar: "القرآن بالقرآن",
      era: t("ulum.tier.quranEra"),
      body: xref?.list.length ? (
        <Deck
          key={ctx.key}
          items={xref.list.slice(0, 6).map((l) => (
            <div key={l.key} className={styles.tierItem}>
              <div className={styles.tierItemHead}>
                <Link href={tafsirHref({ v: l.key, room: "deep" })} className={styles.tierWho}>
                  {l.key}
                </Link>
                <span className={styles.tierScope}>{t("ulum.tier.brought", { count: l.works.length })}</span>
              </div>
              {xref.texts[l.key] && (
                <div className={styles.tierPhrase} lang="ar" dir="rtl">
                  {xref.texts[l.key]}
                </div>
              )}
              <div className={styles.tierBy}>{l.works.map((w) => book(w)?.short ?? w).join(" · ")}</div>
            </div>
          ))}
        />
      ) : (
        <div className={styles.tierEmpty}>{xref ? t("ulum.tier.noneQuran") : t("ulum.loading")}</div>
      ),
    },
    {
      en: t("ulum.tier.sunnah"),
      ar: "السنة",
      era: t("ulum.tier.sunnahEra"),
      body: (
        <>
          {sunnah.length ? (
            <>
              <Deck key={ctx.key} items={sunnah} />
              <p className={styles.fromBook}>{t("ulum.sunnah.student")}</p>
              {kathir.p && <Cite id="ibn-katheer" ctx={ctx} range={kathir.p} />}
            </>
          ) : (
            !books.length && <div className={styles.tierEmpty}>{hadith ? t("ulum.tier.noneSunnah") : t("ulum.loading")}</div>
          )}
          {books.length > 0 && (
            <div className={sunnahStyles.studyBooks}>
              <h4 className={sunnahStyles.studyBooksTitle}>{t("ulum.sunnah.books")}</h4>
              <p className={sunnahStyles.studyBooksWhy}>{t("ulum.sunnah.booksWhy")}</p>
              <Deck
                key={`${ctx.key}-books`}
                items={books.slice(0, 8).map(({ hadith: h, how }) => (
                  <HadithCard key={h.id} hadith={h} how={how} collection={collectionOf(h.collection)} arabic={ctx.scholar || locale === "ar"} albaniOnly brought />
                ))}
              />
            </div>
          )}
          {held && held.entries.length > 0 && (
            <Link href={`/hadith/?v=${ctx.key}`} className={sunnahStyles.toAll}>
              {t("ulum.sunnah.all", { count: held.entries.length })} {arrows.next}
            </Link>
          )}
        </>
      ),
    },
    {
      en: t("ulum.tier.sahabah"),
      ar: "الصحابة",
      era: t("ulum.tier.sahabahEra"),
      body: sahabah.length ? <Deck key={ctx.key} items={sahabah.map((r, k) => card(r, k))} /> : <div className={styles.tierEmpty}>{reading ? t("ulum.loading") : t("ulum.tier.none")}</div>,
    },
    ...(ctx.scholar
      ? [
          {
            en: t("ulum.tier.tabiun"),
            ar: "التابعون",
            era: t("ulum.tier.tabiunEra"),
            body: tabiun.length || qatada.p ? (
              <Deck
                key={ctx.key}
                items={[
                  ...tabiun.map((r, k) => card(r, k)),
                  ...(qatada.p
                    ? [
                        <div key="qatada" className={styles.tierItem}>
                          <div className={styles.tierItemHead}>
                            <span className={styles.tierWho}>Qatāda</span>
                            <span className={styles.tierScope}>{t("ulum.scope.ayah")}</span>
                          </div>
                          <BookText text={qatada.p.text} />
                          <Cite id="qatada" ctx={ctx} range={qatada.p} />
                        </div>,
                      ]
                    : []),
                ]}
              />
            ) : (
              <div className={styles.tierEmpty}>{reading ? t("ulum.loading") : t("ulum.tier.none")}</div>
            ),
          },
        ]
      : []),
  ];

  return (
    <Chapter id="mathur" term={t("ulum.t.mathur")} sub={t("ulum.s.mathur")} arabic="التفسير بالمأثور" ctx={ctx} innerRef={ref}>
      <div className={styles.mathurBar}>
        <span className={styles.prose}>
          {whole ? t("ulum.mathur.whole", { count: inAyah }) : t("ulum.mathur.sentence", { n: num(sentence.n), count: inAyah })}
        </span>
        {ctx.sentences.length > 1 && (
          <button type="button" className="btn btn-secondary" onClick={() => setWhole(!whole)}>
            {whole ? t("ulum.mathur.onlySentence") : t("ulum.mathur.allAyah")}
          </button>
        )}
      </div>
      <div className={`${styles.chain} ${lit ? styles.chainDrawn : ""}`} style={{ ["--tiers" as string]: tiers.length }}>
        <div className={styles.chainLine} />
        {tiers.map((tier, k) => (
          <div key={k} className={styles.tier}>
            <div className={styles.tierSide}>
              <div className={styles.tierDot}>{ar(k + 1)}</div>
              <div className={styles.tierName}>{tier.en}</div>
              <div className={styles.tierAr} lang="ar">
                {tier.ar}
              </div>
              <div className={styles.miniKicker}>{tier.era}</div>
            </div>
            <div className={styles.tierItems}>{tier.body}</div>
          </div>
        ))}
      </div>
      {found && !reading && bookId !== "ibn-abi-hatim" && <p className={styles.fromBook}>{t(bookId === "tabari" ? "ulum.mathur.fromTabari" : "ulum.mathur.fromDurr")}</p>}
      {found && read.p && <Cite id={bookId} ctx={ctx} range={read.p} />}
      {ctx.scholar && unknown.length + hatimUnknown.length > 0 && (
        <div className={styles.subBlock}>
          <div className={styles.kicker}>{t("ulum.mathur.others")}</div>
          <div className={styles.cards2}>
            {unknown.map((r, k) => card(r, k))}
            {hatimUnknown.map((r, k) => card(r, k, hatim, "ibn-abi-hatim"))}
          </div>
        </div>
      )}
      {!found && !reading && <Silent>{t("ulum.mathur.noHatim")}</Silent>}
    </Chapter>
  );
}
