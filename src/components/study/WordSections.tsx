"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { LexiconEntry, LexiconText } from "@/lib/quran/types";
import { fetchLexiconText, scanUrl } from "@/lib/quran/lexicon";
import { isCompound, readGrammar, sayPos } from "@/lib/quran/morphology";
import { useLocale, type MessageKey } from "@/lib/i18n";
import { BookText, Section } from "@/components/ulum/Chapter";
import { whoStyle } from "@/components/ulum/who";
import { markWords as mark } from "./mark";
import type { WordRoot } from "./useWordRoot";
import styles from "./WordStudy.module.css";

/**
 * A word's sections that rest on the corpus and the lexicons.
 *
 * They hold to the rule the whole page does: everything in them comes from a
 * named source and is shown under that name. The grammar is the Quranic Arabic
 * Corpus. Each lexicon entry is printed in the Arabic its author wrote, with
 * the translation under it and a link out to read it somewhere that is not this
 * site. The counts are counts. The colour coding marks what the corpus already
 * states — which segment is a prefix, which is the stem — and marks nothing
 * that had to be worked out. No sentence here was written by a machine about
 * the language.
 */

const ROLE: Record<"prefix" | "stem" | "suffix", MessageKey> = {
  prefix: "study.role.prefix",
  stem: "study.role.stem",
  suffix: "study.role.suffix",
};

// ── part by part ────────────────────────────────────────────────────────────

