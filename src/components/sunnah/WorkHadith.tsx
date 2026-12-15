"use client";

import { useEffect, useState } from "react";
import { useLocale, type MessageKey } from "@/lib/i18n";
import { fetchTakhrijIndex, type WorkStats } from "@/lib/sunnah/takhrij";
import styles from "./Takhrij.module.css";

/**
 * What a commentary brings of the Sunnah, counted: how many reports of what
 * the Prophet ﷺ said or did, and where those found stand — in the two Ṣaḥīḥs,
 * or elsewhere as al-Albānī grades them — beside those only near in wording
 * and those not found in what the site holds. Counts, not a verdict on the
 * work: what is not held is not counted against it.
 */

const PARTS: { key: keyof WorkStats; light: string; say: MessageKey }[] = [
  { key: "sahihayn", light: "sahih", say: "takhrij.profile.sahihayn" },
  { key: "sound", light: "sound", say: "takhrij.profile.sound" },
  { key: "weak", light: "weak", say: "takhrij.profile.weak" },
  { key: "otherFound", light: "plain", say: "takhrij.profile.other" },
  { key: "near", light: "near", say: "takhrij.profile.near" },
  { key: "none", light: "none", say: "takhrij.profile.none" },
];

export function useWorkHadith(workId: string): WorkStats | null {
  const id = workId.startsWith("app:") ? workId.slice(4) : null;
  const [stats, setStats] = useState<{ id: string; stats: WorkStats | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    fetchTakhrijIndex()
      .then((index) => alive && setStats({ id, stats: index?.stats[id] ?? null }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);
  return stats && stats.id === id && stats.stats && stats.stats.reports > 0 ? stats.stats : null;
}

export function WorkHadith({ stats }: { stats: WorkStats }) {
  const { t, n } = useLocale();
  const named = stats.confirmed + stats.elsewhere + stats.unmatched;
  return (
    <div className={styles.profile}>
      <span className={styles.profileBar} aria-hidden="true">
        {PARTS.map((p) =>
          stats[p.key] > 0 ? <span key={p.key} className={styles.profilePart} data-light={p.light} style={{ flexGrow: stats[p.key] }} /> : null,
        )}
      </span>
      <span>{t("takhrij.profile.reports", { count: stats.reports, countText: n(stats.reports) })}</span>
      <span className={styles.profileKey}>
        {PARTS.map((p) =>
          stats[p.key] > 0 ? (
            <span key={p.key} className={styles.profileItem}>
              <span className={styles.profileSwatch} data-light={p.light} aria-hidden="true" />
              {t(p.say, { count: n(stats[p.key]) })}
            </span>
          ) : null,
        )}
      </span>
      {named > 0 && (
        <span className={styles.profileNamed}>
          {t("takhrij.profile.named", { named: n(named), there: n(stats.confirmed), elsewhere: n(stats.elsewhere), unmatched: n(stats.unmatched) })}
        </span>
      )}
      <span className={styles.profileNote}>{t("takhrij.profile.note")}</span>
    </div>
  );
}
