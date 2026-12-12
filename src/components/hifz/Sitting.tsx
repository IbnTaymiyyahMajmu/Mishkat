"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ayahAudio } from "@/lib/audio/qari";
import { fetchMushaf } from "@/lib/quran/api";
import { firstLetter, recitedWords } from "@/lib/quran/recited";
import { STRONGEST, depth, grade, useHifz, waitAfter, type Grade } from "@/lib/store/hifz";
import { ayahKey, noteReadKey } from "@/lib/store/reading";
import { useSettings } from "@/lib/store/settings";
import { arabicNumber } from "@/lib/text";
import { useLocale } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { Flame } from "./HifzPage";
import { Remarks } from "./Remarks";
import { useRecite } from "./useRecite";
import styles from "./Hifz.module.css";
import { IN_APP } from "@/lib/store/welcome";

/**
 * A sitting: the ayat one at a time, each covered, recited, and uncovered.
 *
 * It works the way a reciter is tested by a teacher holding the muṣḥaf, with
 * the page doing the holding. The ayah is on the screen behind glass, each
 * word its own pane and each pane as wide as its word, so the shape of the
 * ayah is there to be recited into. The reader recites, and then uncovers it
 * a word at a time to check what they said against what is written. A word
 * they got wrong they tap, which marks it as a teacher's pencil marks a
 * muṣḥaf — and the mark is there, as a dot on the glass, the next time. Then
 * they say how it went, and that decides when the ayah comes back.
 *
 * An ayah met for the first time is not covered to begin with: it is there to
 * be read and heard, and covered when the reader says they have it.
 *
 * Or the page listens. Pressed, Recite opens the microphone and the words
 * are heard as they are said — on this device, by a model that is the
 * site's own file, never sent anywhere: a recitation of the Qur'an is not
 * something to send to a server to be marked. Each pane lifts as its word is
 * said, its ink coloured by how it was said: right, with a fine point of
 * tajwīd to mend, or wrong. A reader who stops is given the next word, in
 * the Qari's voice, as a teacher prompts. Then every word the ear marked is
 * there to hear again — the Qari's saying of it and the reader's own — and
 * how it went is suggested, the reader still the one who says.
 *
 * Before the cover comes off a new ayah, the reader can listen to the Qari
 * and repeat after him, and be heard reading along.
 */

interface Props {
  /** The ayat to go over, by their place among the 6,236, in order. */
  queue: number[];
  /** Those not kept before this sitting: shown first, covered after. */
  fresh: ReadonlySet<number>;
  /** How many more were due than one sitting takes. */
  more: number;
  /** Whether this is the day's due rather than a passage that was asked for. */
  today: boolean;
}

type Words = Map<number, string[]>;

/** An ayah forgotten is asked again before the sitting ends — twice at most, and then left for tomorrow. */
const ASKED_AGAIN = 2;

