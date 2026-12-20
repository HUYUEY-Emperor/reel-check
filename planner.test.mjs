import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { plan, examples } from './planner.mjs'
const fixture = () => JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url), 'utf8'))

test('one missing pocket changes the answer even with spare capacity', () => {
  assert.deepEqual(examples(), {
    baseline: {
      status: 'load',
      unused: 0,
      assignments: [
        ['F1', 'S2'],
        ['F2', 'S1'],
        ['F3', 'S3'],
      ],
    },
    onePocketLost: { status: 'hold', feeders: ['F1', 'F2'], eligible: ['S1'], shortfall: 1 },
  })
})
test('tie-breaking does not depend on input order', () => {
  const x = fixture()
  x.strips[3].pockets = 10
  x.strips.reverse()
  x.feeders.reverse()
  assert.deepEqual(plan(x), examples().baseline)
  x.strips = []
  assert.deepEqual(plan(x).feeders, ['F1'])
})
test('shortage ties compare IDs even when one is a prefix of another', () => {
  const feeders = ['A-', 'A', 'B'].map((id) => ({ id, part: 'P', lanes: ['A'], need: 1 }))
  const strips = [{ id: 'only', part: 'P', lane: 'A', pockets: 4 }]
  assert.deepEqual(plan({ feeders, strips }).feeders, ['A', 'A-'])
})
test('choose less waste even if a larger strip sorts first', () => {
  const x = fixture()
  x.strips[3].id = 'A0'
  assert.deepEqual(plan(x), examples().baseline)
})
test('wrong part, zero usable pockets and invalid rows', () => {
  const x = fixture()
  x.strips[0].part = 'Q'
  assert.deepEqual(plan(x).feeders, ['F2'])
  x.strips[0].part = 'P'
  x.strips[0].pockets = 2
  assert.deepEqual(plan(x).feeders, ['F2'])
  for (const pockets of [-1, 1.1, '9', NaN, Infinity]) {
    x.strips[0].pockets = pockets
    assert.throws(() => plan(x), TypeError)
  }
  assert.throws(() => plan({ feeders: Array(13).fill(x.feeders[0]), strips: [] }), TypeError)
  assert.throws(() => plan({ feeders: [x.feeders[1], x.feeders[1]], strips: [] }), TypeError)
  assert.deepEqual(plan({ feeders: [], strips: [] }), {
    status: 'load',
    unused: 0,
    assignments: [],
  })
})
test('exhaustive oracle for all 512 three-by-three lane graphs', () => {
  const perms = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ]
  const strips = [0, 1, 2].map((j) => ({ id: 'S' + j, part: 'P', lane: 'L' + j, pockets: 4 }))
  for (let bits = 0; bits < 512; bits++) {
    const allowed = (i, j) => Boolean(bits & (1 << (3 * i + j)))
    const feeders = [0, 1, 2].map((i) => ({
      id: 'F' + i,
      part: 'P',
      need: 1,
      lanes: ['none', ...strips.filter((_, j) => allowed(i, j)).map((s) => s.lane)],
    }))
    const result = plan({ strips, feeders })
    const first = perms.find((order) => order.every((j, i) => allowed(i, j)))
    if (first) {
      assert.equal(result.status, 'load')
      assert.deepEqual(
        result.assignments,
        first.map((j, i) => ['F' + i, 'S' + j]),
      )
    } else {
      const groups = [[0], [1], [2], [0, 1], [0, 2], [1, 2], [0, 1, 2]]
      const neighbors = (g) =>
        strips.filter((_, j) => g.some((i) => allowed(i, j))).map((s) => s.id)
      const short = groups.find((g) => neighbors(g).length < g.length)
      assert.deepEqual(result, {
        status: 'hold',
        feeders: short.map((i) => 'F' + i),
        eligible: neighbors(short),
        shortfall: short.length - neighbors(short).length,
      })
    }
  }
})
