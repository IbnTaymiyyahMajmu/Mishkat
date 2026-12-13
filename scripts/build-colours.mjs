/**
 * The reader's colour families and colour-vision modes, written out as CSS.
 *
 *   node scripts/build-colours.mjs           check every colour, then write src/app/colours.css
 *   node scripts/build-colours.mjs --check   check only; exit 1 if anything fails
 *
 * A **family** is the colour the four lights are seen in. The light — dawn,
 * day, evening, night — stays what it was: how bright the page is, and the
 * hour it belongs to. The family is the identity that light is seen in: the
 * site's own lamplight, or the navy and gold of a royal manuscript, or the
 * emerald of a garden. So each family states every light again, keeping the
 * light's character — dawn soft and pale, day the brightest paper, evening a
 * warm dark, night the coldest and darkest — in the family's own colours.
 * Lamplight is the site as it was drawn, and it is not written here: it is
 * the base in globals.css, which every family restates over.
 *
 * A **colour-vision mode** redraws only the colours that carry meaning — the
 * rules of tajweed, the ten colours that tell scholars apart, and the ear's
 * right, nearly and mistake in By heart — so that a reader with a
 * red–green or blue–yellow deficiency can tell them apart. It leaves the
 * family's own colours alone. The sets were found by searching OKLCH for the
 * colours that stay furthest apart as that reader sees them (the simulation of
 * Machado, Oliveira & Fernandes, 2009), each also kept clear of the ink and at
 * 4.5:1 or better on every ground of its kind. The search is not part of this
 * script; its answers are, and are checked here every time.
 *
 * What is checked, for every family in every light:
 *   ink on paper and on surface                 ≥ 7    (WCAG AAA)
 *   the Qur'an's letters on paper and surface   ≥ 7    (AAA)
 *   accent text on paper and on surface         ≥ 4.5  (AA)
 *   muted text (62%) on paper                   ≥ 4.5  (AA)
 *   the hero's ink on the hero's ground          ≥ 7
 *   each tajweed colour on paper                ≥ 3    (the Qur'an is large text, AA)
 * and for each colour-vision set, on paper and on dark ground, the least
 * distance between any two of its colours as that reader sees them.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { apart, contrast, mix } from "./colour-math.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "src/app/colours.css");

// ── the families ────────────────────────────────────────────────────────────
//
// Each light names: paper, surface, ink, quran (the Qur'an's letters), the
// gold ramp — gold (strokes, rails, tints), deep, deeper (accent text), pale —
// the two tag steps (accent100 ground, accent800 ink), neutral100/800, the
// search mark's ink, and the landing page: its five-stop sky, ink, kicker and
// glass ground, and the leaf the home ayah is painted through.

const LIGHT_SHAPE = {
  dawn: { scheme: "light", sky: "150% 108% at 50% 106%", stops: [0, 15, 36, 64, 100] },
  day: { scheme: "light", sky: "150% 105% at 50% -6%", stops: [0, 15, 36, 66, 100] },
  evening: { scheme: "dark", sky: "150% 105% at 50% -6%", stops: [0, 16, 34, 62, 100] },
  night: { scheme: "dark", sky: "150% 105% at 50% -6%", stops: [0, 18, 42, 72, 100] },
};

/** The site as it was drawn (globals.css), for the checks only. */
const LAMPLIGHT = {
  dawn: { paper: "#f3f2f2", surface: "#eae9e9", ink: "#201f1d", quran: "#201f1d", gold: "#b68235", deeper: "#7d5411", heroInk: "#23211d", heroGround: "#ece9e6" },
  day: { paper: "#fbfaf8", surface: "#f1efea", ink: "#1c1b19", quran: "#1c1b19", gold: "#9d6d22", deeper: "#6f4a13", heroInk: "#26241f", heroGround: "#fbf8f1" },
  evening: { paper: "#221810", surface: "#2c2016", ink: "#eedfc2", quran: "#eedfc2", gold: "#d2a253", deeper: "#e9c487", heroInk: "#efece4", heroGround: "#261c0f" },
  night: { paper: "#0d0e10", surface: "#17191d", ink: "#ebe6da", quran: "#ebe6da", gold: "#cfa25c", deeper: "#e6c692", heroInk: "#efece4", heroGround: "#11141a" },
};

