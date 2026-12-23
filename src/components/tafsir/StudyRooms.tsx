"use client";

import { useMemo } from "react";
import { scanUrl } from "@/lib/quran/lexicon";
import { useLocale } from "@/lib/i18n";
import { Lexicons, Occurs, Parts, Sisters } from "@/components/study/WordSections";
import type { WordRoot } from "@/components/study/useWordRoot";
import { Ahkam } from "@/components/ulum/Ahkam";
import { Asbab } from "@/components/ulum/Asbab";
import { Balagha } from "@/components/ulum/Balagha";
import { Fawaid } from "@/components/ulum/Fawaid";
import { Gloss } from "@/components/ulum/Gloss";
import { Mathur } from "@/components/ulum/Mathur";
import { Munasabat } from "@/components/ulum/Munasabat";
import { Nahw } from "@/components/ulum/Nahw";
import { Qiraat } from "@/components/ulum/Qiraat";
import { RootTree } from "@/components/ulum/RootTree";
import { Sarf } from "@/components/ulum/Sarf";
import { Sources } from "@/components/ulum/Sources";
import { WordHead } from "@/components/ulum/WordHead";
import type { SectionGroup } from "@/components/ulum/sections";
import type { Citations, StudyCtx } from "@/components/ulum/study";
import type { JadwalRead } from "@/components/ulum/useAyahStudy";
import ulum from "@/components/ulum/AyahStudy.module.css";
import styles from "./TafsirPage.module.css";

/**
 * The two rooms behind the tafsir: the ayah's words one at a time, and the
 * study of the ayah as a whole. Every section is its science's own books, read
 * on this ayah and set out; see `components/ulum`.
 */

/** The run of sections a word has: one with no root has no lexicon entry, and few have sisters. */
export function wordGroups(groups: SectionGroup[], rootless: boolean, sisters: boolean): SectionGroup[] {
  const without = new Set<string>([...(rootless ? ["lexicons", "occurs"] : []), ...(sisters ? [] : ["sisters"])]);
  return groups.map((g) => ({ ...g, sections: g.sections.filter((s) => !without.has(s)) }));
}

export function WordsRoom({
  ctx,
  jd,
  wazn,
  root,
  cited,
  lex,
}: {
  ctx: StudyCtx;
  jd: JadwalRead;
  wazn: string;
  root: WordRoot;
  cited: Citations;
  lex: number;
}) {
  const scan = useMemo(() => (root.rootKey ? { href: scanUrl(root.rootKey), root: root.rootSpaced } : null), [root.rootKey, root.rootSpaced]);
  return (
    <div className={ulum.page}>
      <WordHead ctx={ctx} wazn={wazn} jd={jd} />
      <Gloss ctx={ctx} />
      <Lexicons root={root} asked={lex} />
      <Parts root={root} />
      <RootTree ctx={ctx} />
      <Occurs root={root} />
      <Sisters root={root} />
      <Sarf ctx={ctx} jd={jd} />
      <Nahw ctx={ctx} jd={jd} />
      <Balagha ctx={ctx} jd={jd} />
      <Qiraat ctx={ctx} />
      <Sources cited={cited} scan={scan} />
    </div>
  );
}

export function DeepRoom({
  ctx,
  jd,
  cited,
  prevKey,
  nextKey,
}: {
  ctx: StudyCtx;
  jd: JadwalRead;
  cited: Citations;
  prevKey: string;
  nextKey: string;
}) {
  return (
    <div className={ulum.page}>
      <Asbab ctx={ctx} prevKey={prevKey} nextKey={nextKey} />
      <Mathur ctx={ctx} />
      <Ahkam ctx={ctx} />
      <Munasabat ctx={ctx} />
      <Fawaid ctx={ctx} jd={jd} />
      <Sources cited={cited} />
    </div>
  );
}

/** Student or scholar: how much of the books' own Arabic is set out. */
export function Depth({ scholar, onChange }: { scholar: boolean; onChange: (scholar: boolean) => void }) {
  const { t } = useLocale();
  return (
    <div className={styles.depthBox}>
      <span className={styles.depthLabel}>{t("ulum.depth")}</span>
      <div className={styles.depth} role="group" aria-label={t("ulum.depth")}>
        {[false, true].map((deep) => (
          <button key={String(deep)} type="button" className={styles.view} aria-pressed={scholar === deep} onClick={() => onChange(deep)}>
            {t(deep ? "ulum.scholar" : "ulum.student")}
          </button>
        ))}
      </div>
    </div>
  );
}
