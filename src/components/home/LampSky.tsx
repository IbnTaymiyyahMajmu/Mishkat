"use client";

import { useLight } from "@/lib/store/settings";
import styles from "./LampSky.module.css";

/**
 * The sky the landing page is read against — one for each reading light.
 *
 * Evening is مِشْكَاةٍ itself: the niche that holds the lamp, its halo, the
 * shaft it throws down the page and the embers it sends up. Day is the same
 * niche at noon: the sun where the lamp was, its beam down the page with the
 * dust turning in it, and small lights rising where the lamp sends up embers.
 * Night keeps the niche and cools it to starlight. Dawn is the hour between
 * night and day: the sun still under the horizon, the white thread of the
 * dawn drawn along it, and the last stars going out overhead.
 *
 * All four skies stay mounted and cross-fade on `--mk-scene-*`, so the sky is
 * right in the first painted frame rather than after hydration, and changing
 * the light is a dissolve rather than a cut. Only the lit sky's motes are
 * rendered, though: an ember animating at zero opacity still costs a composite
 * every frame, and there can be a hundred of them.
 *
 * Purely decorative and entirely CSS: no canvas, no animation frame, nothing
 * for React to re-render once the light is chosen. The whole thing is inert to
 * the reader and to the screen reader alike, and the global reduced-motion rule
 * stills it.
 */

/** `[left%, diameter, alpha, glowBlur (0 for none), path, seconds, delay]` */
type Mote = [number, number, number, number, "A" | "B" | "C", number, number];

/**
 * A mote field, spread evenly across the width and then jittered, so it reads
 * as scattered without ever leaving a bare stretch. Deterministic, so the
 * server and the browser draw the same sky.
 */
function motes(count: number, slow: number, fast: number, seed: number): Mote[] {
  const paths: Mote[4][] = ["A", "B", "C"];
  let n = seed;
  const rand = () => {
    n = (n * 1664525 + 1013904223) % 4294967296;
    return n / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => {
    const lane = ((i + 0.5) / count) * 100;
    return [
      round(Math.min(97, Math.max(2, lane + (rand() - 0.5) * (80 / count)))),
      round(2.6 + rand() * 0.9),
      round(0.47 + rand() * 0.35),
      rand() < 0.5 ? 8 + Math.round(rand() * 2) : 0,
      paths[i % 3],
      round(slow + rand() * (fast - slow)),
      round(rand() * 40),
    ];
  });
}

interface Star {
  /** Where it sits, in per cent of the sky. */
  left: number;
  top: number;
  /** The core, in pixels, and how bright it is before anything moves. */
  size: number;
  alpha: number;
  /** Blue-white, plain white, or the warm cast of a cooler star. */
  tint: 0 | 1 | 2;
  /** How bright this one is relative to the field — drives the glare around it. */
  mag: number;
  /** The slow swell: its period, its phase, and the floor it breathes down to. */
  slow: number;
  slowFrom: number;
  swell: number;
  /** The fast flicker: which of the three shapes, its period, its phase, its floor. */
  pattern: 1 | 2 | 3;
  fast: number;
  fastFrom: number;
  floor: number;
  /** Bright stars break into colour as well as brightness; most do not. */
  chroma: number;
  chromaFrom: number;
}

/** Blue-white, white, warm — roughly what the eye picks out of a clear sky. */
const TINTS = ["214,230,255", "246,249,255", "255,224,180"] as const;

/**
 * Where the stars are, and how each one scintillates.
 *
 * Real starlight does not switch on and off. What the eye sees is scintillation:
 * the column of air above the observer bending the light a little differently
 * from one moment to the next, so a star wavers around its own brightness
 * without ever leaving. Four things follow from that, and each is built in here:
 *
 * — Nothing is extinguished. Every star has a floor it never dims past, so the
 *   field shimmers instead of blinking.
 * — The wavering does not repeat. Each star carries a fast flicker and a slow
 *   swell on unrelated periods; because the two sit on nested elements their
 *   opacities multiply, and the product only comes back around after minutes.
 * — It is not uniform. There is more air to look through near the horizon, so
 *   stars low in the sky waver hardest and ones overhead barely move. A planet
 *   does not scintillate at all, and about one star in six here is that steady.
 * — Brightness is not uniform either. Faint stars vastly outnumber bright ones,
 *   and only the bright ones carry visible glare or break into colour.
 *
 * Placement is random rather than spread down even lanes: an even spread reads
 * as a row of dots, where a real field clumps and leaves gaps. Stars close to
 * the niche are dropped rather than drawn, because a light that near washes
 * them out — which opens a clearing around the lamp for free. Deterministic, so
 * the server and the browser draw the same sky.
 */
