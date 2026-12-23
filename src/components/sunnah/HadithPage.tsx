"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchVerse } from "@/lib/quran/api";
import { SURAH_NAMES } from "@/lib/quran/surahNames";
import { useSettings } from "@/lib/store/settings";
import { tafsirHref } from "@/lib/tafsirHref";
import { useLocale, type MessageKey } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { CITES, FILED, TRACED, fetchSunnahIndex, type SunnahIndex } from "@/lib/sunnah/data";
import { collectionName } from "@/lib/sunnah/names";
import { useAyahHadith, type AyahHadith } from "@/lib/sunnah/useAyahHadith";
import { isArabic } from "@/lib/sunnah/words";
import { AyahTakhrij } from "./AyahTakhrij";
import { AyahField, LitMushaf, useLit, type Measure } from "./LitMushaf";
import { CheckResults, Looking } from "./CheckResults";
import { HadithCard } from "./HadithCard";
import styles from "./Sunnah.module.css";

/**
 * The hadith, as the site holds them: `/hadith/` for the lit muṣḥaf — every
 * ayah a light, brighter the more hadith speak of it (LitMushaf.tsx) —
 * `/hadith/?s=2` with a surah opened in it, `/hadith/?v=2:255` for the hadith
 * on an ayah, and `/hadith/?view=check` to check one.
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

type Tab = "ayah" | "check" | "takhrij";
const TAB_NAMES: Record<Tab, MessageKey> = { ayah: "hadith.tab.ayah", check: "hadith.tab.check", takhrij: "hadith.tab.takhrij" };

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
  // The ayat first: a reader who does not yet know where the Sunnah speaks of
  // the Qurʾān is shown, before being asked anything.
  const view = params.get("view");
  const tab: Tab = view === "takhrij" ? "takhrij" : view === "check" ? "check" : "ayah";
  const openSurah = Number(params.get("s")) || null;
  const [index, setIndex] = useState<SunnahIndex | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetchSunnahIndex()
      .then((i) => alive && setIndex(i))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  /** To a tab; to an ayah in it, or (`key` null) to its map with a surah opened. */
  const go = (to: Tab, key?: string | null, surah?: number) => {
    const at = key === undefined ? (asked ? `${asked[0]}:${asked[1]}` : null) : key;
    const q = new URLSearchParams();
    if (to !== "ayah") q.set("view", to);
    if (to !== "check" && at) q.set("v", at);
    if (to !== "check" && !at && surah) q.set("s", String(surah));
    const query = q.toString();
    // A light opened is a step taken, and Back brings the map again; the
    // tabs and the arrows only change what is being looked at.
    const href = `/hadith/${query ? `?${query}` : ""}`;
    if (key && !asked) router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
    // The page scrolls inside its own shell: an ayah opened is read from the top.
    if (key) shellRef.current?.scrollTo({ top: 0 });
  };
  const measure: Measure = tab === "takhrij" ? "k" : "h";

  return (
    <div className={`page-shell ${styles.page}`} ref={shellRef}>
      <div className="page-body" data-hadith-check>
        <div className="kicker">{t("hadith.kicker")}</div>
        <h1 className={styles.title}>{t(tab === "check" ? "hadith.title" : "hadith.map.title")}</h1>
        <p className={styles.lede}>
          {tab === "check"
            ? index
              ? t("hadith.lede", { count: n(index.count), books: n(index.collections.length) })
              : t("hadith.ledeSoon")
            : tab === "takhrij"
              ? t("hadith.map.takhrijLede")
              : index
                ? t("hadith.map.lede", { count: n(index.count), books: n(index.collections.length) })
                : t("hadith.map.ledeSoon")}
        </p>

        <div className={styles.tabs} role="tablist">
          {(["ayah", "check", "takhrij"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`${styles.tab} ${tab === k ? styles.tabOn : ""}`} onClick={() => go(k)}>
              {t(TAB_NAMES[k])}
            </button>
          ))}
        </div>

        {tab === "check" ? (
          <Check />
        ) : asked ? (
          <OnAyah at={asked} measure={measure} takhrij={tab === "takhrij"} go={(key) => go(tab, key)} back={(surah) => go(tab, null, surah)} />
        ) : (
          <LitMushaf key={tab} measure={measure} open={openSurah} onPick={(key) => go(tab, key)} />
        )}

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

function OnAyah({
  at,
  measure,
  takhrij,
  go,
  back,
}: {
  at: [number, number];
  measure: Measure;
  takhrij: boolean;
  go: (key: string) => void;
  back: (surah: number) => void;
}) {
  const { t, arrows } = useLocale();
  const names = useSurahNames();
  const lit = useLit();
  const translationId = useSettings().settings.translationId;
  const [s, a] = at;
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

  // The arrows go from light to light: to the next ayah something is said
  // of, across the end of a surah, passing over the ayat with nothing on them.
  const counts = lit?.[measure];
  const litStep = (by: 1 | -1): [number, number] | null => {
    let at = step([s, a], by);
    while (at && counts && !counts[at[0] - 1]?.[at[1] - 1]) at = step(at, by);
    return at;
  };
  const before = litStep(-1);
  const after = litStep(1);
  const here = counts?.[s - 1]?.[a - 1] ?? 0;

  return (
    <>
      <nav className={styles.ayahNav} aria-label={t("hadith.ayah.label")}>
        <button type="button" className={styles.toMap} onClick={() => back(s)}>
          {arrows.prev} {t("hadith.map.back")}
        </button>
        <div className={styles.ayahHere}>
          <span className={`${styles.ayahName} ${names.arabic ? "surah-ar" : ""}`}>{names.name(s)}</span>
          <span className={styles.ayahKey}>
            {s}:{a}
          </span>
        </div>
        <div className={styles.ayahSteps}>
          <button type="button" className="btn btn-secondary" disabled={!before} onClick={() => before && go(`${before[0]}:${before[1]}`)} aria-label={t("hadith.map.prevLit")} title={t("hadith.map.prevLit")}>
            {arrows.prev}
          </button>
          <button type="button" className="btn btn-secondary" disabled={!after} onClick={() => after && go(`${after[0]}:${after[1]}`)} aria-label={t("hadith.map.nextLit")} title={t("hadith.map.nextLit")}>
            {arrows.next}
          </button>
        </div>
      </nav>
      {/* The surah's other lights, the one open ringed: the next place to go is
          in sight rather than a number to guess. */}
      {counts && (
        <div className={styles.ayahField}>
          <AyahField surah={s} counts={counts[s - 1] ?? []} filed={measure === "h" ? lit?.f[s - 1] : undefined} measure={measure} current={a} onPick={go} />
          <span className={styles.hint}>
            {here ? t(measure === "h" ? "hadith.map.cellHadith" : "hadith.map.cellReports", { key: `${s}:${a}`, count: here }) : t("hadith.map.cellNone", { key: `${s}:${a}` })}
            {" · "}
            <Link href={tafsirHref({ v: `${s}:${a}`, room: "deep" })}>{t("hadith.ayah.study")}</Link>
          </span>
        </div>
      )}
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
