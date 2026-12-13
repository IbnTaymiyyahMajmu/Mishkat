import type { Reciter, TranslationResource } from "./types";

/**
 * The translations this build knows by name without asking.
 *
 * The whole catalogue — some 125 translations in seventy languages — is read
 * from the corpus when the library is opened (`translations.ts`), because it
 * changes: translations are added, and withdrawn. These are the well-known
 * English ones, named here for two reasons. They lead their shelf, in this
 * order, so that a reader who has never chosen a translation is not handed a
 * list of a hundred to audit. And they are named as the reader knows them
 * rather than as the corpus files them — "Marmaduke Pickthall", not
 * "M. Pickthall" — before the catalogue has arrived and after.
 */
export const TRANSLATIONS: TranslationResource[] = [
  { id: 20, label: "Saheeh International", short: "Saheeh International" },
  { id: 85, label: "M.A.S. Abdel Haleem", short: "Abdel Haleem" },
  // Not the corpus's any longer: read from files. See `translationFiles.ts`.
  { id: 131, label: "The Clear Qur’an · Mustafa Khattab", short: "Mustafa Khattab" },
  { id: 84, label: "Mufti Taqi Usmani", short: "T. Usmani" },
  { id: 19, label: "Marmaduke Pickthall", short: "M. Pickthall" },
  { id: 22, label: "Abdullah Yusuf Ali", short: "A. Yusuf Ali" },
  { id: 203, label: "al-Hilālī & Khān", short: "Hilālī & Khān" },
  { id: 149, label: "Bridges’ translation · Fadel Soliman", short: "Bridges" },
  { id: 95, label: "Abul Aʿlā Maudūdī · Tafhīm", short: "Maudūdī" },
];

export const DEFAULT_TRANSLATION = 20;

/** How many translations can be set under an ayah at once. */
export const MAX_TRANSLATIONS = 4;

/**
 * The languages the meaning under each word can be given in. These are the
 * ones the corpus has glossed word by word; asked for any other, it answers
 * in English without saying so.
 */
export const GLOSS_LANGUAGES = [
  { id: "en", label: "English" },
  { id: "ur", label: "اردو", name: "Urdu" },
  { id: "bn", label: "বাংলা", name: "Bengali" },
  { id: "hi", label: "हिन्दी", name: "Hindi" },
  { id: "id", label: "Indonesia", name: "Indonesian" },
  { id: "tr", label: "Türkçe", name: "Turkish" },
  { id: "fa", label: "فارسی", name: "Persian" },
  { id: "ta", label: "தமிழ்", name: "Tamil" },
  { id: "inh", label: "ГӀалгӀай", name: "Ingush" },
] as const;

export const DEFAULT_GLOSS_LANGUAGE = "en";

// The works of tafsir are in `tafsir.ts`: they come from three places now, and
// that file is where the three are made into one library.

/**
 * The reciters, all of Ahl al-Sunnah wa al-Jamāʿah.
 *
 * The corpus's own carry word-level timings, so recitation can follow the
 * text word by word rather than ayah by ayah. The rest, the imams of the two
 * Ḥarams and reciters many love to listen to, are read from EveryAyah's
 * ayah-by-ayah recordings, the clearest it has of each (128 kbps or better),
 * and follow the text an ayah at a time. An imam of al-Masjid al-Ḥarām or of
 * al-Masjid an-Nabawī is marked so, and the imams are offered first, Makkah
 * then Madinah, wherever a reciter is chosen.
 *
 * Each is named twice: in Latin letters, and as the name is written. A reader
 * of Pashto or Persian is shown the second — the first is a transliteration
 * of it, made for readers who cannot read the original.
 */
