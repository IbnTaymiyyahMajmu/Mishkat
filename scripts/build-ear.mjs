// The ear's worker, built on its own: src/lib/recite/hear.worker.ts with ONNX
// Runtime's WebAssembly build, bundled into public/recite/hear.worker.js. The
// page loads it by its address, so it is the same file on the site, in the
// Android and iOS apps, and in development. Run again after changing the
// worker, mel.ts or phonemes.ts:  npm run build:ear
import { build } from "esbuild";
import { copyFileSync } from "node:fs";

await build({
  entryPoints: ["src/lib/recite/hear.worker.ts"],
  outfile: "public/recite/hear.worker.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["es2020", "safari15"],
  minify: true,
  legalComments: "eof",
  logLevel: "info",
});
// the runtime's WebAssembly, beside it, at the version the worker was built with
copyFileSync("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "public/recite/ort-wasm-simd-threaded.wasm");
