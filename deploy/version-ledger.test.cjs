const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { allocate, nextVersion, parseVersion } = require('./version-ledger.cjs')

test('nextVersion increments patch and carries into minor and major', () => {
  assert.equal(nextVersion('0.0.0'), '0.0.1')
  assert.equal(nextVersion('2.4.9'), '2.4.10')
  assert.equal(nextVersion('2.4.9007199254740991'), '2.5.0')
  assert.equal(nextVersion('2.9007199254740991.9007199254740991'), '3.0.0')
})

test('parseVersion rejects malformed, leading-zero, and unsafe versions', () => {
  for (const value of ['1', 'v1.2.3', '01.2.3', '1.2.-1', '9007199254740992.0.0']) {
    assert.throws(() => parseVersion(value), RangeError)
  }
})

test('nextVersion rejects exhausted version range', () => {
  assert.throws(() => nextVersion('9007199254740991.9007199254740991.9007199254740991'), /maximum/)
})

test('allocate records run metadata and persists patch increment', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-web-ledger-'))
  const ledgerPath = path.join(dir, 'ledger.json')
  const now = '2026-12-04T12:00:00.000Z'
  await fs.writeFile(ledgerPath, JSON.stringify({ schemaVersion: 1, lastVersion: '0.0.0', lastAllocation: null }))

  const result = await allocate({ ledgerPath, runId: 'run-1', now })
  assert.equal(result.version, '0.0.1')
  assert.equal(result.ledger.lastAllocation.runId, 'run-1')
  assert.equal(result.ledger.allocations[0].version, '0.0.1')
  assert.deepEqual(JSON.parse(await fs.readFile(ledgerPath, 'utf8')), result.ledger)
  await fs.rm(dir, { recursive: true })
})

test('allocate is idempotent for a prior run after a later run allocated', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-web-ledger-'))
  const ledgerPath = path.join(dir, 'ledger.json')
  await fs.writeFile(ledgerPath, JSON.stringify({ schemaVersion: 1, lastVersion: '0.0.0', lastAllocation: null }))

  const first = await allocate({ ledgerPath, runId: 'run-1', now: '2026-12-04T12:00:00.000Z' })
  await allocate({ ledgerPath, runId: 'run-2', now: '2026-12-04T12:01:00.000Z' })
  const beforeReplay = await fs.readFile(ledgerPath, 'utf8')
  const replay = await allocate({ ledgerPath, runId: 'run-1', now: '2026-12-04T12:02:00.000Z' })

  assert.equal(replay.version, first.version)
  assert.equal(replay.ledger.lastVersion, '0.0.2')
  assert.equal(replay.ledger.allocations.length, 2)
  assert.equal(await fs.readFile(ledgerPath, 'utf8'), beforeReplay)
  await fs.rm(dir, { recursive: true })
})

test('allocate rejects unsupported schema without changing ledger bytes', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-web-ledger-'))
  const ledgerPath = path.join(dir, 'ledger.json')
  const source = '{"schemaVersion":2,"lastVersion":"0.0.0"}\n'
  await fs.writeFile(ledgerPath, source)

  await assert.rejects(allocate({ ledgerPath, runId: 'run-1', now: '2026-12-04T12:00:00.000Z' }), /Unsupported/)
  assert.equal(await fs.readFile(ledgerPath, 'utf8'), source)
  await fs.rm(dir, { recursive: true })
})

test('allocate rejects malformed JSON without changing ledger bytes', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-web-ledger-'))
  const ledgerPath = path.join(dir, 'ledger.json')
  const source = '{invalid json\n'
  await fs.writeFile(ledgerPath, source)

  await assert.rejects(allocate({ ledgerPath, runId: 'run-1', now: '2026-12-04T12:00:00.000Z' }))
  assert.equal(await fs.readFile(ledgerPath, 'utf8'), source)
  await fs.rm(dir, { recursive: true })
})
