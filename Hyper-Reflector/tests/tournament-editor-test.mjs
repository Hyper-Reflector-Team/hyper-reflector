import assert from 'node:assert'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: "export * from './tournamentEditor'; export { applyAction } from './tournamentRules'",
    resolveDir: fileURLToPath(new URL('../src/tournaments', import.meta.url)),
    loader: 'ts',
  },
  bundle: true, format: 'esm', write: false,
})
const { createTournamentEditor, applyAction } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const until = async check => {
  for (let i = 0; i < 400; i++) {
    if (check()) return
    await sleep(5)
  }
  assert.fail('timed out')
}
const reg = name => ({ uid: name, userName: name, countryCode: '', accountElo: 1300, seed: null, registeredAt: 1 })

/** A server that is slow, and gives new guests its own uids like the real one. */
function setUp(names, { status = 'registration_open', delay = 10 } = {}) {
  const server = {
    sent: [],
    answers: [],
    view: {
      tournament: { id: 't', name: 'Cup', format: 'single-elim', maxParticipants: null, status },
      registrations: names.map(reg),
      matches: [],
    },
  }
  const source = {
    isLocal: false,
    view: async () => {
      const view = structuredClone(server.view)
      await sleep(delay)
      return view
    },
    send: async (_id, action) => {
      server.sent.push(action)
      await sleep(delay)
      const answer = server.answers.shift()
      if (answer) return answer
      const own = action.player?.isGuest ? { ...action, player: { ...action.player, uid: `server-${action.player.userName}` } } : action
      try {
        server.view = applyAction(server.view, own)
        return { ok: true }
      } catch (err) {
        return { error: err.message }
      }
    },
  }
  const editor = createTournamentEditor(source, 't', { quiet: 40, retry: 5 })
  const names_ = () => editor.getState().view.registrations.map(r => r.userName).join('')
  return { server, editor, names: names_, settled: () => until(() => !editor.getState().saving) }
}
const types = server => server.sent.map(a => a.type)
const seeds = order => ({ type: 'setSeeds', uids: [...order] })
const guest = name => ({ type: 'addPlayer', player: { uid: `temp-${name}`, userName: name, isGuest: true } })

test('changes show at once, and many reorders are saved as one', async () => {
  const { server, editor, names, settled } = setUp(['A', 'B', 'C'])
  await editor.reload()
  for (const order of ['BAC', 'CAB', 'CBA']) {
    editor.act(seeds(order))
    assert.strictEqual(names(), order)
  }
  assert.strictEqual(server.sent.length, 0)
  await settled()
  assert.deepStrictEqual(server.sent, [seeds('CBA')])
  assert.strictEqual(names(), 'CBA')
})

test('a result undone straight away is never sent', async () => {
  const { server, editor, settled } = setUp(['A', 'B', 'C', 'D'])
  await editor.reload()
  editor.act({ type: 'start' })
  editor.act({ type: 'reportMatch', matchId: 'w-r1-m1', winnerUid: 'A' })
  editor.act({ type: 'revertMatch', matchId: 'w-r1-m1' })
  editor.act({ type: 'reportMatch', matchId: 'w-r1-m1', winnerUid: 'D' })
  await settled()
  assert.deepStrictEqual(types(server), ['start', 'reportMatch'])
  assert.strictEqual(server.view.matches[0].winnerUid, 'D')
})

test('a new guest can be seeded and play before the server has answered', async () => {
  const { server, editor, names, settled } = setUp(['A'])
  await editor.reload()
  editor.act(guest('G'))
  editor.act(guest('H'))
  editor.act(seeds(['temp-H', 'A', 'temp-G']))
  editor.act({ type: 'start' })
  assert.strictEqual(names(), 'HAG')
  await until(() => server.sent.length > 0)
  editor.act({ type: 'reportMatch', matchId: 'w-r1-m2', winnerUid: 'temp-G' })
  await settled()
  assert.strictEqual(editor.getState().error, null)
  assert.strictEqual(server.view.matches.find(m => m.id === 'w-r1-m2').winnerUid, 'server-G')
  assert.deepStrictEqual(editor.getState().view.matches, server.view.matches)
})

test('changes made while saving are kept, in order', async () => {
  const { server, editor, names, settled } = setUp(['A', 'B', 'C'], { delay: 30 })
  await editor.reload()
  editor.act(seeds('CBA'))
  await until(() => server.sent.length === 1)
  editor.act(seeds('BCA'))
  editor.act(seeds('ACB'))
  assert.strictEqual(names(), 'ACB')
  await settled()
  assert.deepStrictEqual(server.sent, [seeds('CBA'), seeds('ACB')])
  assert.strictEqual(names(), 'ACB')
})

test('changes against the rules are refused at once', async () => {
  const { server, editor } = setUp(['A'])
  await editor.reload()
  assert.strictEqual(editor.act({ type: 'start' }), false)
  assert.match(editor.getState().error, /at least 2/)
  assert.strictEqual(editor.act(guest('a')), false)
  await sleep(80)
  assert.strictEqual(server.sent.length, 0)
})

test('a change the server refuses is taken back with everything after it', async () => {
  const { server, editor, names, settled } = setUp(['A', 'B', 'C'])
  await editor.reload()
  server.answers.push({ error: 'Only the organizer can do that' })
  editor.act({ type: 'removePlayer', uid: 'C' })
  editor.act(seeds('BA'))
  assert.strictEqual(names(), 'BA')
  await settled()
  await until(() => names() === 'ABC')
  assert.match(editor.getState().error, /Only the organizer/)
  assert.deepStrictEqual(types(server), ['removePlayer'])
})

test('a short connection problem loses nothing, a long one gives up', async () => {
  const lost = { error: 'Could not reach the server', unreachable: true }
  const { server, editor, names, settled } = setUp(['A', 'B'])
  await editor.reload()
  server.answers.push(lost, lost)
  editor.act(seeds('BA'))
  await settled()
  assert.strictEqual(editor.getState().error, null)
  assert.strictEqual(server.view.registrations[0].uid, 'B')
  server.answers.push(lost, lost, lost, lost)
  editor.act(seeds('AB'))
  await settled()
  await until(() => names() === 'BA')
  assert.match(editor.getState().error, /reach the server/)
})

test('others\' changes appear without losing unsaved ones, and old loads are ignored', async () => {
  const { server, editor, names, settled } = setUp(['A', 'B'], { delay: 30 })
  await editor.reload()
  editor.act(seeds('BA'))
  server.view.registrations.push(reg('X'))
  await editor.reload()
  assert.strictEqual(names(), 'BAX')
  const stale = editor.reload()
  void editor.save()
  await stale
  assert.strictEqual(names(), 'BAX')
  await settled()
  await sleep(50)
  assert.strictEqual(names(), 'BAX')
})

test('steady changes are still saved within a few seconds', async () => {
  const { server, editor } = setUp(['A', 'B'])
  await editor.reload()
  const started = Date.now()
  while (server.sent.length === 0 && Date.now() - started < 4000) {
    editor.act(seeds(Math.random() < 0.5 ? 'AB' : 'BA'))
    await sleep(20)
  }
  assert(Date.now() - started < 3300)
})