function stars(count: number, seed: number): Star[] {
  let n = seed;
  const rand = () => {
    n = (n * 1664525 + 1013904223) % 4294967296;
    return n / 4294967296;
  };

  const out: Star[] = [];
  for (let tries = 0; out.length < count && tries < count * 60; tries++) {
    const left = round(1 + rand() * 98);
    const top = round(1 + Math.pow(rand(), 1.4) * 42);

    // Two stars landing on the same spot read as one fat blob rather than as a
    // pair, so the second is redrawn. The threshold is loose enough that the
    // clumping and the bare stretches — the things that make it a sky — survive.
    if (out.some((s) => Math.abs(s.left - left) < 1.5 && Math.abs(s.top - top) < 2.6)) continue;

    // How far this is from the lamp burning just off the top edge, and so how
    // much of it survives being that close to a light.
    const dx = (left - 50) / 50;
    const dy = top / 44;
    const seen = Math.min(1, Math.max(0, (Math.sqrt(dx * dx * 0.7 + dy * dy) - 0.16) / 0.6));

    const mag = Math.pow(rand(), 2.4);
    const alpha = round((0.28 + mag * 0.56) * seen);
    if (alpha < 0.09) continue; // washed out by the niche; not worth an element

    // Thicker air toward the horizon, plus a share of stars that simply sit
    // still. A steady star also breathes more slowly than a wavering one.
    const calm = rand() < 0.17;
    const swim = 0.34 + (top / 44) * 0.44 + rand() * 0.3;
    const fast = calm ? round(5.6 + rand() * 4.2) : round(1.8 + rand() * 2.7);

    out.push({
      left,
      top,
      size: round(0.9 + mag * 2.4),
      alpha,
      tint: rand() < 0.17 ? 2 : rand() < 0.55 ? 0 : 1,
      mag: round(mag),
      slow: round(7 + rand() * 10),
      slowFrom: 0,
      swell: round(0.8 + rand() * 0.14),
      pattern: (1 + Math.floor(rand() * 3)) as 1 | 2 | 3,
      fast,
      fastFrom: 0,
      floor: calm ? round(0.93 - rand() * 0.05) : round(0.9 - Math.min(0.4, swim * 0.36)),
      chroma: mag > 0.66 && rand() < 0.7 ? round(3.1 + rand() * 3.6) : 0,
      chromaFrom: 0,
    });
  }

  // Every cycle starts part-way through. Without this the whole field waits out
  // its delay at full brightness and then sets off together, which is the one
  // thing a sky never does.
  for (const s of out) {
    s.slowFrom = round(-rand() * s.slow);
    s.fastFrom = round(-rand() * s.fast);
    s.chromaFrom = round(-rand() * s.chroma);
  }
  return out;
}

/**
 * Glare, not the star. A faint star is a bare point; only a bright one spills
 * far enough past itself to show a halo, so both the reach and the strength of
 * this climb steeply with magnitude.
 */
function starGlow(s: Star): string {
  const reach = (s.size * 2.4 + s.mag * 7).toFixed(1);
  const spread = (0.4 + s.mag * 1.7).toFixed(1);
  return `0 0 ${reach}px ${spread}px rgba(${TINTS[s.tint]},${(0.08 + s.mag * 0.3).toFixed(2)})`;
}

