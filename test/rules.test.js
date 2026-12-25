import test from 'node:test';
import assert from 'node:assert/strict';
import * as r from '../src/rules.js';

const at = (x, y) => ({ x, y });
const layout = (foes, allies = []) => ({ foes, allies, beacon: at(0.5, 0.5) });

test('points fall from 100 at the bullseye to 0 at the edge', () => {
  assert.equal(r.pointsFor(0), 100);
  assert.equal(r.pointsFor(r.BULLSEYE), 100);
  assert.equal(r.pointsFor((r.BULLSEYE + r.EDGE) / 2), 50);
  assert.equal(r.pointsFor(r.EDGE), 0);
  assert.equal(r.pointsFor(2), 0);
});

test('pin order does not matter', () => {
  const foes = [at(0.1, 0.1), at(0.9, 0.9), at(0.1, 0.9)];
  const { points, clean } = r.scoreRound(layout(foes), [foes[2], foes[0], foes[1]]);
  assert.equal(points, 3 * (100 + r.CLEAN_BONUS));
  assert.ok(clean);
});

test('pairing maximises points, not nearest-first', () => {
  // Nearest-first would give the middle pin to the first enemy and strand the second.
  const hits = r.match([at(0.3, 0.5), at(0.5, 0.5)], [at(0.38, 0.5), at(0.2, 0.5)]);
  assert.deepEqual(hits.map((h) => h.pin), [1, 0]);
});

test('missing and absent pins score zero and never clean', () => {
  const foes = [at(0.1, 0.1), at(0.9, 0.9)];
  const one = r.scoreRound(layout(foes), [foes[1]]);
  assert.equal(one.points, 100);
  assert.equal(one.clean, false);
  assert.equal(one.hits[0].pin, -1);
  assert.equal(r.scoreRound(layout(foes), []).points, 0);
});

test('a pin on a friendly is called out only when no enemy was there', () => {
  assert.ok(r.scoreRound(layout([at(0.1, 0.1)], [at(0.8, 0.8)]), [at(0.8, 0.81)]).friendly);
  assert.ok(!r.scoreRound(layout([at(0.8, 0.85)], [at(0.8, 0.8)]), [at(0.8, 0.81)]).friendly);
});

test('same seed, same run; every sample layout is on the field and spread out', () => {
  assert.deepEqual(r.buildRun(7), r.buildRun(7));
  assert.notDeepEqual(r.buildRun(7), r.buildRun(8));
  for (let seed = 0; seed < 500; seed++) {
    r.buildRun(seed).forEach((l, i) => {
      assert.equal(l.foes.length, r.ROUNDS[i].foes);
      const all = [...l.foes, ...l.allies];
      all.forEach((p, k) => {
        assert.ok(p.x > 0.05 && p.x < 0.95 && p.y > 0.05 && p.y < 0.95);
        all.slice(k + 1).forEach((q) => assert.ok(r.distance(p, q) > 0.05, `seed ${seed} round ${i}`));
      });
    });
  }
});

test('real layouts are used once each when they fit', () => {
  const real = layout([at(0.2, 0.2), at(0.4, 0.4)]);
  assert.equal(r.buildRun(1, [real]).filter((l) => l === real).length, 1);
});

test('perfect play reaches the maximum and names no blind side', () => {
  const rounds = r.buildRun(3).map((l) => ({ layout: l, result: r.scoreRound(l, l.foes) }));
  assert.equal(rounds.reduce((s, x) => s + x.result.points, 0), r.MAX_SCORE);
  assert.equal(r.titleFor(r.MAX_SCORE), 'Unlimited visibility');
  assert.equal(r.titleFor(0), 'Grounded by fog');
  assert.deepEqual(r.readOut(rounds), { total: 24, kept: 24, miss: 0, blind: null, advice: 'You kept every one of them. Now aim for dead center.' });
});

test('a player who loses everything on the left is told so', () => {
  const rounds = r.buildRun(3).map((l) => {
    const pins = l.foes.map((f) => (f.x < 0.5 ? at(f.x, (f.y + 0.4) % 1) : f));
    return { layout: l, result: r.scoreRound(l, pins) };
  });
  assert.equal(r.readOut(rounds).blind, 'left');
});

test('there is always one piece of advice, and it is true', () => {
  const kinds = new Set();
  for (let seed = 0; seed < 300; seed++) {
    const bad = seed % 8;
    const rounds = r.buildRun(seed).map((l, i) => ({ layout: l, result: r.scoreRound(l, i === bad ? l.foes.slice(1) : l.foes) }));
    const { advice } = r.readOut(rounds);
    assert.ok(advice);
    const [, n, k, of] = advice.match(/^Round (\d) cost you most: you kept (\d) of (\d)\.$/) ?? [];
    kinds.add(n ? 'round' : advice.slice(0, 12));
    if (n) assert.deepEqual([+n, +k, +of], [bad + 1, r.ROUNDS[bad].foes - 1, r.ROUNDS[bad].foes]);
    assert.ok(r.readOut(r.buildRun(seed).map((l) => ({ layout: l, result: r.scoreRound(l, []) }))).advice);
  }
  assert.ok(kinds.has('round'));
});

test('sample layouts are spread out, on the field, and match the shape they name', () => {
  const seen = new Set();
  for (let seed = 0; seed < 2000; seed++) {
    let before = '';
    for (const l of r.buildRun(seed)) {
      const all = [l.beacon, ...l.foes, ...l.allies];
      assert.ok(all.every((p) => p.x > 0.069 && p.x < 0.931 && p.y > 0.069 && p.y < 0.931));
      all.forEach((p, i) => all.slice(i + 1).forEach((q) => assert.ok(r.distance(p, q) > 0.07, `seed ${seed}`)));
      assert.notEqual(l.shape, before, 'same shape twice in a row');
      before = l.shape;
      seen.add(l.shape);
      // Widest empty arc around the bomb.
      const turns = l.foes.map((f) => Math.atan2(f.y - l.beacon.y, f.x - l.beacon.x)).sort((a, b) => a - b);
      const empty = Math.max(...turns.map((t, i) => (turns[i + 1] ?? turns[0] + 2 * Math.PI) - t));
      if (l.shape === 'Stack') assert.ok(empty > Math.PI, 'a stack leaves the other side empty');
      if (l.shape === 'Surround') assert.ok(empty < Math.PI, 'a surround leaves no side open');
    }
  }
  assert.equal(seen.size, r.SHAPES.length);
});

test('the next round stays hidden until the clouds have shut', () => {
  assert.equal(r.roundInView({ phase: 'brief', open: 0.9, index: 4 }), 3);
  assert.equal(r.roundInView({ phase: 'brief', open: 0, index: 4 }), 4);
  assert.equal(r.roundInView({ phase: 'peek', open: 0.1, index: 4 }), 4);
  assert.equal(r.roundInView({ phase: 'brief', open: 0.9, index: 0 }), 0);
});

test('pairing counts the clean read bonus', () => {
  const l = layout([at(0.4, 0.4), at(0.5, 0.4)]);
  assert.equal(r.scoreRound(l, [at(0.4245, 0.4656), at(0.43, 0.4)]).points, 214);
});

test('pairing never gives up a point for a shorter distance', () => {
  const pins = [at(0.2023653, 0.3085818), at(0.4897619, 0.5080305), at(0.8730854, 0.7282235), at(0.8662159, 0.6657553), at(0.988134, 0.9973951)];
  assert.equal(r.scoreRound(r.buildRun(1876)[7], pins).points, 87);
});
