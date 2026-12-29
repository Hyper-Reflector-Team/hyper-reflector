import assert from 'node:assert'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const memory = () => {
  const data = new Map()
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) }
}
globalThis.localStorage = memory()

const load = async path => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`../src/tournaments/${path}`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
  })
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
}
const { createLocalTournaments, LOCAL_TOURNAMENTS_KEY } = await load('localTournaments.ts')
const engine = await load('bracketEngine.ts')

const details = { name: 'Cup', description: '', gameName: 'sfiii3nr1', maxParticipants: null, startDate: null, timezone: null }
const ok = async result => {
  const value = await result
  assert.strictEqual(value.error, undefined)
  return value
}
const fails = async (result, message) => assert.match((await result).error ?? 'no error', message)

async function setUp(count, format = 'single-elim', storage = memory()) {
  const source = createLocalTournaments(storage)
  const { tournament } = await ok(source.create({ ...details, format }))
  for (let i = 1; i <= count; i++) await ok(source.addPlayer(tournament.id, `P${i}`))
  return { source, storage, id: tournament.id }
}
const matchesOf = async (source, id) => (await ok(source.matches(id))).matches
const statusOf = async (source, id) => (await ok(source.get(id))).tournament.status

async function playOut(storage, id, pickWinner) {
  for (;;) {
    const source = createLocalTournaments(storage)
    if ((await statusOf(source, id)) === 'completed') return source
    const next = (await matchesOf(source, id)).find(match => match.status === 'ready')
    assert(next, 'stuck')
    await ok(source.reportMatch(id, next.id, pickWinner(next)))
  }
}

test('tournaments of every size play to the end, reopened from storage before each result', async () => {
  const sizes = [...Array.from({ length: 16 }, (_, i) => [i + 2, 'single-elim']), [4, 'double-elim'], [8, 'double-elim'], [16, 'double-elim']]
  for (const [count, format] of sizes) {
    for (const pick of [m => m.slot1.uid, m => m.slot2.uid]) {
      const { source, storage, id } = await setUp(count, format)
      await ok(source.start(id, 'registration'))
      const finished = await playOut(storage, id, pick)
      const matches = await matchesOf(finished, id)
      assert.strictEqual(matches.some(m => m.id === 'gf2'), format === 'double-elim' && pick({ slot1: { uid: 1 }, slot2: { uid: 2 } }) === 2)
      const losses = matches.filter(m => m.loserUid).length
      assert(losses >= count - 1)
    }
  }
})

test('undoing the final reopens the tournament and allows another winner', async () => {
  const { source, storage, id } = await setUp(4)
  await ok(source.start(id))
  await playOut(storage, id, m => m.slot1.uid)
  await fails(source.revertMatch(id, 'w-r1-m1'), /already been played/)
  await ok(source.revertMatch(id, 'w-r2-m1'))
  assert.strictEqual(await statusOf(source, id), 'in_progress')
  const final = (await matchesOf(source, id)).find(m => m.id === 'w-r2-m1')
  await ok(source.reportMatch(id, final.id, final.slot2.uid))
  assert.strictEqual(await statusOf(source, id), 'completed')
})

test('player rules', async () => {
  const { source, id } = await setUp(2)
  await fails(source.addPlayer(id, '  '), /Enter a player name/)
  await fails(source.addPlayer(id, ' p1 '), /already in/)
  await fails(source.addPlayer(id, 'x'.repeat(33)), /up to 32/)
  await ok(source.addPlayer(id, 'ウメハラ'))
  await fails(source.update(id, { maxParticipants: 2 }), /too low/)
  await ok(source.update(id, { maxParticipants: 3 }))
  await fails(source.addPlayer(id, 'P9'), /full/)
  const { registrations } = await ok(source.registrations(id))
  await ok(source.removePlayer(id, registrations[0].uid))
  await ok(source.generateBracket(id))
  await fails(source.addPlayer(id, 'P9'), /before the bracket/)
  await fails(source.removePlayer(id, registrations[1].uid), /before the bracket/)
})

