import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyScramble, best, currentAverage, formatMs, formatSolve, greyed, inspectionPenalty, mean, moveStickers, parseBackup, parseTime,
  rollingAverages, type Solve,
} from './core.ts';
import { CASES } from './cases.ts';
import { drawCube, parseTurn, playStates } from './cube3d.ts';
import { SCRAMBLES } from './scrambles.ts';
import { countMoves, HOLDS, holdCube, solveCfop, solveCross, type Cross } from './solver.ts';
import { faceTurns } from './tools/face-turns.ts';

const solve = (ms: number, penalty: Solve['penalty'] = ''): Solve => ({ id: 'a', ms, penalty, scramble: 'R', date: 1 });

test('formats and parses times', () => {
  assert.equal(formatMs(9870), '9.87');
  assert.equal(formatMs(62349), '1:02.34');
  assert.equal(formatMs(59999), '59.99');
  assert.equal(formatSolve(solve(10000, '+2')), '12.00+');
  assert.equal(formatSolve(solve(10000, 'DNF')), 'DNF');
  for (const [text, ms] of [['12.34', 12340], ['1:02.3', 62300], ['1234', 12340], ['10234', 62340], ['7', 70], ['9,5', 9500]] as const)
    assert.equal(parseTime(text), ms, text);
  for (const bad of ['', '0', 'abc', '1:75.00', '17500', '-5', '1.2.3']) assert.equal(parseTime(bad), null, bad);
});

test('averages', () => {
  assert.equal(currentAverage([10000, 12000, 11000, 30000, 9000], 5), 11000);
  assert.equal(currentAverage([10000, 12000, 11000, Infinity, 9000], 5), 11000); // one DNF is dropped
  assert.equal(currentAverage([10000, Infinity, 11000, Infinity, 9000], 5), Infinity);
  assert.equal(currentAverage([1000, 2000], 5), null);
  assert.equal(best([]), null);
  assert.equal(mean([1000, Infinity, 3000]), 2000);
  // the sliding window must agree with sorting every window
  const t = Array.from({ length: 400 }, (_, i) => (i % 37 === 0 ? Infinity : ((i * 7919) % 5000) * 10 + 5000));
  for (const [n, trim] of [[5, 1], [12, 1], [50, 3], [100, 5]]) {
    const slow = t.slice(n - 1).map((_, i) => {
      const w = t.slice(i, i + n).sort((a, b) => (a === b ? 0 : a - b)).slice(trim, n - trim);
      const sum = w.reduce((a, b) => a + b, 0);
      return sum === Infinity ? Infinity : Math.round(sum / w.length / 10) * 10;
    });
    assert.deepEqual(rollingAverages(t, n), slow);
  }
});

test('inspection penalties', () => {
  assert.deepEqual([15000, 15001, 17000, 17001].map(inspectionPenalty), ['', '+2', '+2', 'DNF']);
});

test('backup rejects bad files', () => {
  const s = solve(10000);
  const practice = { ...s, id: 'b', case: 'PLL T' };
  assert.deepEqual(parseBackup(JSON.stringify({ solves: [s, practice] })), [s, practice]); // 1.0 backups have no case
  for (const bad of ['x', '{}', '{"solves":[{}]}', JSON.stringify({ solves: [{ ...s, ms: -1 }] }), JSON.stringify({ solves: [s, null] }), JSON.stringify({ solves: [{ ...s, case: 5 }] })])
    assert.throws(() => parseBackup(bad));
});

test('cube', () => {
  const solved = applyScramble('').join('');
  assert.equal(solved, 'U'.repeat(9) + 'R'.repeat(9) + 'F'.repeat(9) + 'D'.repeat(9) + 'L'.repeat(9) + 'B'.repeat(9));
  assert.equal(applyScramble("R U R' U' ".repeat(6)).join(''), solved);
  // expected value produced by the cubejs library
  assert.equal(applyScramble("D' F2 U2 L2 D F2 L2 F2 L2 D' F2 D B R B' U F L' D' B U2 R2").join(''), 'URBDULURDFUDBRFLUUFBRDFLDDDRBFBDRUFRRRLDLLBUBLFFLBFBUL');
  assert.throws(() => applyScramble('X'));
});

