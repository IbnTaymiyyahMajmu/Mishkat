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
import { apart, contrast, mix, seen } from "./colour-math.mjs";
import { deriveFamilies, lch, ok } from "./colour-families.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "src/app/colours.css");

// ── the families ────────────────────────────────────────────────────────────
//
// Stated as intent and worked out in colour-families.mjs: the hue and strength
// of each family in each light, every text colour solved for its contrast.

const LIGHT_SHAPE = {
  dawn: { scheme: "light", sky: "150% 108% at 50% 106%", stops: [0, 15, 36, 64, 100] },
  day: { scheme: "light", sky: "150% 105% at 50% -6%", stops: [0, 15, 36, 66, 100] },
  evening: { scheme: "dark", sky: "150% 105% at 50% -6%", stops: [0, 16, 34, 62, 100] },
  night: { scheme: "dark", sky: "150% 105% at 50% -6%", stops: [0, 18, 42, 72, 100] },
};

/** The site as it was drawn (globals.css), for the checks: it is a family too. */
const LAMPLIGHT = {
  dawn: { paper: "#f3f2f2", surface: "#eae9e9", ink: "#201f1d", quran: "#201f1d", gold: "#b68235", deeper: "#7d5411", heroInk: "#23211d", heroGround: "#ece9e6", sky: ["#fff1dc", "#f2e3d2", "#dfdcda", "#c2c8d1", "#9daabb"] },
  day: { paper: "#fbfaf8", surface: "#f1efea", ink: "#1c1b19", quran: "#1c1b19", gold: "#9d6d22", deeper: "#6f4a13", heroInk: "#26241f", heroGround: "#fbf8f1", sky: ["#fdfbf2", "#e8eff1", "#c7dcea", "#a3c4e1", "#8ab2d8"] },
  evening: { paper: "#221810", surface: "#2c2016", ink: "#eedfc2", quran: "#eedfc2", gold: "#d2a253", deeper: "#e9c487", heroInk: "#efece4", heroGround: "#261c0f", sky: ["#4a3719", "#33260f", "#241b0f", "#16110a", "#0b0906"] },
  night: { paper: "#0d0e10", surface: "#17191d", ink: "#ebe6da", quran: "#ebe6da", gold: "#cfa25c", deeper: "#e6c692", heroInk: "#efece4", heroGround: "#11141a", sky: ["#1c202a", "#14171e", "#0d1014", "#07080a", "#030405"] },
};

export const FAMILIES = deriveFamilies();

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

/**
 * How far apart the families stand, light by light — the reason they were
 * redrawn. A change of family is seen one colour after another, not side by
 * side, and memory for a colour is coarser than the eye: two grounds need to
 * be about twice the least visible difference apart (2 in OKLab ×100, the
 * CSS Color 4 figure) to be noticed as changed. The floors are set from that,
 * and from what sRGB can hold at each light's lightness (day's paper is so
 * bright that only yellow-greens can carry real colour there):
 *
 *   ground      the page itself, the largest area by far
 *   identity    page, surface, accent and stroke taken together — what a
 *               reader actually sees of a family on a page
 *   accent      the accent alone, on paper, where the page can carry least
 *
 * each for typical colour vision, and at 0.6 of the floor for the three
 * colour-blind eyes (Machado et al. 2009), which see fewer differences.
 */
const APART_FLOORS = {
  dawn: { ground: 2.5, identity: 9, accent: 8 },
  day: { ground: 1.5, identity: 9, accent: 8 },
  evening: { ground: 4, identity: 9, accent: 0 },
  night: { ground: 2.5, identity: 9, accent: 0 },
};
const CVD_SHARE = 0.6;
// On paper every accent is a dark ink between 0.37 and 0.55 in lightness (it
// must read at 5:1), and a dichromat's eye folds their hues together: what is
// left to tell them apart is their lightness. The accent alone is held to a
// lower share for those eyes, and the identity check above carries the rest.
const ACCENT_CVD_SHARE = 0.3;
const apartRows = [];