export const FAMILIES = {
  /* Royal Manuscript. The navy of a royal muṣḥaf's margins and the antique
     gold it is ruled and lettered in. In the two dark lights the Qur'an is
     written in gold on navy, as the user asked; on paper it is a deep navy
     ink, and the gold rules it. */
  royal: {
    dawn: {
      paper: "#eef0f5", surface: "#e3e6ee", ink: "#141a33", quran: "#14204e",
      gold: "#a97f33", deep: "#8f6a22", deeper: "#6f4f12", pale: "#7d5917",
      accent100: "#f3ead8", accent800: "#55390a", neutral100: "#f4f5f9", neutral800: "#30364b",
      markInk: "#2c1f06",
      sky: ["#fff0db", "#ebe3dc", "#d3d8e6", "#aebad8", "#8797c4"], heroInk: "#1b2140", kicker: "#6b4a12", heroGround: "#e8eaf2",
      shine: ["#6f4f12", "#8f6a22", "#b58a3c", "#8f6a22", "#6f4f12", "#7d5917"],
    },
    day: {
      paper: "#fbf9f2", surface: "#f0ede3", ink: "#121a38", quran: "#0e1a47",
      gold: "#9c7426", deep: "#82601b", deeper: "#6a4c12", pale: "#7a581a",
      accent100: "#f2e8d2", accent800: "#53390b", neutral100: "#f6f4ee", neutral800: "#283050",
      markInk: "#2c1f06",
      sky: ["#fdfbf1", "#e7ebf4", "#c4cfe6", "#9cb0d8", "#7a91c6"], heroInk: "#141c3c", kicker: "#6a4c12", heroGround: "#f8f6ee",
      shine: ["#6a4c12", "#9c7426", "#bb8f3d", "#9c7426", "#6a4c12", "#7a581a"],
    },
    evening: {
      paper: "#121a33", surface: "#1b2546", ink: "#efe7d4", quran: "#efcf86",
      gold: "#d2a957", deep: "#dfb86e", deeper: "#ebca8b", pale: "#efd39c",
      accent100: "#2f2b1c", accent800: "#f3dcab", neutral100: "#18213d", neutral800: "#d9d2c0",
      markInk: "#fff3d6",
      sky: ["#34437a", "#243262", "#1a254b", "#101833", "#070b19"], heroInk: "#f3ecdc", kicker: "#e2c07a", heroGround: "#182245",
      shine: ["#b98f42", "#e4c07c", "#fff1cc", "#e4c07c", "#b98f42", "#d6ad5f"],
    },
    night: {
      paper: "#0a0f1f", surface: "#121a31", ink: "#e7e6e0", quran: "#e4c57c",
      gold: "#c9a253", deep: "#d8b46b", deeper: "#e6c789", pale: "#ebcf98",
      accent100: "#262415", accent800: "#f0d9a8", neutral100: "#111a2e", neutral800: "#cfd3dc",
      markInk: "#fff3d6",
      sky: ["#1f2c55", "#152145", "#0e1731", "#080e1f", "#03060f"], heroInk: "#f1ede2", kicker: "#dcbb75", heroGround: "#0e1631",
      shine: ["#ad853a", "#ddb96f", "#fff0c8", "#ddb96f", "#ad853a", "#cba256"],
    },
  },

  /* Garden of Knowledge. A deep emerald ground, olive-gold for what is ruled
     and marked, and the Qur'an in the colour of parchment on the dark; on
     paper the parchment is the page and the letters are a forest ink. */
  garden: {
    dawn: {
      paper: "#eef0e7", surface: "#e3e7da", ink: "#121a15", quran: "#13301f",
      gold: "#7c8838", deep: "#4f7337", deeper: "#255c3c", pale: "#2d6646",
      accent100: "#e2ebd8", accent800: "#1d472e", neutral100: "#f3f4ee", neutral800: "#333c34",
      markInk: "#16301f",
      sky: ["#fff2dc", "#eeeadb", "#d7e0d1", "#b6c8b9", "#91a999"], heroInk: "#1e2620", kicker: "#2a5b3b", heroGround: "#e8ebe1",
      shine: ["#255c3c", "#4f7337", "#7d9a4a", "#4f7337", "#255c3c", "#3f6a3f"],
    },
    day: {
      paper: "#f8f5e8", surface: "#eeead8", ink: "#111d15", quran: "#0e2a1b",
      gold: "#6e7c2b", deep: "#3f6d36", deeper: "#1d5f3f", pale: "#287049",
      accent100: "#e3eed9", accent800: "#184b30", neutral100: "#f4f2e5", neutral800: "#2a3a2f",
      markInk: "#16301f",
      sky: ["#fdfbef", "#eef1e1", "#d4e1c9", "#b1caa9", "#8fb48f"], heroInk: "#18261c", kicker: "#1d5f3f", heroGround: "#f5f2e4",
      shine: ["#1d5f3f", "#3f6d36", "#78964a", "#3f6d36", "#1d5f3f", "#3a6a3c"],
    },
    evening: {
      paper: "#10221a", surface: "#183126", ink: "#efe6cc", quran: "#f1e1b4",
      gold: "#b9a654", deep: "#cab86c", deeper: "#dccb8b", pale: "#e2d296",
      accent100: "#28301c", accent800: "#ecdca6", neutral100: "#14291f", neutral800: "#d8d0b6",
      markInk: "#fff6d2",
      sky: ["#35512f", "#254631", "#1a3627", "#102219", "#07110c"], heroInk: "#f1ecdc", kicker: "#d6c27c", heroGround: "#173126",
      shine: ["#9f8f42", "#d1c27a", "#fff4cf", "#d1c27a", "#9f8f42", "#bfae60"],
    },
    night: {
      paper: "#07130e", surface: "#0e1f17", ink: "#e2eadf", quran: "#ece2c2",
      gold: "#a99f50", deep: "#c0b667", deeper: "#d5cb88", pale: "#dcd194",
      accent100: "#1f2719", accent800: "#e6dca8", neutral100: "#0d1b15", neutral800: "#c9d4c8",
      markInk: "#fff6d2",
      sky: ["#183a2b", "#102d21", "#0a2018", "#06140e", "#020805"], heroInk: "#ecf0e4", kicker: "#cdbf78", heroGround: "#0b2018",
      shine: ["#8f8640", "#c9bf78", "#fbf3cc", "#c9bf78", "#8f8640", "#b1a75a"],
    },
  },

  /* Oasis. Deep water in the dark lights — teal, with turquoise for what is
     marked — and the Qur'an in sand; on paper the page is sand and the
     letters the dark teal of deep water. */
  oasis: {
    dawn: {
      paper: "#eef0ec", surface: "#e3e7e2", ink: "#0e1e20", quran: "#0e2f33",
      gold: "#2a918d", deep: "#1b7775", deeper: "#0e5c5c", pale: "#126565",
      accent100: "#dcedea", accent800: "#0b4645", neutral100: "#f3f4f0", neutral800: "#2f3c3d",
      markInk: "#073433",
      sky: ["#fff1dc", "#efe6d8", "#d5dfdc", "#acc9c9", "#84acb2"], heroInk: "#172729", kicker: "#125c5b", heroGround: "#e8ebe6",
      shine: ["#0e5c5c", "#1b7775", "#3fa39c", "#1b7775", "#0e5c5c", "#156a68"],
    },
    day: {
      paper: "#faf6eb", surface: "#f0eada", ink: "#0b1f22", quran: "#0a2c31",
      gold: "#1b8c8b", deep: "#127274", deeper: "#0b5b5f", pale: "#0f6467",
      accent100: "#dceeec", accent800: "#0a4649", neutral100: "#f6f2e7", neutral800: "#24393b",
      markInk: "#073433",
      sky: ["#fdfbf1", "#e4f0ef", "#bfdfdf", "#93cad0", "#6db4bf"], heroInk: "#0f262a", kicker: "#0b5b5f", heroGround: "#f7f3e8",
      shine: ["#0b5b5f", "#127274", "#36a19d", "#127274", "#0b5b5f", "#10686a"],
    },
    evening: {
      paper: "#0d2427", surface: "#143337", ink: "#f0e5cd", quran: "#f2dfb3",
      gold: "#45b7a9", deep: "#61c8bb", deeper: "#89dbcf", pale: "#9de1d6",
      accent100: "#123532", accent800: "#b2e8df", neutral100: "#122a2d", neutral800: "#d6d2c0",
      markInk: "#effffb",
      sky: ["#2e5652", "#1f4745", "#173939", "#0e2527", "#061214"], heroInk: "#f3ecdc", kicker: "#e6c88e", heroGround: "#143337",
      shine: ["#c89a52", "#ecd09a", "#fff5dc", "#ecd09a", "#c89a52", "#e2c18a"],
    },
    night: {
      paper: "#051416", surface: "#0b2124", ink: "#dcebea", quran: "#ecdcb8",
      gold: "#3ab2aa", deep: "#57c5bd", deeper: "#7fd7cf", pale: "#91ddd6",
      accent100: "#0d2e2c", accent800: "#a6e4de", neutral100: "#0b1d20", neutral800: "#c4d5d4",
      markInk: "#effffb",
      sky: ["#143d45", "#0d2f36", "#092429", "#05171a", "#020a0c"], heroInk: "#e8f1ef", kicker: "#dfc38b", heroGround: "#0b2427",
      shine: ["#b48a49", "#e2c48b", "#fff3d6", "#e2c48b", "#b48a49", "#d4b57d"],
    },
  },

  /* Rosewood. Burgundy dark, copper for what is marked, and a warm cream —
     the Qur'an in a cream touched with rose. On paper the page is cream and
     the letters the darkest burgundy, near black. */
  rosewood: {
    dawn: {
      paper: "#f4eeed", surface: "#eae2e1", ink: "#221417", quran: "#36121c",
      gold: "#a8673f", deep: "#8e4f33", deeper: "#7a2e3e", pale: "#843846",
      accent100: "#f3e1dc", accent800: "#62202f", neutral100: "#f7f3f2", neutral800: "#463638",
      markInk: "#46141f",
      sky: ["#fff0dd", "#f6e2da", "#e6d2d3", "#ccb1b9", "#a78b99"], heroInk: "#2a1c1e", kicker: "#7a2e3e", heroGround: "#efe7e6",
      shine: ["#7a2e3e", "#8e4f33", "#b9774b", "#8e4f33", "#7a2e3e", "#843846"],
    },
    day: {
      paper: "#fcf7f1", surface: "#f3ebe4", ink: "#2a1418", quran: "#370c17",
      gold: "#a5613a", deep: "#8b4b2c", deeper: "#7b2a39", pale: "#873743",
      accent100: "#f5e1da", accent800: "#62202e", neutral100: "#f8f2ed", neutral800: "#45303a",
      markInk: "#46141f",
      sky: ["#fffaf2", "#f6e9e5", "#ebced0", "#dbafb6", "#c78f9b"], heroInk: "#2a1418", kicker: "#7b2a39", heroGround: "#f9f3ed",
      shine: ["#7b2a39", "#8b4b2c", "#b8744a", "#8b4b2c", "#7b2a39", "#873743"],
    },
    evening: {
      paper: "#241216", surface: "#311b20", ink: "#f2e3d4", quran: "#f3d9c4",
      gold: "#d29463", deep: "#dda576", deeper: "#e8bb92", pale: "#ecc39e",
      accent100: "#3a2219", accent800: "#f2d1b3", neutral100: "#2b171b", neutral800: "#dccdbd",
      markInk: "#fff0e6",
      sky: ["#5a2832", "#46202a", "#341820", "#200e13", "#0e0507"], heroInk: "#f5ebe0", kicker: "#e8b086", heroGround: "#2f171d",
      shine: ["#b87a4d", "#e6b587", "#fff1e0", "#e6b587", "#b87a4d", "#d89c6c"],
    },
    night: {
      paper: "#120a0c", surface: "#1e1316", ink: "#efe3e1", quran: "#f0dcd0",
      gold: "#c98a5c", deep: "#d79d72", deeper: "#e4b48e", pale: "#e8bd99",
      accent100: "#2c1b15", accent800: "#f0cdb0", neutral100: "#1b1114", neutral800: "#d8c8c8",
      markInk: "#fff0e6",
      sky: ["#3c1b23", "#2c141a", "#1f0f13", "#13090b", "#070304"], heroInk: "#f3e9e6", kicker: "#e0a982", heroGround: "#21121a",
      shine: ["#ac7146", "#dcaa7f", "#ffeedd", "#dcaa7f", "#ac7146", "#ca9163"],
    },
  },

  /* Silver Moon. Graphite and charcoal, silver for what is marked, and the
     Qur'an in moonlight — a pearl white on the dark, the near-black of
     graphite on pearl paper. Evening keeps a breath of warmth; night none. */
  silver: {
    dawn: {
      paper: "#eeeff1", surface: "#e3e5e9", ink: "#17181b", quran: "#15171b",
      gold: "#7f8895", deep: "#5f6875", deeper: "#424b58", pale: "#4c5563",
      accent100: "#e3e6eb", accent800: "#313946", neutral100: "#f4f5f6", neutral800: "#3a3d42",
      markInk: "#15171b",
      sky: ["#fbf2e6", "#ece8e4", "#dcdde0", "#c1c6cf", "#a0a8b5"], heroInk: "#1f2125", kicker: "#424b58", heroGround: "#e8e9eb",
      shine: ["#424b58", "#5f6875", "#8c96a3", "#5f6875", "#424b58", "#4c5563"],
    },
    day: {
      paper: "#f8f8f9", surface: "#edeef0", ink: "#1a1c20", quran: "#111317",
      gold: "#7a8491", deep: "#5a6471", deeper: "#3c4654", pale: "#47515f",
      accent100: "#e5e8ed", accent800: "#2e3744", neutral100: "#f3f4f5", neutral800: "#35393f",
      markInk: "#15171b",
      sky: ["#ffffff", "#eef0f3", "#d6dbe2", "#bbc3ce", "#9da7b5"], heroInk: "#1a1c20", kicker: "#3c4654", heroGround: "#f5f6f7",
      shine: ["#3c4654", "#5a6471", "#8a94a1", "#5a6471", "#3c4654", "#47515f"],
    },
    evening: {
      paper: "#1b1c20", surface: "#26282d", ink: "#ebe8e2", quran: "#f1eee7",
      gold: "#b5b2aa", deep: "#c6c2ba", deeper: "#d6d2ca", pale: "#ddd9d1",
      accent100: "#2d2d2f", accent800: "#e3dfd6", neutral100: "#222327", neutral800: "#d4d1ca",
      markInk: "#ffffff",
      sky: ["#3c3d43", "#2e2f34", "#232428", "#16171a", "#09090b"], heroInk: "#f0ede6", kicker: "#cfcabd", heroGround: "#232428",
      shine: ["#9e9b93", "#d3cfc6", "#ffffff", "#d3cfc6", "#9e9b93", "#bdb9b0"],
    },
    night: {
      paper: "#0b0c0e", surface: "#15171b", ink: "#e4e6ea", quran: "#eef0f5",
      gold: "#a7b1c0", deep: "#bac3d0", deeper: "#ccd4df", pale: "#d6dde6",
      accent100: "#1e222a", accent800: "#dce2eb", neutral100: "#15171a", neutral800: "#cdd1d8",
      markInk: "#ffffff",
      sky: ["#232831", "#191c22", "#111317", "#0a0b0d", "#040405"], heroInk: "#eef0f3", kicker: "#c3cad6", heroGround: "#13151a",
      shine: ["#8e99a8", "#c6cfdb", "#ffffff", "#c6cfdb", "#8e99a8", "#aeb8c6"],
    },
  },
};