export function Parts({ root }: { root: WordRoot }) {
  const { t, grammar } = useLocale();
  const { parts } = root;
  const grammars = (parts ?? []).map((s) => readGrammar(s.raw, s.pos, grammar));
  const compound = grammars.length > 1 && isCompound(grammars);

  return (
    <Section id="parts" sub={parts && compound ? t("study.pieces", { count: parts.length }) : undefined}>
      {parts === undefined && <p className={styles.quiet}>{t("word.readingGrammar")}</p>}
      {parts === null && <p className={styles.quiet}>{t("word.noMorphology")}</p>}

      {parts && compound && (
        <>
          <div className={styles.split} dir="rtl" lang="ar">
            {parts.map((s, i) => (
              <span key={i} className={`${styles.piece} ${styles[grammars[i].role]}`}>
                {s.form}
              </span>
            ))}
          </div>
          <div className={styles.legend}>
            {(["prefix", "stem", "suffix"] as const)
              .filter((r) => grammars.some((g) => g.role === r))
              .map((r) => (
                <span key={r} className={styles.legendItem}>
                  <span className={`${styles.swatch} ${styles[r]}`} />
                  {r === "stem" ? t("study.stemCarries") : t(ROLE[r])}
                </span>
              ))}
          </div>
        </>
      )}

      <div className={styles.segs}>
        {parts?.map((s, i) => {
          const g = grammars[i];
          return (
            <div key={i} className={`${styles.seg} ${styles[`edge_${g.role}`]}`}>
              <div className={styles.segForm} dir="rtl" lang="ar">
                <span className={styles[g.role]}>{s.form}</span>
              </div>
              <div className={styles.segBody}>
                <div className={styles.segTop}>
                  <span className={styles.segPos}>{sayPos(s.raw, s.pos, grammar)}</span>
                  <span className={`${styles.segRole} ${styles[`chip_${g.role}`]}`}>{t(ROLE[g.role])}</span>
                </div>
                {(s.rootSpaced || s.lemma) && (
                  <dl className={styles.segStem}>
                    {s.rootSpaced && (
                      <>
                        <dt>{t("study.rootLabel")}</dt>
                        <dd dir="rtl" lang="ar" className={styles.segRoot}>
                          {s.rootSpaced}
                        </dd>
                      </>
                    )}
                    {s.lemma && (
                      <>
                        <dt>{t("study.lemmaLabel")}</dt>
                        <dd dir="rtl" lang="ar" className={styles.segLemma}>
                          {s.lemma}
                        </dd>
                      </>
                    )}
                  </dl>
                )}
                {g.traits.length > 0 && (
                  <div className={styles.traits}>
                    {g.traits.map((trait) => (
                      <span key={trait} className={styles.trait}>
                        {trait}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ── everywhere it occurs ────────────────────────────────────────────────────

/** How many of a long list are shown before the rest are asked for. */
const FIRST = 6;

export function Occurs({ root }: { root: WordRoot }) {
  const { t, n } = useLocale();
  const { occurrences, formCount, rootKey } = root;
  // The ayat of a common root run to thousands of pixels, and the sections
  // under them should not be that far away: a few first, and the rest asked for.
  const [openFor, setOpenFor] = useState("");
  if (!rootKey) return null;
  const all = occurrences?.verses ?? [];
  const open = openFor === rootKey;
  const shown = open ? all : all.slice(0, FIRST);
  const left = (occurrences?.total ?? 0) - shown.length;

  return (
    <Section
      id="occurs"
      sub={
        occurrences
          ? [
              t("study.occurs", { shown: n(shown.length), total: n(occurrences.total) }),
              formCount ? t("study.occursForm", { count: n(formCount) }) : "",
            ]
              .filter(Boolean)
              .join(" ")
          : undefined
      }
    >
      {!occurrences && <p className={styles.quiet}>{t("study.counting")}</p>}
      <div className={styles.occs}>
        {shown.map((v) => (
          <Link key={v.key} href={`/read/${v.key.split(":")[0]}/#${v.key}`} className={styles.occ}>
            <span className={styles.occKey}>{v.key}</span>
            <span className={styles.occArabic} dir="rtl" lang="ar">
              {mark(v.arabic, v.matched, styles.here)}
            </span>
            {v.translation && (
              <span className={styles.occEnglish} dir="auto">
                {/* The translator's italics come as *stars*. */}
                {v.translation.split(/(\*[^*]+\*)/g).map((p, i) => (/^\*.+\*$/.test(p) ? <i key={i}>{p.slice(1, -1)}</i> : p))}
              </span>
            )}
          </Link>
        ))}
      </div>
      {left > 0 && (
        <button
          className="btn btn-secondary btn-block"
          onClick={() => (open || all.length <= FIRST ? root.more() : setOpenFor(rootKey))}
          disabled={root.fetchingMore}
        >
          {root.fetchingMore ? t("common.fetching") : t("hall.more", { count: n(left) })}
        </button>
      )}
    </Section>
  );
}

// ── the lexicons ────────────────────────────────────────────────────────────

export function Lexicons({ root, asked }: { root: WordRoot; /** A lexicon the address asks for. */ asked: number }) {
  const { t } = useLocale();
  const { lexicons, rootKey } = root;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!rootKey) return null;

  // One entry stands open, so that the section answers its own question before
  // anything is pressed: the one the address names, or else the lexicon written
  // for the Qurʾān's own vocabulary, or else the first.
  const first = lexicons?.some((w) => w.id === asked) ? asked : (lexicons?.find((w) => w.quranic) ?? lexicons?.[0])?.id;
  const slot = (id: number) => `${rootKey}|${id}`;

  return (
    <Section id="lexicons" sub={lexicons?.length ? t("study.lexicons", { count: lexicons.length }) : undefined} arabic="المعاجم">
      {lexicons === undefined && <p className={styles.quiet}>{t("word.openingLexicons")}</p>}
      {lexicons?.length === 0 && <p className={styles.quiet}>{t("study.noLexicon")}</p>}
      <div className={styles.works}>
        {lexicons?.map((w) => {
          const isOpen = open[slot(w.id)] ?? w.id === first;
          return (
            <Entry
              key={w.id}
              work={w}
              open={isOpen}
              onToggle={() => setOpen((o) => ({ ...o, [slot(w.id)]: !isOpen }))}
              scan={scanUrl(rootKey)}
            />
          );
        })}
      </div>
    </Section>
  );
}

function Entry({ work, open, onToggle, scan }: { work: LexiconEntry; open: boolean; onToggle: () => void; scan: string }) {
  const { t } = useLocale();
  // The text of an entry is fetched once it is open, and once only.
  const [text, setText] = useState<LexiconText | null | undefined>();
  const asked = useRef(false);
  useEffect(() => {
    if (!open || asked.current) return;
    asked.current = true;
    fetchLexiconText(work.id)
      .then(setText)
      .catch(() => setText(null));
  }, [open, work.id]);

  return (
    <section id={`work-${work.id}`} className={styles.work} style={whoStyle(String(work.id))}>
      <button className={styles.workHead} onClick={onToggle} aria-expanded={open}>
        <span className={styles.workNames}>
          <span className={styles.workName}>{work.name}</span>
          {work.nameArabic && (
            <span className={styles.workNameAr} dir="rtl" lang="ar">
              {work.nameArabic}
            </span>
          )}
        </span>
        <span className={styles.workBy}>
          <span>
            {work.author}
            {work.died !== null && ` · ${t("word.died", { year: work.died })}`}
          </span>
          {work.quranic && <span className={styles.tag}>{t("study.lexiconOfQuran")}</span>}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={open ? styles.workChevronUp : styles.workChevron}>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>

      {open && (
        <div className={styles.workBody}>
          {text === undefined && <p className={styles.quiet}>{t("word.fetchingEntry")}</p>}
          {text === null && <p className={styles.quiet}>{t("study.entryUnreached")}</p>}

          {/* What it says in brief, where the site it is served by has one, is
              the way into an entry of several thousand words; then the entry
              itself, on leaves, as every long Arabic text on the page is. */}
          {work.summary && (
            <>
              <div className={styles.entryKicker}>{t("study.inBrief")}</div>
              <Prose text={work.summary} />
            </>
          )}
          {text?.arabic && (
            <>
              <div className={styles.entryKicker}>{t("study.asWritten")}</div>
              <BookText text={text.arabic} />
            </>
          )}
          {text?.english && (
            <>
              <div className={styles.entryKicker}>{t("word.translated")}</div>
              <Prose text={text.english} />
            </>
          )}

          <div className={styles.workFoot}>
            {text?.sourceUrl && (
              <a href={text.sourceUrl} target="_blank" rel="noopener noreferrer" className={styles.out}>
                {t("study.verify")} ↗
              </a>
            )}
            <a href={scan} target="_blank" rel="noopener noreferrer" className={styles.out}>
              {t("study.scans")} ↗
            </a>
          </div>
        </div>
      )}
    </section>
  );
}

/** Past this many letters an entry's translation opens on its beginning. */
const LONG = 1100;

function Prose({ text }: { text: string }) {
  const { t } = useLocale();
  const [whole, setWhole] = useState(false);
  const long = text.length > LONG;
  return (
    <>
      <div className={long && !whole ? styles.proseFolded : undefined}>
        {senses(text).map((s, i) =>
          s.n === null ? (
            <p key={i} className={styles.entryPara} dir="auto">
              <Rich text={s.text} />
            </p>
          ) : (
            <div key={i} className={styles.sense}>
              <div className={styles.senseN}>{s.n}</div>
              <p className={styles.entryPara} dir="auto">
                <Rich text={s.text} />
              </p>
            </div>
          ),
        )}
      </div>
      {long && (
        <button className={styles.proseMore} onClick={() => setWhole(!whole)} aria-expanded={whole}>
          {whole ? t("hall.less") : t("hall.whole")}
        </button>
      )}
    </>
  );
}

// ── in sister languages ─────────────────────────────────────────────────────

export function Sisters({ root }: { root: WordRoot }) {
  const { t, n } = useLocale();
  const cognates = root.profile?.cognates ?? [];
  const [openFor, setOpenFor] = useState("");
  if (!cognates.length) return null;
  const shown = openFor === root.rootKey ? cognates : cognates.slice(0, FIRST);
  return (
    <Section id="sisters" sub={t("study.cognates")}>
      <div className={styles.cognates}>
        {shown.map((c, i) => (
          <div key={i} className={styles.cog}>
            <div className={styles.cogWord}>{c.word}</div>
            <div className={styles.cogLang}>
              {c.language}
              <span className={styles.cogFamily}>{c.family}</span>
            </div>
            <div className={styles.cogWhen}>{era(c.from, c.to)}</div>
            {c.meaning !== c.word && <div className={styles.cogSense}>{c.meaning}</div>}
          </div>
        ))}
      </div>
      {shown.length < cognates.length && (
        <button className="btn btn-secondary btn-block" style={{ marginTop: 18 }} onClick={() => setOpenFor(root.rootKey)}>
          {t("hall.more", { count: n(cognates.length - shown.length) })}
        </button>
      )}
    </Section>
  );
}

// ── plain helpers ───────────────────────────────────────────────────────────

/**
 * Lexicon prose arrives as plain text whose senses the author numbered. Those
 * numbers are the source's own structure, so they are given a gutter rather
 * than left to run into the paragraph.
 */
function senses(text: string): { n: number | null; text: string }[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = /^(\d{1,2})\.\s+([\s\S]*)$/.exec(p);
      return m ? { n: Number(m[1]), text: m[2] } : { n: null, text: p };
    });
}

/** The only markup the entries carry is `**bold**`, used to head a sense. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p,
      )}
    </>
  );
}

/** `-1400`, `-1180` → `"14th–12th c. BC"`; kept short enough for a table cell. */
function era(from: number | null, to: number | null): string {
  if (from === null && to === null) return "";
  const one = (y: number) => (y < 0 ? `${Math.ceil(-y / 100)}c BC` : `${Math.ceil((y || 1) / 100)}c AD`);
  if (from === null) return one(to as number);
  if (to === null) return one(from);
  const a = one(from);
  const b = one(to);
  return a === b ? a : `${a} – ${b}`;
}
