"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ayahAudio, sayWord, stopVoice, type QariId } from "@/lib/audio/qari";
import { Recitation, ayahRef, qariUnsure, suggest, surahRefs, whichAyah, type Progress, type Suggested } from "@/lib/recite/coach";
import { Microphone, earNow, forget, hear, onEar, wakeEar, type EarState } from "@/lib/recite/ear";
import { GENTLE, STRICT } from "@/lib/recite/judge";
import { RATE } from "@/lib/recite/mel";

/**
 * A recitation in the sitting, from the press of Recite to the ear's last
 * word on it.
 *
 * The reader recites; each breath is heard as it is said, again every fifth
 * of a second or so while it lasts, and once more, whole, when they pause.
 * The words are told as they are reached. Should the reader stop and not go
 * on, the next word is given to them — as a teacher does, «يَفتح عليه» —
 * shown, and said in the Qari's voice. When the last word is said, or they
 * press Done, the microphone is let go.
 */

export type Phase = "off" | "waking" | "listening" | "closing" | "heard" | "denied" | "failed" | "nothing" | "astray";

/** Quiet this long after a breath, before the end, and the next word is given. */
const PROMPT_AFTER = 3.6;
/** Quiet this long after the last word or a prompt left unanswered, and the recitation is over. */
const OVER_AFTER = 2.2;
const GIVE_UP_AFTER = 9;

export interface Recite {
  phase: Phase;
  progress: Progress | null;
  /** Positions (1-based) of the words given to the reader when they stopped. */
  prompted: ReadonlySet<number>;
  suggested: Suggested | null;
  /** The last breath did not sound like this ayah. */
  stray: boolean;
  /** …and sounded like this ayah of the surah instead. */
  strayTo: number | null;
  ear: EarState;
  /** The voice's level, 0–1: read it from a ref on each frame rather than render it. */
  level: React.RefObject<number>;
  start(): Promise<void>;
  /** The reader says they are done. */
  finish(): void;
  /** Put it all away: the next ayah, or Again. */
  reset(): void;
  /** Hear the reader's own saying of a word again. */
  playMine(position: number): void;
  /** The reader says a word the ear marked was said right. */
  dispute(position: number): void;
  /** Give the reader the next word, as a teacher does when they stop. */
  promptNext(): void;
}

function useEarState(): EarState {
  return useSyncExternalStore(onEar, earNow, earNow);
}