test('practice cases', () => {
  const solved = applyScramble('');
  const U_LAYER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 36, 37, 38, 45, 46, 47];
  const CORNERS = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 42, 53], [35, 17, 51]]; // the four on top, then front right, front left, back left, back right
  const EDGES = [[7, 19], [3, 37], [1, 46], [5, 10], [23, 12], [21, 41], [50, 39], [48, 14]];
  const SLOT = [...CORNERS[4], ...EDGES[4]];
  const HOLDERS = ['front left', 'back left', 'back right'].map((name, i) => ({ name, stickers: [...CORNERS[5 + i], ...EDGES[5 + i]] }));
  const AUF = ['', 'U', 'U2', "U'"];
  const find = (s: string[], places: number[][], colours: string) => {
    const at = places.findIndex((p) => p.map((i) => s[i]).sort().join('') === colours);
    return at + places[at].map((i) => s[i]).join('');
  };
  const sets = {
    F2L: { count: 41, free: [...U_LAYER, ...SLOT], look: (s: string[]) => find(s, CORNERS, 'DFR') + find(s, EDGES, 'FR') },
    AF2L: { count: 54, free: [...U_LAYER, ...SLOT], look: (s: string[]) => find(s, CORNERS, 'DFR') + find(s, EDGES, 'FR') },
    OLL: { count: 57, free: U_LAYER, look: (s: string[]) => U_LAYER.map((i) => Number(s[i] === 'U')).join('') },
    PLL: { count: 21, free: U_LAYER.slice(9), look: (s: string[]) => U_LAYER.map((i) => s[i]).join('') },
  };
  for (const [set, { count, free, look }] of Object.entries(sets)) {
    // The same case seen from any side, and for PLL with the top turned either way, gets the same key.
    const key = (moves: string) =>
      AUF.flatMap((a) => (set === 'PLL' ? AUF : ['']).map((b) => look(applyScramble(`${b} ${moves} ${a}`)))).sort()[0];
    const cases = CASES.filter((c) => c.name.startsWith(set));
    assert.equal(cases.length, count);
    assert.equal(new Set(cases.map((c) => key(c.setup))).size, count, `${set} cases are all different`);
    assert.ok(cases.every((c) => key(c.setup) !== key('')), `${set} cases are not already solved`);
    for (const c of cases) {
      const open = set === 'AF2L' ? HOLDERS.find((h) => c.group.endsWith(h.name))!.stickers : [];
      assert.deepEqual(applyScramble(`${c.setup} ${faceTurns(c.alg)}`), solved, c.name);
      for (const s of [c.setup, ...c.scrambles]) {
        assert.ok(applyScramble(s).every((x, i) => free.includes(i) || open.includes(i) || x === solved[i]), `${c.name} leaves the rest solved`);
        assert.equal(key(s), key(c.setup), `${c.name}: ${s}`);
      }
      assert.ok(new Set(c.scrambles).size > 1, c.name);
    }
  }
});

test('demonstrations end with a solved cube', () => {
  for (const c of CASES) {
    const at = moveStickers(c.setup);
    const states = playStates(at, c.alg.split(' ').map(parseTurn));
    const sides = new Map<string, Set<number>>();
    for (const { id, n } of states[states.length - 1]) {
      const side = n.map((x) => x + 0).join();
      sides.set(side, (sides.get(side) ?? new Set()).add(Math.floor(id / 9)));
    }
    assert.ok(sides.size === 6 && [...sides.values()].every((s) => s.size === 1), c.name);
    // the pieces to solve are in colour, and in F2L nothing else on top is
    const grey = greyed(c.name, at);
    if (c.name.includes('F2L')) assert.equal(grey.filter((g, i) => !g && at[i] < 9).length, 1, c.name);
    for (const s of [29, 26, 15, 23, 12]) assert.ok(!grey[at.indexOf(s)], c.name);
  }
  // From the front, only the nine front stickers are seen.
  const colours = Array.from({ length: 54 }, (_, i) => String(Math.floor(i / 9)));
  const [cube] = playStates(moveStickers(''), []);
  const seen = drawCube(cube, colours, undefined, 0, 0, 0).filter(([c]) => !c.startsWith('#'));
  assert.deepEqual([seen.every(([c]) => c === '2'), seen.map(([, d]) => d).join('').split('M').length - 1], [true, 9]);
});

