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
  const length = random => random([1, 3, 5, 7])
  let out = []
  const report = (matches, match, uid) => {
    const bestOf = both('getBestOf', { bestOf: length(random), finalsBestOf: random([null, 1, 3, 5, 7]) }, matches, match)
    const score = random([null, [random([0, 1, 2, 3, 4]), random([0, 1, 2, 3, 4])]])
    const checked = both('checkScore', match, uid, score, bestOf)
    return both('advanceMatch', matches, match.id, uid, checked ?? null, out)
  }
  for (let run = 0; run < 400; run++) {
    const format = random(['single-elim', 'double-elim', 'round-robin'])
    const players = Array.from({ length: 1 + Math.floor(Math.random() * 20) }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` }))
    out = []
    let matches = both('generateBracket', players, format, random([null, 8]))?.matches
    for (let step = 0; matches && step < 60; step++) {
      const match = random(matches)
      const action = random(['report', 'report', 'report', 'assign', 'assign', 'revert', 'disqualify', 'bringBack'])
      const { uid } = random(action === 'bringBack' && out.length ? out.map(uid => ({ uid })) : players)
      if (Math.random() < 0.05) matches = both('replacePlayer', matches, uid, { uid, userName: 'New name' })
      const result =
        action === 'report' ? report(matches, match, random([match.slot1, match.slot2])?.uid)
        : action === 'assign' ? both('assignSlot', matches, match.id, random([1, 2]), random([...players, null]), Math.random() < 0.8, out)
        : action === 'revert' ? both('revertMatch', matches, match.id, out)
        : action === 'disqualify' ? Math.random() < 0.4 && both('disqualifyPlayer', matches, uid, out)
        : both('bringBackPlayer', matches, uid, out)
      if (result && action === 'disqualify') out = [...out, uid]
      if (result && action === 'bringBack') out = out.filter(other => other !== uid)
      matches = result?.matches ?? matches
      if (format === 'round-robin') both('getStandings', matches, out)
    }
  }
})

test('rounds are named from the final backwards', async () => {
  const { roundNameKey } = await load('roundNames.ts')
  const names = (bracket, rounds, hasLosers) =>
    Array.from({ length: rounds }, (_, i) => roundNameKey(bracket, i + 1, rounds, hasLosers).replace('tournamentPage.', ''))
  assert.deepEqual(names('winners', 1), ['grandFinals'])
  assert.deepEqual(names('winners', 4), ['round', 'quarterfinals', 'semifinals', 'grandFinals'])
  assert.deepEqual(names('winners', 2, true), ['winners.semifinals', 'winners.finals'])
  assert.deepEqual(names('losers', 4, true), ['round', 'round', 'losers.semifinals', 'losers.finals'])
  assert.deepEqual(names('grand-finals', 2, true), ['firstSet', 'decidingSet'])
  assert.deepEqual(names('round-robin', 3), ['round', 'round', 'round'])
  assert.equal(roundNameKey('winners', 3, 3, false, true), 'tournamentPage.poolFinal')
  assert.equal(roundNameKey('winners', 2, 3, true, true), 'tournamentPage.round')
  assert.equal(roundNameKey('losers', 4, 4, true, true), 'tournamentPage.losers.finals')
})

test('the final standings share places like a tournament does', async () => {
  const { getStandingRows } = await load('standings.ts')
  const { generateBracket, advanceMatch } = await load('bracketEngine.ts')
  for (const [format, count, expected] of [
    ['double-elim', 8, [1, 2, 3, 4, 5, 5, 7, 7]],
    ['single-elim', 8, [1, 2, 3, 3, 5, 5, 5, 5]],
    ['single-elim', 5, [1, 2, 3, 3, 5]],
  ]) {
    for (const pick of ['slot1', 'slot2']) {
      let { matches } = generateBracket(Array.from({ length: count }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` })), format)
      for (let next; (next = matches.find(m => m.status === 'ready')); ) {
        matches = advanceMatch(matches, next.id, next[pick].uid).matches
      }
      assert.deepEqual(getStandingRows(matches, []).map(r => r.rank), expected)
    }
  }
})