export const RECITERS: Reciter[] = [
  { id: 7, label: "Mishary Rashid al-ʿAfasy", labelArabic: "مشاري راشد العفاسي", timed: true },
  { id: 2, label: "ʿAbd al-Bāsiṭ ʿAbd al-Ṣamad · Murattal", labelArabic: "عبد الباسط عبد الصمد · مرتّل", timed: true },
  { id: 1, label: "ʿAbd al-Bāsiṭ ʿAbd al-Ṣamad · Mujawwad", labelArabic: "عبد الباسط عبد الصمد · مجوّد", timed: true },
  { id: 6, label: "Maḥmūd Khalīl al-Ḥuṣarī", labelArabic: "محمود خليل الحصري", timed: true },
  { id: 12, label: "Maḥmūd Khalīl al-Ḥuṣarī · Muʿallim", labelArabic: "محمود خليل الحصري · معلّم", timed: true },
  { id: 9, label: "Muhammad Ṣiddīq al-Minshāwī", labelArabic: "محمد صديق المنشاوي", timed: true },
  { id: 3, label: "ʿAbd al-Raḥmān al-Sudays", labelArabic: "عبد الرحمن السديس", timed: true, imam: "haram" },
  { id: 4, label: "Abū Bakr al-Shāṭrī", labelArabic: "أبو بكر الشاطري", timed: true },
  { id: 5, label: "Hānī al-Rifāʿī", labelArabic: "هاني الرفاعي", timed: true },
  { id: 10, label: "Saʿūd al-Shuraym", labelArabic: "سعود الشريم", timed: true, imam: "haram" },
  { id: 11, label: "Muḥammad al-Ṭablāwī", labelArabic: "محمد الطبلاوي", timed: true },
  // Imams of the Ḥaram, from EveryAyah. Their ids are this site's own, past
  // any the corpus gives a recitation.
  { id: 1001, label: "Māhir al-Muʿayqlī", labelArabic: "ماهر المعيقلي", timed: false, everyAyah: "MaherAlMuaiqly128kbps", imam: "haram" },
  { id: 1002, label: "ʿAbdullāh ʿAwwād al-Juhanī", labelArabic: "عبد الله عواد الجهني", timed: false, everyAyah: "Abdullaah_3awwaad_Al-Juhaynee_128kbps", imam: "haram" },
  { id: 1003, label: "Yāsir al-Dawsarī", labelArabic: "ياسر الدوسري", timed: false, everyAyah: "Yasser_Ad-Dussary_128kbps", imam: "haram" },
  // Imams of the Prophet's Mosque.
  { id: 1004, label: "ʿAlī al-Ḥudhayfī", labelArabic: "علي الحذيفي", timed: false, everyAyah: "Hudhaify_128kbps", imam: "nabawi" },
  { id: 1005, label: "Muḥammad Ayyūb", labelArabic: "محمد أيوب", timed: false, everyAyah: "Muhammad_Ayyoub_128kbps", imam: "nabawi" },
  { id: 1006, label: "Ṣalāḥ al-Budayr", labelArabic: "صلاح البدير", timed: false, everyAyah: "Salah_Al_Budair_128kbps", imam: "nabawi" },
  { id: 1007, label: "ʿAbd al-Muḥsin al-Qāsim", labelArabic: "عبد المحسن القاسم", timed: false, everyAyah: "Muhsin_Al_Qasim_192kbps", imam: "nabawi" },
  // Reciters many love to listen to.
  { id: 1008, label: "ʿAbdullāh Baṣfar", labelArabic: "عبد الله بصفر", timed: false, everyAyah: "Abdullah_Basfar_192kbps" },
  { id: 1009, label: "Aḥmad al-ʿAjamī", labelArabic: "أحمد بن علي العجمي", timed: false, everyAyah: "ahmed_ibn_ali_al_ajamy_128kbps" },
  { id: 1010, label: "Nāṣir al-Qaṭāmī", labelArabic: "ناصر القطامي", timed: false, everyAyah: "Nasser_Alqatami_128kbps" },
  { id: 1011, label: "Khālid al-Qaḥṭānī", labelArabic: "خالد القحطاني", timed: false, everyAyah: "Khaalid_Abdullaah_al-Qahtaanee_192kbps" },
  { id: 1012, label: "Muḥammad Jibrīl", labelArabic: "محمد جبريل", timed: false, everyAyah: "Muhammad_Jibreel_128kbps" },
  { id: 1013, label: "Ṣalāḥ Bū Khāṭir", labelArabic: "صلاح بو خاطر", timed: false, everyAyah: "Salaah_AbdulRahman_Bukhatir_128kbps" },
  { id: 1014, label: "ʿAbdullāh al-Maṭrūd", labelArabic: "عبد الله المطرود", timed: false, everyAyah: "Abdullah_Matroud_128kbps" },
];