// ── colour vision ───────────────────────────────────────────────────────────

const TAJWEED = ["madd2", "madd246", "madd45", "madd6", "nasal", "bounce", "merge"];
const STATUS = ["right", "caution", "weak"];

/** The site's own sets, typical colour vision, for the comparison in the report. */
const TYPICAL = {
  dark: {
    tajweed: ["#efd127", "#ff9c2e", "#fa6b52", "#ed4f8d", "#61d779", "#6badff", "#ab9f93"],
    who: ["#e8b15a", "#7fc4e8", "#e58f8f", "#8fd19e", "#c3a2ee", "#f0a070", "#62d0c4", "#e8a0cf", "#b9c96a", "#a5b4f0"],
    status: ["#8fd19e", "#e8b15a", "#ff9a8a"],
  },
  paper: {
    tajweed: ["#8c7000", "#bd5e00", "#b7191c", "#741432", "#187e36", "#145ec1", "#5f717f"],
    who: ["#8a5a00", "#0b6a9a", "#b03333", "#1f7a3d", "#6a3fb5", "#b4500f", "#0a7a6e", "#a8307f", "#5f6f10", "#3b50b8"],
    status: ["#1f7a3d", "#8a5a00", "#b3261e"],
  },
};


// ── checks ──────────────────────────────────────────────────────────────────