test('pools show who is in them, how far they are and who goes on', async () => {
  const { getPools, findCurrentMatch } = await load('pools.ts')
  const { layoutBracket } = await load('bracketLayout.ts')
  const { generateBracket, advanceMatch } = await load('bracketEngine.ts')
  const players = Array.from({ length: 20 }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` }))
  let { matches } = generateBracket(players, 'double-elim', 8)
  assert.deepEqual(getPools(generateBracket(players, 'double-elim').matches), [])
  assert.deepEqual(getPools(matches).map(p => [p.name, p.players.length, p.advanced]), ['A', 'B', 'C', 'D'].map(name => [name, 5, [null, null]]))
  while (getPools(matches)[1].advanced.includes(null)) {
    const next = matches.find(m => m.pool === 1 && m.status === 'ready')
    matches = advanceMatch(matches, next.id, next.slot1.uid).matches
  }
  const pool = getPools(matches)[1]
  assert.equal(pool.played, pool.total)
  assert.equal(pool.advanced.length, 2)
  const finals = matches.filter(m => m.pool == null)
  for (const { uid } of pool.advanced) assert.equal(findCurrentMatch(matches, uid).pool, undefined)
  const out = pool.players.find(p => !pool.advanced.some(a => a.uid === p.uid))
  assert.equal(findCurrentMatch(matches, out.uid).pool, 1)
  for (const part of [pool.matches, finals]) {
    const { links } = layoutBracket(part)
    assert(links.length > 0 && links.every(l => part.some(m => m.id === l.to)))
  }
})

test('renaming changes the name everywhere in the tournament', async () => {
  const { source, id } = await setUp(3)
  const uidOf = async name => (await ok(source.view(id))).registrations.find(r => r.userName === name)?.uid
  const uid = await uidOf('P2')
  const rename = userName => source.send(id, { type: 'renamePlayer', uid, userName })
  await fails(rename(' '), /Enter a player name/)
  await fails(rename('p3'), /already in this tournament/)
  await ok(rename('p2'))
  await ok(source.start(id))
  await ok(rename('New'))
  const { registrations, matches } = await ok(source.view(id))
  assert.equal(registrations.filter(r => r.userName === 'New').length, 1)
  assert.ok(matches.some(m => m.slot1?.uid === uid || m.slot2?.uid === uid))
  for (const slot of matches.flatMap(m => [m.slot1, m.slot2])) assert.equal(slot?.uid === uid, slot?.userName === 'New')
})

test('an account takes over a player everywhere, and nothing of the old one is left', async () => {
  const { getStandingRows } = await load('standings.ts')
  for (const format of ['single-elim', 'double-elim', 'round-robin']) {
    const { source, storage, id } = await setUp(5, format)
    await ok(source.start(id))
    const first = (await matchesOf(source, id)).find(m => m.status === 'ready')
    await ok(source.reportMatch(id, first.id, first.slot1.uid))
    const before = await ok(source.view(id))
    const { uid, userName } = first.slot1
    const link = (from, player) => source.send(id, { type: 'linkPlayer', uid: from, player })
    await fails(link(uid, { uid: first.slot2.uid, userName: 'X' }), /already in this tournament/)
    await ok(link(uid, { uid: 'kuro', userName: 'Kuro', countryCode: 'JP', tag: '4821' }))
    const after = await ok(source.view(id))
    assert.ok(!JSON.stringify([after.registrations, after.matches]).includes(uid))
    assert.ok(!JSON.stringify([after.registrations, after.matches]).includes(`"${userName}"`))
    const rows = view => getStandingRows(view.matches, []).map(({ uid, userName, ...row }) => row)
    const renamed = JSON.parse(JSON.stringify(rows(before)).replaceAll(`"${userName}"`, '"Kuro"'))
    assert.deepEqual(rows(after), renamed)
    const linked = after.registrations.find(r => r.uid === 'kuro')
    assert.deepEqual([linked.tag, linked.isGuest], ['4821', undefined])
    await fails(source.send(id, { type: 'unlinkPlayer', uid: 'kuro', userName: first.slot2.userName, newUid: 'guest-1' }), /already in/)
    await ok(source.send(id, { type: 'unlinkPlayer', uid: 'kuro', userName, newUid: uid }))
    assert.deepEqual((await ok(source.view(id))).matches, before.matches)
    await playOut(storage, id, m => m.slot1.uid)
  }
})

test('standings put players still in first, and show who beat whom', async () => {
  const { getStandingRows } = await load('standings.ts')
  const { getPools } = await load('pools.ts')
  const { generateBracket, advanceMatch, disqualifyPlayer } = await load('bracketEngine.ts')
  const players = count => Array.from({ length: count }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` }))
  const brief = rows => rows.map(r => [r.uid, r.rank, r.where])

  let { matches } = generateBracket(players(4), 'double-elim')
  assert.deepEqual(brief(getStandingRows(matches, [])).map(r => r[1]), [1, 1, 1, 1])
  const out = []
  const report = (id, winner, score) => { matches = advanceMatch(matches, id, winner, score, out).matches }
  report('w-r1-m1', 'p0', [3, 1])
  report('w-r1-m2', 'p1', [3, 2])
  report('w-r2-m1', 'p1', [0, 3])
  report('l-r1-m1', 'p3', null)
  let rows = getStandingRows(matches, [])
  assert.deepEqual(brief(rows), [['p1', 1, 'grandFinals'], ['p0', 2, 'losersSide'], ['p3', 3, 'losersSide'], ['p2', 4, 'out']])
  assert.deepEqual(rows[1].results.map(r => [r.opponent, r.won, r.score]), [['P3', true, [3, 1]], ['P1', false, [0, 3]]])
  matches = disqualifyPlayer(matches, 'p1', out).matches
  out.push('p1')
  rows = getStandingRows(matches, ['p1'])
  assert.deepEqual(brief(rows).at(-1), ['p1', null, 'disqualified'])
  report('l-r2-m1', 'p0', null)
  assert.deepEqual(brief(getStandingRows(matches, ['p1'])), [['p0', 1, 'champion'], ['p3', 2, 'out'], ['p2', 3, 'out'], ['p1', null, 'disqualified']])

  for (const [format, count, size] of [['single-elim', 20, 8], ['double-elim', 20, 8], ['double-elim', 9, null], ['round-robin', 6, null]]) {
    let { matches } = generateBracket(players(count), format, size)
    for (;;) {
      const rows = getStandingRows(matches, [])
      assert.equal(rows.length, count)
      const isPlaying = r => !['out', 'disqualified'].includes(r.where)
      assert.ok(rows.every((r, i) => i === 0 || isPlaying(rows[i - 1]) || !isPlaying(r)))
      assert.equal(rows.reduce((sum, r) => sum + r.results.length, 0), matches.filter(m => m.status === 'reported').length * 2)
      for (const r of rows) assert.equal(r.results.filter(x => x.won).length, r.wins)
      for (const pool of getPools(matches)) {
        const own = getStandingRows(matches, [], pool)
        assert.equal(own.length, pool.players.length)
        const advanced = pool.advanced.filter(Boolean).length
        assert.ok(own.slice(0, advanced).every(r => r.where === 'advanced'))
      }
      const ready = matches.filter(m => m.status === 'ready')
      if (!ready.length) break
      const match = ready[Math.floor(Math.random() * ready.length)]
      matches = advanceMatch(matches, match.id, [match.slot1, match.slot2][Math.floor(Math.random() * 2)].uid).matches
    }
    assert.equal(getStandingRows(matches, [])[0].where, 'champion')
  }
})