export function Sitting({ queue, fresh, more, today }: Props) {
  const { t, n, arrows } = useLocale();
  const names = useSurahNames();
  const { settings } = useSettings();
  const hifz = useHifz();

  const [order, setOrder] = useState(queue);
  const [at, setAt] = useState(0);
  const [covered, setCovered] = useState(() => !fresh.has(queue[0]));
  const [shown, setShown] = useState(0);
  const [slips, setSlips] = useState<ReadonlySet<number>>(() => new Set());
  const [hint, setHint] = useState(false);
  const [went, setWent] = useState<ReadonlyMap<number, Grade>>(() => new Map());
  const [again, setAgain] = useState<ReadonlyMap<number, number>>(() => new Map());

  const index = order[at];
  const done = at >= order.length;
  const [surah, ayah] = done ? [0, 0] : ayahKey(index).split(":").map(Number);

  // ── the text ──────────────────────────────────────────────────────────────
  // A surah is asked for when the sitting reaches it, and held: the day's due
  // can run across a dozen surahs, and most sittings never leave one.
  const [texts, setTexts] = useState<ReadonlyMap<number, Words>>(() => new Map());
  const [failed, setFailed] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!surah || texts.has(surah)) return;
    let alive = true;
    fetchMushaf(surah).then(
      (verses) => {
        if (!alive) return;
        const words: Words = new Map(verses.map((v) => [v.verse_number, recitedWords(v.text_uthmani)]));
        setTexts((held) => new Map(held).set(surah, words));
        setFailed(null);
      },
      () => alive && setFailed(surah),
    );
    return () => {
      alive = false;
    };
  }, [surah, texts, attempt]);

  const words = texts.get(surah)?.get(ayah) ?? null;
  const cue = useMemo(() => {
    const before = ayah > 1 ? texts.get(surah)?.get(ayah - 1) : null;
    return before ? before.slice(-3).join(" ") : "";
  }, [texts, surah, ayah]);

  const total = words?.length ?? 0;
  const recite = useRecite({ surah, ayah, qari: settings.qari, strict: settings.reciteStrict });
  const live = recite.progress;
  const reciting = recite.phase === "listening" || recite.phase === "closing";
  const heardAll = recite.phase === "heard" && !!live;
  const open = !covered || shown >= total || heardAll;
  const before = done ? undefined : hifz.get(index);

  // What the ear marked is marked; a tap turns a mark on or off as before.
  const earMarked = useMemo(() => {
    const out = new Set<number>();
    if (!heardAll || !live) return out;
    live.words.forEach((w, i) => {
      if (w.state === "jali" || w.state === "khafi" || w.state === "missing" || recite.prompted.has(i + 1)) out.add(i + 1);
    });
    return out;
  }, [heardAll, live, recite.prompted]);
  const slipped = (position: number) => earMarked.has(position) !== slips.has(position);

  // A long ayah runs past the screen: the word being said is kept in sight.
  const ayahRef = useRef<HTMLParagraphElement | null>(null);
  const saying = reciting ? (live?.words.findIndex((w) => w.state === "current") ?? -1) : -1;
  const sayingAt = saying >= 0 ? saying : reciting ? (live?.reached ?? 0) : -1;
  useEffect(() => {
    if (sayingAt < 0) return;
    const el = ayahRef.current?.querySelectorAll("button")[sayingAt];
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dock = 120;
    if (r.top < 70 || r.bottom > window.innerHeight - dock) {
      el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, [sayingAt]);

  // The voice's level, drawn straight onto the meter: no render for each frame.
  const meter = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!reciting) return;
    let frame = 0;
    const draw = () => {
      if (meter.current) meter.current.style.transform = `scaleX(${0.06 + 0.94 * (recite.level.current ?? 0)})`;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [reciting, recite.level]);

  // ── the recitation, to listen to ──────────────────────────────────────────
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [sounding, setSounding] = useState(false);

  const hush = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    setSounding(false);
  }, []);
  useEffect(() => hush, [hush]);

  /** The Qari's recitation of the ayah; `then`, when he has finished. */
  const listen = (then?: () => void) => {
    if (sounding) return hush();
    const audio = new Audio(ayahAudio(settings.qari, surah, ayah));
    audioRef.current = audio;
    const over = () => audioRef.current === audio && hush();
    audio.addEventListener("ended", () => {
      if (audioRef.current !== audio) return;
      hush();
      then?.();
    });
    audio.addEventListener("error", over);
    setSounding(true);
    void audio.play().catch(over);
  };
  const repeatAfter = () => {
    recite.reset();
    listen(() => void recite.start());
  };

  // ── uncovering, marking, judging ──────────────────────────────────────────
  const uncover = () => setShown((s) => Math.min(total, s + 1));

  const mark = (position: number) =>
    setSlips((held) => {
      const next = new Set(held);
      if (!next.delete(position)) next.add(position);
      return next;
    });

  const judge = (how: Grade) => {
    hush();
    grade(index, how, Array.from({ length: total }, (_, i) => i + 1).filter(slipped));
    recite.reset();
    noteReadKey(ayahKey(index));
    setWent((held) => new Map(held).set(index, how));
    let next = order;
    const asked = again.get(index) ?? 0;
    if (how === "forgot" && asked < ASKED_AGAIN) {
      setAgain((held) => new Map(held).set(index, asked + 1));
      next = [...order, index];
      setOrder(next);
    }
    setAt(at + 1);
    // What comes back in the same sitting has been seen: it comes back covered.
    setCovered(at + 1 < queue.length ? !fresh.has(next[at + 1]) : true);
    setShown(0);
    setSlips(new Set());
  };

  // A keyboard has the same three things to say: the next word, all of it, and how it went.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (done || !words) return;
    const target = e.target as HTMLElement | null;
    if (e.metaKey || e.ctrlKey || e.altKey || target?.closest("button, a, input, select, textarea")) return;
    if (reciting) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!covered) setCovered(true);
      else if (!open) uncover();
    } else if (open && covered && (e.key === "1" || e.key === "2" || e.key === "3")) {
      judge((["forgot", "faltered", "knew"] as const)[Number(e.key) - 1]);
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── the sitting, over ─────────────────────────────────────────────────────
  if (done) {
    const knew = [...went.values()].filter((g) => g === "knew").length;
    const first = queue.length ? ayahKey(queue[0]).split(":").map(Number) : [1, 1];
    const last = queue.length ? ayahKey(queue[queue.length - 1]).split(":").map(Number) : first;
    const onePassage = !today && first[0] === last[0];
    return (
      <div className={`page-shell ${styles.shell}`}>
        <section className={`${styles.hero} ${styles.heroTall}`}>
          <div aria-hidden="true" className={styles.motes} />
          <div className={styles.heroInner}>
            <span className={styles.kicker}>{t("hifz.title")}</span>
            <h1 className={`${styles.title} mk-shine`} data-text={queue.length ? t("hifz.done.title") : t("hifz.done.none")}>
              {queue.length ? t("hifz.done.title") : t("hifz.done.none")}
            </h1>
            {queue.length > 0 && (
              <>
                <p className={styles.status}>{more > 0 ? t("hifz.done.more", { count: more, countText: n(more) }) : t("hifz.done.text")}</p>
                <dl className={styles.stats}>
                  <div>
                    <dt>{t("hifz.done.recited")}</dt>
                    <dd>{n(went.size)}</dd>
                  </div>
                  <div>
                    <dt>{t("hifz.done.knew")}</dt>
                    <dd>{n(knew)}</dd>
                  </div>
                  <div>
                    <dt>{t("hifz.done.again")}</dt>
                    <dd>{n(went.size - knew)}</dd>
                  </div>
                </dl>
              </>
            )}
            <div className={styles.doneDoors}>
              {more > 0 && (
                // The address is already the day's due; read afresh, it is the rest of it.
                <button type="button" className={styles.go} onClick={() => window.location.reload()}>
                  <Flame />
                  {t("hifz.done.carryOn")}
                </button>
              )}
              <Link href="/hifz/" className={more > 0 ? "btn btn-secondary" : styles.go}>
                {t("hifz.head.some")} <span aria-hidden="true">{arrows.next}</span>
              </Link>
              {onePassage && (
                <Link href={`/read/${first[0]}/#${first[0]}:${first[1]}`} className="btn btn-secondary">
                  {t("hifz.done.read", { surah: names.name(first[0]) })}
                </Link>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  const strength = before?.strength ?? 0;
  const was = new Set(before?.slips ?? []);
  const say = (how: Grade) => {
    const wait = waitAfter(before, how);
    return wait === 0 ? t("hifz.s.againToday") : wait === 1 ? t("hifz.s.tomorrow") : t("hifz.s.inDays", { count: wait, countText: n(wait) });
  };

  return (
    <div className={`page-shell ${styles.shell} ${styles.sitting}`}>
      <div className={styles.bar}>
        <Link href="/hifz/" className={styles.leave}>
          <span aria-hidden="true">{arrows.prev}</span> {t("hifz.s.leave")}
        </Link>
        <span className={styles.count} aria-live="polite">
          {t("hifz.s.progress", { n: n(at + 1), total: n(order.length) })}
        </span>
        <span className={styles.fill} style={{ transform: `scaleX(${at / order.length})` }} aria-hidden="true" />
      </div>

      <article className={styles.leaf} key={`${index}:${at}`}>
        <header className={styles.leafHead}>
          <div>
            <span className={`${styles.leafSurah} ${names.arabic ? "surah-ar" : ""}`}>{names.name(surah)}</span>
            <span className={styles.leafAyah}>{t("common.ayahN", { n: n(ayah) })}</span>
          </div>
          <span
            className={styles.held}
            role="img"
            aria-label={t("hifz.s.strength", { n: n(strength), of: n(STRONGEST) })}
            title={t("hifz.s.strength", { n: n(strength), of: n(STRONGEST) })}
          >
            {Array.from({ length: STRONGEST }, (_, i) => (
              <i key={i} data-depth={i < strength ? depth(i + 1) : undefined} />
            ))}
          </span>
        </header>

        {cue && covered && (
          <p className={styles.cue}>
            <span>{t("hifz.s.after")}</span>
            <bdi className="quran" lang="ar" dir="rtl">
              … {cue}
            </bdi>
          </p>
        )}

        {failed === surah ? (
          <div className={styles.waiting}>
            <p>{t("hifz.s.failed")}</p>
            <button type="button" className="btn btn-primary" onClick={() => setAttempt((x) => x + 1)}>
              {t("common.tryAgain")}
            </button>
          </div>
        ) : !words ? (
          <p className={styles.waiting}>{t("common.loadingText")}</p>
        ) : (
          <>
            {/* The whole ayah answers a tap while any of it is covered: a
                thumb reciting along does not have to find the next pane. */}
            <p
              ref={ayahRef}
              className={`quran ${styles.ayah}`}
              lang="ar"
              dir="rtl"
              data-hint={hint || undefined}
              onClick={(e) => {
                if (covered && !open && !reciting && !(e.target as HTMLElement).closest("button")) uncover();
              }}
            >
              {words.map((word, i) => {
                const position = i + 1;
                const w = live?.words[i];
                // a word said — or given — lifts its pane
                const said = !!w && w.state !== "waiting" && w.state !== "current";
                const hidden = covered && i >= shown && !said && !recite.prompted.has(position) && !heardAll;
                const heard = live && (reciting || heardAll) && w && w.state !== "waiting" ? w.state : undefined;
                const next = reciting ? w?.state === "current" || (!live?.words.some((x) => x.state === "current") && i === (live?.reached ?? 0)) : hidden && i === shown;
                return (
                  <span key={i}>
                    <button
                      type="button"
                      className={styles.word}
                      data-state={hidden ? "covered" : "open"}
                      data-next={next || undefined}
                      data-heard={heard}
                      data-slip={(!hidden && slipped(position)) || undefined}
                      aria-label={hidden ? t("hifz.s.covered") : undefined}
                      aria-pressed={!hidden && open && covered ? slipped(position) : undefined}
                      onClick={() => {
                        if (reciting) return;
                        if (hidden) uncover();
                        else if (open && (covered || heardAll)) mark(position);
                      }}
                    >
                      <span className={styles.ink} aria-hidden={hidden || undefined}>
                        {word}
                      </span>
                      {hidden && hint && (
                        <span className={styles.letter} aria-hidden="true">
                          {firstLetter(word)}
                        </span>
                      )}
                      {hidden && was.has(position) && <i className={styles.dot} aria-hidden="true" />}
                    </button>{" "}
                  </span>
                );
              })}
              <span className={styles.marker} data-state={open ? "open" : "covered"} aria-hidden="true">
                {arabicNumber(ayah)}
              </span>
            </p>

            <p className={styles.say} aria-live="polite">
              {recite.phase === "waking"
                ? // the app carries the model; only the site fetches it, once
                  `${t("ear.waking", { pct: recite.ear.state === "loading" ? `${n(Math.round((100 * recite.ear.got) / recite.ear.total))}%` : "" })}${IN_APP ? "" : ` ${t("ear.wakingNote", { mb: n(23) })}`}`
                : reciting
                  ? recite.stray
                    ? recite.strayTo
                      ? t("ear.strayTo", { n: n(recite.strayTo) })
                      : t("ear.astray")
                    : covered
                      ? t("ear.listening")
                      : t("ear.yourTurn")
                  : recite.phase === "denied"
                    ? t("ear.denied")
                    : recite.phase === "failed"
                      ? t("ear.failed")
                      : recite.phase === "nothing"
                        ? t("ear.nothing")
                        : recite.phase === "astray"
                          ? recite.strayTo
                            ? t("ear.strayTo", { n: n(recite.strayTo) })
                            : t("ear.astray")
                        : !covered
                          ? t("hifz.s.learn")
                          : !open
                            ? was.size
                              ? t("hifz.s.reciteMarked")
                              : t("hifz.s.recite")
                            : t("hifz.s.mark")}
              {covered && !open && !reciting && recite.phase !== "waking" && (
                <>
                  {" "}
                  <button type="button" className={styles.textButton} onClick={() => setShown(total)}>
                    {t("hifz.s.all")}
                  </button>
                </>
              )}
            </p>
            {reciting && <p className={styles.private}>{t("ear.private")}</p>}

            {heardAll && live && (
              <Remarks
                progress={live}
                words={words}
                qari={settings.qari}
                verseKey={`${surah}:${ayah}`}
                prompted={recite.prompted}
                canHearMine
                onMine={recite.playMine}
                onDispute={recite.dispute}
                onAgain={covered ? () => void recite.start() : undefined}
              />
            )}
          </>
        )}
      </article>

      {words && (
        <div className={styles.dock}>
          <div className={styles.dockInner}>
            {reciting || recite.phase === "waking" ? (
              <>
                {reciting && (
                  <button type="button" className="btn btn-secondary" onClick={recite.promptNext} disabled={recite.phase === "closing"}>
                    {t("ear.prompt")}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.go}
                  onClick={recite.phase === "waking" ? recite.reset : recite.finish}
                  disabled={recite.phase === "closing"}
                >
                  {reciting && <span ref={meter} className={styles.level} role="img" aria-label={t("ear.level")} />}
                  <Mic />
                  {recite.phase === "waking" ? t("hifz.s.stop") : t("ear.done")}
                </button>
              </>
            ) : !covered ? (
              <>
                <button type="button" className="btn btn-secondary" onClick={() => listen()} aria-pressed={sounding}>
                  <Ear on={sounding} />
                  {sounding ? t("hifz.s.stop") : t("hifz.s.listen")}
                </button>
                <button type="button" className="btn btn-secondary" onClick={repeatAfter}>
                  <Mic />
                  {heardAll || recite.phase === "nothing" || recite.phase === "astray" ? t("ear.again") : t("ear.repeat")}
                </button>
                <button
                  type="button"
                  className={styles.go}
                  onClick={() => {
                    hush();
                    recite.reset();
                    setCovered(true);
                  }}
                >
                  {t("hifz.s.cover")}
                </button>
              </>
            ) : !open ? (
              <>
                <button type="button" className="btn btn-secondary" onClick={() => setHint((h) => !h)} aria-pressed={hint}>
                  {t("hifz.s.hint")}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => listen()} aria-pressed={sounding}>
                  <Ear on={sounding} />
                  {sounding ? t("hifz.s.stop") : t("hifz.s.listen")}
                </button>
                <button type="button" className={styles.go} onClick={() => void recite.start()}>
                  <Mic />
                  {t("ear.recite")}
                </button>
              </>
            ) : (
              <>
                {(["forgot", "faltered", "knew"] as const).map((how) => (
                  <button
                    key={how}
                    type="button"
                    className={styles.grade}
                    data-how={how}
                    data-suggested={recite.suggested === how || undefined}
                    title={recite.suggested === how ? t("ear.suggested") : undefined}
                    onClick={() => judge(how)}
                  >
                    <b>{t(`hifz.s.${how}`)}</b>
                    <small>{say(how)}</small>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Mic() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5.5" y="1.8" width="5" height="8.2" rx="2.5" />
      <path d="M3 7.8a5 5 0 0 0 10 0M8 12.8v1.8" />
    </svg>
  );
}

function Ear({ on }: { on: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {on ? <path d="M4.5 3.5v9M11.5 3.5v9" /> : <path d="M2.5 6v4h2.5l3.5 3V3L5 6zM11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9" />}
    </svg>
  );
}
