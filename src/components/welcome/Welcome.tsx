"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { LOCALES, useLocale, type LocaleId, type MessageKey } from "@/lib/i18n";
import { chooseLight, useLight, type Theme } from "@/lib/store/settings";
import { finishWelcome, IN_APP, setWelcomeStep, useWelcome } from "@/lib/store/welcome";
import { useClosedByBack } from "@/lib/back";
import { canPinLamp, pinLamp } from "@/lib/app";
import { useSwipe } from "@/lib/useSwipe";
import { WelcomeScene } from "./WelcomeScene";
import { PrintChoice, ReciterChoice, TranslationChoice, languageName } from "./Choices";
import { useSettings } from "@/lib/store/settings";
import { GLOSS_LANGUAGES } from "@/lib/quran/resources";
import styles from "./Welcome.module.css";

/**
 * The welcome the app opens with, the first time.
 *
 * Four steps, one decision each: the language the site speaks; the light it is
 * read in; what is here; and the way in. The first is asked in every language
 * at once — the word "Language" turns through each of them — because a reader
 * cannot be asked in a language they do not read which language they read.
 * Once it is chosen the whole welcome is in it, and Skip is there on every
 * step after, for a reader who wants only to begin.
 *
 * The two choices are the site's own settings, set the way Settings sets
 * them. Nothing else is touched.
 *
 * Shown by the apps, once (`IN_APP`); and anywhere when the address has
 * `?welcome` in it, or the reader asks for it again from Settings.
 */

/** Spanish is left out until its translation is finished. */
const OFFERED = LOCALES.filter((l) => l.id !== "es");

/** "Language", and "Choose your language", in each language, said in itself. */
const ASKED: { id: LocaleId; word: string; line: string }[] = [
  { id: "en", word: "Language", line: "Choose your language" },
  { id: "ar", word: "اللغة", line: "اختر لغتك" },
  { id: "ur", word: "زبان", line: "اپنی زبان منتخب کریں" },
  { id: "ps", word: "ژبه", line: "خپله ژبه وټاکئ" },
  { id: "fa", word: "زبان", line: "زبان خود را انتخاب کنید" },
];

const RTL = new Set(LOCALES.filter((l) => l.dir === "rtl").map((l) => l.id));

const LIGHTS: { id: Theme; name: MessageKey; note: MessageKey }[] = [
  { id: "dawn", name: "welcome.light.dawn", note: "welcome.light.dawnNote" },
  { id: "day", name: "welcome.light.day", note: "welcome.light.dayNote" },
  { id: "evening", name: "welcome.light.evening", note: "welcome.light.eveningNote" },
  { id: "night", name: "welcome.light.night", note: "welcome.light.nightNote" },
];

const TOUR: { icon: ReactNode; title: MessageKey; text: MessageKey }[] = [
  { icon: <BookIcon />, title: "welcome.tour.read", text: "welcome.tour.readText" },
  { icon: <ShelfIcon />, title: "welcome.tour.tafsir", text: "welcome.tour.tafsirText" },
  { icon: <NicheIcon />, title: "welcome.tour.niche", text: "welcome.tour.nicheText" },
];

/**
 * Language, light, muṣḥaf, reciter, translation, what is here, and in. Every
 * step after the first is a choice with a sensible answer already made, so
 * Skip, from the second on, keeps what was chosen and leaves the rest.
 */
const STEPS = 7;
const TOUR_STEP = 5;

/** The words of an-Nūr 24:35 the site is named from, as the corpus gives them (public/corpus/morph/24.json). */
const AYAH = "ٱللَّهُ نُورُ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضِ مَثَلُ نُورِهِۦ كَمِشْكَوٰةٍ فِيهَا مِصْبَاحٌ ٱلْمِصْبَاحُ فِى زُجَاجَةٍ";

const noSubscription = () => () => {};

function askedInAddress(): boolean {
  return new URLSearchParams(window.location.search).has("welcome");
}

/** The phone's own language, if it is one offered here. */
function deviceLocale(): LocaleId | null {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.toLowerCase().split("-")[0];
    const id = (base === "prs" ? "fa" : base) as LocaleId;
    if (OFFERED.some((l) => l.id === id)) return id;
  }
  return null;
}

