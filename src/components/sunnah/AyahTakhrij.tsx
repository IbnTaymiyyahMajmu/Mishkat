"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { tafsirWork } from "@/lib/quran/tafsir";
import { fetchHadith, fetchSunnahIndex, firstNumber, type Collection, type Hadith } from "@/lib/sunnah/data";
import { SAHIHAYN, collectionName, gradeWords } from "@/lib/sunnah/names";
import {
  NAMED_HELD,
  NAMED_NOT_HELD,
  SIGLA,
  fetchAyahTakhrij,
  fetchTakhrijIndex,
  lightOf,
  siglaOf,
  type AyahTakhrij as Takhrij,
  type By,
  type TakhrijIndex,
} from "@/lib/sunnah/takhrij";
import { useTafsirSay } from "@/components/tafsir/useTafsirSay";
import { Looking } from "./CheckResults";
import { HadithCard } from "./HadithCard";
import styles from "./Takhrij.module.css";

/**
 * The takhrīj of an ayah: every hadith the commentaries held here bring on it,
 * each once, as a scholar of hadith would set them out for a lesson on it —
 * the letters of where it stands and its number there, how al-Albānī grades
 * it, which commentators bring it, and where they say it is. Then what is
 * only near in wording, to be compared; then what is not found in the
 * collections held, which says nothing of its grade.
 *
 * It can be printed on its own, as a sheet to take into a lesson.
 */