const failures = [];
const rows = [];
function need(what, value, floor) {
  if (value < floor) failures.push(`${what}: ${value.toFixed(2)} < ${floor}`);
  return value;
}

function checkFamily(id, lights) {
  for (const [light, c] of Object.entries(lights)) {
    const muted = mix(c.ink, c.paper, 0.62);
    const ink = need(`${id}/${light} ink on paper`, contrast(c.ink, c.paper), 7);
    need(`${id}/${light} ink on surface`, contrast(c.ink, c.surface), 7);
    const quran = need(`${id}/${light} Qur'an on paper`, contrast(c.quran, c.paper), 7);
    need(`${id}/${light} Qur'an on surface`, contrast(c.quran, c.surface), 7);
    const accent = need(`${id}/${light} accent on paper`, contrast(c.deeper, c.paper), 4.5);
    need(`${id}/${light} accent on surface`, contrast(c.deeper, c.surface), 4.5);
    const m = need(`${id}/${light} muted on paper`, contrast(muted, c.paper), 4.5);
    const hero = need(`${id}/${light} hero ink`, contrast(c.heroInk, c.heroGround), 7);
    const paperLight = light === "day" || light === "dawn";
    const tj = (paperLight ? TYPICAL.paper : TYPICAL.dark).tajweed;
    const worst = Math.min(...tj.map((t) => contrast(t, c.paper)));
    need(`${id}/${light} tajweed on paper`, worst, 3);
    rows.push([id, light, ink, quran, accent, m, hero, worst]);
  }
}

