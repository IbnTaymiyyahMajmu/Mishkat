# Brief: memorise the way a student sits with a teacher, with the teacher listening

*Written 2026-12-11 from the owner's request. It extends the By heart page (`src/components/hifz/`).*

## The request, as given

> The best way to do hifz is to listen to the reciter, then try your best to repeat after it. So when it is
> the user's turn to recite, the program listens to the recitation live and gives a visual indication of
> whether they misread it or not. Make it very strict on the pronunciation and the way it is said: it must
> keep to the rules of tajweed and be very strict with them.

## Role

You are building the part of Mishkāt a ḥāfiẓ would judge it by. A teacher (shaykh, muqriʾ) listens to every
letter and length. This is the closest a phone can come to that. It must be honest about where it falls
short.

## The sitting

A passage (an ayah, a few ayat or a page) is gone over ayah by ayah:

1. **Listen.** The chosen Qari recites the ayah. Each word lights as it is said, from the Qari's own word
   timings. The words may be shown or hidden: hidden is how memorising is tested. Each word's first letter
   can be shown as a hint.
2. **Recite.** The microphone opens by itself when the Qari finishes. The reader recites the ayah back.
   **While they recite**, the words they have reached fill in. Each word turns
   - green when it was said right,
   - amber when a rule of tajweed was missed (a fine error, laḥn khafī: madd length, ghunnah, ikhfāʾ,
     iqlāb, idghām, qalqalah, heavy or light letters),
   - red when it was said wrong (a clear error, laḥn jalī: another letter, another vowel, a sound dropped or
     added, a shadda not pronounced, a word skipped).
3. **Judge.** When the reader stops (a second of silence after the last word), the ayah is judged as a
   whole. Each flagged word says what was wrong, in the reader's language, the way a teacher says it:
   "ikhfāʾ: the nūn was pronounced clearly; hide it with ghunnah". Tapping a flagged word plays the Qari
   saying just that word, and then the reader's own attempt.
4. **Strict by default.** In strict mode the sitting does not move on until the ayah is recited with no
   remark of either kind. The reader can always choose to move on, and that is recorded. In gentle mode
   only clear errors hold the sitting back.
5. **The record.** Each ayah keeps its last result and how many tries it took. The By heart page's
   strength for that ayah takes it into account.

## How it listens (decided by research, 2026-12-11)

- **Model:** HisnLabs *tajweed-v2* (Apache-2.0, 20.6 M parameters, 23 MB int8 ONNX). It is a Quran-tuned
  Whisper-base encoder with CTC heads that write the Quran phonetic script: each madd count as a symbol,
  ghunnah, ikhfāʾ ں, iqlāb ۾, qalqalah ڇ, every letter and vowel. On learners it has 7.0% phoneme error
  and gets madd length within ±1 count 95.9% of the time. It was distilled from obadx's Muʿallim
  (QML 1.0). The app keeps QML's conditions in any case: free, no adverts, no tracking, and a notice that
  the listener can be wrong.
- **Where it runs:** on the device, in the page, with onnxruntime-web (WebAssembly). No recording leaves
  the device. The model and the runtime are served by the app itself (bundled in the APK; static files on
  the site), not fetched from a third party. They are loaded only when the reader first opens recitation,
  not before.
- **Features:** Whisper's 80-bin log-mel at 16 kHz, its real length with no 30-second padding, computed in
  the page. It must match faster-whisper's `FeatureExtractor` to within float error. This is checked
  against Python on the same audio.
- **What correct sounds like:** the expected phonetic script of every word is worked out at build time by
  `quran-transcript`'s phonetizer (MIT): each word as read in context, as the first word of a breath, as the
  last word of a breath (its pausal form), and alone. Each comes with its tajweed units (madd kind and
  allowed lengths, qalqalah, ghunnah, ikhfāʾ, iqlāb, idghām, shadda). The page puts a breath's reference
  together from these pieces. So a reader may stop where they need to, and a correct waqf is never taken
  for a mistake.
- **The judge:** a TypeScript port of the model's rule engine (`imam.py`). It aligns the heard script to
  the expected one, measures madd lengths, also in time against the reader's own pace, checks each tajweed
  unit, and names what is left over as clear errors. Strict mode sets the confidence floor at 0.3 for fine
  errors and 0.5 for clear ones; gentle mode at 0.7 for both. Length tolerance stays ±1 count, because the
  model itself is only that precise. Being stricter than the listener can hear would only invent errors.
- **Live:** while the reader recites, the audio so far is heard again about every 1.2 s, and the words
  reached are coloured from that pass. The final judgment is made on the whole ayah once they stop.
- **Microphone:** Android needs `RECORD_AUDIO` and the WebView's permission request granted. iOS needs
  `NSMicrophoneUsageDescription`. The browser needs the usual prompt. A refusal explains how to allow it
  and leaves listen-and-repeat working without the check.

## Honesty, on screen

- Once, before the first recitation: "This listener is a learning aid and can be wrong. It does not
  replace a teacher." (QML's condition, and the truth.)
- A flagged word the reader disputes can be marked "I said it right", and is not counted against them.

## Definition of done

- On the emulator: Al-Ikhlāṣ recited by a reference Qari from the device's speaker into the microphone
  passes, and the same recitation with a madd cut short is flagged at that word.
- In the browser: a recording of a known mistake is flagged at the right word with the right message, in
  en and ar.
- Mel features match faster-whisper to within 1e-3. The model's output on a test clip matches Python's
  onnxruntime.
- tsc, eslint and the Android build pass. The APK grows by the model (23 MB) and the WebAssembly runtime,
  and by nothing else.
