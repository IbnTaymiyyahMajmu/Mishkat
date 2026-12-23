"use client";

import { useEffect, useRef } from "react";
import type { Room } from "@/lib/tafsirHref";
import type { Lamplight } from "./lamplight";
import styles from "../AyahStage.module.css";

/**
 * The light the ayah is read by. The plain glow is the stylesheet's, and is
 * there from the first paint; the drawn one is fetched once the page is
 * standing, and comes up over it.
 */
export function Light({ room, verseKey, laid }: { room: Room; verseKey: string; /** Whatever moves the text or the word in hand. */ laid: string }) {
  const host = useRef<HTMLDivElement>(null);
  const lamp = useRef<Lamplight | null>(null);
  const now = useRef(room);

  useEffect(() => {
    const el = host.current;
    const page = el?.closest<HTMLElement>("[data-scroller]");
    if (!el || !page) return;
    let gone = false;
    const start = () =>
      void import("./lamplight").then(({ lamplight }) => {
        if (!gone) lamp.current = lamplight(el, page, now.current);
      });
    // After the page's own work: nothing waits for a decoration.
    const id = "requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1500 }) : (setTimeout(start, 300) as unknown as number);
    return () => {
      gone = true;
      if ("cancelIdleCallback" in window) cancelIdleCallback(id);
      else clearTimeout(id);
      lamp.current?.destroy();
      lamp.current = null;
    };
  }, []);

  useEffect(() => {
    now.current = room;
    lamp.current?.room(room);
  }, [room]);

  const was = useRef(verseKey);
  useEffect(() => {
    if (was.current === verseKey) return;
    was.current = verseKey;
    lamp.current?.turned();
  }, [verseKey]);

  // After the stage has moved the folded lines to the word, which it does before the paint.
  useEffect(() => lamp.current?.look(), [laid]);

  return <div className={styles.light} ref={host} aria-hidden />;
}
