// Which position each position's face comes from after a rotation.
const FROM: Record<string, Record<string, string>> = {
  x: { U: 'F', F: 'D', D: 'B', B: 'U', L: 'L', R: 'R' },
  y: { L: 'F', F: 'R', R: 'B', B: 'L', U: 'U', D: 'D' },
  z: { R: 'U', D: 'R', L: 'D', U: 'L', F: 'F', B: 'B' },
};
// A wide or slice turn is plain face turns plus a rotation.
const AS: Record<string, string> = {
  r: 'L x', l: "R x'", u: 'D y', d: "U y'", f: 'B z', b: "F z'", M: "R L' x'", E: "U D' y'", S: "F' B z",
};
export const invert = (alg: string) =>
  alg.split(' ').reverse().map((m) => (m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`)).join(' ');

/** Rewrites an algorithm with wide turns, slices and rotations as turns of the six faces only. */
export function faceTurns(alg: string): string {
  let at: Record<string, string> = { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' };
  const out: string[] = [];
  const run = (move: string) => {
    if (!/^[URFDLBurfdlbMESxyz][2']?$/.test(move)) throw new Error(`Unknown move ${move}`);
    const [base, mod = ''] = move;
    if (FROM[base]) {
      for (let i = 0; i < (mod === '2' ? 2 : mod ? 3 : 1); i++)
        at = Object.fromEntries(Object.keys(at).map((p) => [p, at[FROM[base][p]]]));
    } else if (AS[base]) {
      const parts = mod === "'" ? invert(AS[base]) : AS[base];
      for (let i = 0; i < (mod === '2' ? 2 : 1); i++) parts.split(' ').forEach(run);
    } else out.push(at[base] + mod);
  };
  alg.split(' ').forEach(run);
  return out.join(' ');
}
