"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/lib/i18n";
import type { Room } from "@/lib/tafsirHref";
import styles from "./Rooms.module.css";

/**
 * The three rooms of the page, and the ways into them.
 *
 * What the scholars said, what the words mean, and everything deeper were three
 * pages, and a reader on one could not see that the other two were there. They
 * are three doors now, side by side under the ayah, each saying what is behind
 * it, with the lamp lit in the one the reader is in. Once the doors have gone
 * up off the screen the same three stand small in the bar, so a reader at the
 * foot of a long passage is one press from any of them.
 */

export const ROOMS: Room[] = ["tafsir", "words", "deep"];

const ARCH = "M3 47V25A24.5 24.5 0 0 1 22 2.6A24.5 24.5 0 0 1 41 25V47Z";
const LAMP = "M20.3 10.5H23.7Q23.1 11.6 23 12.8C24.8 13.4 25 15.5 23.3 16.3L22.8 17H21.2L20.7 16.3C19 15.5 19.2 13.4 21 12.8Q20.9 11.6 20.3 10.5Z";

/** What is behind each: an open book, a word's letters, a well with its water. */
const SIGN: Record<Room, ReactNode> = {
  tafsir: <path d="M22 27.5C19.6 25.6 16.4 24.9 12.8 25.2V38.4C16.4 38.1 19.6 38.8 22 40.7C24.4 38.8 27.6 38.1 31.2 38.4V25.2C27.6 24.9 24.4 25.6 22 27.5ZM22 27.5V40.7" />,
  words: <path d="M12.5 27.5V31C12.5 36.6 31.5 36.6 31.5 31V27.5M22 40.3V40.4" />,
  deep: <path d="M13 27.2H31M15.2 31.7H28.8M17.6 36.2H26.4M20.2 40.7H23.8" />,
};

export function Doors({ room, onRoom, innerRef }: { room: Room; onRoom: (room: Room) => void; innerRef: React.RefObject<HTMLElement | null> }) {
  const { t } = useLocale();
  return (
    <nav className={styles.doors} aria-label={t("hall.rooms")} ref={innerRef}>
      {ROOMS.map((r) => (
        <button key={r} type="button" className={styles.door} aria-current={r === room ? "page" : undefined} onClick={() => onRoom(r)}>
          <span className={styles.arch} aria-hidden>
            <span className={styles.glow} />
            <svg viewBox="0 0 44 50">
              <path d={ARCH} className={styles.archLine} />
              <path d="M22 2.6V10.5" className={styles.archLine} />
              <path d={LAMP} className={styles.lamp} />
              <g className={styles.sign}>{SIGN[r]}</g>
            </svg>
          </span>
          <span className={styles.doorText}>
            <span className={styles.doorName}>{t(`hall.room.${r}`)}</span>
            <span className={styles.doorSub}>{t(`hall.sub.${r}`)}</span>
          </span>
        </button>
      ))}
    </nav>
  );
}

/** The same three, small, for the bar. Out of reach until the doors are out of sight. */
export function Segments({ room, onRoom, shown }: { room: Room; onRoom: (room: Room) => void; shown: boolean }) {
  const { t } = useLocale();
  return (
    <nav className={styles.segments} aria-label={t("hall.rooms")} data-shown={shown || undefined} inert={!shown}>
      <span className={styles.segLight} style={{ "--at": ROOMS.indexOf(room) } as React.CSSProperties} aria-hidden />
      {ROOMS.map((r) => (
        <button key={r} type="button" className={styles.segment} aria-current={r === room ? "page" : undefined} onClick={() => onRoom(r)}>
          {t(`hall.room.${r}`)}
        </button>
      ))}
    </nav>
  );
}

/** What there is to go on to, at the foot of a room. */
export function Onward({ items }: { items: { id: string; title: string; sub: string; onGo: () => void }[] }) {
  const { t, arrows } = useLocale();
  return (
    <section className={styles.onward} aria-label={t("hall.on")}>
      <h2 className={styles.onwardTitle}>{t("hall.on")}</h2>
      <div className={styles.onwardCards}>
        {items.map((it) => (
          <button key={it.id} type="button" className={styles.onwardCard} onClick={it.onGo}>
            <span className={styles.onwardName}>
              {it.title}
              <span aria-hidden>{arrows.next}</span>
            </span>
            <span className={styles.onwardSub}>{it.sub}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
