const { withAppBuildGradle } = require('expo/config-plugins');

// The ninja in Android's default CMake fails on Windows paths over 260 characters. Set NINJA to the full
// path of ninja.exe 1.12 or newer to use that instead. See README.md.
module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    if (!process.env.NINJA) return c;
    const ninja = process.env.NINJA.replace(/\\/g, '/');
    const out = c.modResults.contents.replace(
      /( +)defaultConfig \{/,
      (line, pad) => `${line}\n${pad}    externalNativeBuild { cmake { arguments "-DCMAKE_MAKE_PROGRAM=${ninja}" } }`,
    );
    if (out === c.modResults.contents) throw new Error('short-paths: defaultConfig not found in build.gradle');
    c.modResults.contents = out;
    return c;
  });