test('the player search forgives typing mistakes and puts the best match first', async () => {
  const { fuzzyFilter } = await load('../utils/fuzzyMatch.ts')
  const find = text => fuzzyFilter(['Kuroda', 'Kuro', 'Dark Kuro', 'Mika', 'Ana'], text, name => name)
  assert.deepEqual(find('kuro'), ['Kuro', 'Kuroda', 'Dark Kuro'])
  assert.equal(find('kruo')[0], 'Kuro')
  assert.deepEqual(find('mkia'), ['Mika'])
  assert.deepEqual(find('zzz'), [])
  assert.deepEqual(find('  '), [])
})

test('a bracket is laid out without overlaps, each match halfway between its two feeders', async () => {
  const { layoutBracket, CARD } = await load('bracketLayout.ts')
  const { generateBracket } = await load('bracketEngine.ts')
  for (const [format, count] of [['single-elim', 2], ['single-elim', 13], ['double-elim', 3], ['double-elim', 4], ['double-elim', 32], ['round-robin', 7]]) {
    const players = Array.from({ length: count }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` }))
    const { matches } = generateBracket(players, format)
    const layout = layoutBracket(matches)
    assert.equal(layout.matches.length, matches.length)
    const at = new Map(layout.matches.map(p => [p.match.id, p]))
    for (const a of layout.matches) {
      for (const b of layout.matches) {
        if (a !== b) assert(Math.abs(a.x - b.x) >= CARD.width || Math.abs(a.y - b.y) >= CARD.height, `${a.match.id} overlaps ${b.match.id}`)
      }
      const feeders = layout.links.filter(l => l.to === a.match.id).map(l => at.get(l.from.id).y)
      if (feeders.length) assert(Math.abs(feeders.reduce((x, y) => x + y) / feeders.length - a.y) <= 0.5, `${format} ${a.match.id}`)
    }
  }
})

test('a tie in a round robin goes to whoever won more games', () => {
  const players = ['A', 'B', 'C'].map(name => ({ uid: name, userName: name }))
  let { matches } = engine.generateBracket(players, 'round-robin')
  // A beats B, B beats C, C beats A.
  const scores = { AB: [2, 1], BC: [2, 0], CA: [2, 1] }
  for (const { id, slot1, slot2 } of matches) {
    const [pair] = Object.keys(scores).filter(p => p.includes(slot1.uid) && p.includes(slot2.uid))
    const score = pair[0] === slot1.uid ? scores[pair] : [...scores[pair]].reverse()
    matches = engine.advanceMatch(matches, id, pair[0], score).matches
  }
  assert.deepEqual(engine.getStandings(matches).map(r => [r.uid, r.rank, r.gamesWon, r.gamesLost]), [['B', 1, 3, 2], ['A', 2, 3, 3], ['C', 3, 2, 3]])
})

test('hostile links are refused or reduced to a plain address', async () => {
  const { cleanStreamLink } = await load('streamLinks.ts')
  const backendFile = backendEngine.replace('tournamentEngine.js', 'streamLinks.js')
  const rules = [cleanStreamLink, ...(existsSync(backendFile) ? [createRequire(import.meta.url)(backendFile).cleanStreamLink] : [])]
  const refused = [
    'javascript:alert(1)', 'javascript://twitch.tv/%0aalert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///C:/Windows/system32/calc.exe',
    'ms-settings:', '//evil.com/abc', 'https://twitch.tv.evil.com/abc', 'https://eviltwitch.tv/abc', 'https://twitch.tv@evil.com/abc',
    'https://evil.com/?u=https://twitch.tv/abc', 'https://evil.com#twitch.tv/abc', 'https://evil.com\\@twitch.tv/abc', 'https://tw\u0456tch.tv/abc',
    'https://twitch.tv/abc"onload="x', 'https://twitch.tv/<script>', 'https://twitch.tv/%2e%2e%2fabc', 'https://clips.twitch.tv/abc',
    'https://www.youtube.com/redirect?q=https://evil.com', 'https://www.youtube.com/watch?v="><script>x', 'https://youtu.be/../../evil', `twitch.tv/${'a'.repeat(300)}`,
  ]
  const reduced = {
    'https://user:pass@twitch.tv:8080/abc?next=https://evil.com#x': 'https://www.twitch.tv/abc',
    'http://youtube.com/watch?v=jfKfPfyJRdk&list=x&autoplay=1"': 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
  }
  for (const clean of rules) {
    for (const link of refused) assert.equal(clean(link), null, link)
    for (const notText of [null, undefined, 5, {}, ['twitch.tv/abc']]) assert.equal(clean(notText), null)
    for (const [link, plain] of Object.entries(reduced)) assert.equal(clean(link), plain)
  }
})

test('stream links are understood, and play only where the site allows it', async () => {
  const { cleanStreamLink, readStream } = await load('streamLinks.ts')
  const links = {
    'twitch.tv/SomeOne': 'https://www.twitch.tv/someone',
    'https://www.twitch.tv/videos/123456?t=1h': 'https://www.twitch.tv/videos/123456',
    'https://youtu.be/jfKfPfyJRdk?t=5': 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    'https://www.youtube.com/live/jfKfPfyJRdk': 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    'https://www.youtube.com/channel/UCSJ4gkVC6NrvII8umztf0Ow': 'https://www.youtube.com/channel/UCSJ4gkVC6NrvII8umztf0Ow/live',
    'https://www.youtube.com/@someone/live': null,
    'https://www.twitch.tv/directory': null,
    'https://twitch.tv.evil.test/abc': null,
    'javascript:alert(1)': null,
    '"><script>': null,
  }
  const backendFile = backendEngine.replace('tournamentEngine.js', 'streamLinks.js')
  const backend = existsSync(backendFile) && createRequire(import.meta.url)(backendFile)
  for (const [text, link] of Object.entries(links)) {
    assert.equal(cleanStreamLink(text), link, text)
    if (backend) assert.equal(backend.cleanStreamLink(text), link, text)
  }
  const on = (protocol, hostname) => readStream('twitch.tv/abc', { protocol, hostname }).playerUrl
  assert.match(on('https:', 'hyper-reflector.com'), /channel=abc&parent=hyper-reflector.com/)
  assert.match(on('http:', 'localhost'), /parent=localhost/)
  assert.equal(on('http:', 'tauri.localhost'), null)
  assert.match(readStream('https://youtu.be/jfKfPfyJRdk', { protocol: 'http:', hostname: 'tauri.localhost' }).playerUrl, /nocookie.com\/embed\/jfKfPfyJRdk\?autoplay=1/)
})

test('players check in before the start, and the rest can be removed', async () => {
  const { source, id } = await setUp(4)
  const send = action => source.send(id, action)
  const players = async () => (await ok(source.view(id))).registrations
  const [first, second, third] = await players()
  await fails(send({ type: 'checkIn', uid: first.uid, isCheckedIn: true }), /not open/)
  await fails(send({ type: 'removeAbsent' }), /not open/)
  await ok(send({ type: 'setCheckIn', open: true }))
  await fails(send({ type: 'removeAbsent' }), /Nobody/)
  await fails(send({ type: 'checkIn', uid: 'x', isCheckedIn: true }), /not found/)
  for (const { uid } of [first, second, third]) await ok(send({ type: 'checkIn', uid, isCheckedIn: true }))
  await ok(send({ type: 'checkIn', uid: second.uid, isCheckedIn: false }))
  await ok(send({ type: 'removeAbsent' }))
  assert.deepEqual((await players()).map(r => r.uid), [first.uid, third.uid])
  await ok(source.start(id))
  assert.equal((await ok(source.view(id))).tournament.isCheckInOpen, false)
  await fails(send({ type: 'setCheckIn', open: true }), /already started/)
})

test('co-organizers run a tournament but do not own it', async () => {
  const { applyAction, canManage, isOwner } = await load('tournamentRules.ts')
  let view = { tournament: { status: 'seeding', organizerUid: 'me' }, registrations: [], matches: [] }
  const add = uid => { view = applyAction(view, { type: 'addCoOrganizer', player: { uid, userName: uid } }) }
  add('a')
  assert(canManage(view.tournament, 'a') && !isOwner(view.tournament, 'a') && !canManage(view.tournament, 'b') && !canManage(view.tournament, null))
  assert.throws(() => add('a'), /already/)
  assert.throws(() => add('me'), /already/)
  ;['b', 'c', 'd', 'e'].forEach(add)
  assert.throws(() => add('f'), /up to 5/)
  view = applyAction(view, { type: 'removeCoOrganizer', uid: 'a' })
  assert(!canManage(view.tournament, 'a'))
})

test('the stream shows what is being played, and drops old rounds to stay readable', async () => {
  const { getStreamParts, getZoom, layoutForStream } = await load('streamBracket.ts')
  const { generateBracket, advanceMatch } = await load('bracketEngine.ts')
  const space = { width: 1872, height: 980 }
  const players = Array.from({ length: 32 }, (_, i) => ({ uid: `p${i}`, userName: `P${i}` }))
  const play = (matches, part) => {
    for (let next; (next = matches.find(m => part(m) && m.status === 'ready')); ) matches = advanceMatch(matches, next.id, next.slot1.uid).matches
    return matches
  }
  let { matches } = generateBracket(players, 'double-elim', 8)
  const keys = (status = 'in_progress') => getStreamParts({ status }, matches).map(p => p.key)
  assert.deepEqual(keys(), ['pool-0', 'pool-1', 'pool-2', 'pool-3'])
  matches = play(matches, m => m.pool === 1)
  assert.deepEqual(keys(), ['pool-0', 'pool-2', 'pool-3'])
  matches = play(matches, m => m.pool != null)
  assert.deepEqual(keys(), ['finals'])
  assert.deepEqual(keys('completed'), ['finals'])

  for (const format of ['single-elim', 'double-elim']) {
    let all = generateBracket(players, format).matches
    assert.equal(layoutForStream(all, space).matches.length, all.length, 'nothing unfinished is left out')
    all = play(all, m => m.bracketType === 'winners' && m.round <= 3 || m.bracketType === 'losers' && m.round <= 4)
    const layout = layoutForStream(all, space)
    const shown = layout.matches.map(p => p.match)
    assert(all.every(m => shown.includes(m) || m.status === 'reported' || m.status === 'bye'))
    assert(getZoom(layout, space) >= 0.75, `${format} ${getZoom(layout, space)}`)
    const last = Math.max(...all.filter(m => m.bracketType === 'winners').map(m => m.round))
    assert.match(layout.labels.find(l => l.id.startsWith('winners-') && l.round === last).textKey, /inals$/)
    assert(layout.links.every(l => shown.includes(l.from) && shown.some(m => m.id === l.to)))
  }
})
