"use client";

import { sayWord, type QariId } from "@/lib/audio/qari";
import type { Progress, WordResult } from "@/lib/recite/coach";
import type { Note } from "@/lib/recite/judge";
import type { MessageKey, Translate } from "@/lib/i18n/types";
import { useLocale } from "@/lib/i18n";
import styles from "./Hifz.module.css";

/**
 * What the ear has to say about the recitation, word by word: each word with
 * a remark under it, the Qari's saying of it and the reader's own a tap
 * away, and the reader's word against the ear's where they know better.
 */

const PLAIN: Record<string, string> = { "ۥ": "و", "ۦ": "ي", "ں": "ن", "۾": "م", "ٲ": "ا" };
const SILENT = new Set(["ڇ", "۪", "ـ", "ۜ", "ؙ"]);
const HARAKAT = new Set(["َ", "ُ", "ِ"]);

/** The model's phonetic script as a reader can read it: the long vowels as their letters, once; the marks of rules left out. */
export function readable(ph: string): string {
  let out = "";
  for (const c of ph) {
    if (SILENT.has(c)) continue;
    const ch = PLAIN[c] ?? c;
    const prev = out[out.length - 1];
    if (prev === ch && (ch === "ا" || ch === "و" || ch === "ي")) continue;
    out += ch;
  }
  if (out && [...out].every((c) => HARAKAT.has(c))) out = `ـ${out}`;
  // an isolate keeps Arabic letters whole inside a sentence in any language
  return `⁨${out || "—"}⁩`;
}

const VOWEL: Record<string, MessageKey> = { "َ": "ear.v.a", "ُ": "ear.v.u", "ِ": "ear.v.i" };

export function remark(note: Note, t: Translate, n: (x: number) => string): string {
  const counts = (c: number) => t("ear.counts", { count: c, countText: n(c) });
  const name = note.madd ? t(`ear.madd.${note.madd}` as MessageKey) : "";
  switch (note.kind) {
    case "madd_short":
    case "madd_long":
      return t(`ear.n.${note.kind}`, { name, heard: counts(note.heard ?? 0), want: counts(note.wanted ?? 0) });
    case "madd_missing":
      return t("ear.n.madd_missing", { name });
    case "madd_uneven":
      return t("ear.n.madd_uneven", { name, lens: (note.lengths ?? []).map(n).join(" / ") });
    case "vowel":
      return t("ear.n.vowel", { got: t(VOWEL[note.got ?? ""] ?? "ear.v.a"), want: t(VOWEL[note.want ?? ""] ?? "ear.v.a") });
    case "letter":
    case "dropped":
    case "added":
      return t(`ear.n.${note.kind}`, { got: readable(note.got ?? ""), want: readable(note.want ?? "") });
    case "idgham_missed":
    case "shadda_missing":
    case "qalqalah_missing":
      return t(`ear.n.${note.kind}`, { letter: readable(note.letter ?? "") });
    default:
      return t(`ear.n.${note.kind}` as MessageKey);
  }
}

interface Props {
  progress: Progress;
  words: string[];
  qari: QariId;
  verseKey: string;
  prompted: ReadonlySet<number>;
  canHearMine: boolean;
  onMine(position: number): void;
  onDispute(position: number): void;
  /** Recite it once more before saying how it went. */
  onAgain?: () => void;
}

export function Remarks({ progress, words, qari, verseKey, prompted, canHearMine, onMine, onDispute, onAgain }: Props) {
  const { t, n } = useLocale();
  const marked = progress.words
    .map((w, i): [WordResult, number] => [w, i + 1])
    .filter(([w, p]) => w.state === "jali" || w.state === "khafi" || w.state === "missing" || w.corrected || prompted.has(p));

  return (
    <section className={styles.remarks} aria-live="polite">
      <p className={styles.remarksHead}>
        {marked.length ? t("ear.some", { count: marked.length, countText: n(marked.length) }) : t("ear.allRight")}
        {onAgain && (
          <>
            {" "}
            <button type="button" className={styles.textButton} onClick={onAgain}>
              {t("ear.again")}
            </button>
          </>
        )}
      </p>
      {marked.length > 0 && (
        <ol className={styles.remarkList}>
          {marked.map(([w, p]) => (
            <li key={p} className={styles.remark} data-heard={w.state}>
              <div className={styles.remarkWord}>
                <bdi className="quran" lang="ar" dir="rtl">
                  {words[p - 1]}
                </bdi>
              </div>
              <ul className={styles.remarkNotes}>
                {w.notes.map((note, i) => (
                  <li key={i} data-severity={note.severity}>
                    {remark(note, t, n)}
                  </li>
                ))}
                {w.corrected && <li data-severity="mended">{t("ear.corrected")}</li>}
                {prompted.has(p) && <li data-severity="khafi">{t("ear.prompted")}</li>}
              </ul>
              <div className={styles.remarkDoors}>
                <button type="button" className={styles.textButton} onClick={() => void sayWord(qari, verseKey, p, "word")}>
                  {t("ear.hearQari")}
                </button>
                {canHearMine && w.at && (
                  <button type="button" className={styles.textButton} onClick={() => onMine(p)}>
                    {t("ear.hearMine")}
                  </button>
                )}
                {w.notes.length > 0 && (
                  <button type="button" className={styles.textButton} onClick={() => onDispute(p)}>
                    {t("ear.dispute")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className={styles.notice}>
        {t("ear.notice")} {t("ear.private")}
      </p>
    </section>
  );
}