/**
 * The counter-tint that rides on top of a bright star. Scintillation splits
 * colour as well as brightness — the air disperses it — so as this fades in and
 * out the star reads as drifting between cool and warm rather than merely
 * dimming. Only the brightest carry one; on the rest there would be nothing
 * bright enough to disperse.
 */
function chromaGlow(s: Star): string {
  const rgb = s.tint === 2 ? TINTS[0] : TINTS[2];
  return `0 0 ${(s.size * 3 + s.mag * 8).toFixed(1)}px ${(0.6 + s.mag * 1.4).toFixed(1)}px rgba(${rgb},${(s.mag * 0.34).toFixed(2)})`;
}

const round = (n: number) => Math.round(n * 10) / 10;

/* ── day: the niche at noon ──────────────────────────────────────────────────
   Built as the other two lights are built, layer for layer, with the sun
   where the lamp hangs: its wash over the whole sky, the warmth it leaves on
   the walls, the beam it throws down the page, the rays it fans out, the haze
   it lifts, and its corona, glare and disc. Where the lamp sends up embers the
   sun sends up small lamps of light; where night has stars, day has the dust
   turning in its beam, each mote flashing as it catches the light. */

/**
 * The rays the sun fans out about itself: uneven in width and strength, with
 * uneven gaps between, so it reads as light and not as a sunburst drawn with a
 * ruler. Deterministic.
 */
function rays(seed: number, at = "50% var(--day-sun-y)", from = "0deg", ink = "255, 252, 240"): string {
  let n = seed;
  const rand = () => {
    n = (n * 1664525 + 1013904223) % 4294967296;
    return n / 4294967296;
  };
  const stops = [`rgba(${ink}, 0) 0deg`, `rgba(${ink}, 0) 104deg`];
  for (let a = 104 + rand() * 3; ; ) {
    const w = 2 + rand() * 6;
    if (a + w > 256) break;
    const alpha = (0.26 + rand() * 0.5).toFixed(2);
    stops.push(
      `rgba(${ink}, 0) ${a.toFixed(1)}deg`,
      `rgba(${ink}, ${alpha}) ${(a + w / 2).toFixed(1)}deg`,
      `rgba(${ink}, 0) ${(a + w).toFixed(1)}deg`,
    );
    a += w + 2 + rand() * 7;
  }
  stops.push(`rgba(${ink}, 0) 360deg`);
  return `conic-gradient(from ${from} at ${at}, ${stops.join(", ")})`;
}

const DAY_RAYS_A = rays(24350);
const DAY_RAYS_B = rays(1435);
/** `[left%, size px, path, seconds, delay]` — the embers' own paths, a little larger. */
const DAY_LAMPS = motes(24, 17, 30, 970411).map(
  ([left, size, , , path, seconds, delay]) => [left, round(size * 2.3), path, seconds, delay] as const,
);

interface Glint {
  /** Where it hangs, in per cent of the sky. */
  left: number;
  top: number;
  size: number;
  alpha: number;
  /** Its slow wander in the air: period, phase and how far it goes. */
  drift: number;
  driftFrom: number;
  dx: number;
  dy: number;
  /** Its flashing as it turns: which shape, period, phase, how dark between. */
  pattern: 1 | 2 | 3;
  fast: number;
  fastFrom: number;
  floor: number;
}

/**
 * The dust in the sunbeam. Only what is in the beam is lit, so the motes are
 * placed inside it: a column under the sun that widens as it falls, thickest
 * down its middle. Each wanders a little in the air and flashes as it turns —
 * the stars' scintillation, but deeper, because a mote of dust is only bright
 * for the moment its face is to the sun. Deterministic.
 */
