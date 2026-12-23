/**
 * What the light over the ayah is, in numbers: everything both ways of drawing
 * it are given each frame.
 *
 * A pierced lamp hangs above the page, out of sight, and throws its fretwork on
 * the wall the ayah is written on. The holes are cut to a star lattice drawn as
 * Hankin described the old work: from the middle of every edge of a tiling two
 * lines set out at one angle, and where they meet they make the stars. Change
 * the angle and one pattern turns into another without a line breaking, which
 * is how the page passes from room to room.
 *
 * Distances are CSS pixels from the canvas's top left, so the picture is the
 * same whatever resolution it is drawn at.
 */
export type Rgb = [number, number, number];

export type Scene = {
  width: number;
  height: number;
  time: number;
  /** 0 on a dark ground, where light is drawn; 1 on paper, where shade is. */
  paper: number;
  lampX: number;
  lampY: number;
  /** How far the lamp stands off the wall. */
  depth: number;
  /** How far it has turned on its chain, in radians. */
  turn: number;
  /** The block of text, kept quiet: its middle, and half its width and height. */
  text: [number, number, number, number];
  /** The word in hand: its middle, half its width, and how strongly it is lit. */
  word: [number, number, number, number];
  light: Rgb;
  pale: Rgb;
  strength: number;
  /** The angle the lines set out at, in radians. */
  angle: number;
  dt: number;
  /** How stirred the air is, just after something moved. */
  stir: number;
  /** How many holes the lamp has to the radian: the fineness of the pattern. */
  fine: number;
};

/** The scene as both shaders read it: seven groups of four. */
export const UNIFORMS = 28;

export function pack(s: Scene, into: Float32Array) {
  into.set([
    s.width, s.height, s.time, s.paper,
    s.lampX, s.lampY, s.depth, s.turn,
    ...s.text,
    ...s.word,
    ...s.light, s.strength,
    ...s.pale, s.angle,
    s.dt, s.stir, s.fine, 0,
  ]);
}

/** One way of drawing it. */
export type Painter = {
  kind: "webgpu" | "webgl2";
  resize(width: number, height: number): void;
  draw(scene: Float32Array<ArrayBuffer>): void;
  destroy(): void;
};
