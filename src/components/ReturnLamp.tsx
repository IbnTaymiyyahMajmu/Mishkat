"use client";

import { usePathname, useRouter } from "next/navigation";
import { dismissReturn, usePlace, type Place } from "@/lib/store/place";
import { usePlayerStatus } from "@/lib/audio/player";
import { useLocale } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import styles from "./ReturnLamp.module.css";

/**
 * The lamp left burning where the reader was.
 *
 * When the reader has been carried off their place — the page turned two or
 * three on by a brushing thumb, a surah opened by mistake from the index, a
 * link followed out of the reading altogether — a small flame rises at the
 * foot of the screen, naming the place: "Back to page 599 · Al-Bayyinah". One
 * touch and they are there. It goes out by itself once they have stayed where
 * they landed long enough to mean it, or when waved away (lib/store/place.ts).
 *
 * While a recitation is playing, the transport's own title is the way back —
 * to the ayah being recited — and this keeps out of its way.
 */
export function ReturnLamp() {
  const { anchor, away, here } = usePlace();
  const { open: playing } = usePlayerStatus();
  const path = usePathname() || "/";
  const router = useRouter();
  const { t, n } = useLocale();
  const names = useSurahNames();

  // The landing page has its own "continue reading"; the welcome and the film
  // are not places to be called back from.
  const quiet = path === "/" || /\/horizons\/?$/.test(path);
  if (!anchor || !away || playing || quiet) return null;

  const label = placeLabel(anchor, t, n, names.name);
  const back = () => {
    // Already in that view: the view takes the reader there itself.
    if (here && here.view === anchor.view && anchor.view !== "page" && samePath(anchor.href, path)) {
      const key = anchor.from;
      document.querySelector(`[data-key="${CSS.escape(key)}"], [data-verse="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
      return;
    }
    router.push(anchor.href);
  };

  return (
    <div className={styles.lamp} role="status" key={anchor.href}>
      <button type="button" className={styles.back} onClick={back}>
        <span className={styles.flame} aria-hidden="true" />
        <span className={styles.words}>
          <span className={styles.kicker}>{t("place.back")}</span>
          <span className={styles.where}>{label}</span>
        </span>
      </button>
      <button type="button" className={styles.away} onClick={dismissReturn} aria-label={t("place.dismiss")} title={t("place.dismiss")}>
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M2 2l10 10M12 2L2 12" />
        </svg>
      </button>
    </div>
  );
}

const samePath = (href: string, path: string) => href.split(/[?#]/)[0].replace(/\/$/, "") === path.replace(/\/$/, "");

export function placeLabel(
  place: Place,
  t: ReturnType<typeof useLocale>["t"],
  n: ReturnType<typeof useLocale>["n"],
  name: (s: number) => string,
): string {
  const surah = Number(place.from.split(":")[0]);
  if (place.view === "page" && place.page) return t("place.page", { page: n(place.page), surah: name(surah) });
  return `${name(surah)} ${place.from}`;
}
