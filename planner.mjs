// Small synthetic jobs only. At most 2^12 masks for either side of the graph.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const token = (x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(x)
const units = (x) => Number.isInteger(x) && x >= 0 && x <= 1_000_000
const byId = (a, b) => (a.id < b.id ? -1 : a.id === b.id ? 0 : 1)
function rows(items, valid) {
  if (
    !Array.isArray(items) ||
    items.length > 12 ||
    !items.every((x) => x && token(x.id) && token(x.part) && valid(x)) ||
    new Set(items.map((x) => x.id)).size !== items.length
  )
    throw new TypeError('Expected 0–12 well-formed records with unique IDs on each side')
  return [...items].sort(byId)
}

export function plan(batch) {
  const feeders = rows(
    batch.feeders,
    (f) =>
      units(f.need) &&
      f.need > 0 &&
      Array.isArray(f.lanes) &&
      f.lanes.length > 0 &&
      f.lanes.every(token),
  )
  const strips = rows(batch.strips, (s) => units(s.pockets) && token(s.lane))
  const capacity = (s) => Math.max(0, s.pockets - 3)
  const choices = feeders.map((f) =>
    strips.flatMap((s, i) =>
      s.part === f.part && f.lanes.includes(s.lane) && capacity(s) >= f.need ? [i] : [],
    ),
  )

  // The number of used strips fixes the next feeder. Try strip IDs in order.
  // A tie keeps the first choice, which is lexicographically minimal.
  const memo = new Map()
  function solve(i, mask) {
    if (i === feeders.length) return { unused: 0, assignments: [] }
    if (memo.has(mask)) return memo.get(mask)
    let best = null
    for (const j of choices[i]) {
      if (mask & (1 << j)) continue
      const tail = solve(i + 1, mask | (1 << j))
      if (!tail) continue
      const unused = capacity(strips[j]) - feeders[i].need + tail.unused
      if (!best || unused < best.unused)
        best = {
          unused,
          assignments: [[feeders[i].id, strips[j].id], ...tail.assignments],
        }
    }
    memo.set(mask, best)
    return best
  }
  const solution = solve(0, 0)
  if (solution) return { status: 'load', ...solution }

  // A short, inspectable reason to stop: fewer neighbors than feeders.
  let witness
  for (let mask = 1; mask < 1 << feeders.length; mask++) {
    const group = feeders.flatMap((_, i) => (mask & (1 << i) ? [i] : []))
    if (witness && group.length > witness.feeders.length) continue
    const neighbors = new Set(group.flatMap((i) => choices[i]))
    if (neighbors.size >= group.length) continue
    const ids = group.map((i) => feeders[i].id)
    if (
      witness &&
      ids.length === witness.feeders.length &&
      ids.join('\0') >= witness.feeders.join('\0')
    )
      continue
    witness = {
      status: 'hold',
      feeders: ids,
      eligible: strips.filter((_, j) => neighbors.has(j)).map((s) => s.id),
      shortfall: group.length - neighbors.size,
    }
  }
  return witness
}

export function examples() {
  const data = JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url), 'utf8'))
  const baseline = plan(data)
  data.strips[1].pockets--
  return { baseline, onePocketLost: plan(data) }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(
    JSON.stringify(
      process.argv[2] ? plan(JSON.parse(readFileSync(process.argv[2], 'utf8'))) : examples(),
      null,
      2,
    ),
  )
}
