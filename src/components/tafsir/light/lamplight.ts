import type { Room } from "@/lib/tafsirHref";
import { pack, UNIFORMS, type Painter, type Rgb, type Scene } from "./scene";
import { webgl } from "./webgl";
import { webgpu } from "./webgpu";

/**
 * The lamp over the ayah: when it is drawn, by what, and what moves it.
 *
 * It asks for WebGPU first, then for WebGL 2, and where neither is to be had it
 * leaves the plain glow the stylesheet paints. It is a decoration on a page for
 * reading, and is kept to that: it stops when it is out of sight, when the tab
 * is hidden, and when nobody has touched the page for a while; it draws every
 * other frame unless something is moving; it gives up resolution before it
 * gives up smoothness, and gives up altogether before it costs the page its
 * scrolling. Where the reader has asked for less motion there is one still
 * picture, drawn again only when what it shows has changed.
 */

/** The angle the lattice's lines set out at, in each room: three patterns, one drawing. */
const ANGLE: Record<Room, number> = { tafsir: 1.12, words: 0.86, deep: 1.3 };

const PER_FRAME = 29; // ms: every other frame of sixty
// A phone runs on its battery, and is told to rest sooner.
const RESTS_AFTER = matchMedia("(pointer: coarse)").matches ? 15_000 : 45_000;
const BUSY_FOR = 1800;

export type Lamplight = {
  /** Look again at where things stand: the text, the word in hand, the size of it all. */
  look(): void;
  room(room: Room): void;
  /** Another ayah: the lamp turns a little on its chain. */
  turned(): void;
  destroy(): void;
};