function checkVision(name, sets) {
  for (const ground of ["dark", "paper"]) {
    for (const kind of ["tajweed", "who", "status"]) {
      const cols = sets[ground][kind];
      const least = (vision) => {
        let m = Infinity;
        for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) m = Math.min(m, apart(cols[i], cols[j], vision));
        return m;
      };
      const before = (() => {
        const t = TYPICAL[ground][kind];
        let m = Infinity;
        for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) m = Math.min(m, apart(t[i], t[j], name));
        return m;
      })();
      const now = least(name);
      // Ten colours cannot all be told apart by a dichromat as well as seven
      // can; the floors say what is enough for each.
      const floor = kind === "who" ? 6 : kind === "tajweed" ? 8.5 : 12;
      need(`${name} ${ground} ${kind} (least distance)`, now, floor);
      const grounds = ground === "dark" ? DARK_GROUNDS : PAPER_GROUNDS;
      const worst = Math.min(...cols.map((col) => Math.min(...grounds.map((g) => contrast(col, g)))));
      need(`${name} ${ground} ${kind} (contrast on the faintest ground)`, worst, kind === "who" ? 4.5 : 3);
      rows.push([name, `${ground} ${kind}`, before, now, least("typical"), worst]);
    }
  }
}

const allLights = (pick) => [
  ...Object.values(LAMPLIGHT).filter((_, i) => pick(Object.keys(LAMPLIGHT)[i])),
  ...Object.values(FAMILIES).flatMap((f) => Object.entries(f).filter(([l]) => pick(l)).map(([, c]) => c)),
];
const isPaper = (l) => l === "day" || l === "dawn";
const DARK_GROUNDS = allLights((l) => !isPaper(l)).flatMap((c) => [c.paper, c.surface]);
const PAPER_GROUNDS = allLights(isPaper).flatMap((c) => [c.paper, c.surface]);

