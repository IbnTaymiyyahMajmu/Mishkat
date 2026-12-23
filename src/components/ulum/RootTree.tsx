"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { MORPHOLOGY_SOURCE } from "@/lib/quran/lexicon";
import { classOf, fetchRoots, stemOf, type Lemma, type RootTree as Tree } from "@/lib/ulum/corpus";
import { wordHref } from "@/lib/tafsirHref";
import { useLocale } from "@/lib/i18n";
import { Section, Silent } from "./Chapter";
import { LETTER_NAMES } from "./terms";
import { useNear, type StudyCtx } from "./study";
import styles from "./AyahStudy.module.css";

/**
 * What the word grows from.
 *
 * The root and its letters are the corpus's. The tree is every lemma the corpus
 * finds grown from that root anywhere in the muṣḥaf, grouped as the
 * grammarians group derivations — the verb by its form, then the verbal nouns,
 * the participles and the rest — each with how often it occurs, and each a way
 * to the first place it stands.
 */

const FORM_PATTERN = ["", "فَعَلَ", "فَعَّلَ", "فاعَلَ", "أَفْعَلَ", "تَفَعَّلَ", "تَفاعَلَ", "اِنْفَعَلَ", "اِفْتَعَلَ", "اِفْعَلَّ", "اِسْتَفْعَلَ", "اِفْعالَّ", "اِفْعَوْعَلَ"];
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

let rootsAsked: Promise<{ roots: { [root: string]: Tree } }> | null = null;

interface Branch {
  id: string;
  label: string;
  ar: string;
  lemmas: Lemma[];
}

function branches(tree: Tree, t: ReturnType<typeof useLocale>["t"]): Branch[] {
  const out = new Map<string, Branch>();
  const add = (id: string, label: string, arLabel: string, l: Lemma) => {
    const b = out.get(id) ?? out.set(id, { id, label, ar: arLabel, lemmas: [] }).get(id)!;
    b.lemmas.push(l);
  };
  for (const l of tree.l) {
    const k = l[1];
    const form = Number(k.replace(/^\D+/, "")) || 1;
    if (k.startsWith("VN")) add("VN", t("ulum.tree.vn"), "المصادر", l);
    else if (k.startsWith("V")) add(`V${form}`, t("ulum.form", { n: ROMAN[form] }), FORM_PATTERN[form] ?? "", l);
    else if (k.startsWith("AP") || k.startsWith("PP")) add("PCPL", t("ulum.tree.pcpl"), "أسماء الفاعلين والمفعولين", l);
    else add("N", t("ulum.tree.nouns"), "الأسماء والصفات", l);
  }
  const order = (b: Branch) => (b.id === "VN" ? 20 : b.id === "PCPL" ? 21 : b.id === "N" ? 22 : Number(b.id.slice(1)));
  return [...out.values()].sort((a, b) => order(a) - order(b));
}

export function RootTree({ ctx }: { ctx: StudyCtx }) {
  const { t, n: num } = useLocale();
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const { cur } = ctx;

  const [trees, setTrees] = useState<{ [root: string]: Tree } | null>(null);
  useEffect(() => {
    if (!near) return;
    rootsAsked ??= fetchRoots();
    let alive = true;
    rootsAsked.then((r) => alive && setTrees(r.roots)).catch(() => (rootsAsked = null));
    return () => {
      alive = false;
    };
  }, [near]);
  const tree = cur.root && trees ? trees[cur.root] : undefined;
  const grown = useMemo(() => (tree ? branches(tree, t) : []), [tree, t]);

  const letters = [...cur.root];
  const stem = stemOf(cur.segs);
  const kind = stem ? classOf(stem) : "";
  const RADICAL = [t("ulum.radical1"), t("ulum.radical2"), t("ulum.radical3"), t("ulum.radical4")];
  const lit = ctx.seen("root");

  if (!cur.root) {
    return (
      <Section id="root" innerRef={ref}>
        <div className={styles.bigLine}>{t("ulum.noRoot")}</div>
        <p className={styles.prose}>{t(kind === "INL" ? "ulum.noRootLetters" : kind === "PN" ? "ulum.noRootName" : "ulum.noRootBody")}</p>
      </Section>
    );
  }

  return (
    <Section id="root" term={t("ulum.t.lughah")} arabic="الاشتقاق" innerRef={ref}>
      <div className={styles.rootHead}>
        <div className={styles.rootTiles} dir="rtl">
          {letters.map((ch, k) => (
            <div key={k} className={`${styles.rootTile} ${lit ? styles.risen : ""}`} style={{ transitionDelay: `${100 + k * 120}ms` }}>
              <div className={styles.rootLetter} lang="ar">
                {ch}
              </div>
              <div className={styles.rootName}>{LETTER_NAMES[ch] ?? ""}</div>
              <div className={styles.rootPos} dir="ltr">
                {RADICAL[k] ?? ""}
              </div>
            </div>
          ))}
        </div>
        {tree && (
          <div className={styles.occ}>
            <span className={styles.occNum}>{num(tree.a)}</span>
            <span className={styles.occText}>{t("ulum.occ", { words: num(tree.w), lemmas: num(tree.l.length) })}</span>
          </div>
        )}
      </div>

      {tree ? (
        <div className={`${styles.tree} ${lit ? styles.treeGrown : ""}`}>
          <div className={styles.treeRoot}>
            <span lang="ar">{letters.join(" ")}</span>
            <span className={styles.treeRootCount}>{t("ulum.tree.ayat", { count: tree.a, countText: num(tree.a) })}</span>
          </div>
          <div className={styles.treeBranches}>
            <div className={styles.treeTrunk} />
            {grown.map((b, bi) => (
              <div key={b.id} className={styles.branch} style={{ transitionDelay: `${250 + bi * 110}ms` }}>
                <div className={styles.branchLabel}>
                  <span className={styles.branchName}>{b.label}</span>
                  <span className={styles.branchAr} lang="ar">
                    {b.ar}
                  </span>
                </div>
                <div className={styles.branchWords}>
                  {b.lemmas.map((l, li) => {
                    const hit = l[0] === cur.lemma;
                    const [s, a, w] = l[3].split(":");
                    return (
                      <Link
                        key={`${l[0]}-${l[1]}-${li}`}
                        href={wordHref(`${s}:${a}`, Number(w))}
                        className={hit ? styles.chipHit : styles.chip}
                        style={{ transitionDelay: `${450 + (bi * 6 + li) * 40}ms` }}
                        title={t("ulum.tree.first", { key: l[3] })}
                      >
                        <span className={styles.chipAr} lang="ar">
                          {l[0]}
                        </span>
                        <span className={styles.chipCount}>×{num(l[2])}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        !trees && <Silent>{t("ulum.loading")}</Silent>
      )}
      <p className={styles.fromBook}>{t("ulum.treeFrom", { corpus: MORPHOLOGY_SOURCE.name })}</p>
    </Section>
  );
}
