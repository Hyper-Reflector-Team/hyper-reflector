import assert from 'node:assert'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

async function load(file) {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`../src/utils/${file}`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
  })
  return import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`)
}
const { groupPlayers, readMatches } = await load('lobbyMatches.ts')
const { readStickerCode, stickerText } = await load('stickerCode.ts')
const { groupMessages } = await load('groupMessages.ts')

const matches = readMatches([
  { id: 'm1', gameName: 'vsavj', startedAt: 5, players: [{ uid: 'a', userName: 'A' }, { uid: 'b', userName: 'B' }], stream: { viewers: 2 } },
  { id: 'm2', gameName: null, startedAt: 5, players: [{ uid: 'c', userName: 'C' }, { uid: 'far', userName: 'Far' }], stream: null },
  null,
])

test('a player whose opponent is in another lobby is in a match, even when AFK', () => {
  const { inMatch, away, available } = groupPlayers([{ uid: 'c', currentMatchId: 'm2', isAfk: true }, { uid: 'x' }, { uid: 'y', isAfk: true }], matches)
  assert.equal(inMatch.length, 1)
  assert.equal(inMatch[0].elsewhere.userName, 'Far')
  assert.deepEqual([away.map((u) => u.uid), available.map((u) => u.uid)], [['y'], ['x']])
})

test('two players of one match are paired, also while one still has a local match id', () => {
  const { inMatch } = groupPlayers([{ uid: 'a', currentMatchId: 'local-match-b' }, { uid: 'b', currentMatchId: 'm1' }], matches)
  assert.equal(inMatch.length, 1)
  assert.deepEqual([inMatch[0].here.length, inMatch[0].elsewhere, inMatch[0].match.viewers], [2, undefined, 2])
})

test('a match the server does not list still shows its player', () => {
  const { inMatch } = groupPlayers([{ uid: 'z', currentMatchId: 'hidden' }], matches)
  assert.deepEqual([inMatch.length, inMatch[0].elsewhere, inMatch[0].match], [1, undefined, undefined])
})

test('only messages in a row from one person within five minutes are grouped', () => {
  const msg = (senderUid, timeStamp, role = 'user') => ({ role, senderUid, userName: senderUid, timeStamp })
  const sizes = (list) => groupMessages(list).map((group) => group.length)
  assert.deepEqual(sizes([msg('a', 0), msg('a', 1000), msg('b', 2000), msg('a', 3000)]), [2, 1, 1])
  assert.deepEqual(sizes([msg('a', 0), msg('a', 300_000)]), [1, 1])
  assert.deepEqual(sizes([msg('a', 0), msg(undefined, 1, 'system'), msg('a', 2)]), [1, 1, 1])
  assert.deepEqual(sizes([msg(undefined, 0), msg(undefined, 1)]), [1, 1])
})

test('only a message that is nothing but a code is a sticker', () => {
  assert.equal(readStickerCode(stickerText('gg')), 'gg')
  assert.equal(readStickerCode(' :GG: '), 'gg')
  for (const text of ['gg', 'nice :gg:', ':gg: :gg:', '::', ':g g:', '12:30:45']) assert.equal(readStickerCode(text), undefined)
})