// ── writing ─────────────────────────────────────────────────────────────────

const sel = (attrs) => [`:root${attrs}`, `[data-mk-scope]${attrs}`].join(",\n");
const grad = (shape, cols) => `radial-gradient(\n    ${shape.sky},\n${cols.map((c, i) => `    ${c} ${shape.stops[i]}%`).join(",\n")}\n  )`;
const leaf = (cols) => `linear-gradient(\n    100deg,\n${cols.map((c, i) => `    ${c} ${[0, 22, 34, 46, 68, 100][i]}%`).join(",\n")}\n  )`;

function familyCss(id, lights) {
  return Object.entries(lights)
    .map(([light, c]) => {
      const shape = LIGHT_SHAPE[light];
      return `${sel(`[data-palette="${id}"][data-theme="${light}"]`)} {
  color-scheme: ${shape.scheme};
  --mk-paper: ${c.paper};
  --mk-ink: ${c.ink};
  --mk-quran: ${c.quran};
  --mk-gold: ${c.gold};
  --mk-gold-deep: ${c.deep};
  --mk-gold-deeper: ${c.deeper};
  --mk-gold-pale: ${c.pale};
  --mk-mark-ink: ${c.markInk};
  --mk-lit: ${c.gold};
  --mk-lit-full: ${isPaper(light) ? c.deep : c.pale};
  --mk-lit-again: ${isPaper(light) ? mix(c.gold, "#ffffff", 0.72) : c.pale};
  --mk-hung-back: ${isPaper(light) ? mix(c.paper, c.gold, 0.88) : mix(c.paper, "#000000", 0.8)};
  --mk-hero-bg: ${grad(shape, c.sky)};
  --mk-hero-ink: ${c.heroInk};
  --mk-hero-kicker: ${c.kicker};
  --mk-hero-ground: ${c.heroGround};
  --mk-shine: ${leaf(c.shine)};
  --color-surface: ${c.surface};
  --color-neutral-100: ${c.neutral100};
  --color-neutral-800: ${c.neutral800};
  --color-accent-100: ${c.accent100};
  --color-accent-800: ${c.accent800};
}`;
    })
    .join("\n\n");
}

