"use client";

import { useEffect } from "react";
import { useLocale } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { DAILY } from "@/lib/quran/daily";
import { useLight, useSettings } from "@/lib/store/settings";
import { feedLamp } from "@/lib/app";

/** The marks that set a name apart in a line (lib/i18n isolate): a launcher lays out its own lines. */
const ISOLATES = new RegExp(`[${String.fromCharCode(0x2066)}-${String.fromCharCode(0x2069)}]`, "g");

/**
 * Tells the Android app what the lamp on the home screen is to show
 * (LampWidget.java): where the reader left off, in their language, and the
 * words round today's ayah. The ayat themselves are in the app already, so
 * the lamp shows one with no connection and turns over at midnight with the
 * app closed; what it cannot know without the page is the reader's place and
 * how their language says things. Said again whenever either changes. On the
 * website there is no lamp and this says nothing.
 */
export function LampFeed() {
  const { lastRead } = useSettings();
  const { t, locale, rtl } = useLocale();
  const names = useSurahNames();
  const light = useLight();

  useEffect(() => {
    const place = lastRead
      ? {
          surah: lastRead.surah,
          key: lastRead.verseKey ?? `${lastRead.surah}:1`,
          name: names.name(lastRead.surah).replace(ISOLATES, ""),
        }
      : null;
    feedLamp({
      locale,
      rtl,
      light,
      place,
      words: {
        today: t("welcome.lamp.today"),
        continue: t("welcome.lamp.continue"),
        start: t("welcome.lamp.start"),
      },
      themes: DAILY.map((d) => t(d.theme)),
      // The surahs of the twelve ayat, named as this reader names them.
      surahs: DAILY.map((d) => names.name(Number(d.key.split(":")[0])).replace(ISOLATES, "")),
    });
  }, [lastRead, locale, rtl, light, t, names]);

  return null;
}
