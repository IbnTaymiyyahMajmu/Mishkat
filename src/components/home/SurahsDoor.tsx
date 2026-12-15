"use client";

import { useEffect, useId, useState, type MouseEvent } from "react";
import { usePlayerStatus } from "@/lib/audio/player";
import { useT } from "@/lib/i18n";
import { IN_APP } from "@/lib/store/welcome";
import styles from "./SurahsDoor.module.css";

/**
 * The way down to the surahs, at the foot of a phone's first screen.
 *
 * The landing page keeps the muṣḥaf a long way down on purpose (Home.tsx), and
 * on a phone that pause reads as the end of the page: what is left under the
 * ayah is dark sky, and readers who do not think to swipe never find the list.
 * So the crown of a niche stands at the bottom edge — only its top, the rest
 * of it below the screen, the way the top of a doorway shows at the foot of a
 * stair — and it says in words what is down there. Touching it carries the
 * reader to the list; nobody has to know to swipe.
 *
 * It is not in the hero's flow but just above the list, stuck to the bottom of
 * the screen (`position: sticky`, so it needs the page's scroller for its
 * parent: Home renders it between the two halves of the page). While the list
 * is below the screen it waits at the edge; once the reader has come down to
 * the list it rises with it, from where it was standing, and goes out.
 */
export function SurahsDoor() {
  const t = useT();
  // React's ids carry marks that a url(#…) reference would have to escape.
  const glow = `door-glow-${useId().replace(/[^\w-]/g, "")}`;
  const { open: playing } = usePlayerStatus();
  const [away, setAway] = useState(false);
  const [lift, setLift] = useState(0);

  // Out once the list's head has come up past where the door stands, and
  // back if the reader goes up to the ayah again. Only crossings are reported,
  // so a scroll costs nothing until one happens.
  useEffect(() => {
    const list = document.getElementById("surahs");
    if (!list) return;
    const watch = new IntersectionObserver(
      ([seen]) => {
        const foot = seen.rootBounds?.bottom ?? window.innerHeight;
        setAway(seen.boundingClientRect.top < foot);
      },
      { rootMargin: "0px 0px -96px 0px" },
    );
    watch.observe(list);
    return () => watch.disconnect();
  }, []);

  // While a recitation is playing, its bar (Transport.tsx) is the screen's
  // foot, and the door stands on it rather than behind it.
  useEffect(() => {
    if (!playing) return;
    const bar = document.querySelector<HTMLElement>("[data-transport]");
    if (!bar) return;
    const measure = () => setLift(bar.offsetHeight);
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(bar);
    return () => sizes.disconnect();
  }, [playing]);

  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    const list = document.getElementById("surahs");
    if (!list) return;
    e.preventDefault();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    // Focus goes with the reader, so that a screen reader carries on from the
    // list's own heading and a keyboard is not left on a door that has gone.
    document.getElementById("home-surah-list")?.focus({ preventScroll: true });
  };

  const raised = playing && lift > 0;

  return (
    <div
      className={`${styles.dock} ${IN_APP ? styles.app : ""} ${raised ? styles.raised : ""}`}
      style={raised ? { bottom: `${lift}px` } : undefined}
      data-away={away ? "" : undefined}
    >
      <a href="#surahs" className={styles.door} onClick={go}>
        <span className={styles.pool} aria-hidden="true" />
        <svg className={styles.arch} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id={glow} cx="50%" cy="0%" r="62%" fx="50%" fy="4%">
              <stop offset="0%" className={styles.glowCore} />
              <stop offset="100%" className={styles.glowEdge} />
            </radialGradient>
          </defs>
          <path d={CROWN} className={styles.glass} />
          <path d={CROWN} fill={`url(#${glow})`} className={styles.light} />
          <path d={INNER} className={styles.innerLine} />
          <path d={OUTLINE} className={styles.line} />
        </svg>
        {/* Read out whole, in the reader's own language and punctuation; the
            words on the door are the first part of it. */}
        <span className={styles.label} aria-hidden="true">
          {t("homeList.order.title")}
        </span>
        <span className="sr-only">{t("home.door.name", { title: t("homeList.order.title") })}</span>
        <span className={styles.chevrons} aria-hidden="true">
          <span className={styles.chev}>
            <svg viewBox="0 0 22 11" focusable="false">
              <path d="M2 2l9 7 9-7" />
            </svg>
          </span>
          <span className={`${styles.chev} ${styles.chevNext}`}>
            <svg viewBox="0 0 22 11" focusable="false">
              <path d="M2 2l9 7 9-7" />
            </svg>
          </span>
        </span>
      </a>
    </div>
  );
}

/* The crown's geometry: the same two-centred pointed arch as the reader's niche
   (niche/NicheScene.tsx), a little lower in the shoulder, and only its top —
   the box ends well before the arch reaches its springing line, which is far
   below the screen. */
const W = 320;
const H = 150;
const L = 4;
const R = W - 4;
const CX = W / 2;
/** Each half is an arc of this radius about a point on the springing line. */
const RHO = 0.62 * (R - L);
/** How far that point sits from the middle, on the far side. */
const OFF = L + RHO - CX;
const APEX = 2;
const SPRING = APEX + Math.sqrt(RHO * RHO - OFF * OFF);

/** The arch, grown outward by `grow` (inward if negative), from the foot of the box up and down again. */
function arch(grow: number): string {
  const rho = RHO + grow;
  const apex = SPRING - Math.sqrt(rho * rho - OFF * OFF);
  const half = Math.sqrt(rho * rho - (SPRING - H) ** 2) - OFF;
  const n = (v: number) => v.toFixed(1);
  return `M${n(CX - half)} ${H}A${n(rho)} ${n(rho)} 0 0 1 ${CX} ${n(apex)}A${n(rho)} ${n(rho)} 0 0 1 ${n(CX + half)} ${H}`;
}

const OUTLINE = arch(0);
const CROWN = `${OUTLINE}Z`;
const INNER = arch(-7);