/** The reciters as they are offered: the imams of Makkah, then of Madinah, then the rest. */
export const RECITERS_BY_MASJID: Reciter[] = [
  ...RECITERS.filter((r) => r.imam === "haram"),
  ...RECITERS.filter((r) => r.imam === "nabawi"),
  ...RECITERS.filter((r) => !r.imam),
];

/** The words that say which mosque a reciter is an imam of. */
export const IMAM_OF = { haram: "reciter.haram", nabawi: "reciter.nabawi" } as const;

/** EveryAyah's folder for a reciter it holds and the corpus does not. */
export function everyAyahFolder(reciterId: number): string | undefined {
  return RECITERS.find((r) => r.id === reciterId)?.everyAyah;
}

export const DEFAULT_RECITER = 7;

/**
 * The hands the Qur'an can be written in: the reader's choice of script, on
 * every page that shows it.
 *
 * A hand is a face and the text it is drawn from. Four of these draw the
 * corpus's own Uthmānī text, which every page has, so they reach everywhere.
 * The IndoPak hand draws the IndoPak text — the spelling of the muṣḥafs of the
 * subcontinent and of South Africa — which a page has to ask for: the reader
 * and the muṣḥaf view do (`hand`), and a page that quotes an ayah without
 * asking sets the Uthmānī text in `varName` instead, which for IndoPak is
 * Amiri Qur'an. Every face was checked against every code point the text it
 * draws uses, and none is missing one.
 *
 *   - **Madinah**: DigitalKhatt's New Madina, Amine Anane's drawing of the
 *     King Fahd Complex's muṣḥaf (OFL, self-hosted). Drawn for justified
 *     lines, it sets words close; `wordSpace` opens them for running text.
 *   - **Amiri Qur'an**: Khaled Hosny's classical Naskh (OFL), the site's own.
 *   - **IndoPak**: the Nastaʿlīq face Quran.com sets the IndoPak prints in,
 *     read from there when first wanted (`loadIndoPakFont` in prints.ts).
 *   - **Scheherazade New**: SIL's Naskh, drawn to stay clear at screen sizes.
 *   - **Noto Naskh**: a plain modern Naskh.
 *
 * All but IndoPak are self-hosted by next/font, so switching costs nothing.
 */
export const ARABIC_FONTS = [
  { id: "madinah", label: "Madinah", varName: "--font-dk-madina", wordSpace: "0.26em" },
  { id: "amiri-quran", label: "Amiri Qur’an", varName: "--font-amiri-quran" },
  { id: "indopak", label: "IndoPak", varName: "--font-amiri-quran", hand: "indopak" },
  { id: "scheherazade", label: "Scheherazade New", varName: "--font-scheherazade" },
  { id: "noto-naskh", label: "Noto Naskh", varName: "--font-noto-naskh" },
] as const;

export type ArabicFontId = (typeof ARABIC_FONTS)[number]["id"];

export function arabicFontStack(id: string): string {
  const f = ARABIC_FONTS.find((x) => x.id === id) ?? ARABIC_FONTS[1];
  return `var(${f.varName}), var(--font-amiri-quran), serif`;
}

/** The space between words in running Qur'anic text, for a face that sets them close. */
export function arabicWordSpace(id: string): string {
  const f = ARABIC_FONTS.find((x) => x.id === id);
  return f && "wordSpace" in f ? f.wordSpace : "0em";
}

/** Whether the hand is drawn from the IndoPak text, which a page has to ask for. */
export function isIndoPakHand(id: string): boolean {
  return id === "indopak";
}
