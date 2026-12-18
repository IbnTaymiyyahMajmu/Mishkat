import type { MessageKey } from "../i18n";

/**
 * The colour the site is seen in, and the eye it is seen with.
 *
 * Two choices that sit on top of the reading light (dawn, day, evening,
 * night — `Theme` in lib/store/settings.tsx), and are independent of it and of
 * each other: changing one never changes another.
 *
 *   - A **family** is the colour identity the four lights are seen in. The
 *     light stays the reader's control for brightness and for the hour; the
 *     family restates every light in its own colours, keeping what each light
 *     is — dawn soft, day the brightest paper, evening a warm dark, night the
 *     coldest. It is `data-palette` on the document.
 *   - A **colour vision** redraws only the colours that carry meaning — the
 *     tajweed, the scholars' colours, right and wrong — for a reader who
 *     cannot tell red from green, or blue from yellow. It is `data-cvd`.
 *
 * Every colour of both is in src/app/colours.css, written and checked by
 * scripts/build-colours.mjs. This file is only what the interface needs: the
 * names, in the order they are offered.
 */

export type PaletteId =
  | "lamplight"
  | "royal"
  | "garden"
  | "oasis"
  | "rosewood"
  | "silver"
  | "vermilion"
  | "amethyst"
  | "peridot";

export interface Palette {
  id: PaletteId;
  name: MessageKey;
  note: MessageKey;
}

/** The families, the site's own first. */
export const PALETTES: Palette[] = [
  { id: "lamplight", name: "look.lamplight", note: "look.lamplightNote" },
  { id: "royal", name: "look.royal", note: "look.royalNote" },
  { id: "garden", name: "look.garden", note: "look.gardenNote" },
  { id: "oasis", name: "look.oasis", note: "look.oasisNote" },
  { id: "rosewood", name: "look.rosewood", note: "look.rosewoodNote" },
  { id: "silver", name: "look.silver", note: "look.silverNote" },
  { id: "vermilion", name: "look.vermilion", note: "look.vermilionNote" },
  { id: "amethyst", name: "look.amethyst", note: "look.amethystNote" },
  { id: "peridot", name: "look.peridot", note: "look.peridotNote" },
];

export const DEFAULT_PALETTE: PaletteId = "lamplight";

export function isPalette(value: unknown): value is PaletteId {
  return PALETTES.some((p) => p.id === value);
}

export type VisionId = "typical" | "deutan" | "protan" | "tritan";

export interface Vision {
  id: VisionId;
  name: MessageKey;
  note: MessageKey;
}

/** Typical colour vision, then the three deficiencies, commonest first. */
export const VISIONS: Vision[] = [
  { id: "typical", name: "vision.typical", note: "vision.typicalNote" },
  { id: "deutan", name: "vision.deutan", note: "vision.deutanNote" },
  { id: "protan", name: "vision.protan", note: "vision.protanNote" },
  { id: "tritan", name: "vision.tritan", note: "vision.tritanNote" },
];

export const DEFAULT_VISION: VisionId = "typical";

export function isVision(value: unknown): value is VisionId {
  return VISIONS.some((v) => v.id === value);
}

// ── seeing as another eye sees ───────────────────────────────────────────────

/**
 * Machado, Oliveira & Fernandes (2009), full severity, on linear RGB: how a
 * colour looks to a reader with each deficiency. The same matrices chose the
 * colours (scripts/colour-math.mjs); here they let the settings page show, on
 * each colour-vision card, its colours as that eye sees them.
 */
const MACHADO: Record<Exclude<VisionId, "typical">, number[][]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

/**
 * The matrix as an SVG `feColorMatrix` takes it: four rows of five, alpha
 * untouched. A filter works in linear RGB unless told otherwise, which is
 * what the matrices were measured in, so what the filter draws is what the
 * scripts computed.
 */
export function simulationMatrix(vision: Exclude<VisionId, "typical">): string {
  return [...MACHADO[vision].map((row) => [...row, 0, 0]), [0, 0, 0, 1, 0]].flat().join(" ");
}

/** The id of the page's filter that shows a colour as this eye sees it. */
export const simulationId = (vision: Exclude<VisionId, "typical">) => `mk-seen-${vision}`;
