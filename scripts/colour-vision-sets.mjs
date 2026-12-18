/**
 * The colours that carry meaning, redrawn for each colour-vision deficiency.
 * Read by build-colours.mjs, which checks them and writes them out.
 *
 * Each set was found by a search over OKLCH: the colours that stay furthest
 * apart from one another as a reader with that deficiency sees them (Machado,
 * Oliveira & Fernandes 2009, full severity — so they hold for the milder,
 * commoner forms too), each at 4.5:1 or better on every ground of its kind and
 * clear of the ink. The least distance between two colours of a set does not
 * depend on which rule is given which colour, so the colours were then given
 * to the rules by what they mean: merge the greyest, nasal the greenest,
 * bounce the bluest, and the four lengths of madd the rest, lightest first,
 * so the ladder still deepens as the length grows — lightness being the one
 * thing every reader sees. A typical eye sees new colours; the tajweed legend
 * and guide are drawn from these same variables, so they always say which is
 * which.
 *
 * Right, nearly and mistake (By heart) were chosen by hand from the colours of
 * Okabe & Ito, which keep their sense — blue for right, amber for nearly, a
 * hot colour for a mistake — and checked the same way. A verdict never rests
 * on colour alone: each also has its own underline (Hifz.module.css).
 *
 * Order: tajweed is madd2, madd246, madd45, madd6, nasal, bounce, merge; who
 * is scholars 1–10; status is right, caution (nearly), weak (a mistake, and
 * the "weak" label of the ayah study).
 */
export const VISION_SETS = {
  /* Green-weak: deuteranomaly and deuteranopia, the commonest — some one man
     in twenty. Red and green collapse toward the same yellow-brown. */
  deutan: {
    dark: {
      tajweed: ["#edf313", "#c89f26", "#d77db3", "#a67efb", "#58a761", "#4dc7fc", "#c9baca"],
      who: ["#1a9eff", "#0ea8c0", "#0ce9fd", "#9af0c2", "#5da96f", "#ed7a05", "#00cdb7", "#bd9dff", "#7ed377", "#dff90e"],
      status: ["#5ab0ff", "#f2e04a", "#ff7a59"],
    },
    paper: {
      tajweed: ["#b5219e", "#b93807", "#6c1bcf", "#7a0807", "#136d48", "#280a8f", "#3d3f54"],
      who: ["#9f3d6d", "#7c190a", "#5b2a6e", "#2a5f84", "#460bb4", "#081b7e", "#106347", "#0746e1", "#a219b5", "#7d5307"],
      status: ["#3a5bd9", "#b04500", "#62104f"],
    },
  },
  /* Red-weak: protanomaly and protanopia. As above, and reds also darken. */
  protan: {
    dark: {
      tajweed: ["#d69c26", "#cc6bf9", "#e66ba5", "#fe5f47", "#c9ff4b", "#bfa4ff", "#c2a4a6"],
      who: ["#fc6875", "#7cac16", "#caa089", "#53bdc1", "#e08337", "#a097da", "#e46bfd", "#63b6fd", "#cbfd64", "#c887a7"],
      status: ["#5ab0ff", "#f2e04a", "#ff7a59"],
    },
    paper: {
      tajweed: ["#a13296", "#106e76", "#773a08", "#520478", "#616c0b", "#314cec", "#3e4155"],
      who: ["#003755", "#0b4104", "#276688", "#056e52", "#af284f", "#732ce5", "#3400bf", "#200c89", "#60408e", "#8f490d"],
      status: ["#3a5bd9", "#b04500", "#62104f"],
    },
  },
  /* Blue-yellow: tritanomaly and tritanopia, rare. Blue and green meet, and
     yellow and violet. */
  tritan: {
    dark: {
      tajweed: ["#ed993d", "#ca7af7", "#ff5a78", "#7b9f65", "#41ed52", "#49a4fb", "#a8c8ce"],
      who: ["#a8b0fd", "#89e758", "#5bd1b4", "#af8cc9", "#f87aee", "#72a946", "#5ffed1", "#c99268", "#4aa7da", "#ea7494"],
      status: ["#7fdc9a", "#e8b15a", "#ff6a7a"],
    },
    paper: {
      tajweed: ["#a925bd", "#c40949", "#8b2001", "#5d0f4b", "#0d510f", "#2c52e7", "#655d55"],
      who: ["#11601d", "#502c4c", "#91164a", "#905113", "#2660a6", "#1216a5", "#820f9c", "#b20296", "#77518a", "#651cd0"],
      status: ["#137a4a", "#8a5a00", "#c4162c"],
    },
  },
};
