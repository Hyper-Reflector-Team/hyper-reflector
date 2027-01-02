import assert from 'node:assert'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

async function load(file) {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`../src/utils/${file}`, import.meta.url))],
    bundle: true,
    loader: { '.png': 'text' },
    format: 'esm',
    write: false,
  })
  return import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`)
}
const { groupPlayers, readMatches } = await load('lobbyMatches.ts')
const { readStickerCode, stickerText } = await load('stickerCode.ts')
const { groupMessages } = await load('groupMessages.ts')
const { getRank, getRankProgress } = await load('../ranks.ts')
const { addEloChange, newEloMatch, summarizeElo } = await load('../match/eloSummary.ts')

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

test('a player searching for a ranked match is listed apart, until the match starts', () => {
  const { searching, available, inMatch } = groupPlayers([{ uid: 'q', isRankQueued: true }, { uid: 'x' }, { uid: 'c', isRankQueued: true, currentMatchId: 'm2' }], matches)
  assert.deepEqual([searching.map((u) => u.uid), available.map((u) => u.uid), inMatch.length], [['q'], ['x'], 1])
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

test('the Elo of a match adds up over its games', () => {
  const change = (game, before, after, extra) => ({ matchId: 'm', game, before, after, won: after > before, opponentName: 'B', ...extra })
  const messages = [change(1, 1200, 1216), change(1, 1200, 1216), change(2, 1216, 1199), change(3, 1199, 1216), change(4, 1216, 1232, { matchId: 'other' }), change(5, '1', null)]
  const match = messages.reduce(addEloChange, newEloMatch('m'))
  assert.deepEqual(summarizeElo(match), { before: 1200, after: 1216, wins: 2, losses: 1 })
  assert.equal(match.opponentName, 'B')
  assert.equal(summarizeElo(newEloMatch('m')), null)
  assert.equal(addEloChange(null, change(1, 1, 2)), null)
})

test('players searching in other lobbies are listed once', () => {
  const queue = [{ uid: 'a', isRankQueued: true }, { uid: 'z', isRankQueued: true }]
  const { searching, available } = groupPlayers([{ uid: 'a', isRankQueued: true }, { uid: 'b' }], [], queue)
  assert.deepEqual([searching.map((u) => u.uid), available.map((u) => u.uid)], [['a', 'z'], ['b']])
})

test('ranks have three tiers, except grandmaster', () => {
  const name = (elo) => `${getRank(elo).id} ${getRank(elo).tier}`.trim()
  assert.deepEqual([0, 899, 900, 1200, 1299, 1300, 1369, 1370, 1440, 1499, 1500, 1899].map(name), [
    'bronze I', 'bronze I', 'bronze II', 'silver II', 'silver III', 'gold I', 'gold I', 'gold II', 'gold III', 'gold III', 'platinum I', 'master III',
  ])
  assert.deepEqual([1900, 2600].map(name), ['grandmaster', 'grandmaster'])
  assert.deepEqual([500, 1335, 2000].map((elo) => getRankProgress(elo).progress), [0, 0.5, 1])
  assert.equal(getRankProgress(1899).next.id, 'grandmaster')
  assert.equal(getRankProgress(1900).next, null)
})
