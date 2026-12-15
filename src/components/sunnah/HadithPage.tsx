"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { fetchVerse } from "@/lib/quran/api";
import { SURAH_NAMES } from "@/lib/quran/surahNames";
import { useSettings } from "@/lib/store/settings";
import { useLocale, type MessageKey } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { CITES, FILED, TRACED, fetchSunnahIndex, type SunnahIndex } from "@/lib/sunnah/data";
import { collectionName } from "@/lib/sunnah/names";
import { useAyahHadith, type AyahHadith } from "@/lib/sunnah/useAyahHadith";
import { isArabic } from "@/lib/sunnah/words";
import { AyahTakhrij } from "./AyahTakhrij";
import { CheckResults, Looking } from "./CheckResults";
import { HadithCard } from "./HadithCard";
import styles from "./Sunnah.module.css";

/**
 * The hadith, as the site holds them: `/hadith/` to check one, `/hadith/?v=2:255`
 * for those on an ayah.
 *
 * Its two halves answer the two questions a reader of the Qurʾān has of the
 * Sunnah. "Is this hadith sound?" — bring it, from a tafsir or a book or a
 * message, and see where it stands among some forty-five thousand, and every
 * grading of it under its grader's name. "What did the Prophet ﷺ say of this
 * ayah?" — see what the collectors themselves filed under it, and what quotes
 * it, as sunnah.com's editors mark them. And, at `?v=2:255&view=takhrij`,
 * "Where do the hadith the commentators bring on it stand?" — the takhrīj of
 * every hadith the tafsirs held here bring on the ayah (AyahTakhrij.tsx).
 *
 * All of it is read from the site's own copy of sunnah.com
 * (`scripts/build-sunnah.mjs`); the page asks nobody.
 */

type Tab = "check" | "ayah" | "takhrij";
const TAB_NAMES: Record<Tab, MessageKey> = { check: "hadith.tab.check", ayah: "hadith.tab.ayah", takhrij: "hadith.tab.takhrij" };

const keyOf = (v: string | null): [number, number] | null => {
  const m = /^(\d{1,3}):(\d{1,3})$/.exec((v ?? "").trim());
  if (!m) return null;
  const s = Number(m[1]);
  const a = Number(m[2]);
  return s >= 1 && s <= 114 && a >= 1 && a <= SURAH_NAMES[s - 1].ayat ? [s, a] : null;
};

/** The ayah before or after, across the end of a surah. */
function step([s, a]: [number, number], by: 1 | -1): [number, number] | null {
  if (by === 1) return a < SURAH_NAMES[s - 1].ayat ? [s, a + 1] : s < 114 ? [s + 1, 1] : null;
  return a > 1 ? [s, a - 1] : s > 1 ? [s - 1, SURAH_NAMES[s - 2].ayat] : null;
}