export function lamplight(host: HTMLElement, page: HTMLElement, first: Room): Lamplight {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const scene: Scene = {
    width: 1, height: 1, time: 0, paper: 0,
    lampX: 0, lampY: -80, depth: 420, turn: 0.2,
    text: [0, 0, 0, 0], word: [0, 0, 30, 0],
    light: [0, 0, 0], pale: [0, 0, 0], strength: 1,
    angle: ANGLE[first], dt: 0, stir: 0, fine: 6,
  };
  // Where each thing is on its way to.
  const to = { angle: ANGLE[first], turn: 0.2, text: [0, 0, 0, 0], word: [0, 0, 30, 0], light: [0, 0, 0] as Rgb, pale: [0, 0, 0] as Rgb, paper: 0 };

  const data = new Float32Array(UNIFORMS);
  let painter: Painter | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let scale = Math.min(window.devicePixelRatio || 1, 1.25);
  let dead = false;
  let stopped = false; // it could not keep up, and stands as it is
  let shown = true;
  let raf = 0;
  let last = 0; // the last frame drawn
  let tick = 0; // the last one offered
  let pace = 1;
  let touched = performance.now();
  let busy = touched + BUSY_FOR;
  let gaps: number[] = [];
  let settled = false; // the first look goes straight to where things are

  // ── the page's own colours ────────────────────────────────────────────────
  // Every family and every light sets them, some as mixtures. Painting one and
  // reading it back is the one way that understands all of them.
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const ink = probe.getContext("2d", { willReadFrequently: true });
  const swatch = document.createElement("i");
  swatch.hidden = true;
  host.append(swatch);
  const colour = (token: string): Rgb => {
    if (!ink) return [0.85, 0.66, 0.34];
    swatch.style.color = `var(${token})`;
    ink.fillStyle = getComputedStyle(swatch).color;
    ink.fillRect(0, 0, 1, 1);
    const [r, g, b] = ink.getImageData(0, 0, 1, 1).data;
    return [r / 255, g / 255, b / 255];
  };
  const dye = () => {
    const theme = document.documentElement.dataset.theme;
    to.paper = theme === "day" || theme === "dawn" ? 1 : 0;
    to.light = colour("--mk-gold");
    to.pale = colour(to.paper ? "--mk-gold" : "--mk-gold-pale");
    wake(700);
  };

  // ── where things stand ────────────────────────────────────────────────────
  const look = () => {
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    if (box.width !== scene.width || box.height !== scene.height) {
      scene.width = box.width;
      scene.height = box.height;
      scene.lampX = box.width / 2;
      scene.lampY = -Math.min(90, box.width * 0.14);
      scene.depth = Math.max(250, Math.min(620, box.width * 0.42));
      scene.fine = scene.depth / (44 + Math.min(box.width, 1500) * 0.012);
      fit();
    }
    const at = (el: Element) => {
      const b = el.getBoundingClientRect();
      return [b.left + b.width / 2 - box.left, b.top + b.height / 2 - box.top, b.width / 2, b.height / 2];
    };
    const stage = host.parentElement;
    const text = stage?.querySelector("[data-quiet]");
    if (text) to.text = at(text);
    const word = stage?.querySelector('[data-w][aria-pressed="true"]');
    if (word) {
      const [x, y, half] = at(word);
      // A light that was out comes on where it is wanted, and does not fly in.
      if (scene.word[3] < 0.02) scene.word = [x, y, half, scene.word[3]];
      to.word = [x, y, half, 1];
    } else to.word = [to.word[0], to.word[1], to.word[2], 0];
    if (!settled) {
      settled = true;
      scene.text = [to.text[0], to.text[1], to.text[2], to.text[3]];
    }
    wake();
  };

  const fit = () => {
    if (painter) painter.resize(Math.max(1, Math.round(scene.width * scale)), Math.max(1, Math.round(scene.height * scale)));
  };

  // ── the frames ────────────────────────────────────────────────────────────
  const ease = (from: number, goal: number, rate: number, dt: number) => from + (goal - from) * (1 - Math.exp(-dt * rate));
  const mixed = (from: number[], goal: number[], rate: number, dt: number) => from.map((v, i) => ease(v, goal[i], rate, dt));

  const paint = (dt: number) => {
    const d = calm.matches ? 100 : dt; // with no motion wanted, everything is already there
    scene.angle = ease(scene.angle, to.angle, 3.2, d);
    scene.turn = ease(scene.turn, to.turn, 2, d);
    scene.text = mixed(scene.text, to.text, 9, d) as Scene["text"];
    scene.word = mixed(scene.word, to.word, 6, d) as Scene["word"];
    scene.light = mixed(scene.light, to.light, 5, d) as Rgb;
    scene.pale = mixed(scene.pale, to.pale, 5, d) as Rgb;
    scene.paper = ease(scene.paper, to.paper, 5, d);
    scene.dt = calm.matches ? 0 : dt * pace;
    scene.time += scene.dt;
    if (!calm.matches) to.turn += scene.dt * 0.012;
    scene.stir *= Math.exp(-dt * 1.7);
    pack(scene, data);
    painter?.draw(data);
  };

  const frame = (now: number) => {
    raf = 0;
    if (!painter || dead || stopped || !shown || document.hidden) return;
    if (calm.matches) {
      paint(0);
      return;
    }
    const gap = now - tick;
    tick = now;
    if (gap < 200) keepUp(gap);
    // Left alone it comes to rest, by degrees rather than between two frames.
    const resting = now - touched > RESTS_AFTER;
    pace = Math.max(0, Math.min(1, pace + (resting ? -1 : 2) * Math.min(gap, 60) * 0.0004));
    if (pace === 0 && now > busy) return;
    if (now < busy || now - last >= PER_FRAME) {
      paint(Math.min(0.05, (now - last) / 1000));
      last = now;
    }
    raf = requestAnimationFrame(frame);
  };

  /** Fewer pixels where the machine cannot do them in time, and if it still cannot, none. */
  const keepUp = (gap: number) => {
    gaps.push(gap);
    if (gaps.length < 50) return;
    const middle = gaps.sort((a, b) => a - b)[25];
    gaps = [];
    if (middle < 24) return;
    if (scale > 0.4) {
      scale *= 0.7;
      fit();
    } else if (middle > 45) stopped = true;
  };

  function wake(forMs = BUSY_FOR) {
    busy = Math.max(busy, performance.now() + forMs);
    if (!raf && painter && !dead && !stopped) {
      tick = last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }
  const stirred = () => {
    touched = performance.now();
    if (!raf && painter && !calm.matches && shown) {
      tick = last = touched;
      raf = requestAnimationFrame(frame);
    }
  };

  // ── what it is drawn with ─────────────────────────────────────────────────
  const light = async (kinds: Painter["kind"][]) => {
    for (const kind of kinds) {
      if (dead) return;
      const el = document.createElement("canvas");
      const lost = () => {
        if (canvas !== el || dead) return;
        put();
        // The card was taken away. The next way of drawing is tried once; then
        // the page's own glow, which is still there under this, is enough.
        void light(kinds.slice(kinds.indexOf(kind) + 1));
      };
      const motes = scene.width < 700 ? 320 : 900;
      let made: Painter | undefined;
      try {
        made = kind === "webgpu" ? await webgpu(el, motes, lost) : webgl(el, Math.round(motes * 0.45), lost);
      } catch {
        made = undefined;
      }
      if (!made) continue;
      if (dead) return made.destroy();
      painter = made;
      canvas = el;
      fit();
      host.prepend(el);
      host.dataset.light = kind;
      wake();
      return;
    }
  };
  const put = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    painter?.destroy();
    painter = undefined;
    canvas?.remove();
    canvas = undefined;
    delete host.dataset.light;
  };

  const sight = new IntersectionObserver(
    ([e]) => {
      shown = e.isIntersecting;
      if (shown) wake(300);
    },
    { root: page },
  );
  sight.observe(host);
  const size = new ResizeObserver(look);
  size.observe(host);
  const themes = new MutationObserver(dye);
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-palette", "data-cvd", "style"] });
  const seen = () => !document.hidden && wake(300);
  document.addEventListener("visibilitychange", seen);
  calm.addEventListener("change", seen);
  const touches = ["pointermove", "pointerdown", "keydown", "touchstart"] as const;
  touches.forEach((e) => window.addEventListener(e, stirred, { passive: true }));
  page.addEventListener("scroll", stirred, { passive: true });

  dye();
  scene.light = to.light;
  scene.pale = to.pale;
  scene.paper = to.paper;
  look();
  void light(["webgpu", "webgl2"]);

  return {
    look,
    room(room) {
      if (to.angle === ANGLE[room]) return;
      to.turn += to.angle < ANGLE[room] ? 0.16 : -0.16;
      to.angle = ANGLE[room];
      scene.stir = Math.min(1, scene.stir + 0.6);
      wake();
    },
    turned() {
      to.turn += 0.22;
      scene.stir = 1;
      wake();
    },
    destroy() {
      dead = true;
      put();
      swatch.remove();
      sight.disconnect();
      size.disconnect();
      themes.disconnect();
      document.removeEventListener("visibilitychange", seen);
      calm.removeEventListener("change", seen);
      touches.forEach((e) => window.removeEventListener(e, stirred));
      page.removeEventListener("scroll", stirred);
    },
  };
}