function visionCss(name, sets) {
  const block = (ground, lights) => {
    const s = sets[ground];
    const decl = [
      ...TAJWEED.map((k, i) => `  --tj-${k}: ${s.tajweed[i]};`),
      ...s.who.map((c, i) => `  --who-${i + 1}: ${c};`),
      ...STATUS.map((k, i) => `  --mk-${k}: ${s.status[i]};`),
    ].join("\n");
    const is = `:is(${lights.map((l) => `[data-theme="${l}"]`).join(", ")})`;
    return `${sel(`[data-cvd="${name}"]${is}`)} {\n${decl}\n}`;
  };
  return `${block("dark", ["evening", "night"])}\n\n${block("paper", ["day", "dawn"])}`;
}

async function main() {
  const { VISION_SETS } = await import("./colour-vision-sets.mjs");
  for (const [id, lights] of Object.entries(FAMILIES)) checkFamily(id, lights);
  for (const [id, lights] of Object.entries({ lamplight: LAMPLIGHT })) {
    for (const [light, c] of Object.entries(lights)) {
      rows.push([id, light, contrast(c.ink, c.paper), contrast(c.quran, c.paper), contrast(c.deeper, c.paper), contrast(mix(c.ink, c.paper, 0.62), c.paper), contrast(c.heroInk, c.heroGround), NaN]);
    }
  }
  const familyRows = rows.splice(0);
  for (const [name, sets] of Object.entries(VISION_SETS)) checkVision(name, sets);

  const f = (n) => (Number.isNaN(n) ? "  —  " : n.toFixed(2).padStart(5));
  console.log("family     light     ink   qur'an accent muted  hero  tajweed(min)");
  for (const r of familyRows) console.log(`${r[0].padEnd(10)} ${r[1].padEnd(8)} ${r.slice(2).map(f).join("  ")}`);
  console.log("\nvision  set               before  now   typical  contrast(min)");
  for (const r of rows) console.log(`${r[0].padEnd(7)} ${r[1].padEnd(16)} ${f(r[2])}  ${f(r[3])}  ${f(r[4])}  ${f(r[5])}`);

  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed:\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  if (process.argv.includes("--check")) return;

  const css = `/* GENERATED by scripts/build-colours.mjs — change the script, not this file.

   The reader's colour family (data-palette) restated for each of the four
   lights, and their colour vision (data-cvd) for the colours that carry
   meaning. See the script for what each is, and for the checks every colour
   here has passed. Lamplight, the site as it was drawn, is globals.css. */

${Object.entries(FAMILIES).map(([id, l]) => familyCss(id, l)).join("\n\n")}

/* ── colour vision ─────────────────────────────────────────────────────────
   After the families, so a mode wins over them where both speak. */

${Object.entries(VISION_SETS).map(([name, s]) => visionCss(name, s)).join("\n\n")}
`;
  fs.writeFileSync(OUT, css);
  console.log(`\nwrote ${path.relative(ROOT, OUT)}`);
}

main();
