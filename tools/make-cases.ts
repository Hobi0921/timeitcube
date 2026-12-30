// Writes cases.ts from algs.txt. Run it with: npm run cases
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import Cube from 'cubejs';
import { applyScramble } from '../core.ts';
import { faceTurns, invert } from './face-turns.ts';

const PER_CASE = 10;
// Turns that open the slot an advanced F2L case is named after.
const OPENS: Record<string, string> = { 'front left': "L'", 'back left': 'L', 'back right': "R'" };
const AUF = ['', 'U', 'U2', "U'"];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const join = (...parts: string[]) => parts.filter(Boolean).join(' ');

const cases = readFileSync(new URL('./algs.txt', import.meta.url), 'utf8').trim().split('\n').map((line) => {
  const [name, group, alg] = line.split('|');
  return { name, group, alg, setup: invert(faceTurns(alg)) };
});
const setups = (set: string) => cases.filter((c) => c.name.startsWith(set)).map((c) => c.setup);
const [olls, plls] = [['', ...setups('OLL')], ['', ...setups('PLL')]];

// The converter must agree with cubejs for every algorithm, once the cube is turned back upright.
const ROTATIONS = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) => ['', 'y', 'y2', "y'"].map((b) => join(a, b)));
for (const c of cases) {
  const want = new Cube().move(faceTurns(c.alg)).asString();
  assert(ROTATIONS.some((r) => new Cube().move(join(c.alg, r)).asString() === want), c.name);
}

Cube.initSolver();
const rows = cases.map((c) => {
  const scrambles = Array.from({ length: PER_CASE }, () => {
    // Shuffle what this case leaves unsolved, then set the case up.
    const pll = join(pick(AUF), pick(plls));
    const before = c.name.startsWith('PLL') ? pick(AUF) : c.name.startsWith('OLL') ? pll : join(pll, pick(AUF), pick(olls), pick(AUF));
    // That slot is not solved yet in a real solve, so mix it with the top.
    const open = c.name.startsWith('AF2L') ? OPENS[c.group.split(' in ')[1]] : '';
    const mixed = open && [1, 2, 3].map(() => join(open, pick(AUF), invert(open), pick(AUF))).join(' ');
    const moves = join(before, mixed, c.setup, pick(AUF));
    // A solver finds other moves to the same position, so the scramble does not give the algorithm away.
    const cube = new Cube().move(moves);
    const scramble = invert(cube.solve().trim());
    assert.equal(applyScramble(scramble).join(''), applyScramble(moves).join(''));
    assert.equal(applyScramble(scramble).join(''), cube.asString());
    return scramble;
  });
  return `  ${JSON.stringify({ ...c, scrambles })},`;
});
writeFileSync(new URL('../cases.ts', import.meta.url), `// Made by tools/make-cases.ts from tools/algs.txt. Do not edit.
/** \`setup\` makes the case in the position its algorithm starts from. \`scrambles\` make it in a random one. */
export type Case = { name: string; group: string; alg: string; setup: string; scrambles: string[] };
export const CASES: Case[] = [\n${rows.join('\n')}\n];\n`);
