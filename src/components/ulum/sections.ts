/**
 * Every section of the tafsir page, by the room it is in, in reading order.
 *
 * The page answers three questions, a room to each, and no room asks a reader
 * to choose among more than four things at once: the words' sections stand in
 * three short runs — what a word means, where it comes from, how it works in
 * the ayah — because eleven names in a column is a list nobody reads.
 */

export type SectionId =
  // the words
  | "word"
  | "gloss"
  | "lexicons"
  | "parts"
  | "root"
  | "occurs"
  | "sisters"
  | "sarf"
  | "nahw"
  | "balagha"
  | "qiraat"
  // go deeper
  | "asbab"
  | "mathur"
  | "ahkam"
  | "munasabat"
  | "fawaid"
  // comparing the works
  | "side"
  | "differ"
  | "eras"
  | "sentences"
  // the foot of a room
  | "sources";

export type GroupId = "meaning" | "origin" | "work";

export interface SectionGroup {
  /** What the run is about, where there is more than one run. */
  id?: GroupId;
  sections: SectionId[];
}

export const WORD_SECTIONS: SectionGroup[] = [
  { id: "meaning", sections: ["word", "gloss", "lexicons"] },
  { id: "origin", sections: ["parts", "root", "occurs", "sisters"] },
  { id: "work", sections: ["sarf", "nahw", "balagha", "qiraat"] },
];

export const DEEP_SECTIONS: SectionGroup[] = [{ sections: ["asbab", "mathur", "ahkam", "munasabat", "fawaid"] }];

export const COMPARE_SECTIONS: SectionGroup[] = [{ sections: ["side", "differ", "eras", "sentences"] }];
