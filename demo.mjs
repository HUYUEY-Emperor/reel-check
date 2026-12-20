import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { examples } from './planner.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const sandbox = mkdtempSync(join(root, '.local-run-'))
const env = {
  HOME: sandbox,
  USERPROFILE: sandbox,
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
}
const options = { cwd: sandbox, env, windowsHide: true }
const cli = join(root, 'node_modules/@knolo/cli/bin/knolo.mjs')
const box = join(root, 'node_modules/@knolo/box/bin/knolo-box.mjs')
const mcp = join(root, 'node_modules/@knolo/mcp/bin/knolo-mcp.mjs')
const run = (...args) =>
  execFileSync(process.execPath, args, { ...options, encoding: 'utf8', timeout: 30000 }).trim()
const path = (...parts) => join(sandbox, ...parts)
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const save = (name, data) => writeFileSync(path(name), JSON.stringify(data, null, 2) + '\n')
const publisher = path('box.json')
const config = path('reader.json')
const image = path('skills.v5')
mkdirSync(path('managed'))
mkdirSync(path('audit'))
for (const key of ['stripfit', 'laneproof']) {
  mkdirSync(path('notes', key), { recursive: true })
  copyFileSync(join(root, key + '.md'), path('notes', key, 'SKILL.md'))
}
run(
  box,
  'init',
  '--config',
  publisher,
  '--skills',
  path('notes'),
  '--managed-skills',
  path('managed'),
  '--agent',
  'publisher',
)
run(box, 'build', '--config', publisher)
const output = path('.knolo', 'box')
for (const f of ['skills.v5', 'policy.json']) copyFileSync(join(output, f), path(f))
const { sha256, stateRoot } = read(join(output, 'pins.json')).scopes.skills
assert.equal(createHash('sha256').update(readFileSync(image)).digest('hex'), sha256)
save('pin.json', { sha256, stateRoot })
run(cli, 'verify', image)
run(
  cli,
  'mount',
  'add',
  'sha256:' + sha256,
  '--path',
  image,
  '--policy',
  path('policy.json'),
  '--config',
  config,
  '--id',
  'skills',
  '--agent',
  'receiver',
  '--audit-dir',
  path('audit'),
)
const proc = spawn(process.execPath, [mcp, '--config', config], {
  ...options,
  stdio: ['pipe', 'pipe', 'inherit'],
})
const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]()
let seq = 0
const send = (m) => proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n')
async function rpc(method, params) {
  const id = ++seq
  send({ id, method, params })
  const timeout = setTimeout(() => proc.kill(), 15000)
  try {
    for (;;) {
      const line = await lines.next()
      if (line.done) throw Error('MCP disconnected')
      const response = JSON.parse(line.value)
      if (response.id !== id) continue
      if (response.error || response.result?.isError)
        throw Error('MCP failed: ' + JSON.stringify(response.error ?? response.result.content))
      return response.result
    }
  } finally {
    clearTimeout(timeout)
  }
}
const evidence = {}
try {
  await rpc('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'strip-check', version: '1.0.0' },
  })
  send({ method: 'notifications/initialized' })
  for (const key of ['stripfit', 'laneproof']) {
    const response = await rpc('tools/call', {
      name: 'knolo_search',
      arguments: { query: key, imageIds: ['skills'] },
    })
    const { hits, receipts } = response.structuredContent
    assert.equal(hits.length, 1)
    assert.ok(hits[0].excerpt.toLowerCase().includes(key))
    const receipt = path(key + '.receipt.json')
    run(
      cli,
      'receipt',
      'export',
      receipts[0].receiptId,
      '--config',
      config,
      '--redact',
      '--out',
      receipt,
    )
    const record = read(receipt)
    assert.equal(record.receipt.query, key)
    assert.equal(record.redacted.caller, true)
    assert.equal(record.receipt.hitCount, 1)
    for (const op of ['verify', 'cite']) {
      const result = run(cli, 'receipt', op, receipt, '--pack', image)
      const report = JSON.parse(result)
      if (op === 'verify') {
        assert.equal(report.ok, true)
        assert.equal(report.decision, 'allow')
        assert.equal(report.integrity, 'record-and-replay')
        assert.equal(report.receiptId, record.receipt.receiptId)
        assert.equal(report.stateRoot, stateRoot)
        assert.equal(report.byteSha256, sha256)
      } else {
        assert.equal(report.version, 'knolo-verified-answer-v1')
        assert.equal(report.pack.byteSha256, sha256)
        assert.equal(report.pack.stateRoot, stateRoot)
        evidence[key] = {
          receipt: record.receipt.receiptId,
          citation: report.bundleSha256,
          rule: record.receipt.queryResult.hits[0].objectId,
        }
      }
      writeFileSync(path(key + '.' + op + '.txt'), result + '\n')
      console.log(key, op, result)
    }
  }
} finally {
  proc.stdin.end()
  proc.kill()
}
assert.notEqual(evidence.stripfit.rule, evidence.laneproof.rule)
const report = { evidence, ...examples() }
save('decisions.json', report)
console.log(JSON.stringify(report, null, 2))
console.log('Local output:', sandbox.slice(root.length + 1))