/**
 * Whether the reader had settings before the welcome first opened — someone
 * who used the app before this version, whose language is already theirs.
 * Read once, as the file loads, before anything here can write them.
 */
const hadSettings = (() => {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem("mishkat.settings.v1") !== null;
  } catch {
    return false;
  }
})();

export function Welcome() {
  const state = useWelcome();
  const asked = useSyncExternalStore(noSubscription, askedInAddress, () => false);
  // Only ever drawn in the browser, never into the exported HTML: what it
  // shows depends on what this reader has kept (their step, whether they have
  // chosen a language), which the export cannot know — drawn there, the app
  // would open on an empty welcome and then disagree with itself. Until then
  // the opening script keeps the page under it hidden.
  const inBrowser = useSyncExternalStore(noSubscription, () => true, () => false);
  const [closed, setClosed] = useState(false);
  const shown = inBrowser && !closed && ((IN_APP && !state.done) || state.again || asked);

  // The opening script hides the page under the welcome until it is drawn
  // (layout.tsx); once it is not to be shown, the page is let go.
  useLayoutEffect(() => {
    if (inBrowser && !shown) delete document.documentElement.dataset.welcome;
  }, [inBrowser, shown]);

  if (!shown) return null;
  return (
    <Flow
      initialStep={state.step}
      onDone={() => {
        finishWelcome();
        setClosed(true);
      }}
    />
  );
}