export function useRecite({ surah, ayah, qari, strict }: { surah: number; ayah: number; qari: QariId; strict: boolean }): Recite {
  const ear = useEarState();
  const [phase, setPhase] = useState<Phase>("off");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [prompted, setPrompted] = useState<ReadonlySet<number>>(() => new Set());
  const [disputed, setDisputed] = useState<ReadonlySet<number>>(() => new Set());
  const [stray, setStray] = useState(false);
  const [strayTo, setStrayTo] = useState<number | null>(null);
  const level = useRef(0);

  const mic = useRef<Microphone | null>(null);
  const rec = useRef<Recitation | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const busy = useRef(false);
  const sent = useRef(new Map<number, number>());
  const finals = useRef(0);
  const last = useRef<Progress | null>(null);
  const promptedRef = useRef(new Set<number>());
  const recording = useRef<Float32Array | null>(null);
  const session = useRef(0);
  const voice = useRef<AudioBufferSourceNode | null>(null);

  const close = useCallback(() => {
    mic.current?.close();
    if (mic.current) recording.current = mic.current.recording.slice();
    mic.current = null;
    level.current = 0;
  }, []);

  const reset = useCallback(() => {
    session.current++;
    close();
    rec.current = null;
    for (const id of sent.current.keys()) forget(`me:${id}`);
    sent.current.clear();
    last.current = null;
    promptedRef.current = new Set();
    recording.current = null;
    voice.current?.stop();
    setProgress(null);
    setPrompted(new Set());
    setDisputed(new Set());
    setStray(false);
    setStrayTo(null);
    setPhase("off");
  }, [close]);

  // A new ayah is a new recitation.
  useEffect(() => reset, [surah, ayah, reset]);

  // Once the ear is awake, the Qari's recitation of the ayah is heard ahead, so
  // the places the model mishears him are known before the reader begins.
  useEffect(() => {
    if (ear.state !== "ready" || !surah) return;
    let alive = true;
    void ayahRef(surah, ayah).then((ref) => {
      if (alive && ref) void qariUnsure(ayahAudio(qari, surah, ayah), ref.words).catch(() => {});
    });
    return () => {
      alive = false;
    };
  }, [ear.state, surah, ayah, qari]);

  const over = useCallback(() => {
    const mine = session.current;
    close();
    setPhase((p) => (p === "listening" ? "closing" : p));
    // what is still being heard is heard out first
    void queue.current.then(() => {
      if (session.current !== mine) return;
      const p = last.current;
      setPhase(!p || p.reached === 0 ? (rec.current?.strayed ? "astray" : "nothing") : "heard");
    });
  }, [close]);

  const start = useCallback(async () => {
    const mine = ++session.current;
    stopVoice();
    setPhase("waking");
    setProgress(null);
    setPrompted(new Set());
    setDisputed(new Set());
    setStray(false);
    setStrayTo(null);
    promptedRef.current = new Set();
    last.current = null;
    sent.current.clear();
    finals.current = 0;
    try {
      const [ref] = await Promise.all([ayahRef(surah, ayah), wakeEar()]);
      if (session.current !== mine) return;
      if (!ref) throw new Error("no reference");
      const r = new Recitation(ref.words, new Set(ref.unsure), strict ? STRICT : GENTLE);
      rec.current = r;
      void qariUnsure(ayahAudio(qari, surah, ayah), ref.words).then((s) => r.trust(s), () => {});

      let quietSince = 0;
      const m = new Microphone({
        level: (v) => {
          level.current = v;
        },
        quiet: (seconds) => {
          if (session.current !== mine || !mic.current) return;
          const p = last.current;
          if (!p || !r.breaths) {
            if (seconds > (r.strayed ? GIVE_UP_AFTER : GIVE_UP_AFTER * 1.6)) over();
            return;
          }
          if (p.done && seconds > OVER_AFTER) return over();
          if (seconds > GIVE_UP_AFTER) return over();
          const next = p.reached + 1;
          if (!p.done && seconds > PROMPT_AFTER && seconds - quietSince > PROMPT_AFTER && !promptedRef.current.has(next) && next <= p.words.length) {
            quietSince = seconds;
            promptedRef.current = new Set(promptedRef.current).add(next);
            setPrompted(promptedRef.current);
            void sayWord(qari, `${surah}:${ayah}`, next, "word");
          }
        },
        breath: (id, audio, open, at) => {
          if (session.current !== mine) return;
          quietSince = 0;
          if (open) {
            // heard again as it grows, but never more than one at a time
            if (busy.current) return;
            busy.current = true;
            const from = sent.current.get(id) ?? 0;
            sent.current.set(id, audio.length);
            queue.current = queue.current
              .then(() => hear(`me:${id}`, audio, from))
              .then((hearing) => {
                if (session.current !== mine) return;
                const p = r.heard({ id, start: at, hearing, open: true });
                last.current = p;
                setProgress(p);
              })
              .catch(() => {})
              .finally(() => {
                busy.current = false;
              });
          } else {
            finals.current++;
            sent.current.set(id, audio.length);
            queue.current = queue.current
              .then(() => hear(`me:${id}`, audio, 0))
              .then((hearing) => {
                if (session.current !== mine) return;
                const p = r.heard({ id, start: at, hearing, open: false });
                last.current = p;
                setProgress(p);
                setStray(r.lastStrayed);
                if (!r.lastStrayed) setStrayTo(null);
                else
                  void surahRefs(surah).then((all) => {
                    if (session.current === mine) setStrayTo(whichAyah(all, hearing.heard, ayah));
                  });
                if (p.done) over();
              })
              .catch(() => {});
          }
        },
      });
      await m.open();
      if (session.current !== mine) {
        m.close();
        return;
      }
      mic.current = m;
      setPhase("listening");
    } catch (err) {
      if (session.current !== mine) return;
      close();
      const name = (err as { name?: string })?.name;
      setPhase(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "failed");
    }
  }, [surah, ayah, qari, strict, over, close]);

  const finish = useCallback(() => {
    if (mic.current) over();
  }, [over]);

  // Leaving the page lets go of the microphone.
  useEffect(() => () => close(), [close]);

  const playMine = useCallback((position: number) => {
    const w = progress?.words[position - 1];
    const sound = recording.current ?? mic.current?.recording;
    if (!w?.at || !sound) return;
    stopVoice();
    voice.current?.stop();
    const [s, e] = w.at;
    const part = sound.slice(Math.floor(s * RATE), Math.ceil(e * RATE));
    if (!part.length) return;
    const ctx = new AudioContext();
    const buf = ctx.createBuffer(1, part.length, RATE);
    buf.copyToChannel(part, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.onended = () => void ctx.close();
    voice.current = src;
    src.start();
  }, [progress]);

  const promptNext = useCallback(() => {
    const p = last.current;
    const next = (p?.reached ?? 0) + 1;
    if (!p || next > p.words.length || promptedRef.current.has(next)) return;
    promptedRef.current = new Set(promptedRef.current).add(next);
    setPrompted(promptedRef.current);
    void sayWord(qari, `${surah}:${ayah}`, next, "word");
  }, [qari, surah, ayah]);

  const dispute = useCallback((position: number) => {
    setDisputed((d) => new Set(d).add(position));
  }, []);

  // what the reader disputes is taken as said right
  const shown: Progress | null = progress && disputed.size
    ? {
        ...progress,
        words: progress.words.map((w, i) => (disputed.has(i + 1) && w.state !== "waiting" && w.state !== "current" ? { ...w, state: "right", notes: [] } : w)),
      }
    : progress;

  const suggested = phase === "heard" && shown ? suggest(shown, prompted.size, strict) : null;

  return { phase, progress: shown, prompted, suggested, stray, strayTo, ear, level, start, finish, reset, playMine, dispute, promptNext };
}
