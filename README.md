# Cube Timer

A 3x3 cube timer for Android: scrambles, cube picture, records, stats, themes and F2L, OLL and PLL practice. Works
offline, no account.

Download the APK from [Releases](https://github.com/Hobi0921/timeitcube/releases).

- `core.ts`: averages, time parsing, cube state (tests in `core.test.ts`)
- `store.ts`: saving solves on the phone
- `Timer.tsx`, `Practice.tsx`, `App.tsx`, `ui.tsx`: screens and themes
- `cases.ts`: the 119 practice cases. To change an algorithm, edit `tools/algs.txt`, then run `npm run cases` and
  `npm test`
- `assets/`: the icons, drawn by `python tools/make-icons.py`

## Run

    npm install
    npm test
    npx expo start

## Build the APK on Windows

Needs JDK 17, the Android SDK and Windows long paths enabled. Keep the project in a short folder such as
`C:\dev\cube-timer`. Android's bundled ninja fails on long paths, so point `NINJA` at a newer one
(`pip install ninja`), using its full path. In PowerShell:

    $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
    $env:NINJA = "C:\full\path\to\ninja.exe"
    npx expo prebuild --clean -p android
    cd android
    .\gradlew assembleRelease

Raise `versionCode` in `app.json` for each new version.

The APK is written to `android\app\build\outputs\apk\release`. It is signed with the template's public debug
key, which is only for testing. Releases are signed with a private key that is not in this repo:

    & "$env:ANDROID_HOME\build-tools\36.1.0\apksigner.bat" sign --ks C:\path\to\cube-timer.p12 `
      --ks-pass file:C:\path\to\password.txt --out CubeTimer.apk app-release.apk
