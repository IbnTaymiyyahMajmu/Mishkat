"use client";

import { useEffect, useRef, useState } from "react";
import type { Theme } from "@/lib/store/settings";
import { FRAGMENT, VERTEX } from "./shaders";
import styles from "./Welcome.module.css";

/**
 * The lamp in its niche, drawn live behind the welcome (shaders.ts).
 *
 * Everything the scene is told comes in as a target, and the scene eases
 * toward it on its own clock: the lamp catching when a language is chosen,
 * the camera drawing in a step at a time, the stone turning from one light to
 * another, the light flooding the screen at the end. So a change on the page
 * is never a jump in the picture.
 *
 * It is drawn at a fraction of the screen's pixels and enlarged, which a
 * scene of soft light can afford and a phone needs: the fraction starts
 * modest, rises while frames come quickly and falls as soon as they do not.
 * It stops drawing when the app is out of sight, and draws once and holds
 * still for a reader who has asked for less motion. Where WebGL 2 cannot be
 * had, or the shader will not build, a lamp drawn in CSS stands in for it.
 */

export interface SceneProps {
  /** Whether the lamp is alight. */
  lit: boolean;
  /** Which step of the welcome, from 0. */
  step: number;
  steps: number;
  light: Theme;
  /** The reader is going in: the light fills the screen. */
  flare: boolean;
  /** Where the lamp sits, as a fraction of the way down the screen. */
  focus: number;
  /** How much of the screen's height it may take. */
  span: number;
}

const LIGHT_INDEX: Record<Theme, number> = { dawn: 0, day: 1, evening: 2, night: 3 };

function build(gl: WebGL2RenderingContext): WebGLProgram | null {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("welcome scene:", gl.getProgramInfoLog(program) || gl.getShaderInfoLog(fs));
    return null;
  }
  return program;
}

export function WelcomeScene(props: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef(props);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    wanted.current = props;
  });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const gl = el.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    if (!gl) {
      setFailed(true);
      return;
    }
    const program = build(gl);
    if (!program) {
      setFailed(true);
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program, name);
    const uRes = u("uRes");
    const uTime = u("uTime");
    const uLit = u("uLit");
    const uDolly = u("uDolly");
    const uTilt = u("uTilt");
    const uFlare = u("uFlare");
    const uLight = u("uLight");
    const uFocus = u("uFocus");
    const uSpan = u("uSpan");

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // What is shown, easing toward what is wanted.
    const now = { lit: 0, dolly: 0, flare: 0, focus: wanted.current.focus, span: wanted.current.span, light: [0, 0, 1, 0], tilt: [0, 0] };
    now.light = [0, 0, 0, 0];
    now.light[LIGHT_INDEX[wanted.current.light]] = 1;
    if (wanted.current.lit) now.lit = 1;
    const tilt = [0, 0];

    // The fraction of the screen's pixels drawn, kept between these.
    let quality = 0.62;
    const MIN_Q = 0.34;
    const MAX_Q = 1;
    let frameAvg = 16;

    let width = 0;
    let height = 0;
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const w = Math.max(1, Math.round(el.clientWidth * dpr * quality));
      const h = Math.max(1, Math.round(el.clientHeight * dpr * quality));
      if (w !== width || h !== height) {
        width = el.width = w;
        height = el.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const onPointer = (e: PointerEvent) => {
      tilt[0] = (e.clientX / window.innerWidth) * 2 - 1;
      tilt[1] = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    // A phone held up is tilted back a little; that is level here.
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      tilt[0] = Math.max(-1, Math.min(1, e.gamma / 30));
      tilt[1] = Math.max(-1, Math.min(1, -(e.beta - 55) / 30));
    };
    if (!still) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("deviceorientation", onTilt, { passive: true });
    }

    const start = performance.now();
    let last = start;
    let frame = 0;
    let slow = 0;
    // A device that cannot keep up even at the least quality draws on a slow
    // clock instead, as for less motion: the scene still answers a step or a
    // light, and the page stays free to answer a touch at once.
    let strained = false;
    let strain = 0;

    const draw = (time: number) => {
      const dt = Math.min(strained ? 0.3 : 0.1, (time - last) / 1000);
      const spent = time - last;
      last = time;
      const want = wanted.current;

      // Ease everything toward its target; a rate per second, so it reads the
      // same at 60 and 120 frames.
      const ease = (from: number, to: number, rate: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
      now.lit = ease(now.lit, want.lit ? 1 : 0, want.lit ? 1.6 : 3);
      now.dolly = ease(now.dolly, want.step / Math.max(1, want.steps - 1), 2.2);
      now.flare = ease(now.flare, want.flare ? 1 : 0, want.flare ? 2.4 : 6);
      now.focus = ease(now.focus, want.focus, 3);
      now.span = ease(now.span, want.span, 3);
      const li = LIGHT_INDEX[want.light];
      for (let i = 0; i < 4; i++) now.light[i] = ease(now.light[i], i === li ? 1 : 0, 3.2);
      const sum = now.light.reduce((a, b) => a + b, 0) || 1;
      now.tilt[0] = ease(now.tilt[0], tilt[0], 2.5);
      now.tilt[1] = ease(now.tilt[1], tilt[1], 2.5);

      // Quality follows the frame time: down at once when it is long, up
      // slowly when it has been short for a while.
      if (frame > 5 && !document.hidden && !strained) {
        frameAvg = frameAvg * 0.9 + spent * 0.1;
        if (quality <= MIN_Q && frameAvg > 60) strain++;
        else strain = 0;
        if (strain > 20) strained = true;
        if (frameAvg > 24 && quality > MIN_Q) {
          slow++;
          if (slow > 6) {
            quality = Math.max(MIN_Q, quality * 0.85);
            slow = 0;
            frameAvg = 16;
          }
        } else if (frameAvg < 13 && quality < MAX_Q && frame % 90 === 0) {
          quality = Math.min(MAX_Q, quality * 1.08);
        } else slow = 0;
      }
      size();

      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, still ? 4 : (time - start) / 1000);
      gl.uniform1f(uLit, now.lit);
      gl.uniform1f(uDolly, now.dolly);
      gl.uniform2f(uTilt, now.tilt[0], now.tilt[1]);
      gl.uniform1f(uFlare, now.flare);
      gl.uniform4f(uLight, now.light[0] / sum, now.light[1] / sum, now.light[2] / sum, now.light[3] / sum);
      gl.uniform1f(uFocus, now.focus);
      gl.uniform1f(uSpan, now.span);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frame++;
    };

    let raf = 0;
    let stillTimer = 0;
    const loop = (time: number) => {
      draw(time);
      if (strained) stillTimer = window.setTimeout(() => loop(performance.now()), 250);
      else raf = requestAnimationFrame(loop);
    };
    if (still) {
      // Drawn on a slow clock so a change of light or step still arrives, but
      // nothing moves of its own accord.
      const tick = () => {
        draw(performance.now());
        stillTimer = window.setTimeout(tick, 120);
      };
      tick();
    } else {
      raf = requestAnimationFrame(loop);
    }

    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      setFailed(true);
    };
    el.addEventListener("webglcontextlost", onLost);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(stillTimer);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("deviceorientation", onTilt);
      el.removeEventListener("webglcontextlost", onLost);
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    };
  }, []);

  if (failed) {
    return (
      <div className={styles.fallback} data-lit={props.lit ? "" : undefined} aria-hidden="true">
        <div className={styles.fallbackNiche} />
        <div className={styles.fallbackGlow} />
        <div className={styles.fallbackLamp} />
      </div>
    );
  }
  return <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />;
}