test('pause, resume, cancel and swapping players', async () => {
  const { source, id } = await setUp(4)
  await ok(source.generateBracket(id))
  const before = (await matchesOf(source, id)).find(m => m.id === 'w-r1-m1')
  const moved = (await matchesOf(source, id)).find(m => m.id === 'w-r1-m2').slot1
  await ok(source.assignSlot(id, 'w-r1-m1', 1, moved.uid))
  assert.strictEqual((await matchesOf(source, id)).find(m => m.id === 'w-r1-m2').slot1.uid, before.slot1.uid)
  await ok(source.start(id))
  assert.strictEqual((await matchesOf(source, id)).find(m => m.id === 'w-r1-m1').slot1.uid, moved.uid)
  await ok(source.pause(id))
  await fails(source.reportMatch(id, 'w-r1-m1', moved.uid), /in progress/)
  await ok(source.resume(id))
  await ok(source.reportMatch(id, 'w-r1-m1', moved.uid))
  await ok(source.cancel(id))
  await fails(source.resume(id), /cancelled/)
})

test('too few players, and double elimination sizes', async () => {
  for (const [count, format, message] of [[1, 'single-elim', /At least 2/], [3, 'double-elim', /at least 4/], [5, 'double-elim', /power-of-2/]]) {
    const { source, id } = await setUp(count, format)
    await fails(source.start(id), message)
    assert.strictEqual(await statusOf(source, id), 'registration_open')
  }
})

test('deleting removes only that tournament', async () => {
  const { source, storage, id } = await setUp(2)
  const other = (await ok(source.create({ ...details, name: 'Other', format: 'single-elim' }))).tournament
  await ok(source.remove(id))
  assert.deepStrictEqual((await ok(createLocalTournaments(storage).list(null))).tournaments.map(t => t.id), [other.id])
  await fails(source.get(id), /not found/)
})

test('unreadable or full storage gives an error and keeps what was saved', async () => {
  for (const damaged of ['{oops', '[]', 'null', '{"tournaments":{"a":{}}}']) {
    const storage = memory()
    storage.setItem(LOCAL_TOURNAMENTS_KEY, damaged)
    const source = createLocalTournaments(storage)
    await fails(source.list(null), /could not be read/)
    await fails(source.create({ ...details, format: 'single-elim' }), /could not be read/)
    assert.strictEqual(storage.getItem(LOCAL_TOURNAMENTS_KEY), damaged)
  }
  const { storage, id } = await setUp(2)
  const saved = storage.getItem(LOCAL_TOURNAMENTS_KEY)
  storage.setItem = () => { throw new Error('QuotaExceededError') }
  await fails(createLocalTournaments(storage).addPlayer(id, 'P3'), /storage may be full/)
  assert.strictEqual(storage.getItem(LOCAL_TOURNAMENTS_KEY), saved)
})

const backendEngine = fileURLToPath(new URL('../../../hyper-reflector-backend/src/express-server/tournamentEngine.js', import.meta.url))
test('brackets match the backend', { skip: !existsSync(backendEngine) && 'backend repo not found' }, () => {
  const backend = createRequire(import.meta.url)(backendEngine)
  const both = (name, ...args) => {
    const [ours, theirs] = [engine, backend].map(e => {
      try { return { value: e[name](...structuredClone(args)) } } catch (err) { return { error: err.message } }
    })
    assert.deepStrictEqual(ours, theirs)
    return ours.value
  }
  const random = list => list[Math.floor(Math.random() * list.length)]
  for (let run = 0; run < 400; run++) {
    const format = random(['single-elim', 'double-elim'])
    const players = Array.from({ length: 1 + Math.floor(Math.random() * 17) }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` }))
    let matches = both('generateBracket', players, format)?.matches
    for (let step = 0; matches && step < 60; step++) {
      const match = random(matches)
      const action = random(['report', 'report', 'report', 'assign', 'revert'])
      const result =
        action === 'report' ? both('advanceMatch', matches, match.id, random([match.slot1, match.slot2])?.uid)
        : action === 'assign' ? both('assignSlot', matches, match.id, random([1, 2]), random([...players, null]))
        : both('revertMatch', matches, match.id)
      matches = result?.matches ?? matches
    }
  }
})