function glints(count: number, seed: number): Glint[] {
  let n = seed;
  const rand = () => {
    n = (n * 1664525 + 1013904223) % 4294967296;
    return n / 4294967296;
  };
  return Array.from({ length: count }, () => {
    const top = round(9 + Math.pow(rand(), 0.85) * 80);
    const half = 7 + top * 0.17;
    const drift = round(16 + rand() * 22);
    const fast = round(1.6 + rand() * 2.8);
    const big = Math.pow(rand(), 2.2);
    return {
      left: round(50 + (rand() + rand() - 1) * half),
      top,
      size: round(2 + big * 3.6),
      alpha: round(0.62 + rand() * 0.38),
      drift,
      driftFrom: round(-rand() * drift),
      dx: Math.round((rand() * 2 - 1) * 22),
      dy: Math.round(-8 - rand() * 26),
      pattern: (1 + Math.floor(rand() * 3)) as 1 | 2 | 3,
      fast,
      fastFrom: round(-rand() * fast),
      floor: round(0.12 + rand() * 0.3),
    };
  });
}

const DAY_GLINTS = glints(64, 3141529);

/* ── dawn: the hour before the sun ───────────────────────────────────────────
   Built as day is built, layer for layer, with the sun under the horizon
   instead of over the niche: its wash rising up the sky, the cool light the
   walls catch first, the white thread of the dawn laid along the horizon with
   a brighter heart, the rays it fans up from below, the mist it lifts, the
   arch of colour over the place it will rise, and the glow of it under the
   edge. Where day has its disc, dawn has the morning star; where night has its
   field, the last few stars, the faintest already gone; and the same small
   lights rising. */

/** The rays, fanned upward from under the horizon: the same fans, turned over. */
const DAWN_RAYS_A = rays(80713, "50% calc(100% + 16vh)", "180deg", "255, 246, 230");
const DAWN_RAYS_B = rays(5521, "50% calc(100% + 16vh)", "180deg", "255, 240, 222");
/**
 * The last stars: only the upper sky still holds any, and the lower a star
 * stands the more of the dawn it is lost in.
 */
const DAWN_STARS = stars(40, 77017)
  .filter((s) => s.top < 30)
  .map((s) => ({ ...s, alpha: round(s.alpha * (1 - s.top / 34)) }))
  .filter((s) => s.alpha >= 0.12);
const DAWN_LAMPS = motes(20, 22, 36, 431007).map(
  ([left, size, , , path, seconds, delay]) => [left, round(size * 1.9), path, seconds, delay] as const,
);

const EVENING_EMBERS = motes(28, 24, 43, 20250814);
const NIGHT_EMBERS = motes(26, 16, 27, 616131);
const NIGHT_STARS = stars(62, 114255);

/**
 * A mote's colour and the glow about it, as custom properties the stylesheet
 * paints with (`.ember`), so a colour family can turn them with the rest of
 * the sky. The glow is proportional to how bright the mote is, and there is
 * none on a mote drawn without one.
 */
function emberColours(rgb: string, glowRgb: string, alpha: number, blur: number) {
  return {
    "--ember": `rgba(${rgb},${alpha})`,
    "--ember-glow": blur ? `rgba(${glowRgb},${(alpha * 0.41).toFixed(2)})` : "transparent",
    "--ember-blur": `${blur}px`,
  } as React.CSSProperties;
}

function MoteField({ field, rgb, glowRgb }: { field: Mote[]; rgb: string; glowRgb: string }) {
  return (
    <div className={styles.motes}>
      {field.map(([left, size, alpha, blur, path, seconds, delay], i) => (
        <span
          key={i}
          className={`${styles.mote} ${styles.ember} ${styles[`mote${path}`]}`}
          style={{
            left: `${left}%`,
            width: size,
            height: size,
            ...emberColours(rgb, glowRgb, alpha, blur),
            animationDuration: `${seconds}s`,
            animationDelay: `${delay}s`,
          }}
        />
      ))}
    </div>
  );
}

