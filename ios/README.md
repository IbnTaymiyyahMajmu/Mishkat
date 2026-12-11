# Mishkāt for iPhone

The iPhone app is the site, carried inside an app, as the Android one is (see
`android/README.md`): [Capacitor](https://capacitorjs.com) puts the static
export into it and serves it from the phone itself. The same export, built with
`NEXT_PUBLIC_APP=ios`, so it opens the first time on the welcome.

What the app adds is in `App/App/SceneDelegate.swift` and `AppDelegate.swift`:

- **`MishkatViewController`** answers each page's address with that page
  (`read/2/` → `read/2/index.html`). Capacitor, made for single-page apps,
  would answer every address without a file extension with the home page.
  `Main.storyboard` names it as the app's screen.
- **Recitation in the background.** The audio session is set to playback, and
  `Info.plist` asks for background audio, so a recitation goes on with the
  screen locked or the app out of sight. The lock screen's controls come from
  the site's own Media Session, which Safari's engine understands.
- The page runs under the status bar and the home indicator and keeps its
  words clear of them itself (`viewport-fit=cover`, `env(safe-area-inset-*)`),
  exactly as on Android. The status bar's words are light over evening and
  night and dark over dawn and day: the page says which light it is in through
  a message handler (`mishkatLight`).
- The icon and the launch screen are the lamp, as on Android
  (`Assets.xcassets`, drawn from `android/store/icon.svg`).

The lamp on the home screen is Android's alone for now: an iPhone widget is a
separate WidgetKit extension written in Swift, which has to be added and
signed in Xcode.

## Building

An iPhone app can only be compiled on a Mac. There are two ways:

**On GitHub, with no Mac.** Actions → *Build iPhone app* → *Run workflow*
(`.github/workflows/ios.yml`). It runs on one of GitHub's Macs and leaves
`Mishkat.ipa` as the run's artifact; a pushed tag `v*` also attaches it to that
release.

**On a Mac.** Node 24 and Xcode 16 or later, then:

```sh
npm ci
npm run ios            # build the site for the app and copy it into ios/
npx cap open ios       # open it in Xcode to run on a simulator or a phone
npm run ios -- --ipa   # or build ios/build/Mishkat.ipa from the command line
```

On Windows, `npm run ios` still builds the export and copies it in; only the
last step needs the Mac.

## Putting it on an iPhone

An iPhone runs only apps signed for it, and the `.ipa` these builds make is
**unsigned**. To install it:

- **For everyone, properly: the App Store or TestFlight.** This needs an
  [Apple Developer Program](https://developer.apple.com/programs/) membership
  (US$99 a year). Open the project in Xcode, choose the team under *Signing &
  Capabilities*, then *Product → Archive → Distribute App*. TestFlight lets up
  to 10,000 people install it by link before it is reviewed for the store.
- **For yourself, now: sideloading.** Tools such as AltStore or Sideloadly sign
  the `.ipa` with your own Apple ID and install it over a cable. With a free
  Apple ID the signature lasts seven days and has to be renewed.

The bundle id is `io.github.ibntaymiyyahmajmu.mishkat`, the same as the
Android app's; like it, it cannot change once the app is published.

The same open points as the Android app apply before publishing to the store:
see "Before publishing" in `android/README.md`.
