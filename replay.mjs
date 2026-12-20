import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { examples } from './planner.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const local = mkdtempSync(join(root, '.local-run-'))
const env = {
  HOME: local,
  USERPROFILE: local,
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
}
const cli = join(root, 'node_modules/@knolo/cli/bin/knolo.mjs')
const proof = (name) => join(root, 'evidence', name)
const load = (name) => JSON.parse(readFileSync(proof(name), 'utf8'))
const pin = load('pin.json')
const expected = load('decisions.json')
const image = proof('skills.v5')

function check(key, filename) {
  const receipt = load(filename)
  const run = (op) =>
    JSON.parse(
      execFileSync(process.execPath, [cli, 'receipt', op, proof(filename), '--pack', image], {
        cwd: local,
        env,
        encoding: 'utf8',
        timeout: 20000,
        windowsHide: true,
      }),
    )
  const valid = run('verify')
  const citation = run('cite')
  assert.equal(valid.ok, true)
  assert.equal(valid.decision, 'allow')
  assert.equal(valid.redactedCaller, true)
  assert.equal(valid.integrity, 'record-and-replay')
  assert.equal(valid.byteSha256, pin.sha256)
  assert.equal(valid.stateRoot, pin.stateRoot)
  assert.equal(receipt.receipt.query, key, 'valid receipt for the wrong rule')
  assert.equal(receipt.receipt.hitCount, 1)
  assert.equal(receipt.receipt.returned.length, 1)
  assert.deepEqual(valid, load(key + '.verify.txt'))
  assert.deepEqual(citation, load(key + '.cite.txt'))
  return {
    receipt: valid.receiptId,
    citation: citation.bundleSha256,
    rule: receipt.receipt.returned[0].objectId,
  }
}
const evidence = {}
for (const key of ['stripfit', 'laneproof']) evidence[key] = check(key, key + '.receipt.json')
assert.deepEqual({ evidence, ...examples() }, expected)
// Both receipts are individually valid. The wrong one cannot substantiate the other rule.
assert.throws(
  () => check('stripfit', 'laneproof.receipt.json'),
  /valid receipt for the wrong rule/,
)
assert.throws(
  () => check('laneproof', 'stripfit.receipt.json'),
  /valid receipt for the wrong rule/,
)
console.log('PASS: two local replays, two decisions, two swapped citations rejected.')