export function LampSky() {
  // Read from the page, so the lit sky's motes and stars arrive inside the
  // dissolve between lights, not after it (chooseLight in lib/store/settings).
  const light = useLight();

  return (
    <div aria-hidden="true" className={styles.sky}>
      {/* — dawn: the sun still under the horizon — */}
      <div className={`${styles.scene} ${styles.sceneDawn}`}>
        <div className={styles.dawnWash} />
        <div className={styles.dawnWallA} />
        <div className={styles.dawnWallB} />
        <div className={styles.dawnBand} />
        <div className={styles.dawnBandCore} />
        <div className={`${styles.dawnRays} ${styles.dawnRaysA}`} style={{ backgroundImage: DAWN_RAYS_A }} />
        <div className={`${styles.dawnRays} ${styles.dawnRaysB}`} style={{ backgroundImage: DAWN_RAYS_B }} />
        <div className={styles.dawnMistA} />
        <div className={styles.dawnMistB} />
        <div className={styles.dawnArch} />
        <div className={styles.dawnGlow} />
        <div className={styles.dawnHalo} />
        <div className={styles.morningStar} />
        {light === "dawn" && (
          <>
            <div className={styles.motes}>
              {DAWN_STARS.map((s, i) => (
                <span
                  key={i}
                  className={styles.star}
                  style={
                    {
                      left: `${s.left}%`,
                      top: `${s.top}%`,
                      width: s.size,
                      height: s.size,
                      animationDuration: `${s.slow}s`,
                      animationDelay: `${s.slowFrom}s`,
                      "--mk-star-swell": s.swell,
                    } as React.CSSProperties
                  }
                >
                  <span
                    className={`${styles.starCore} ${styles[`scint${s.pattern}`]}`}
                    style={
                      {
                        background: `rgba(${TINTS[1]},${s.alpha})`,
                        boxShadow: starGlow(s),
                        animationDuration: `${s.fast}s`,
                        animationDelay: `${s.fastFrom}s`,
                        "--mk-star-floor": s.floor,
                      } as React.CSSProperties
                    }
                  />
                </span>
              ))}
            </div>
            {/* What the lamp sends up as embers, the dawn sends up off the
                horizon: small lights rising, pale at the heart. */}
            <div className={styles.motes}>
              {DAWN_LAMPS.map(([left, size, path, seconds, delay], i) => (
                <span
                  key={i}
                  className={`${styles.mote} ${styles[`mote${path}`]} ${styles.dawnLamp}`}
                  style={{
                    left: `${left}%`,
                    width: size,
                    height: size,
                    animationDuration: `${seconds}s`,
                    animationDelay: `${delay}s`,
                  }}
                />
              ))}
            </div>
          </>
        )}
        <div className={styles.vignette} />
      </div>

      {/* — evening: the lamp in its niche — */}
      <div className={`${styles.scene} ${styles.sceneEve}`}>
        <div className={`${styles.layer} ${styles.wash}`} />
        <div className={`${styles.layer} ${styles.halo}`} />
        <div className={`${styles.layer} ${styles.core}`} />
        <div className={`${styles.layer} ${styles.flame}`} />
        <div className={`${styles.layer} ${styles.wick}`} />
        <div className={`${styles.layer} ${styles.shaft}`} />
        <div className={`${styles.layer} ${styles.smokeA}`} />
        <div className={`${styles.layer} ${styles.smokeB}`} />
        <div className={`${styles.layer} ${styles.wallA}`} />
        <div className={`${styles.layer} ${styles.wallB}`} />
        {light === "evening" && (
          <MoteField field={EVENING_EMBERS} rgb="255,224,164" glowRgb="226,190,124" />
        )}
        <div className={styles.vignette} />
      </div>

      {/* — day: the sun where the lamp hangs — */}
      <div className={`${styles.scene} ${styles.sceneDay}`}>
        <div className={styles.dayWash} />
        <div className={styles.dayWallA} />
        <div className={styles.dayWallB} />
        <div className={styles.dayShaft} />
        <div className={styles.dayShaftCore} />
        <div className={`${styles.dayRays} ${styles.dayRaysA}`} style={{ backgroundImage: DAY_RAYS_A }} />
        <div className={`${styles.dayRays} ${styles.dayRaysB}`} style={{ backgroundImage: DAY_RAYS_B }} />
        <div className={styles.dayHazeA} />
        <div className={styles.dayHazeB} />
        <div className={styles.sunRing} />
        <div className={styles.sunCorona} />
        <div className={styles.sunGlare} />
        <div className={styles.sunHalo} />
        <div className={styles.sunDisc} />
        {light === "day" && (
          <>
            {/* The dust in the beam, catching the light as it turns. */}
            <div className={styles.motes}>
              {DAY_GLINTS.map((g, i) => (
                <span
                  key={i}
                  className={styles.glint}
                  style={
                    {
                      left: `${g.left}%`,
                      top: `${g.top}%`,
                      width: g.size,
                      height: g.size,
                      opacity: g.alpha,
                      animationDuration: `${g.drift}s`,
                      animationDelay: `${g.driftFrom}s`,
                      "--glint-x": `${g.dx}px`,
                      "--glint-y": `${g.dy}px`,
                    } as React.CSSProperties
                  }
                >
                  <span
                    className={`${styles.glintCore} ${styles[`scint${g.pattern}`]}`}
                    style={
                      {
                        boxShadow: `0 0 ${(g.size * 3.4).toFixed(1)}px ${(g.size * 1.1).toFixed(1)}px rgba(255, 226, 160, ${(g.alpha * 0.8).toFixed(2)})`,
                        animationDuration: `${g.fast}s`,
                        animationDelay: `${g.fastFrom}s`,
                        "--mk-star-floor": g.floor,
                      } as React.CSSProperties
                    }
                  />
                </span>
              ))}
            </div>
            {/* What the lamp sends up as embers, the sun sends up as lamps of
                its own: small lights rising, warm at the heart. */}
            <div className={styles.motes}>
              {DAY_LAMPS.map(([left, size, path, seconds, delay], i) => (
                <span
                  key={i}
                  className={`${styles.mote} ${styles[`mote${path}`]} ${styles.lamp}`}
                  style={{
                    left: `${left}%`,
                    width: size,
                    height: size,
                    animationDuration: `${seconds}s`,
                    animationDelay: `${delay}s`,
                  }}
                />
              ))}
            </div>
          </>
        )}
        <div className={styles.vignette} />
      </div>

      {/* — night: the same niche, gone cold, under stars — */}
      <div className={`${styles.scene} ${styles.sceneNight}`}>
        <div className={`${styles.layer} ${styles.nightWash}`} />
        <div className={`${styles.layer} ${styles.nightHalo}`} />
        <div className={`${styles.layer} ${styles.nightCore}`} />
        <div className={`${styles.layer} ${styles.nightFlame}`} />
        <div className={`${styles.layer} ${styles.nightWick}`} />
        <div className={`${styles.layer} ${styles.nightShaft}`} />
        <div className={`${styles.layer} ${styles.nightSmokeA}`} />
        <div className={`${styles.layer} ${styles.nightSmokeB}`} />
        {light === "night" && (
          <>
            <div className={styles.motes}>
              {NIGHT_STARS.map((s, i) => (
                <span
                  key={i}
                  className={styles.star}
                  style={
                    {
                      left: `${s.left}%`,
                      top: `${s.top}%`,
                      width: s.size,
                      height: s.size,
                      animationDuration: `${s.slow}s`,
                      animationDelay: `${s.slowFrom}s`,
                      "--mk-star-swell": s.swell,
                    } as React.CSSProperties
                  }
                >
                  <span
                    className={`${styles.starCore} ${styles[`scint${s.pattern}`]}`}
                    style={
                      {
                        background: `rgba(${TINTS[s.tint]},${s.alpha})`,
                        boxShadow: starGlow(s),
                        animationDuration: `${s.fast}s`,
                        animationDelay: `${s.fastFrom}s`,
                        "--mk-star-floor": s.floor,
                      } as React.CSSProperties
                    }
                  />
                  {s.chroma > 0 && (
                    <span
                      className={styles.starChroma}
                      style={{
                        boxShadow: chromaGlow(s),
                        animationDuration: `${s.chroma}s`,
                        animationDelay: `${s.chromaFrom}s`,
                      }}
                    />
                  )}
                </span>
              ))}
            </div>
            <MoteField field={NIGHT_EMBERS} rgb="236,246,255" glowRgb="184,212,252" />
          </>
        )}
        <div className={styles.vignette} />
      </div>
    </div>
  );
}
