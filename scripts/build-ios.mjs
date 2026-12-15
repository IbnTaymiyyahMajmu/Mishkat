// npm run ios               build the site for the iPhone app and copy it in
// npm run ios -- --ipa      …then, on a Mac with Xcode, build ios/build/Mishkat.ipa
//
// The iPhone app is this site, carried inside it, exactly as the Android app
// is (scripts/build-android.mjs, capacitor.config.ts): the same export, served
// from the phone itself, with no base path, links copied to send named on the
// web, the page running under the status bar and the home indicator, and the
// welcome on first launch.
//
// Copying the export in (`cap sync ios`) works on any machine. Building the
// app does not: Apple's compiler runs only on macOS. So `--ipa` is for a Mac,
// or for GitHub's macOS machines, which .github/workflows/ios.yml uses.
//
// What --ipa makes is unsigned. An iPhone runs only apps signed for it, so to
// put it on a phone it has to be signed: by Xcode with an Apple developer
// account (to TestFlight or the App Store), or by a sideloading tool with the
// reader's own Apple ID. ios/README.md says how.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const IOS = join(ROOT, "ios", "App");
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ibntaymiyyahmajmu.github.io/Mishkat";
const ipa = process.argv.includes("--ipa");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: "inherit", ...options });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "build"], {
  env: {
    ...process.env,
    NEXT_PUBLIC_BASE_PATH: "",
    NEXT_PUBLIC_SITE_URL: SITE,
    NEXT_PUBLIC_EDGE_TO_EDGE: "1",
    NEXT_PUBLIC_ULUM_ORIGIN: SITE,
    NEXT_PUBLIC_APP: "ios",
  },
});
// As in the Android app, the books the ayah study reads are read from the site.
rmSync(join(ROOT, "out", "ulum"), { recursive: true, force: true });
rmSync(join(ROOT, "out", "fiqh"), { recursive: true, force: true });
rmSync(join(ROOT, "out", "sunnah"), { recursive: true, force: true });
run(process.execPath, [join(ROOT, "node_modules/@capacitor/cli/bin/capacitor"), "sync", "ios"]);

if (!ipa) process.exit(0);

if (process.platform !== "darwin") {
  console.error("An iPhone app can only be built on a Mac (or by .github/workflows/ios.yml). The export has been copied into ios/.");
  process.exit(1);
}

const build = join(ROOT, "ios", "build");
rmSync(build, { recursive: true, force: true });
mkdirSync(build, { recursive: true });
const archive = join(build, "Mishkat.xcarchive");
// The version is package.json's, as the Android app's is: 1.2.3 is build 10203.
const version = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
const [major, minor, patch] = version.split(/[.-]/).map(Number);
run("xcodebuild", [
  "-project", join(IOS, "App.xcodeproj"),
  "-scheme", "App",
  "-configuration", "Release",
  "-sdk", "iphoneos",
  "-destination", "generic/platform=iOS",
  "-archivePath", archive,
  `MARKETING_VERSION=${version}`,
  `CURRENT_PROJECT_VERSION=${major * 10000 + minor * 100 + patch}`,
  "CODE_SIGNING_ALLOWED=NO",
  "CODE_SIGNING_REQUIRED=NO",
  "CODE_SIGN_IDENTITY=",
  "archive",
]);

// An .ipa is the app in a folder called Payload, zipped.
const payload = join(build, "Payload");
mkdirSync(payload);
run("cp", ["-R", join(archive, "Products/Applications/App.app"), join(payload, "Mishkat.app")]);
run("zip", ["-qry", "Mishkat.ipa", "Payload"], { cwd: build });
if (!existsSync(join(build, "Mishkat.ipa"))) process.exit(1);
console.log(`\n  ${join(build, "Mishkat.ipa")}  (unsigned)`);
