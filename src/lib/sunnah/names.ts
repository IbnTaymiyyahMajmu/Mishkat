import type { MessageKey } from "@/lib/i18n";
import type { Grade } from "./data";

/**
 * What the site calls each collection sunnah.com holds: transliterated as the
 * rest of the site transliterates, and in Arabic for a reader whose interface
 * is written in Arabic script. Sunnah.com's own titles ("Sahih al-Bukhari")
 * are the fallback for one not named here.
 */
export const COLLECTION_NAMES: Record<string, [latin: string, arabic: string]> = {
  bukhari: ["Ṣaḥīḥ al-Bukhārī", "صحيح البخاري"],
  muslim: ["Ṣaḥīḥ Muslim", "صحيح مسلم"],
  abudawud: ["Sunan Abī Dāwūd", "سنن أبي داود"],
  tirmidhi: ["Jāmiʿ al-Tirmidhī", "جامع الترمذي"],
  nasai: ["Sunan al-Nasāʾī", "سنن النسائي"],
  ibnmajah: ["Sunan Ibn Mājah", "سنن ابن ماجه"],
  malik: ["Muwaṭṭaʾ Mālik", "موطأ مالك"],
  ahmad: ["Musnad Aḥmad", "مسند أحمد"],
  adab: ["al-Adab al-Mufrad", "الأدب المفرد"],
  shamail: ["al-Shamāʾil al-Muḥammadiyya", "الشمائل المحمدية"],
  nawawi40: ["al-Arbaʿūn al-Nawawiyya", "الأربعون النووية"],
  riyadussalihin: ["Riyāḍ al-Ṣāliḥīn", "رياض الصالحين"],
  mishkat: ["Mishkāt al-Maṣābīḥ", "مشكاة المصابيح"],
  bulugh: ["Bulūgh al-Marām", "بلوغ المرام"],
  forty: ["Collections of Forty", "الأربعينات"],
  hisn: ["Ḥiṣn al-Muslim", "حصن المسلم"],
  virtues: ["al-Jāmiʿ al-Mukhtaṣar li-Faḍāʾil al-Āyāt wa-l-Suwar", "الجامع المختصر لفضائل الآيات والسور"],
  thulathiyyat: ["al-Thulāthiyyāt", "الثلاثيات"],
  qudsi40: ["al-Aḥādīth al-Qudsiyya al-Arbaʿūn", "الأحاديث القدسية الأربعون"],
  shahwaliullah40: ["Forty of Shāh Walī Allāh", "أربعون شاه ولي الله الدهلوي"],
};

export function collectionName(key: string, arabicScript: boolean, fallback?: { en: string; ar: string }): string {
  const named = COLLECTION_NAMES[key];
  if (named) return arabicScript ? named[1] : named[0];
  return (arabicScript ? fallback?.ar : fallback?.en) ?? key;
}

/** The two whose every hadith with a full chain stands as it is, with no grading beside it. */
export const SAHIHAYN = new Set(["bukhari", "muslim"]);

const GRADE_WORDS: [RegExp, MessageKey][] = [
  [/^(sahih|saheeh)$/i, "ulum.grade.sahih"],
  [/^hasan$/i, "ulum.grade.hasan"],
  [/^hasan,?\s+sahih$/i, "hadith.grade.hasanSahih"],
  [/^(da.?if|daeef)$/i, "ulum.grade.daif"],
  [/^(da.?if\s+jiddan|very\s+da.?if|very\s+weak)$/i, "ulum.grade.veryDaif"],
  [/^mawdu.?$/i, "ulum.grade.mawdu"],
  [/^munkar$/i, "ulum.grade.munkar"],
  [/^shadh+$/i, "ulum.grade.shadh"],
];

/**
 * A grading, as the reader is shown it. A plain one — "Sahih", "Da'if" — is
 * said in the site's own words for it, in the reader's language; anything
 * longer is given as sunnah.com gives it, since it says more than one word
 * can: "Da'if because of the weakness of Ibn Lahi'ah".
 */
export function gradeWords(g: Grade, arabicScript: boolean, t: (key: MessageKey) => string): string {
  if (arabicScript && g[2]) return g[2];
  const plain = (g[1] || "").replace(/\((darussalam|al-albani)\)/gi, "").replace(/[\s,.;]+$/, "").trim();
  for (const [re, key] of GRADE_WORDS) if (re.test(plain)) return t(key);
  return plain || g[2];
}

/** Who graded it, as the reader is shown it. */
export function graderKey(g: Grade, collection: string): MessageKey | null {
  if (g[0] === "albani") return "hadith.by.albani";
  if (g[0] === "darussalam") return "hadith.by.darussalam";
  if (g[0] === "zubair") return "hadith.by.zubair";
  if (!g[0]) return SAHIHAYN.has(collection) ? null : "hadith.by.sunnah";
  return null;
}

/**
 * The gradings in the order they are shown: al-Albānī's first, as the site's
 * own standard, then the rest as sunnah.com gives them.
 */
export function orderedGrades(grades: Grade[]): Grade[] {
  return [...grades].sort((a, b) => (a[0] === "albani" ? 0 : 1) - (b[0] === "albani" ? 0 : 1));
}
