"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useClosedByBack } from "@/lib/back";
import { useLocale } from "@/lib/i18n";
import type { SectionGroup, SectionId } from "@/components/ulum/sections";
import styles from "./Contents.module.css";

/**
 * What is in the room, and where in it the reader is.
 *
 * Down the side on a wide screen, with a light that glides to the section being
 * read; on a phone, a sheet drawn up from the foot by the button that names the
 * section. The words' eleven sections stand in three runs, each saying what it
 * is about, because eleven names in one column is a list nobody reads.
 */
export function Contents({ groups, active, onGo }: { groups: SectionGroup[]; active: SectionId; onGo: (id: SectionId) => void }) {
  const { t } = useLocale();
  const list = useRef<HTMLDivElement>(null);

  // By offsets rather than by the screen: the light is inside the list, and
  // moves with it.
  useLayoutEffect(() => {
    const el = list.current;
    const row = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!el) return;
    el.style.setProperty("--light", row ? "1" : "0");
    if (row) {
      el.style.setProperty("--y", `${row.offsetTop}px`);
      el.style.setProperty("--h", `${row.offsetHeight}`);
    }
  }, [active, groups]);

  return (
    <div className={styles.list} ref={list}>
      <span className={styles.light} aria-hidden />
      {groups.map((g, k) => (
        <div key={g.id ?? k} className={styles.group}>
          {g.id && <div className={styles.heading}>{t(`hall.group.${g.id}`)}</div>}
          {g.sections.map((id) => (
            <button key={id} type="button" className={styles.row} aria-current={active === id ? "true" : undefined} onClick={() => onGo(id)}>
              {t(`hall.at.${id}`)}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ContentsSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useLocale();
  const panel = useRef<HTMLDivElement>(null);
  useClosedByBack(true, onClose);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, [onClose]);
  return (
    <div className={styles.scrim} onClick={onClose}>
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-label={t("hall.contents")} tabIndex={-1} ref={panel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.sheetHead}>
          <span>{title}</span>
          <button type="button" onClick={onClose} aria-label={t("common.close")}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
