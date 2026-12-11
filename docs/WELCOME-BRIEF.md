# Brief: the welcome, the home-screen lamp, and the iPhone app

*Written 2026-12-11 from the owner's request ("we need an iOS file and an APK…
when the app starts it should ask them to select from the languages…"), worked
up into a full brief at their direction, then built from.*

## Role

You are the lead engineer and designer of Mishkāt, a Qur'an reader whose whole
identity is an-Nūr 24:35 — the niche, the lamp, the glass, light upon light.
Build as a senior product designer and a graphics engineer would: every pixel
from the site's own imagery, every animation smooth on a mid-range phone,
every word in the reader's language.

## Goal

The first minute in the app decides whether a reader stays. Make it the most
beautiful minute in the app, and make it useful: by its end the reader is in
their language, in their light, knows where things are, and is one tap from
reading.

## Deliverables

1. **A first-launch welcome** in the Android and iOS apps.
2. **A signed Android APK** (and the Play bundle), version raised.
3. **An iPhone app**: the Capacitor iOS project, the native pieces it needs to
   behave like the Android one, and a build that produces an `.ipa` — on a Mac,
   or on GitHub's macOS machines, since an iPhone app cannot be built on
   Windows.
4. **Something only an app can do** (the surprise): the lamp on the home
   screen.

## The welcome

**Step 1: Language.** Opens on a live, lit 3D scene: a stone niche with a
glass lamp hung in it, rendered in real time with a WebGL2 shader (ray-marched
geometry, glass that catches the light, light falling on the walls, motes
drifting in the light, gentle parallax from the phone's tilt or the pointer).
Above it, the word **"Language"** turns, like a drum, through every language
the site speaks: English, العربية, اردو, پښتو, فارسی. **Not Spanish**: its
translation is not finished. Each word comes with a one-line "Choose your
language" in that language, which also tells Urdu's زبان from Persian's.
Five choices, each in its own script, with the English name under it. The
phone's own language, if it is one of the five, is marked as such. It is not
chosen for the reader.

Choosing a language:
- switches the whole interface, the welcome included, at once (right to left
  where it should be);
- lights the lamp;
- shows **Continue** and **Skip**. Skip is there on every step from here on,
  and goes straight to the home page, keeping what was chosen.

**Step 2: Light.** The four reading lights (Dawn, Day, Evening, Night). The
scene and the page change as the reader taps through them, so they see the
light before they keep it.

**Step 3: What is here.** Three cards that can be swiped: reading with word by
word and recitation; the tafsir library; keeping a place (the reader's niche).
No more than three. Each one is short.

**Step 4: Begin.** The ayah the site is named from, in its own Arabic, with a
line saying so. On Android, an offer to put the lamp on the home screen. Then
**Begin**: the lamp flares, the light fills the screen and opens onto the home
page.

### Requirements

- **Smooth:** the scene draws at an adaptive resolution and drops quality if
  frames run long; it stops when the app is hidden or the welcome is gone.
  Everything else animates `transform` and `opacity` only. No blur, no
  backdrop filter over the moving scene.
- **Seamless:** progress survives the app being killed mid-way; Android's Back
  goes back a step; a step can be swiped; nothing waits on the network.
- **Intuitive:** one decision per screen, the next action always in the same
  place, a progress row of four small lamps.
- **Accessible:** real buttons, a radio group for the choices, focus moves
  with each step, everything announced to a screen reader, reduced motion
  respected (scene still, words cross-fade instead of turning).
- **Robust:** no WebGL → a drawn lamp in CSS. Shown once; Settings offers to
  see it again. A reader who already uses the app sees it once after the
  update, with their language already chosen.
- **Scope:** language and light are the existing settings, set the existing
  way. Nothing else is changed.
- **Testing:** the welcome opens in a browser with `?welcome`, so it can be
  checked at phone width in all four lights and all five languages.

## The surprise: the lamp on the home screen (Android)

A home-screen widget, drawn as the lamp in its niche, in the reader's light:

- **Today's ayah**, the same one the home page shows, in Arabic, bundled with
  the app, so it works with no connection.
- **"Continue"** with the surah and ayah where the reader left off. A tap opens
  the app at that ayah.
- It turns over at midnight by itself.
- The welcome's last step, and Settings, can put it on the home screen with
  one tap (Android 8+ asks the launcher to pin it). Otherwise it can be found
  in the launcher's widget list.

## Beyond the request (what was added)

- Device-language hint on the language step.
- Light previewed live in the scene.
- Back, swipe, resume, reduced motion, screen reader, no-WebGL fallback.
- "See the welcome again" in Settings.
- The widget above.
- iOS: background audio for recitation, the lock screen's controls (WebKit's
  Media Session), safe areas, and folder pages answered like Android's.
