/**
 * The model's alphabet: the Qur'an phonetic script of quran-transcript
 * (Abdullah Aml, MIT), one symbol per output after the blank (0). The long
 * vowels are written as their letter repeated once per count (ا ۥ ۦ), the
 * hidden nun of ikhfāʾ as ں, the mīm of iqlāb as ۾, the bounce of qalqalah
 * as ڇ.
 */
export const PHONEMES = [
  "ء", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق",
  "ك", "ل", "م", "ن", "ه", "و", "ي", "ا", "ۦ", "ۥ", "َ", "ُ", "ِ", "۪", "ـ", "ٲ", "ڇ", "ں", "۾", "ۜ", "ؙ",
] as const;