const OPEN_QUOTE = /["«“]/;

/** The words of a hadith without its chain, where the chain can be told from them. */
function matnOf(h: Hadith, length = 240): string {
  const at = h.ar.search(OPEN_QUOTE);
  const text = (at > 0 && at < h.ar.length - 20 ? h.ar.slice(at + 1) : h.ar).replace(/["«»“”]/g, "").replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length).replace(/\s+\S*$/, "")} …` : text;
}

/** How a hadith is graded where it is found: its collection's own standing for the two Ṣaḥīḥs, otherwise al-Albānī's. */
function Standing({ h }: { h: Hadith }) {
  const { t, arabicScript } = useLocale();
  if (SAHIHAYN.has(h.collection)) return <span className={styles.standing} data-light="sahih">{t("ulum.sahih")}</span>;
  const g = h.grades.find((x) => x[0] === "albani");
  if (!g) return <span className={styles.standing} data-light="plain">{t("takhrij.ungraded")}</span>;
  return (
    <span className={styles.standing} data-light={lightOf(h)} title={t("hadith.by.albani")}>
      {gradeWords(g, arabicScript, t)}
    </span>
  );
}

/** Who brings it: each work, to its passage on the ayah. */
function Bringers({ by, surah }: { by: By[]; surah: number }) {
  const { t } = useLocale();
  const say = useTafsirSay();
  const [index, setIndex] = useState<TakhrijIndex | null>(null);
  useEffect(() => {
    fetchTakhrijIndex().then(setIndex, () => {});
  }, []);
  if (!index) return null;
  return (
    <span className={styles.bringers}>
      <span className={styles.rowLabel}>{t("takhrij.by")}</span>
      {by.map(([wi, from, , near]) => {
        const id = index.works[wi];
        const work = tafsirWork(`app:${id}`);
        return (
          <Link key={wi} href={`/tafsir/?v=${surah}:${from}&w=app:${id}`} className={styles.bringer} data-near={near ? "" : undefined} title={near ? t("takhrij.byNear") : undefined}>
            {near ? "≈ " : ""}
            {work ? say.short(work) : id}
          </Link>
        );
      })}
    </span>
  );
}

/** Where the commentators say it is. */
function Named({ codes, found }: { codes: string; found: string[] }) {
  const { t, arabicScript } = useLocale();
  const held = [...new Set([...codes].filter((c) => NAMED_HELD[c]).map((c) => NAMED_HELD[c]))];
  const unheld = [...new Set([...codes].filter((c) => NAMED_NOT_HELD[c]))];
  if (!held.length && !unheld.length) return null;
  return (
    <span className={styles.bringers}>
      <span className={styles.rowLabel}>{t("takhrij.namedBy")}</span>
      {held.map((c) => (
        <span key={c} className={styles.namedBook} data-is={found.includes(c) ? "there" : "missing"}>
          {collectionName(c, arabicScript)}
        </span>
      ))}
      {unheld.map((c) => (
        <span key={c} className={styles.namedBook} data-is="unheld" title={t("takhrij.notHeld")}>
          {arabicScript ? NAMED_NOT_HELD[c][1] : NAMED_NOT_HELD[c][0]}
        </span>
      ))}
    </span>
  );
}

interface Read {
  key: string;
  index: TakhrijIndex | null;
  takhrij: Takhrij | null;
  hadith: Map<number, Hadith>;
  collections: Map<string, Collection>;
}

export function AyahTakhrij({ surah, ayah, ayahText }: { surah: number; ayah: number; ayahText?: string }) {
  const { t, n, arabicScript } = useLocale();
  const key = `${surah}:${ayah}`;
  const [read, setRead] = useState<Read | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [index, sunnah] = await Promise.all([fetchTakhrijIndex(), fetchSunnahIndex()]);
      const takhrij = index ? await fetchAyahTakhrij(surah, ayah) : null;
      const ids = takhrij ? [...takhrij[0].flatMap((f) => f[0]), ...takhrij[1].map((x) => x[0])] : [];
      const hadith = ids.length ? await fetchHadith([...new Set(ids)]) : new Map<number, Hadith>();
      if (alive) setRead({ key, index, takhrij, hadith, collections: new Map(sunnah.collections.map((c) => [c.key, c])) });
    })().catch(() => alive && setRead({ key, index: null, takhrij: null, hadith: new Map(), collections: new Map() }));
    return () => {
      alive = false;
    };
  }, [key, surah, ayah]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    // A frame for the sheet to be set, then the browser's own print.
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);

  if (!read || read.key !== key) return <Looking>{t("takhrij.ayah.looking")}</Looking>;
  if (!read.index || !read.takhrij)
    return (
      <div className={styles.empty}>
        <p>{t("takhrij.ayah.unread")}</p>
      </div>
    );
  const [found, near, none] = read.takhrij;
  if (!found.length && !near.length && !none.length)
    return (
      <div className={styles.empty}>
        <p>{t("takhrij.ayah.none", { key })}</p>
      </div>
    );

  const works = new Set([...found, ...near, ...none].flatMap((x) => x[1].map((b) => b[0]))).size;
  const toggle = (k: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  return (
    <div className={styles.ayahTakhrij}>
      <div className={styles.tally}>
        <span className={styles.tallyItem}>
          <b>{n(found.length)}</b> {t("takhrij.ayah.found")}
        </span>
        <span className={styles.tallyItem}>
          <b>{n(near.length)}</b> {t("takhrij.ayah.near")}
        </span>
        <span className={styles.tallyItem}>
          <b>{n(none.length)}</b> {t("takhrij.ayah.notFound")}
        </span>
        <span className={styles.tallyBy}>{t("takhrij.ayah.works", { count: works })}</span>
        <button type="button" className={`btn btn-secondary ${styles.print}`} onClick={() => setPrinting(true)}>
          {t("takhrij.print")}
        </button>
      </div>

      {found.length > 0 && (
        <section className={styles.part}>
          <h2 className={styles.partTitle}>{t("takhrij.group.found")}</h2>
          <p className={styles.partWhy}>{t("takhrij.group.foundWhy")}</p>
          <ol className={styles.rows}>
            {found.map(([ids, by, au], i) => {
              const hadith = ids.map((id) => read.hadith.get(id)).filter((h): h is Hadith => !!h);
              if (!hadith.length) return null;
              const k = `f${i}`;
              return (
                <li key={k} className={styles.row}>
                  <div className={styles.rowLetters} lang="ar" dir="rtl">
                    {siglaOf(hadith).map((s) => (
                      <span key={s.collections.join()} className={styles.letter} data-light={s.light}>
                        {s.siglum}
                      </span>
                    ))}
                  </div>
                  <div className={styles.rowBody}>
                    <p className={styles.matn} lang="ar" dir="rtl">
                      {matnOf(hadith[0])}
                    </p>
                    <div className={styles.numbers}>
                      {hadith.map((h) => (
                        <span key={h.id} className={styles.number}>
                          {/* The letter set apart, so the number follows it in either direction: «م 810». */}
                          <bdi lang="ar">{SIGLA[h.collection] ?? h.collection}</bdi> {firstNumber(h)}
                          <Standing h={h} />
                        </span>
                      ))}
                    </div>
                    <Bringers by={by} surah={surah} />
                    <Named codes={au} found={hadith.map((h) => h.collection)} />
                    <button type="button" className={styles.unfold} aria-expanded={open.has(k)} onClick={() => toggle(k)}>
                      {open.has(k) ? t("takhrij.fold") : t("takhrij.read", { count: hadith.length })}
                    </button>
                    {open.has(k) && (
                      <div className={styles.cards}>
                        {hadith.map((h) => (
                          <HadithCard key={h.id} hadith={h} collection={read.collections.get(h.collection)} />
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {near.length > 0 && (
        <section className={styles.part}>
          <h2 className={styles.partTitle}>{t("takhrij.group.near")}</h2>
          <p className={styles.partWhy}>{t("takhrij.note.near")}</p>
          <ol className={styles.rows}>
            {near.map(([id, by, text], i) => {
              const h = read.hadith.get(id);
              const k = `n${i}`;
              return (
                <li key={k} className={styles.row} data-st="n">
                  <div className={styles.rowLetters} lang="ar" dir="rtl">
                    <span className={styles.approx}>≈</span>
                    {h && (
                      <span className={styles.letter} data-light="plain">
                        {SIGLA[h.collection] ?? h.collection}
                      </span>
                    )}
                  </div>
                  <div className={styles.rowBody}>
                    <p className={styles.matn} lang="ar" dir="rtl">
                      {text}
                    </p>
                    <Bringers by={by} surah={surah} />
                    {h && (
                      <button type="button" className={styles.unfold} aria-expanded={open.has(k)} onClick={() => toggle(k)}>
                        {open.has(k) ? t("takhrij.fold") : t("takhrij.compare", { where: `${collectionName(h.collection, arabicScript)} ${firstNumber(h)}` })}
                      </button>
                    )}
                    {h && open.has(k) && (
                      <div className={styles.cards}>
                        <HadithCard hadith={h} collection={read.collections.get(h.collection)} nearness="some" />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {none.length > 0 && (
        <section className={styles.part}>
          <h2 className={styles.partTitle}>{t("takhrij.group.none")}</h2>
          <p className={styles.partWhy}>{t("takhrij.note.none")}</p>
          <ol className={styles.rows}>
            {none.map(([text, by, au], i) => (
              <li key={`x${i}`} className={styles.row} data-st="x">
                <div className={styles.rowLetters}>
                  <span className={styles.ring} aria-hidden />
                </div>
                <div className={styles.rowBody}>
                  <p className={styles.matn} lang="ar" dir="rtl">
                    {text}
                  </p>
                  <Bringers by={by} surah={surah} />
                  <Named codes={au} found={[]} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <p className={styles.partWhy}>{t("takhrij.ayah.how")}</p>

      {printing &&
        createPortal(
          <PrintSheet surah={surah} ayah={ayah} ayahText={ayahText} takhrij={read.takhrij} hadith={read.hadith} index={read.index} />,
          document.body,
        )}
    </div>
  );
}

// ── the sheet to print ──────────────────────────────────────────────────────

function PrintSheet({ surah, ayah, ayahText, takhrij, hadith, index }: { surah: number; ayah: number; ayahText?: string; takhrij: Takhrij; hadith: Map<number, Hadith>; index: TakhrijIndex }) {
  const { t, arabicScript, date } = useLocale();
  const names = useSurahNames();
  const say = useTafsirSay();
  const [found, near, none] = takhrij;
  const workName = (wi: number) => {
    const work = tafsirWork(`app:${index.works[wi]}`);
    return work ? say.short(work) : index.works[wi];
  };
  const byLine = (by: By[]) => by.map((b) => (b[3] ? `≈${workName(b[0])}` : workName(b[0]))).join(" · ");
  const named = (codes: string): ReactNode => {
    const list = [
      ...new Set([...codes].map((c) => (NAMED_HELD[c] ? collectionName(NAMED_HELD[c], arabicScript) : NAMED_NOT_HELD[c] ? NAMED_NOT_HELD[c][arabicScript ? 1 : 0] : "")).filter(Boolean)),
    ];
    return list.length ? list.join(" · ") : "—";
  };

  return (
    <div className={styles.printRoot}>
      <h1 className={styles.printTitle}>{t("takhrij.printTitle", { surah: names.name(surah), key: `${surah}:${ayah}` })}</h1>
      {ayahText && (
        <p className={styles.printAyah} lang="ar" dir="rtl">
          {ayahText}
        </p>
      )}
      {found.length > 0 && (
        <>
          <h2 className={styles.printPart}>{t("takhrij.group.found")}</h2>
          <table className={styles.printTable}>
            <thead>
              <tr>
                <th>{t("takhrij.col.where")}</th>
                <th>{t("takhrij.col.wording")}</th>
                <th>{t("takhrij.col.by")}</th>
                <th>{t("takhrij.col.named")}</th>
              </tr>
            </thead>
            <tbody>
              {found.map(([ids, by, au], i) => {
                const list = ids.map((id) => hadith.get(id)).filter((h): h is Hadith => !!h);
                if (!list.length) return null;
                return (
                  <tr key={i}>
                    <td className={styles.printWhere}>
                      {list.map((h) => (
                        <div key={h.id}>
                          <bdi lang="ar">{SIGLA[h.collection] ?? h.collection}</bdi> {firstNumber(h)} — <Standing h={h} />
                        </div>
                      ))}
                    </td>
                    <td lang="ar" dir="rtl" className={styles.printMatn}>
                      {matnOf(list[0], 320)}
                    </td>
                    <td>{byLine(by)}</td>
                    <td>{named(au)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      {near.length > 0 && (
        <>
          <h2 className={styles.printPart}>{t("takhrij.group.near")}</h2>
          <table className={styles.printTable}>
            <tbody>
              {near.map(([id, by, text], i) => {
                const h = hadith.get(id);
                return (
                  <tr key={i}>
                    <td className={styles.printWhere}>
                      ≈{" "}
                      {h && (
                        <>
                          <bdi lang="ar">{SIGLA[h.collection] ?? h.collection}</bdi> {firstNumber(h)}
                        </>
                      )}
                    </td>
                    <td lang="ar" dir="rtl" className={styles.printMatn}>
                      {text}
                    </td>
                    <td>{byLine(by)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      {none.length > 0 && (
        <>
          <h2 className={styles.printPart}>{t("takhrij.group.none")}</h2>
          <table className={styles.printTable}>
            <tbody>
              {none.map(([text, by, au], i) => (
                <tr key={i}>
                  <td lang="ar" dir="rtl" className={styles.printMatn}>
                    {text}
                  </td>
                  <td>{byLine(by)}</td>
                  <td>{named(au)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className={styles.printFoot}>
        {t("takhrij.printFoot", { date: date(Date.parse(index.built)) })} {t("takhrij.note.none")}
      </p>
    </div>
  );
}
