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
const { createLocalTournaments: createSource, LOCAL_TOURNAMENTS_KEY } = await load('localTournaments.ts')
const act = (source, type, ...fields) => (id, ...values) =>
  source.send(id, { type, ...Object.fromEntries(fields.map((field, i) => [field, values[i]])) })
const createLocalTournaments = storage => {
  const source = createSource(storage)
  return {
    ...source,
    addPlayer: (id, { name }) => source.send(id, { type: 'addPlayer', player: { uid: crypto.randomUUID(), userName: name, isGuest: true } }),
    update: act(source, 'update', 'details'),
    removePlayer: act(source, 'removePlayer', 'uid'),
    setSeeds: act(source, 'setSeeds', 'uids'),
    generateBracket: act(source, 'generateBracket'),
    start: act(source, 'start'),
    pause: act(source, 'pause'),
    resume: act(source, 'resume'),
    cancel: act(source, 'cancel'),
    assignSlot: act(source, 'assignSlot', 'matchId', 'slotNum', 'uid'),
    reportMatch: act(source, 'reportMatch', 'matchId', 'winnerUid'),
    revertMatch: act(source, 'revertMatch', 'matchId'),
  }
}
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
  for (let i = 1; i <= count; i++) await ok(source.addPlayer(tournament.id, { name: `P${i}` }))
  return { source, storage, id: tournament.id }
}
const matchesOf = async (source, id) => (await ok(source.view(id))).matches
const statusOf = async (source, id) => (await ok(source.view(id))).tournament.status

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
  const sizes = [...Array.from({ length: 16 }, (_, i) => [i + 2, 'single-elim']), ...[3, 4, 5, 6, 7, 8, 13, 16].map(n => [n, 'double-elim'])]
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
  await fails(source.addPlayer(id, { name: '  ' }), /Enter a player name/)
  await fails(source.addPlayer(id, { name: ' p1 ' }), /already in/)
  await fails(source.addPlayer(id, { name: 'x'.repeat(33) }), /up to 32/)
  await ok(source.addPlayer(id, { name: 'ウメハラ' }))
  await fails(source.update(id, { maxParticipants: 2 }), /too low/)
  await ok(source.update(id, { maxParticipants: 3 }))
  await fails(source.addPlayer(id, { name: 'P9' }), /full/)
  const { registrations } = await ok(source.view(id))
  await ok(source.removePlayer(id, registrations[0].uid))
  await ok(source.generateBracket(id))
  await ok(source.addPlayer(id, { name: 'P9' }))
  assert.strictEqual((await matchesOf(source, id)).length, 3)
  await ok(source.removePlayer(id, registrations[1].uid))
  assert.strictEqual((await matchesOf(source, id)).length, 1)
  await ok(source.start(id))
  await fails(source.addPlayer(id, { name: 'P10' }), /before the tournament starts/)
  await fails(source.removePlayer(id, registrations[2].uid), /before the tournament starts/)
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

test('manual seeds decide the bracket, before and after it is made', async () => {
  const { source, id } = await setUp(4)
  const uids = (await ok(source.view(id))).registrations.map(r => r.uid)
  const firstRound = async () => (await matchesOf(source, id)).filter(m => m.round === 1).map(m => [m.slot1.uid, m.slot2.uid])
  await ok(source.setSeeds(id, [...uids].reverse()))
  await ok(source.generateBracket(id))
  assert.deepStrictEqual(await firstRound(), [[uids[3], uids[0]], [uids[2], uids[1]]])
  await ok(source.setSeeds(id, uids))
  assert.deepStrictEqual(await firstRound(), [[uids[0], uids[3]], [uids[1], uids[2]]])
  await ok(source.assignSlot(id, 'w-r1-m1', 1, uids[1]))
  assert.deepStrictEqual(await firstRound(), [[uids[1], uids[3]], [uids[0], uids[2]]])
  await ok(source.start(id))
  await fails(source.setSeeds(id, uids), /before the tournament starts/)
})

test('round robin ends when everyone has played everyone', async () => {
  const { source, storage, id } = await setUp(5, 'round-robin')
  await ok(source.start(id))
  await playOut(storage, id, m => m.slot1.uid)
  const matches = await matchesOf(source, id)
  assert.strictEqual(matches.length, 10)
  await ok(source.revertMatch(id, matches[0].id))
  assert.strictEqual(await statusOf(source, id), 'in_progress')
})

test('the bracket type can change until there are results', async () => {
  const { source, id } = await setUp(4)
  const types = async () => [...new Set((await matchesOf(source, id)).map(m => m.bracketType))]
  await ok(source.update(id, { format: 'double-elim' }))
  assert.deepStrictEqual(await types(), [])
  await ok(source.generateBracket(id))
  await ok(source.update(id, { format: 'round-robin' }))
  assert.deepStrictEqual(await types(), ['round-robin'])
  await ok(source.start(id))
  await ok(source.update(id, { format: 'single-elim' }))
  assert.deepStrictEqual(await types(), ['winners'])
  const { slot1 } = (await matchesOf(source, id)).find(m => m.id === 'w-r1-m1')
  await ok(source.reportMatch(id, 'w-r1-m1', slot1.uid))
  await fails(source.update(id, { format: 'double-elim' }), /once results are in/)
  await ok(source.update(id, { name: 'Renamed', format: 'single-elim' }))
  await ok(source.revertMatch(id, 'w-r1-m1'))
  await ok(source.update(id, { format: 'double-elim' }))
  const { source: big, id: bigId } = await setUp(25)
  await fails(big.update(bigId, { format: 'round-robin' }), /up to 24/)
  const { source: two, id: twoId } = await setUp(2)
  await ok(two.generateBracket(twoId))
  await fails(two.update(twoId, { format: 'double-elim' }), /at least 3/)
})

test('too few players', async () => {
  for (const [count, format, message] of [[1, 'single-elim', /at least 2/], [2, 'double-elim', /at least 3/], [1, 'round-robin', /at least 2/]]) {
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
  await fails(source.view(id), /not found/)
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
  await fails(createLocalTournaments(storage).addPlayer(id, { name: 'P3' }), /storage may be full/)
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
    const format = random(['single-elim', 'double-elim', 'round-robin'])
    const players = Array.from({ length: 1 + Math.floor(Math.random() * 17) }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` }))
    let matches = both('generateBracket', players, format)?.matches
    for (let step = 0; matches && step < 60; step++) {
      const match = random(matches)
      const action = random(['report', 'report', 'report', 'assign', 'assign', 'revert'])
      const result =
        action === 'report' ? both('advanceMatch', matches, match.id, random([match.slot1, match.slot2])?.uid)
        : action === 'assign' ? both('assignSlot', matches, match.id, random([1, 2]), random([...players, null]), Math.random() < 0.8)
        : both('revertMatch', matches, match.id)
      matches = result?.matches ?? matches
      if (format === 'round-robin') both('getStandings', matches)
    }
  }
})
