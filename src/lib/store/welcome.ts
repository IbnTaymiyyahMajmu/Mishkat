"use client";

import { useSyncExternalStore } from "react";
import { createPersistedStore } from "./persisted";

/**
 * Where a reader is in the welcome the app opens with the first time
 * (components/welcome).
 *
 * Kept, so that an app closed half-way through opens again on the step it was
 * left at rather than at the start; and so that once it is done it is never
 * shown again unless the reader asks for it from Settings.
 */
export interface WelcomeState {
  done: boolean;
  /** The step the reader had reached. */
  step: number;
  /** Asked for again from Settings, which opens it on the website too. */
  again: boolean;
}

const EMPTY: WelcomeState = { done: false, step: 0, again: false };

function revive(stored: unknown): WelcomeState {
  if (!stored || typeof stored !== "object") return EMPTY;
  const s = stored as Partial<WelcomeState>;
  const step = typeof s.step === "number" && Number.isInteger(s.step) ? Math.min(3, Math.max(0, s.step)) : 0;
  return { done: !!s.done, step, again: !!s.again };
}

export const WELCOME_KEY = "mishkat.welcome.v1";

export const welcomeStore = createPersistedStore<WelcomeState>(WELCOME_KEY, EMPTY, revive);

export function useWelcome(): WelcomeState {
  return useSyncExternalStore(welcomeStore.subscribe, welcomeStore.getSnapshot, welcomeStore.getServerSnapshot);
}

/**
 * Whether this is one of the apps — Android's or the iPhone's — rather than
 * the website. Set when the site is built for them (scripts/build-android.mjs,
 * scripts/build-ios.mjs).
 */
export const IN_APP = !!process.env.NEXT_PUBLIC_APP;

/** Open the welcome again, from Settings. */
export function showWelcomeAgain() {
  welcomeStore.set({ done: false, step: 0, again: true });
}

export function setWelcomeStep(step: number) {
  const s = welcomeStore.getSnapshot();
  if (s.step !== step) welcomeStore.set({ ...s, step });
}

export function finishWelcome() {
  welcomeStore.set({ done: true, step: 0, again: false });
}
