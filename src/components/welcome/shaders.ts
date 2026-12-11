/**
 * The welcome's scene: a niche cut into stone, and a glass lamp hung in it.
 *
 * "The example of His light is a niche in which is a lamp; the lamp is in
 * glass" — the picture the site is named from, drawn in light rather than in
 * outline. It is ray-marched: every pixel follows its ray from the eye into a
 * scene described as distances (the wall, the niche carved out of it, the lamp
 * turned on a lathe, its three chains), and is lit by the flame inside the
 * glass. The lamp's pierced, enamelled glass throws its pattern on the niche,
 * as such lamps do, and the motes in the air catch the light near it.
 *
 * Written for phones first. One fragment shader, one full-screen triangle,
 * drawn at a fraction of the screen's pixels that the scene raises and lowers
 * with the time each frame takes (WelcomeScene.tsx). The distance function is
 * called from four places only, and every loop starts from a zero the
 * compiler cannot see (ZERO), so that Direct3D's compiler under ANGLE on
 * Windows keeps them loops rather than unrolling the scene into each — see
 * the note on shader size in the Horizons film.
 *
 * No backticks anywhere in here, comments included: this is a template
 * literal.
 */

export const VERTEX = /* glsl */ `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform float uTime;
/* 0: an ember; 1: the lamp alight. */
uniform float uLit;
/* 0..1, how far the camera has come in, one step of the welcome at a time. */
uniform float uDolly;
/* The phone's tilt or the pointer, -1..1 each way. */
uniform vec2 uTilt;
/* 0..1, the light filling the screen as the reader goes in. */
uniform float uFlare;
/* How much of each light: dawn, day, evening, night. Sums to one. */
uniform vec4 uLight;
/* Where on the screen the lamp is to be, from the top: the page has words above and below it. */
uniform float uFocus;
/* How much of the screen's height the lamp is to take: the clear space between the words. */
uniform float uSpan;

out vec4 outColor;

#define ZERO min(int(uTime), 0)
#define PI 3.14159265

const vec3 LAMP = vec3(0.0, 0.02, -0.42);

/* ── shapes ─────────────────────────────────────────────────────────────── */

/* The opening of the niche, in the plane of the wall: straight sides and a
   pointed arch, struck from two centres each a little past the middle. */
float sdArch(vec2 p) {
  const float hw = 0.62;     /* half the width */
  const float spring = 0.42; /* where the arch springs */
  const float base = -1.45;  /* the sill */
  const float R = 0.86;      /* radius of each arc: more than the width, so it comes to a point */
  p.x = abs(p.x);
  if (p.y < spring) return max(p.x - hw, base - p.y);
  vec2 c = vec2(hw - R, spring);
  return max(length(p - c) - R, base - p.y);
}

/* The niche in plan is half an ellipse: a mihrab is round at the back. */
float sdNiche(vec3 p) {
  float arch = sdArch(p.xy);
  vec2 q = vec2(p.x / 0.62, p.z / 0.82);
  float plan = (length(q) - 1.0) * 0.6;
  return max(arch, plan);
}

/* The wall is everything behind z = 0, less the niche. */
float sdWall(vec3 p) {
  return max(p.z, -sdNiche(p));
}

/* A solid turned on a lathe, by its radius at each height. */
float lampRadius(float y) {
  /* foot, belly, shoulder, flared neck */
  float foot = mix(0.07, 0.11, smoothstep(-0.36, -0.30, y));
  float belly = 0.235 * sqrt(max(0.0, 1.0 - pow((y + 0.04) / 0.27, 2.0)));
  float neck = mix(0.11, 0.245, smoothstep(0.16, 0.46, y)) ;
  float r = y < -0.30 ? foot : max(belly, y > 0.14 ? neck : 0.0);
  return r;
}

float sdLamp(vec3 p) {
  vec3 q = p - LAMP;
  if (q.y < -0.40 || q.y > 0.48) {
    float cy = clamp(q.y, -0.40, 0.48);
    return length(vec2(length(q.xz) - lampRadius(cy) * 0.9, q.y - cy));
  }
  /* a lathe's distance is not exact; scaled so the march never steps through it */
  return (length(q.xz) - lampRadius(q.y)) * 0.7;
}

float sdSegment(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

/* Three chains from the rim of the neck to a ring under the crown of the arch. */
float sdChains(vec3 p) {
  vec3 top = LAMP + vec3(0.0, 1.02, 0.0);
  float d = 1e3;
  for (int i = ZERO; i < 3; i++) {
    float a = float(i) * 2.0944 + 0.5;
    vec3 rim = LAMP + vec3(cos(a) * 0.235, 0.47, sin(a) * 0.235);
    d = min(d, sdSegment(p, rim, top, 0.0055));
  }
  return d;
}

/* What is nearest, and what it is: 1 stone, 2 glass, 3 brass. */
vec2 map(vec3 p) {
  vec2 r = vec2(sdWall(p), 1.0);
  float lamp = sdLamp(p);
  if (lamp < r.x) r = vec2(lamp, 2.0);
  float chain = sdChains(p);
  if (chain < r.x) r = vec2(chain, 3.0);
  return r;
}

vec3 normalAt(vec3 p) {
  vec3 n = vec3(0.0);
  for (int i = ZERO; i < 4; i++) {
    vec3 e = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
    n += e * map(p + 0.0015 * e).x;
  }
  return normalize(n);
}

float occlusion(vec3 p, vec3 n) {
  float o = 0.0, w = 1.0;
  for (int i = ZERO; i < 4; i++) {
    float h = 0.03 + 0.09 * float(i);
    o += (h - map(p + n * h).x) * w;
    w *= 0.7;
  }
  return clamp(1.0 - 2.2 * o, 0.0, 1.0);
}

/* The sun's shadow, for dawn and day only: the arch shades the top of the niche. */
float shadow(vec3 p, vec3 l) {
  float s = 1.0, t = 0.02;
  for (int i = ZERO; i < 22; i++) {
    float h = sdWall(p + l * t);
    s = min(s, 10.0 * h / t);
    t += clamp(h, 0.02, 0.3);
    if (s < 0.01 || t > 4.0) break;
  }
  return clamp(s, 0.0, 1.0);
}

/* ── pattern ────────────────────────────────────────────────────────────── */

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

/* An eight-pointed star on a square lattice, the commonest of the pierced
   patterns: 1 in the openings, 0 in the metal. */
float star8(vec2 uv) {
  vec2 g = fract(uv) - 0.5;
  vec2 a = abs(g);
  float square = max(a.x, a.y);
  float diamond = (a.x + a.y) * 0.7071;
  float s = min(square, diamond);
  return smoothstep(0.30, 0.26, s) * (1.0 - smoothstep(0.10, 0.06, s) * 0.6);
}

/* What the glass lets through, by direction from the flame. */
float pierced(vec3 dir) {
  float lon = atan(dir.z, dir.x);
  float lat = asin(clamp(dir.y, -1.0, 1.0));
  vec2 uv = vec2(lon * 6.0 / PI, lat * 4.5 / PI);
  float band = smoothstep(0.9, 0.55, abs(dir.y));
  return mix(0.62, 1.0, star8(uv)) * mix(0.8, 1.0, band);
}

/* ── light ──────────────────────────────────────────────────────────────── */

struct Palette { vec3 stone; vec3 ambient; vec3 flame; vec3 sun; vec3 air; float exposure; };

Palette palette() {
  /* dawn, day, evening, night */
  vec3 stone = uLight.x * vec3(0.62, 0.60, 0.60) + uLight.y * vec3(0.86, 0.79, 0.66)
             + uLight.z * vec3(0.34, 0.22, 0.12) + uLight.w * vec3(0.16, 0.18, 0.23);
  vec3 ambient = uLight.x * vec3(0.20, 0.205, 0.24) + uLight.y * vec3(0.33, 0.30, 0.26)
               + uLight.z * vec3(0.022, 0.014, 0.008) + uLight.w * vec3(0.012, 0.018, 0.035);
  vec3 flame = uLight.x * vec3(1.0, 0.80, 0.58) + uLight.y * vec3(1.0, 0.78, 0.50)
             + uLight.z * vec3(1.0, 0.60, 0.26) + uLight.w * vec3(1.0, 0.68, 0.36);
  vec3 sun = uLight.x * vec3(1.05, 1.0, 1.08) + uLight.y * vec3(1.75, 1.5, 1.15);
  vec3 air = uLight.x * vec3(0.70, 0.70, 0.74) + uLight.y * vec3(0.98, 0.92, 0.80)
           + uLight.z * vec3(0.05, 0.03, 0.015) + uLight.w * vec3(0.02, 0.03, 0.05);
  float exposure = uLight.x * 1.0 + uLight.y * 1.0 + uLight.z * 1.35 + uLight.w * 1.3;
  return Palette(stone, ambient, flame, sun, air, exposure);
}

float flicker() {
  return 0.92 + 0.05 * sin(uTime * 7.3) + 0.03 * sin(uTime * 13.1 + 1.7);
}

vec3 flamePos() {
  return LAMP + vec3(0.006 * sin(uTime * 3.1), 0.01 * sin(uTime * 2.3), 0.0);
}

vec3 shadeStone(vec3 p, vec3 n, vec3 rd, Palette pal, float strength) {
  vec3 f = flamePos();
  vec3 toL = f - p;
  float d = length(toL);
  vec3 l = toL / d;
  float diff = max(dot(n, l), 0.0);
  float fall = strength / (1.0 + 3.2 * d * d);
  float pat = pierced(-l);

  /* the stone itself: a little variation, a carved band round the arch, and
     faint stars cut in the back of the niche */
  float grain = 0.85 + 0.15 * hash12(floor(p.xy * 90.0) + floor(p.z * 90.0));
  float course = smoothstep(0.0, 0.015, abs(fract(p.y * 3.2) - 0.5) - 0.475);
  vec3 albedo = pal.stone * grain * (1.0 - 0.18 * course);
  float rim = sdArch(p.xy);
  if (p.z > -0.001) {
    float frame = smoothstep(0.012, 0.0, abs(rim - 0.07)) + smoothstep(0.012, 0.0, abs(rim - 0.16));
    albedo *= 1.0 - 0.25 * frame;
    float inner = step(0.07, rim) * step(rim, 0.16);
    albedo *= 1.0 - 0.15 * inner * star8(p.xy * 14.0);
  } else {
    albedo *= 1.0 - 0.06 * star8(vec2(atan(p.x, -p.z) * 3.0, p.y * 4.0));
  }

  float ao = occlusion(p, n);
  vec3 col = albedo * pal.ambient * ao;
  col += albedo * pal.flame * diff * fall * pat * 2.4;

  /* the sun, for the paper lights: from above and in front */
  float sunAmt = uLight.x + uLight.y;
  if (sunAmt > 0.01) {
    vec3 sl = normalize(vec3(0.35, 0.9, 0.55));
    float sd = max(dot(n, sl), 0.0);
    if (sd > 0.0) sd *= shadow(p + n * 0.01, sl);
    col += albedo * pal.sun * sd * 0.55 * sunAmt;
  }
  return col;
}

/* how much of the last glass struck was enamel, for the glow drawn after */
float gBand = 0.0;

vec3 shadeGlass(vec3 p, vec3 n, vec3 rd, Palette pal, float strength) {
  vec3 q = p - LAMP;
  float facing = max(dot(n, -rd), 0.0);
  float fres = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
  float a = atan(q.z, q.x);

  /* the glass, lit from within: brightest where the eye looks through it at
     the flame, darker toward its edges, where the light crosses more glass */
  vec3 f = flamePos();
  vec3 toF = f - p;
  float along = max(dot(toF, rd), 0.0);
  float miss = length(toF - rd * along);
  float through = exp(-miss * 7.0);
  vec3 amber = vec3(1.0, 0.70, 0.36);
  vec3 col = amber * pal.flame * strength * (0.05 + 0.22 * pow(facing, 1.6) + 1.15 * through);
  /* what is behind the glass, seen through it, faintly */
  col += pal.stone * pal.ambient * 0.6;

  /* the enamel, opaque, so it stands dark against the lit glass: a band on
     the neck and one on the belly, each with gold roundels and a gold line at
     either edge, as the painted lamps of Cairo were done */
  float neckBand = smoothstep(0.255, 0.262, q.y) * smoothstep(0.372, 0.365, q.y);
  float bellyBand = smoothstep(-0.072, -0.065, q.y) * smoothstep(0.022, 0.015, q.y);
  float band = max(neckBand, bellyBand);
  gBand = band;
  float edge = smoothstep(0.006, 0.0, abs(q.y - 0.258)) + smoothstep(0.006, 0.0, abs(q.y - 0.369))
             + smoothstep(0.006, 0.0, abs(q.y + 0.068)) + smoothstep(0.006, 0.0, abs(q.y - 0.018));
  vec2 rn = vec2(fract(a * 6.0 / PI) - 0.5, (q.y - 0.313) * 7.5);
  vec2 rb = vec2(fract(a * 4.0 / PI + 0.5) - 0.5, (q.y + 0.025) * 8.0);
  float ringN = smoothstep(0.05, 0.0, abs(length(rn) - 0.34)) * neckBand;
  float ringB = smoothstep(0.05, 0.0, abs(length(rb) - 0.34)) * bellyBand;
  float script = step(0.55, sin(a * 46.0 + sin(q.y * 90.0 + a * 3.0) * 2.5)) * band * (1.0 - step(length(rn), 0.38) * neckBand) * (1.0 - step(length(rb), 0.38) * bellyBand);
  vec3 enamel = vec3(0.006, 0.035, 0.17) * (0.4 + 0.35 * strength) + vec3(0.01, 0.05, 0.22) * through * strength * 0.15;
  vec3 gold = vec3(1.0, 0.74, 0.34) * (0.18 + 0.9 * strength * (0.4 + facing));
  col = mix(col, enamel, band);
  col = mix(col, gold, clamp(ringN + ringB + edge * 0.8 + script * 0.55, 0.0, 1.0));

  /* what the glass reflects: the niche round it, and one soft window of light */
  vec3 env = pal.ambient * 1.2 + pal.air * 0.25 + pal.flame * strength * 0.06;
  col += env * fres * (1.0 - 0.8 * band);
  float spec = pow(max(0.0, dot(reflect(rd, n), normalize(vec3(-0.5, 0.7, 0.6)))), 60.0);
  col += vec3(1.0, 0.96, 0.9) * spec * 0.35;
  return col;
}

vec3 shadeBrass(vec3 p, vec3 n, vec3 rd, Palette pal, float strength) {
  vec3 l = normalize(flamePos() - p);
  float diff = max(dot(n, l), 0.0) * 0.6 + 0.4;
  vec3 brass = vec3(0.62, 0.44, 0.18);
  float spec = pow(max(0.0, dot(reflect(rd, n), l)), 16.0);
  return brass * (pal.ambient * 1.5 + pal.flame * strength * 0.5 * diff) + pal.flame * spec * strength;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

/* Motes in the air, three layers drifting up, each a soft point. */
float motes(vec2 uv, float t) {
  float m = 0.0;
  for (int i = ZERO; i < 3; i++) {
    float fi = float(i);
    float scale = 7.0 + fi * 5.0;
    vec2 g = uv * scale + vec2(fi * 7.1, t * (0.08 + fi * 0.03));
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash12(cell + fi * 13.0);
    vec2 o = vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5;
    o += 0.18 * vec2(sin(t * 0.7 + h * 6.28), cos(t * 0.5 + h * 6.28));
    float d = length(f - o * 0.7);
    float tw = 0.5 + 0.5 * sin(t * (1.0 + h * 2.0) + h * 30.0);
    m += smoothstep(0.06, 0.0, d) * step(0.62, h) * tw * (1.0 - fi * 0.25);
  }
  return m;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  /* the lamp is put at uFocus of the way down, whatever the screen's shape */
  vec2 uv = (frag - vec2(0.5 * uRes.x, (1.0 - uFocus) * uRes.y)) / uRes.y;
  float aspect = uRes.x / uRes.y;

  Palette pal = palette();
  float strength = mix(0.07, 1.0, uLit) * flicker() * (1.0 + uFlare * 3.0);

  /* the camera: drawn in by the steps, swayed by the tilt, breathing a little.
     On a narrow screen it stands further off so the niche still fits across. */
  /* far enough off that the lamp, chains and all, fills the clear space */
  float back = clamp(1.75 / max(uSpan, 0.05), 2.4, 11.0) * mix(1.0, 0.9, uDolly);
  vec3 target = LAMP + vec3(0.0, 0.08, 0.0);
  vec3 ro = vec3(uTilt.x * 0.35 + 0.05 * sin(uTime * 0.21), 0.10 + uTilt.y * 0.22 + 0.03 * sin(uTime * 0.17), back);
  vec3 fw = normalize(target - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(uv.x * rt + uv.y * up + 1.55 * fw);

  float t = 0.0;
  vec2 hit = vec2(-1.0);
  for (int i = ZERO; i < 90; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map(p);
    if (h.x < 0.0008 * t) { hit = vec2(t, h.y); break; }
    t += h.x * 0.85;
    if (t > 12.0) break;
  }

  vec3 col = pal.air;
  float tEnd = hit.x > 0.0 ? hit.x : 12.0;
  if (hit.x > 0.0) {
    vec3 p = ro + rd * hit.x;
    vec3 n = normalAt(p);
    if (hit.y < 1.5) col = shadeStone(p, n, rd, pal, strength);
    else if (hit.y < 2.5) col = shadeGlass(p, n, rd, pal, strength);
    else col = shadeBrass(p, n, rd, pal, strength);
  }

  /* the flame's glow in the air, along the eye's line up to what it struck */
  vec3 f = flamePos();
  float along = clamp(dot(f - ro, rd), 0.0, tEnd);
  float miss = length(ro + rd * along - f);
  float halo = strength * (0.010 / (miss * miss + 0.004) + 0.10 * exp(-miss * 3.0));
  /* the flame is behind the glass: what glows on the glass is its own light,
     and the enamel, being opaque, lets almost none of the glow through */
  if (hit.y > 1.5 && hit.y < 2.5) halo *= mix(0.5, 0.08, gBand);
  col += pal.flame * halo * (0.6 + 0.4 * (uLight.z + uLight.w));
  /* the flame itself, white at its heart */
  float core = exp(-miss * 55.0) * strength;
  col += vec3(1.0, 0.9, 0.7) * core * 3.0;

  /* motes, lit only near the lamp */
  vec2 suv = frag / uRes.y;
  float near = exp(-miss * 2.6);
  col += pal.flame * motes(suv, uTime) * near * strength * 0.9;

  col *= pal.exposure * (1.0 + uFlare * 1.5);
  col = aces(col);
  col = pow(col, vec3(1.0 / 2.2));

  /* the edges fall away into the page */
  vec2 vq = frag / uRes - 0.5;
  col *= mix(1.0, 1.0 - dot(vq, vq) * 1.1, uLight.z + uLight.w);

  /* the light filling the screen as the reader goes in */
  vec3 flood = mix(vec3(1.0, 0.93, 0.80), vec3(1.0), uLight.x + uLight.y);
  col = mix(col, flood, smoothstep(0.55, 1.0, uFlare));

  /* a grain finer than a pixel of the page, so the dark has no bands */
  col += (hash12(frag + fract(uTime) * 61.0) - 0.5) / 255.0 * 2.0;
  outColor = vec4(col, 1.0);
}
`;