function Flow({ initialStep, onDone }: { initialStep: number; onDone: () => void }) {
  const { t, chosen: locale, setLocale, rtl, arrows } = useLocale();
  const light = useLight();
  const { update } = useSettings();
  const [step, setStep] = useState(() => Math.min(initialStep, STEPS - 1));
  const [picked, setPicked] = useState(hadSettings || initialStep > 0);
  const [leaving, setLeaving] = useState(false);
  const [frame, setFrame] = useState({ focus: 0.36, span: 0.3 });
  const device = useSyncExternalStore(noSubscription, deviceLocale, () => null);

  // The word "Language" says itself in each language in turn, starting with
  // the phone's own. It first stands alone in the middle of the lamp's light;
  // then it rises, and the languages come up under it.
  const [speaking, setSpeaking] = useState(() => {
    const own = typeof navigator === "undefined" ? null : deviceLocale();
    return Math.max(0, ASKED.findIndex((a) => a.id === own));
  });
  const [opening, setOpening] = useState(() => !picked && step === 0 && !stillMotion());
  // It keeps turning for as long as the step is on screen, chosen or not:
  // whoever picks the phone up next is asked in their own language too. A
  // choice says its own word at once, and the turning goes on from there.
  const [chose, setChose] = useState(0);
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (step !== 0 || leaving) return;
    const id = window.setInterval(() => setSpeaking((i) => (i + 1) % ASKED.length), SAYING);
    return () => clearInterval(id);
  }, [step, leaving, chose]);
  const settleTimer = useRef(0);
  useEffect(() => () => clearTimeout(settleTimer.current), []);
  const settle = () => {
    // off, then on in the next frame, so a second choice swells again
    setSettling(false);
    requestAnimationFrame(() => setSettling(true));
    clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => setSettling(false), 1300);
  };
  // Where "alone in the middle" is: from the word's own place to the middle
  // of the step, measured without the opening's transform.
  const askRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const ask = askRef.current;
    const slide = ask?.parentElement;
    if (!ask || !slide) return;
    const place = () => {
      const drop = slide.clientHeight * 0.4 - (ask.offsetTop + ask.offsetHeight / 2);
      ask.style.setProperty("--drop", `${Math.max(0, Math.round(drop))}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);
  useEffect(() => {
    if (!opening) return;
    const done = () => setOpening(false);
    const id = window.setTimeout(done, OPENING);
    window.addEventListener("pointerdown", done, { once: true });
    window.addEventListener("keydown", done, { once: true });
    return () => {
      clearTimeout(id);
      window.removeEventListener("pointerdown", done);
      window.removeEventListener("keydown", done);
    };
  }, [opening]);
  const slides = useRef<(HTMLElement | null)[]>([]);
  const register = useCallback((index: number, el: HTMLElement | null) => {
    slides.current[index] = el;
  }, []);

  const go = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(STEPS - 1, to));
      setStep(next);
      setWelcomeStep(next);
    },
    [],
  );

  const leave = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => {
      onDone();
      // The reader goes in at the top of the page under it.
      document.getElementById("main")?.focus({ preventScroll: true });
    }, still ? 200 : 1500);
  }, [leaving, onDone]);

  // Back goes back a step; from the first, it is the app's own.
  useClosedByBack(step > 0 && !leaving, () => go(step - 1));

  // Swiping between steps, except across the tour's own cards.
  const swipe = useSwipe((to) => {
    if (leaving) return;
    if (to === "next" && (step > 0 || picked) && step < STEPS - 1) go(step + 1);
    if (to === "prev" && step > 0) go(step - 1);
  });

  // The lamp is put in the clear space of the step on screen.
  useLayoutEffect(() => {
    const measure = () => {
      const space = slides.current[step]?.querySelector<HTMLElement>("[data-space]");
      if (!space) return;
      const r = space.getBoundingClientRect();
      if (r.height > 0) setFrame({ focus: (r.top + r.height / 2) / window.innerHeight, span: (r.height / window.innerHeight) * 0.8 });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [step, locale]);

  // Focus goes to the heading of each step as it arrives, so a screen reader
  // reads it, and a keyboard starts from it.
  useEffect(() => {
    const id = window.setTimeout(() => slides.current[step]?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true }), 420);
    return () => clearTimeout(id);
  }, [step]);

  // The page under the welcome is neither seen nor reached while it is open
  // (globals.css hides what carries data-under); as the reader goes in, it is
  // shown again for the light to open onto.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const under = document.querySelector<HTMLElement>("[data-under]");
    if (leaving) {
      delete root.dataset.welcome;
      under?.removeAttribute("inert");
      return;
    }
    root.dataset.welcome = "";
    under?.setAttribute("inert", "");
    return () => under?.removeAttribute("inert");
  }, [leaving]);

  const choose = (id: LocaleId) => {
    setLocale(id);
    setPicked(true);
    // A new reader's word meanings follow the language they read in, where
    // the corpus has meanings in it. Someone who had settings keeps theirs.
    if (!hadSettings && GLOSS_LANGUAGES.some((g) => g.id === id)) update({ glossLanguage: id });
    try {
      navigator.vibrate?.(8);
    } catch {
      /* no vibration */
    }
  };

  const primary: MessageKey = step === STEPS - 1 ? "welcome.begin" : "welcome.continue";
  const canGoOn = step > 0 || picked;

  return (
    <div
      ref={swipe}
      className={styles.welcome}
      role="dialog"
      aria-modal="true"
      aria-label={t("welcome.label")}
      data-leaving={leaving ? "" : undefined}
      data-light={light}
    >
      <WelcomeScene lit={picked} step={step} steps={STEPS} light={light} flare={leaving} focus={frame.focus} span={frame.span} />

      <div className={styles.bar}>
        <button
          type="button"
          className={styles.back}
          onClick={() => go(step - 1)}
          data-hidden={step === 0 ? "" : undefined}
          tabIndex={step === 0 ? -1 : 0}
          aria-label={t("welcome.back")}
        >
          <span aria-hidden="true">{arrows.prev}</span>
        </button>
        <ol className={styles.progress} aria-label={t("welcome.progress", { n: step + 1, total: STEPS })}>
          {Array.from({ length: STEPS }, (_, i) => (
            <li key={i} data-on={i <= step ? "" : undefined} data-here={i === step ? "" : undefined} />
          ))}
        </ol>
        <button
          type="button"
          className={styles.skip}
          onClick={leave}
          data-hidden={!picked || step === STEPS - 1 ? "" : undefined}
          tabIndex={!picked || step === STEPS - 1 ? -1 : 0}
        >
          {t("welcome.skip")}
        </button>
      </div>

      <div className={styles.track}>
        {/* ── 1. Language ─────────────────────────────────────────────── */}
        <Slide index={0} step={step} register={register} rtl={rtl}>
          <header ref={askRef} className={styles.ask} data-opening={opening ? "" : undefined}>
            <h2 tabIndex={-1} className={styles.srOnly}>
              {ASKED.find((a) => a.id === locale)?.line ?? ASKED[0].line}
            </h2>
            <Saying at={speaking} settling={settling} />
          </header>
          <div className={styles.space} data-space />
          <div
            className={styles.choices}
            role="radiogroup"
            aria-label={t("welcome.label")}
            data-opening={opening ? "" : undefined}
          >
            {OFFERED.map((l, i) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={picked && locale === l.id}
                className={styles.choice}
                style={{ ["--i" as string]: i }}
                data-on={picked && locale === l.id ? "" : undefined}
                data-speaking={ASKED[speaking]?.id === l.id ? "" : undefined}
                data-lang={l.id}
                onClick={() => {
                  setOpening(false);
                  choose(l.id);
                  const said = ASKED.findIndex((a) => a.id === l.id);
                  if (said >= 0) setSpeaking(said);
                  setChose((c) => c + 1);
                  settle();
                }}
              >
                <span className={styles.choiceLamp} aria-hidden="true" />
                <span className={styles.choiceLabel} data-script={l.script} data-lang={l.id} lang={l.id} dir={l.dir}>
                  {l.label}
                </span>
                {l.id !== locale && (
                  <span className={styles.choiceName} data-script={LOCALES.find((x) => x.id === locale)?.script}>
                    {languageName(l.id, locale, l.name)}
                  </span>
                )}
                {device === l.id && (
                  <span className={styles.choiceHint}>{t("welcome.device")}</span>
                )}
              </button>
            ))}
          </div>
          <p className={styles.scope} data-hidden={picked ? undefined : ""}>
            {t("welcome.languageNote")}
          </p>
        </Slide>

        {/* ── 2. Light ────────────────────────────────────────────────── */}
        <Slide index={1} step={step} register={register} rtl={rtl}>
          <header className={styles.head}>
            <h2 tabIndex={-1} className={styles.title}>
              {t("welcome.light.title")}
            </h2>
            <p className={styles.note}>{t("welcome.light.note")}</p>
          </header>
          <div className={styles.space} data-space />
          <div className={styles.lights} role="radiogroup" aria-label={t("welcome.light.title")}>
            {LIGHTS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={light === l.id}
                className={styles.lightChoice}
                data-on={light === l.id ? "" : undefined}
                onClick={() => chooseLight(l.id)}
              >
                <span className={styles.swatch} data-swatch={l.id} aria-hidden="true">
                  <span />
                </span>
                <span className={styles.lightName}>{t(l.name)}</span>
                <span className={styles.lightNote}>{t(l.note)}</span>
              </button>
            ))}
          </div>
        </Slide>

        {/* ── 3. The muṣḥaf ──────────────────────────────────────────── */}
        <Slide index={2} step={step} register={register} rtl={rtl} listed>
          <header className={styles.head}>
            <h2 tabIndex={-1} className={styles.title}>
              {t("welcome.print.title")}
            </h2>
            <p className={styles.note}>{t("print.note")}</p>
          </header>
          <div className={styles.space} data-space />
          <PrintChoice />
        </Slide>

        {/* ── 4. The reciter ──────────────────────────────────────────── */}
        <Slide index={3} step={step} register={register} rtl={rtl} listed>
          <header className={styles.head}>
            <h2 tabIndex={-1} className={styles.title}>
              {t("welcome.reciter.title")}
            </h2>
            <p className={styles.note}>{t("welcome.reciter.note")}</p>
          </header>
          <div className={styles.space} data-space />
          <ReciterChoice active={step === 3 && !leaving} />
        </Slide>

        {/* ── 5. The translation ──────────────────────────────────────── */}
        <Slide index={4} step={step} register={register} rtl={rtl} listed>
          <header className={styles.head}>
            <h2 tabIndex={-1} className={styles.title}>
              {t("welcome.translation.title")}
            </h2>
            <p className={styles.note}>{t("welcome.translation.note")}</p>
          </header>
          <div className={styles.space} data-space />
          {/* Asked for only once the step is near, so the first steps ask nothing of the network. */}
          {step >= 3 && <TranslationChoice fresh={!hadSettings} />}
        </Slide>

        {/* ── 6. What is here ─────────────────────────────────────────── */}
        <Slide index={TOUR_STEP} step={step} register={register} rtl={rtl}>
          <header className={styles.head}>
            <h2 tabIndex={-1} className={styles.title}>
              {t("welcome.tour.title")}
            </h2>
          </header>
          <div className={styles.space} data-space />
          <Tour active={step === TOUR_STEP} />
        </Slide>

        {/* ── 7. In ───────────────────────────────────────────────────── */}
        <Slide index={STEPS - 1} step={step} register={register} rtl={rtl}>
          <header className={styles.head}>
            <h2 tabIndex={-1} className={styles.title}>
              {t("niche.kicker")}
            </h2>
          </header>
          <div className={styles.space} data-space />
          <figure className={styles.ayah}>
            <blockquote lang="ar" dir="rtl" className={styles.ayahText}>
              {AYAH} …
            </blockquote>
            <figcaption className={styles.ayahNote}>
              <span className={styles.ayahRef} dir="ltr">24:35</span> {t("welcome.in.named")}
            </figcaption>
          </figure>
          <LampOffer />
        </Slide>
      </div>

      <div className={styles.foot}>
        <button
          type="button"
          className={styles.primary}
          disabled={!canGoOn}
          onClick={() => (step === STEPS - 1 ? leave() : go(step + 1))}
        >
          <span>{t(primary)}</span>
          <span aria-hidden="true" className={styles.primaryArrow}>
            {arrows.next}
          </span>
        </button>
      </div>
    </div>
  );
}

function Slide({
  index,
  step,
  register,
  rtl,
  listed = false,
  children,
}: {
  index: number;
  step: number;
  register: (index: number, el: HTMLElement | null) => void;
  rtl: boolean;
  /** A step whose choices are a list, which scrolls under a lamp kept smaller. */
  listed?: boolean;
  children: ReactNode;
}) {
  const place = index === step ? "here" : (index < step) !== rtl ? "before" : "after";
  return (
    <section
      ref={(el) => register(index, el)}
      className={styles.slide}
      data-place={place}
      data-listed={listed ? "" : undefined}
      aria-hidden={index !== step}
      inert={index !== step}
    >
      {children}
    </section>
  );
}

/** How long each language holds the word, and how long the word stands alone at first. */
const SAYING = 2600;
const OPENING = 2900;

function stillMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The word "Language", said in each language in turn. Each comes up out of
 * the lamp's glow, a band of its light passes over the letters the way the
 * language is read, and it drifts away as the next arrives; the question
 * under it is asked in the same language. A choice swells its own word once.
 */
function Saying({ at, settling }: { at: number; settling: boolean }) {
  const shown = at;
  const [before, setBefore] = useState<number | null>(null);
  const last = useRef(shown);
  useEffect(() => {
    if (last.current !== shown) setBefore(last.current);
    last.current = shown;
  }, [shown]);

  return (
    <div className={styles.saying} aria-hidden="true" data-settled={settling ? "" : undefined}>
      <span key={`glow-${shown}`} className={styles.glow} />
      <div className={styles.words}>
        {ASKED.map((a, i) => {
          const rtl = RTL.has(a.id);
          return (
            <span
              key={a.id}
              className={styles.word}
              data-place={i === shown ? "here" : i === before ? "gone" : "rest"}
              data-script={rtl ? "arabic" : "latin"}
              data-lang={a.id}
              data-dir={rtl ? "rtl" : "ltr"}
              lang={a.id}
              dir={rtl ? "rtl" : "ltr"}
            >
              <span className={styles.wordInk}>{a.word}</span>
              {/* the same word again, brighter, seen only through a band of
                  light that crosses it: the band moves one way and the word in
                  it the other, so the letters stand still and the light passes */}
              <span className={styles.sheen}>
                {a.word}
                <span className={styles.band}>
                  <span className={styles.bandInk}>{a.word}</span>
                </span>
              </span>
            </span>
          );
        })}
      </div>
      <div className={styles.lines}>
        {ASKED.map((a, i) => (
          <span
            key={a.id}
            className={styles.line}
            data-here={i === shown ? "" : undefined}
            data-script={RTL.has(a.id) ? "arabic" : "latin"}
            data-lang={a.id}
            lang={a.id}
            dir={RTL.has(a.id) ? "rtl" : "ltr"}
          >
            {a.line}
          </span>
        ))}
      </div>
      <span className={styles.ornament}>
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 1.5l2.47 4.53L19.43 4.57 17.97 9.53 22.5 12l-4.53 2.47 1.46 4.96-4.96-1.46L12 22.5l-2.47-4.53-4.96 1.46 1.46-4.96L1.5 12l4.53-2.47L4.57 4.57l4.96 1.46z" />
          <circle cx="12" cy="12" r="3.2" fill="var(--mk-hero-ground)" />
        </svg>
      </span>
    </div>
  );
}

/** Three cards, swiped through; the dots under them say which. */
function Tour({ active }: { active: boolean }) {
  const t = useLocale().t;
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onScroll = () => {
      const w = el.clientWidth;
      if (w) setAt(Math.round(Math.abs(el.scrollLeft) / (w * 0.82)));
    };
    // A stroke across the cards scrolls them; it is not a step of the
    // welcome, so it is kept from the welcome's own swipe (useSwipe), which
    // listens further up.
    const own = (e: TouchEvent) => e.stopPropagation();
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchstart", own, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("touchstart", own);
    };
  }, []);

  const to = (i: number) => {
    const card = strip.current?.children[i] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };

  return (
    <div className={styles.tour} data-active={active ? "" : undefined}>
      <div ref={strip} className={styles.cards}>
        {TOUR.map((c, i) => (
          <article key={c.title} className={styles.card} style={{ ["--i" as string]: i }}>
            <div className={styles.cardIcon} aria-hidden="true">
              {c.icon}
            </div>
            <h3 className={styles.cardTitle}>{t(c.title)}</h3>
            <p className={styles.cardText}>{t(c.text)}</p>
          </article>
        ))}
      </div>
      <div className={styles.dots}>
        {TOUR.map((c, i) => (
          <button
            key={c.title}
            type="button"
            className={styles.dot}
            data-on={i === at ? "" : undefined}
            aria-label={t(c.title)}
            aria-current={i === at}
            onClick={() => to(i)}
          />
        ))}
      </div>
    </div>
  );
}

/** On Android, the lamp can go on the home screen from here. */
function LampOffer() {
  const t = useLocale().t;
  const can = useSyncExternalStore(noSubscription, canPinLamp, () => false);
  const [asked, setAsked] = useState(false);
  if (!can) return null;
  return (
    <div className={styles.offer}>
      <div className={styles.offerText}>
        <strong>{t("welcome.lamp.title")}</strong>
        <span>{asked ? t("welcome.lamp.asked") : t("welcome.lamp.text")}</span>
      </div>
      <button
        type="button"
        className={styles.offerButton}
        disabled={asked}
        onClick={() => {
          pinLamp();
          setAsked(true);
        }}
      >
        {t("welcome.lamp.add")}
      </button>
    </div>
  );
}

/* Icons for the tour: drawn still, each in its own box. */

function BookIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M24 13c-4-3-10-4-16-3v25c6-1 12 0 16 3 4-3 10-4 16-3V10c-6-1-12 0-16 3z" />
      <path d="M24 13v25" />
      <path d="M12 17h7M12 22h7M29 17h7M29 22h7M29 27h5" opacity=".6" />
    </svg>
  );
}

function ShelfIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="10" width="7" height="28" rx="1" />
      <rect x="17" y="13" width="7" height="25" rx="1" />
      <path d="M27 14l6-2 7 25-6 2z" />
      <path d="M6 40h36" />
      <path d="M11.5 15v4M20.5 18v4" opacity=".6" />
    </svg>
  );
}

function NicheIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 42V20c0-7 5-12 12-15 7 3 12 8 12 15v22" />
      <path d="M24 10v8" opacity=".6" />
      <path d="M19 26c0-3 2-5 5-5s5 2 5 5-2 6-5 6-5-3-5-6z" />
      <circle cx="24" cy="26" r="1.6" fill="currentColor" stroke="none" />
      <path d="M8 42h32" />
    </svg>
  );
}
