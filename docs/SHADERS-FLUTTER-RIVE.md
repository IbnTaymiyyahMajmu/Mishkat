# Shaders, Flutter and Rive — what they would give Mishkāt

Written 2026-12-13, for the request to "look into shaders so Flutter for both iOS and Android APK and
also look into Rive" (docs/THEMES-SCRIPTS-BRIEF.md §6). Nothing here has been built.

## Where Mishkāt stands

- One codebase: the Next.js site is the website, and the same pages are the Android and iOS apps
  through Capacitor (`android/`, `ios/`). A change ships to all three at once.
- Shaders are already used where they earn their place, in WebGL inside the page: the first-launch
  welcome (`components/welcome/WelcomeScene.tsx`, `shaders.ts`) and the Horizons film
  (`components/horizons/renderer.ts`). They run the same in the phone's WebView as in a browser.
- Everything that moves without end is compositor-only (opacity and transform on HTML boxes), measured
  for the phone (memory: animation performance). A shader that runs every frame is a battery cost the
  site has so far allowed only where the reader asked for a scene.

## Flutter's fragment shaders

What they are: GLSL fragment shaders compiled at build time and loaded with
`FragmentProgram.fromAsset`, drawn through `FragmentShader` as a paint's shader or (on Impeller only)
as an `ImageFilter`.

Limits worth knowing (Flutter docs):

- GLSL 460 down to 100 is accepted, with features restricted: `sampler2D` is the only sampler, and
  uniform buffer objects are not supported.
- Custom shaders as an `ImageFilter` work only on the Impeller backend.
- On GLES a custom shader in an `ImageFilter` has to flip the y-axis itself, or it draws upside down.

What they would give Mishkāt: the same kind of effect WebGL already gives it — a lit sky, a glow, a
dissolve — drawn natively rather than in a WebView. They give nothing the reader would notice that the
page cannot already do, and the site's lamp light is deliberately drawn without per-frame shaders.

## Flutter itself

Adopting Flutter for the apps would mean writing the reader again in Dart, apart from the website:

- The reader, the muṣḥaf view and the page view (the Complex's per-page fonts with their colour
  palettes, which the site drives through `@font-palette-values`), tajweed, word timing, the tafsir
  library, By heart and its on-device ear, six interface languages with right-to-left layout, and
  everything this feature added (colour families, colour vision, the hands).
- Two codebases from then on: every change made twice, or the apps falling behind the site.
- The Capacitor app already has its native pieces (the home-screen lamp, the status-bar insets,
  Back closing sheets), so Flutter would not unlock anything the reader is missing.

## Rive

What it is: animations and interactive state machines made in the Rive editor and saved as `.riv`
files, played by a runtime. There are runtimes for the web, Flutter, Android and iOS.

- **Licence:** the web runtime (`rive-wasm`, published as `@rive-app/*`) is listed as MIT by package
  indexes. Check the LICENSE file in the repository itself before depending on it.
- **Size (web, brotli):** `@rive-app/canvas-lite` about 222 KB, `@rive-app/canvas` about 567 KB,
  `@rive-app/webgl2` about 648 KB; most of it is the WASM library. Canvas-lite has the same API but
  no text, layout, audio or scripting engines. Rive recommends `webgl2` for most uses.
- **State machines:** the same API in every web package; the state machine is named when the file is
  loaded (`stateMachines`), or only the first animation plays.
- **Authoring:** the `.riv` files are made in the Rive editor. The site's drawings would have to be
  redrawn there, and kept there.

What it would give Mishkāt: small, designed, interactive animations — a lamp that lights when an ayah
is kept, the niche's tiles filling — that are hard to hand-write. It runs inside the existing page, so
it does not need Flutter.

## Recommendation

1. **Do not move the apps to Flutter.** It would split one codebase into two for no gain the reader
   would see. Keep Next.js + Capacitor.
2. **Keep shaders in WebGL, inside the page, where a scene calls for one** (the welcome, Horizons),
   and keep the lamp light, the light changes and the colour families on CSS as they are now. The
   colour families change by a view-transition dissolve and need no shader.
3. **Rive is optional.** If a moment is wanted that CSS cannot draw well — a lamp lighting, a flame
   — try one `.riv` in `@rive-app/canvas-lite`, loaded only on the page that uses it, paused when
   off screen, and measured on the phone as the other animations were. Do not adopt it site-wide.

## Sources

- Flutter: [Writing and using fragment shaders](https://docs.flutter.dev/ui/design/graphics/fragment-shaders)
- Flutter: [`ImageFilter.shader`](https://api.flutter.dev/flutter/dart-ui/ImageFilter/ImageFilter.shader.html)
- Rive: [Runtime sizes](https://rive.app/docs/runtimes/runtime-sizes.md)
- Rive: [Canvas vs WebGL](https://rive.app/docs/runtimes/web/canvas-vs-webgl)
- Rive: [Web FAQ](https://rive.app/docs/runtimes/web/faq.md)
- Rive: [rive-wasm repository](https://github.com/rive-app/rive-wasm); licence as listed by
  [ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Frive-app%2Frive-wasm)