function checkApart() {
  const all = { lamplight: LAMPLIGHT, ...FAMILIES };
  const ids = Object.keys(all);
  for (const light of Object.keys(APART_FLOORS)) {
    for (const vision of ["typical", "deutan", "protan", "tritan"]) {
      const share = vision === "typical" ? 1 : CVD_SHARE;
      const vec = (c) => [c.paper, c.surface, c.deeper, c.gold].flatMap((h) => seen(h, vision));
      const least = { ground: [Infinity], identity: [Infinity], accent: [Infinity] };
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const a = all[ids[i]][light];
          const b = all[ids[j]][light];
          const pair = `${ids[i]}/${ids[j]}`;
          const g = apart(a.paper, b.paper, vision);
          const va = vec(a);
          const vb = vec(b);
          const id = 100 * Math.sqrt(va.reduce((s, v, k) => s + (v - vb[k]) ** 2, 0));
          const ac = apart(a.deeper, b.deeper, vision);
          if (g < least.ground[0]) least.ground = [g, pair];
          if (id < least.identity[0]) least.identity = [id, pair];
          if (ac < least.accent[0]) least.accent = [ac, pair];
        }
      }
      for (const kind of ["ground", "identity", "accent"]) {
        const floor = APART_FLOORS[light][kind] * (kind === "accent" && vision !== "typical" ? ACCENT_CVD_SHARE : share);
        if (floor) need(`${light} ${kind} apart, ${vision} (${least[kind][1]})`, least[kind][0], floor);
      }
      apartRows.push([light, vision, least.ground, least.identity, least.accent]);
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

/**
 * The colours that carry a meaning — the scholars', and weak, right and
 * nearly — are drawn once for paper and once for a dark ground (globals.css),
 * and were checked on Lamplight's grounds. A family's paper is deeper than
 * Lamplight's, so each family restates any of them that would fall below
 * 4.5:1 on its page or its surface: the same hue and chroma, only as much
 * darker (or, on a dark ground, lighter) as it needs. A colour-vision mode
 * comes after and draws its own (colour-vision-sets.mjs), checked on every
 * ground.
 */
const MEANING = [...Array.from({ length: 10 }, (_, i) => `who-${i + 1}`), "mk-weak", "mk-right", "mk-caution"];
function legibleMeaning(light, c) {
  const set = isPaper(light) ? TYPICAL.paper : TYPICAL.dark;
  const base = [...set.who, isPaper(light) ? "#b3261e" : "#ff9a8a", ...set.status.slice(0, 2)];
  const out = [];
  base.forEach((hex, i) => {
    let [L, C, h] = lch(hex);
    let x = hex;
    while (Math.min(contrast(x, c.paper), contrast(x, c.surface)) < 4.6 && L > 0.05 && L < 0.98) {
      L += isPaper(light) ? -0.004 : 0.004;
      x = ok(L, C, h);
    }
    if (x !== hex) out.push(`  --${MEANING[i]}: ${x};`);
  });
  return out.length ? "\n" + out.join("\n") : "";
}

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
  --mk-sky-h: ${c.skyH};
  --mk-sky-c: ${c.skyC};
  --color-surface: ${c.surface};
  --color-neutral-100: ${c.neutral100};
  --color-neutral-800: ${c.neutral800};
  --color-accent-100: ${c.accent100};
  --color-accent-800: ${c.accent800};${legibleMeaning(light, c)}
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
  checkApart();

  const f = (n) => (Number.isNaN(n) ? "  —  " : n.toFixed(2).padStart(5));
  console.log("family     light     ink   qur'an accent muted  hero  tajweed(min)");
  for (const r of familyRows) console.log(`${r[0].padEnd(10)} ${r[1].padEnd(8)} ${r.slice(2).map(f).join("  ")}`);
  console.log("\nvision  set               before  now   typical  contrast(min)");
  for (const r of rows) console.log(`${r[0].padEnd(7)} ${r[1].padEnd(16)} ${f(r[2])}  ${f(r[3])}  ${f(r[4])}  ${f(r[5])}`);
  console.log("\nhow far apart the families stand (least pair, OKLab ×100)");
  console.log("light    vision    ground                       identity                     accent");
  const cell = ([v, pair]) => `${f(v)} ${String(pair ?? "").padEnd(22)}`;
  for (const r of apartRows) console.log(`${r[0].padEnd(8)} ${r[1].padEnd(8)} ${cell(r[2])} ${cell(r[3])} ${cell(r[4])}`);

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

// Run as a script, not when another script imports the families from here.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
