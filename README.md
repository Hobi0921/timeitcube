# Cube Timer

A 3x3 cube timer and algorithm trainer for Android. Works offline, in portrait and landscape, with no account.

Download the APK from [Releases](https://github.com/Hobi0921/timeitcube/releases). To update, install the new APK over
the old one. Your solves stay.

## New in 1.5.0

- **Advanced F2L:** 54 cases with a corner, an edge or both stuck in another slot
- **Animated demos:** a 3D cube shows every algorithm. Play, pause, step through the moves, or drag it to look around
- **3D pictures** of the F2L and advanced F2L cases
- **Move counts:** U2 is one move, and turning the whole cube is not counted
- **8 moves or less:** show and practise only the short F2L algorithms
- **Setup moves** for every case, and practice that repeats one case over and over

## Features

- **Timer:** hold to start, tap to stop, with optional 15-second inspection, +2 and DNF, or type your times
- **WCA scrambles:** 10,000 scrambles made with TNoodle, the official WCA scramble program
- **Records and stats:** best times, averages, a chart, and backups you can save and load
- **CFOP practice:** time the cross, the pairs, both or the last layer, with any cross colour, then see a full solution
- **Case practice:** 41 F2L, 54 advanced F2L, 57 OLL and 21 PLL cases, with your times for each one
- **Your look:** six themes, a digital clock in rainbow or one colour, and your own photo or video in the background

## Repeat one case

1. Pick a set from the menu at the top, such as **F2L practice**, and tap **CASES**.
2. Tap the play button beside a case, then **PRACTISE THIS CASE**.
3. Hold a solved cube with yellow on top and green in front. Do the setup moves, then time your solve.

## Code

- `core.ts`: averages, time parsing, cube state (tests in `core.test.ts`)
- `store.ts`: saving solves and settings on the phone
- `App.tsx`, `Timer.tsx`, `Practice.tsx`, `Cfop.tsx`, `Records.tsx`, `Stats.tsx`, `SettingsSheet.tsx`: screens
- `Clock.tsx`: the digital clock and the coloured scramble
- `Background.tsx`: the photo or video in the background
- `ui.tsx`: themes and shared parts
- `cube3d.ts`, `Demo.tsx`: the animated cube that shows how to do an algorithm
- `cases.ts`: the 173 practice cases. To change an algorithm, edit `tools/algs.txt`, then run `npm run cases` and
  `npm test`. The advanced F2L lines were worked out by `tools/make-advanced-f2l.ts`
- `solver.ts`: solves a scramble step by step for CFOP practice: shortest cross, four pairs, OLL and PLL
- `scrambles.ts`: 10,000 scrambles made by TNoodle, the official WCA scramble program. `tools/Scrambles.java` says how
  to make more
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
