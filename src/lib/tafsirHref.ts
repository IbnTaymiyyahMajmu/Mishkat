import { isValidVerseKey } from "./text";

/**
 * The address of the tafsir page, written and read in one place.
 *
 * There used to be three pages on an ayah: the tafsir of it, the study of it
 * science by science, and the study of one of its words. They are one page now,
 * with three rooms, and everything a reader can be looking at in it is in the
 * address, so that any of it can be linked to, kept, and come back to:
 *
 *   v       the ayah — `2:255`
 *   in      the room: nothing for the tafsir, `words`, or `deep`
 *   word    which word of the ayah is in hand, from 1
 *   w, c    the work being read, and those set beside it
 *   view    how the tafsir is read: `read`, `compare`, `library`
 *   lex     a lexicon to open on arrival
 *   at      a section to go to on arrival
 *   depth   `student` for the shorter form
 */

export type Room = "tafsir" | "words" | "deep";
export type TafsirView = "read" | "compare" | "library";

export interface TafsirPlace {
  v: string;
  room?: Room;
  word?: number;
  work?: string;
  beside?: string[];
  view?: TafsirView;
  lex?: number;
  at?: string;
  student?: boolean;
}

/** The query alone, which is what a change made on the page itself writes. */
export function tafsirQuery(p: TafsirPlace): string {
  const beside = p.beside?.filter((id) => id !== p.work) ?? [];
  // Read is what a bare address means, so it is written out only where the
  // address would otherwise be read as a comparison.
  const view = p.view === "read" ? (beside.length ? "read" : "") : p.view;
  return [
    `v=${p.v}`,
    p.room && p.room !== "tafsir" ? `in=${p.room}` : "",
    p.word && p.word > 1 ? `word=${p.word}` : "",
    p.work ? `w=${encodeURIComponent(p.work)}` : "",
    beside.length ? `c=${beside.map(encodeURIComponent).join(",")}` : "",
    view ? `view=${view}` : "",
    p.lex ? `lex=${p.lex}` : "",
    p.at ? `at=${p.at}` : "",
    p.student ? "depth=student" : "",
  ]
    .filter(Boolean)
    .join("&");
}

export const tafsirHref = (p: TafsirPlace): string => `/tafsir/?${tafsirQuery(p)}`;

/** One word of an ayah, studied. */
export const wordHref = (v: string, word: number, more?: { lex?: number; at?: string }): string =>
  tafsirHref({ v, room: "words", word, ...more });

interface Params {
  get(name: string): string | null;
}

const VIEWS: TafsirView[] = ["read", "compare", "library"];

/** What an address asks for. An ayah that does not exist is not asked for. */
export function readTafsirPlace(params: Params) {
  const v = params.get("v") ?? "";
  const asked = params.get("in");
  const view = params.get("view") as TafsirView | null;
  const word = Number(params.get("word"));
  return {
    v: isValidVerseKey(v) ? v : "",
    room: (asked === "words" || asked === "deep" ? asked : "tafsir") as Room,
    word: Number.isInteger(word) && word > 0 ? word : 0,
    work: params.get("w") ?? "",
    beside: (params.get("c") ?? "").split(",").filter(Boolean),
    view: view && VIEWS.includes(view) ? view : null,
    lex: Number(params.get("lex")) || 0,
    at: /^[a-z]+$/.test(params.get("at") ?? "") ? (params.get("at") as string) : "",
    student: params.get("depth") === "student",
  };
}

/**
 * Where an address of the two pages that were folded into this one now leads.
 * They were linked to from outside, and kept in browsers, and still open.
 */
export function fromAyahPage(params: Params): string {
  const v = params.get("v") ?? "";
  const word = Number(params.get("w")) || 0;
  const student = params.get("depth") === "student";
  if (!isValidVerseKey(v)) return "/tafsir/?in=deep";
  return tafsirHref({ v, room: word ? "words" : "deep", word, student });
}

export function fromWordPage(params: Params, hash: string): string {
  const m = /^(\d+:\d+):(\d+)$/.exec((params.get("w") ?? "").trim());
  if (!m || !isValidVerseKey(m[1])) return "/tafsir/?in=words";
  // The old page's own sections, by the names this one gives them.
  const at = { occurrences: "occurs", breakdown: "parts", cognates: "sisters", root: "root", lexicons: "lexicons" }[hash.replace("#", "")];
  return wordHref(m[1], Number(m[2]), { lex: Number(params.get("work")) || undefined, at });
}