export function HadithPage() {
  const { t, n, arabicScript } = useLocale();
  const params = useSearchParams();
  const router = useRouter();
  const asked = keyOf(params.get("v"));
  const tab: Tab = params.get("view") === "takhrij" ? "takhrij" : params.get("v") ? "ayah" : "check";
  const [index, setIndex] = useState<SunnahIndex | null>(null);

  useEffect(() => {
    let alive = true;
    fetchSunnahIndex()
      .then((i) => alive && setIndex(i))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const go = (to: Tab, key?: string) => {
    const v = key ?? (asked ? `${asked[0]}:${asked[1]}` : "1:1");
    router.replace(to === "check" ? "/hadith/" : `/hadith/?v=${v}${to === "takhrij" ? "&view=takhrij" : ""}`, { scroll: false });
  };

  return (
    <div className={`page-shell ${styles.page}`}>
      <div className="page-body" data-hadith-check>
        <div className="kicker">{t("hadith.kicker")}</div>
        <h1 className={styles.title}>{t("hadith.title")}</h1>
        <p className={styles.lede}>
          {index ? t("hadith.lede", { count: n(index.count), books: n(index.collections.length) }) : t("hadith.ledeSoon")}
        </p>

        <div className={styles.tabs} role="tablist">
          {(["check", "ayah", "takhrij"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`${styles.tab} ${tab === k ? styles.tabOn : ""}`} onClick={() => go(k)}>
              {t(TAB_NAMES[k])}
            </button>
          ))}
        </div>

        {tab === "check" ? <Check /> : <OnAyah at={asked} takhrij={tab === "takhrij"} go={(key) => go(tab, key)} />}

        <section className={styles.held} aria-labelledby="hadith-held">
          <div className="kicker">{t("hadith.held.kicker")}</div>
          <h2 id="hadith-held" className={styles.groupTitle}>
            {t("hadith.held.title")}
          </h2>
          <p className={styles.groupWhy}>{index ? t("hadith.held.body", { date: index.fetched.newest }) : t("ulum.loading")}</p>
          {index && (
            <table className={styles.heldTable}>
              <thead>
                <tr>
                  <th>{t("hadith.held.collection")}</th>
                  <th>{t("hadith.held.count")}</th>
                  <th>{t("hadith.held.graded")}</th>
                </tr>
              </thead>
              <tbody>
                {index.collections.map((c) => (
                  <tr key={c.key}>
                    <td>{collectionName(c.key, arabicScript, c)}</td>
                    <td>{n(c.count)}</td>
                    <td>{graders(c.graders, c.key, t) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className={styles.note}>{t("hadith.held.missing")}</p>
          <p className={styles.note}>
            {t("hadith.credit")}{" "}
            <a href="https://sunnah.com" target="_blank" rel="noopener noreferrer">
              sunnah.com ↗
            </a>
          </p>
        </section>
      </div>
    </div>
  );
}

function graders(by: Record<string, number>, key: string, t: (k: MessageKey) => string): string {
  const names: Record<string, MessageKey> = { albani: "hadith.by.albani", darussalam: "hadith.by.darussalam", zubair: "hadith.by.zubair" };
  return Object.entries(by)
    .sort((a, b) => b[1] - a[1])
    .map(([who]) => (who ? (names[who] ? t(names[who]) : who) : key === "bukhari" || key === "muslim" ? t("ulum.sahih") : t("hadith.by.sunnah")))
    .join(" · ");
}

function Check() {
  const { t } = useLocale();
  const [draft, setDraft] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const submit = () => setAsked(draft.replace(/\s+/g, " ").trim() || null);
  return (
    <>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="hadith-text">
          {t("hadith.input.label")}
        </label>
        <textarea
          id="hadith-text"
          className={styles.textarea}
          value={draft}
          dir={isArabic(draft) ? "rtl" : "auto"}
          placeholder={t("hadith.input.placeholder")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className={styles.formRow}>
          <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
            {t("hadith.input.go")}
          </button>
          {draft && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setDraft("");
                setAsked(null);
              }}
            >
              {t("hadith.input.clear")}
            </button>
          )}
          <span className={styles.hint}>{t("hadith.input.hint")}</span>
        </div>
      </form>
      {asked && <CheckResults text={asked} />}
    </>
  );
}

const GROUPS: { bit: number; title: MessageKey; why: MessageKey }[] = [
  { bit: FILED, title: "hadith.group.filed", why: "hadith.group.filedWhy" },
  { bit: CITES, title: "hadith.group.cites", why: "hadith.group.citesWhy" },
  { bit: TRACED, title: "hadith.group.traced", why: "hadith.group.tracedWhy" },
];

function OnAyah({ at, takhrij, go }: { at: [number, number] | null; takhrij: boolean; go: (key: string) => void }) {
  const { t, arrows } = useLocale();
  const names = useSurahNames();
  const translationId = useSettings().settings.translationId;
  const [s, a] = at ?? [1, 1];
  const [draft, setDraft] = useState(`${s}:${a}`);
  useEffect(() => {
    // The box follows the ayah when it is changed by the arrows or the address.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(`${s}:${a}`);
  }, [s, a]);
  const [text, setText] = useState<{ key: string; ar: string } | null>(null);
  useEffect(() => {
    let alive = true;
    fetchVerse(`${s}:${a}`, translationId)
      .then((v) => alive && v && setText({ key: `${s}:${a}`, ar: v.text_uthmani }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [s, a, translationId]);

  const before = step([s, a], -1);
  const after = step([s, a], 1);

  return (
    <>
      <form
        className={styles.ayahPick}
        onSubmit={(e) => {
          e.preventDefault();
          if (keyOf(draft)) go(draft.trim());
        }}
      >
        <button type="button" className="btn btn-secondary" disabled={!before} onClick={() => before && go(`${before[0]}:${before[1]}`)} aria-label={t("hadith.ayah.before")}>
          {arrows.prev}
        </button>
        <label className="sr-only" htmlFor="hadith-ayah">
          {t("hadith.ayah.label")}
        </label>
        <input id="hadith-ayah" className={styles.ayahInput} value={draft} onChange={(e) => setDraft(e.target.value)} inputMode="numeric" placeholder="2:255" />
        <button type="submit" className="btn btn-primary" disabled={!keyOf(draft)}>
          {t("hadith.ayah.go")}
        </button>
        <button type="button" className="btn btn-secondary" disabled={!after} onClick={() => after && go(`${after[0]}:${after[1]}`)} aria-label={t("hadith.ayah.after")}>
          {arrows.next}
        </button>
        <span className={styles.hint}>
          {names.name(s)} · <Link href={`/ayah/?v=${s}:${a}`}>{t("hadith.ayah.study")}</Link>
        </span>
      </form>
      {text?.key === `${s}:${a}` && (
        <p className={styles.ayahText} lang="ar" dir="rtl">
          {text.ar}
        </p>
      )}
      {takhrij ? (
        <>
          <p className={styles.groupWhy}>{t("takhrij.ayah.lede")}</p>
          <AyahTakhrij surah={s} ayah={a} ayahText={text?.key === `${s}:${a}` ? text.ar : undefined} />
        </>
      ) : (
        <OnAyahHadith s={s} a={a} />
      )}
    </>
  );
}

/** What the collectors filed under the ayah, what quotes it, and what Ibn Kathīr brings on it. */
function OnAyahHadith({ s, a }: { s: number; a: number }) {
  const { t, n } = useLocale();
  const held = useAyahHadith(s, a);
  // Each hadith once, under the first of the ways it bears on the ayah.
  const groups = useMemo(() => {
    const seen = new Set<number>();
    return GROUPS.map((g) => {
      const items = (held?.entries ?? []).filter((e) => e.how & g.bit && !seen.has(e.hadith.id));
      items.forEach((e) => seen.add(e.hadith.id));
      return { ...g, items };
    });
  }, [held]);
  const collection = (key: string) => held?.index?.collections.find((c) => c.key === key);

  return (
    <>
      {!held ? (
        <Looking>{t("hadith.ayah.looking")}</Looking>
      ) : !held.entries.length ? (
        <div className={styles.none}>
          <p>{t("hadith.ayah.none", { key: `${s}:${a}` })}</p>
        </div>
      ) : (
        <>
          <p className={styles.summary}>{t("hadith.ayah.count", { count: held.entries.length, key: `${s}:${a}` })}</p>
          {groups.map((g) =>
            g.items.length ? (
              <section key={g.bit} className={styles.group}>
                <div className={styles.groupHead}>
                  <h2 className={styles.groupTitle}>{t(g.title)}</h2>
                  <span className={styles.hint}>{n(g.items.length)}</span>
                </div>
                <p className={styles.groupWhy}>{t(g.why)}</p>
                <div className={styles.results}>
                  {g.items.map((e: AyahHadith) => (
                    <HadithCard key={e.hadith.id} hadith={e.hadith} collection={collection(e.hadith.collection)} how={e.how} brought />
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </>
      )}
    </>
  );
}