test('move counts leave out turns of the whole cube', () => {
  assert.deepEqual(["R U2 R'", "y' U R' U' R y", "x' M2 z2 r"].map(countMoves), [3, 4, 2]);
});

test('WCA scrambles', () => {
  assert.equal(new Set(SCRAMBLES).size, 10000);
  for (const s of SCRAMBLES) {
    assert.match(s, /^[URFDLB][2']?( [URFDLB][2']?){9,20}$/);
    assert.doesNotMatch(s, /([URFDLB])[2']? \1/, 'no face twice in a row');
  }
});

test('CFOP steps solve the scrambled cube', () => {
  const solved = applyScramble('').join('');
  // The turn after an algorithm must still turn the top, even if the algorithm turns the whole cube.
  for (const c of CASES) if (!c.name.includes('F2L')) assert.ok(faceTurns(`${c.alg} U`).endsWith(' U'), c.name);
  SCRAMBLES.slice(0, 50).forEach((scramble) => {
    for (const [cross, { faces }] of Object.entries(HOLDS)) {
      // back to white on top and green in front, where the scramble was made
      const back = (moves: string) => faceTurns(moves).replace(/[URFDLB]/g, (f) => faces['URFDLB'.indexOf(f)]);
      const bottom = 'URFDLB'.indexOf(faces[3]) * 9;
      let moves = scramble;
      for (const step of solveCfop(scramble, cross as Cross)) {
        moves += ` ${back(step.moves)}`;
        const now = applyScramble(moves);
        assert.ok([1, 3, 5, 7].every((i) => now[bottom + i] === faces[3]), `${cross} cross stays after ${step.name}: ${scramble}`);
        if (step.name.startsWith('Pair 4')) assert.ok(now.slice(bottom, bottom + 9).every((x) => x === faces[3]), scramble);
      }
      assert.equal(applyScramble(moves).join(''), solved, `${cross}: ${scramble}`);
    }
  });
});

test('the cross uses the fewest turns', () => {
  // Every cross position with its distance, found without the solver's shortcuts.
  const goes = [...'URFDLB'].flatMap((f) => [f, `${f}2`, `${f}'`]).map((m) => { const at = moveStickers(m); return at.map((_, i) => at.indexOf(i)); });
  const key = (p: number[]) => p.reduce((k, x) => k * 54 + x, 0);
  const seen = new Map([[key([28, 30, 32, 34]), 0]]);
  let ring = [[28, 30, 32, 34]];
  for (let n = 1; ring.length; n++) {
    const next: number[][] = [];
    for (const p of ring) for (const g of goes) {
      const q = p.map((x) => g[x]);
      if (!seen.has(key(q))) { seen.set(key(q), n); next.push(q); }
    }
    ring = next;
  }
  assert.equal(seen.size, 190080);
  for (const s of SCRAMBLES.slice(0, 200)) for (const cross of Object.keys(HOLDS) as Cross[]) {
    const at = holdCube(s, cross);
    const moves = solveCross(at);
    assert.equal(moves.split(' ').filter(Boolean).length, seen.get(key([28, 30, 32, 34].map((x) => at.indexOf(x)))), s);
    const after = moveStickers(moves, at);
    assert.ok([28, 30, 32, 34].every((x) => after[x] === x), s);
  }
});
