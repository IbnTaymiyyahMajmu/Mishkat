/**
 * What the Android app lets the page ask of it, beyond what a browser has.
 *
 * `window.MishkatApp` is put there by the app itself (Shell.java); on the
 * website, and in an app too old to have a method, it is missing, and every
 * function here answers as if the answer were no.
 */

interface MishkatApp {
  /** Whether the launcher can be asked to put the lamp on the home screen (Android 8+). */
  canPinLamp?: () => boolean;
  /** Ask it to. The launcher shows its own sheet; nothing is placed without the reader. */
  pinLamp?: () => void;
  /** What the lamp on the home screen shows: see `LampFeed` in components/welcome/LampFeed.tsx. */
  lamp?: (json: string) => void;
}

function app(): MishkatApp | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { MishkatApp?: MishkatApp }).MishkatApp ?? null;
}

export function canPinLamp(): boolean {
  try {
    return !!app()?.canPinLamp?.();
  } catch {
    return false;
  }
}

export function pinLamp() {
  try {
    app()?.pinLamp?.();
  } catch {
    /* an app without it */
  }
}

export function feedLamp(payload: object) {
  try {
    app()?.lamp?.(JSON.stringify(payload));
  } catch {
    /* an app without it */
  }
}
