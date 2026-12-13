/**
 * Colour arithmetic for `build-colours.mjs`: sRGB in and out, OKLab and OKLCH
 * (Björn Ottosson, 2020) for measuring how far apart two colours look, the
 * WCAG 2 contrast ratio, and the simulation of colour-vision deficiency of
 * Machado, Oliveira & Fernandes (2009) at full severity — the matrices are
 * theirs, applied to linear RGB as the paper does.
 */

export function hexToRgb(hex) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

export function rgbToHex(rgb) {
  return (
    "#" +
    rgb
      .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export const linear = (rgb) => rgb.map(toLinear);
export const gamma = (lin) => lin.map((v) => toGamma(Math.min(1, Math.max(0, v))));

export function luminance(hex) {
  const [r, g, b] = linear(hexToRgb(hex));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two opaque colours. */
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** `color-mix(in srgb, a p%, b)` — and so a colour at p% over a ground. */
export function mix(a, b, p) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v * p + B[i] * (1 - p)));
}

export function linToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToLin([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function oklch(L, C, h) {
  const r = (h * Math.PI) / 180;
  return rgbToHex(gamma(oklabToLin([L, C * Math.cos(r), C * Math.sin(r)])));
}

/** Whether an OKLCH colour lies inside sRGB, so it is drawn as asked rather than clipped. */
export function inGamut(L, C, h) {
  const r = (h * Math.PI) / 180;
  return oklabToLin([L, C * Math.cos(r), C * Math.sin(r)]).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
}

const MACHADO = {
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

/** The colour as a reader with this deficiency sees it, in OKLab. `typical` is no simulation. */
export function seen(hex, vision) {
  let lin = linear(hexToRgb(hex));
  const M = MACHADO[vision];
  if (M) lin = M.map((row) => Math.min(1, Math.max(0, row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])));
  return linToOklab(lin);
}

/** How far apart two colours look to that reader: Euclidean distance in OKLab, ×100. */
export function apart(a, b, vision = "typical") {
  const p = seen(a, vision);
  const q = seen(b, vision);
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
