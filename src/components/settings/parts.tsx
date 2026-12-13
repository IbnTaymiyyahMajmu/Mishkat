"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./SettingsPage.module.css";

/*
 * The pieces the settings page is built of, shared by the page and by the
 * appearance choices (Appearance.tsx), so that a chip or a heading is the same
 * thing wherever it stands.
 *
 * The page has two levels. A part is one of the four the reader comes to the
 * page for — appearance, colour vision, the Qur'anic script, reading — and is
 * an h2; the settings inside a part are sections under it, h3. A section that
 * stands on its own, outside any part (the language, the library), is an h2.
 */

export function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className={styles.part}>
      <h2 className={styles.partTitle}>{title}</h2>
      {note && <p className={styles.sectionNote}>{note}</p>}
      {children}
    </section>
  );
}

export function Section({
  title,
  note,
  sub,
  children,
}: {
  title: string;
  note?: string;
  /** A section inside a part. */
  sub?: boolean;
  children: ReactNode;
}) {
  const Heading = sub ? "h3" : "h2";
  return (
    <section className={sub ? styles.sub : styles.section}>
      <Heading className={sub ? styles.subTitle : styles.sectionTitle}>{title}</Heading>
      {note && <p className={styles.sectionNote}>{note}</p>}
      {children}
    </section>
  );
}

export function Chip({
  on,
  children,
  className,
  ...rest
}: {
  on: boolean;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  return (
    <button
      type="button"
      {...rest}
      className={`btn ${styles.chip} ${on ? styles.chipOn : ""} ${className ?? ""}`}
      aria-pressed={on}
    >
      {children}
    </button>
  );
}

export function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={styles.toggle} onClick={onClick} aria-pressed={on}>
      <span className={`${styles.track} ${on ? styles.trackOn : ""}`}>
        <span className={styles.knob} />
      </span>
      {children}
    </button>
  );
}
