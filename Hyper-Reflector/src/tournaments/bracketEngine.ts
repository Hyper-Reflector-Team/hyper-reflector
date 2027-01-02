import type { MatchScore, Tournament, TournamentFormat, TournamentMatch, TournamentMatchSlot } from '../types'

// Copy of the backend's src/express-server/tournamentEngine.js. Change both together: `npm test` compares them.

type SlotNumber = 1 | 2
export type Participant = { uid: string; userName: string }
export type Placement = { uid: string; placement: number | null; note?: string }
export type Standing = {
    uid: string
    userName: string
    wins: number
    losses: number
    gamesWon: number
    gamesLost: number
    rank: number
}

export const MAX_PLAYERS: Record<TournamentFormat, number> = { 'single-elim': 256, 'double-elim': 256, 'round-robin': 24 }
const MIN_PLAYERS: Record<TournamentFormat, number> = { 'single-elim': 2, 'double-elim': 3, 'round-robin': 2 }

function nextPowerOfTwo(n: number) {
    let p = 1
    while (p < n) p *= 2
    return p
}

function standardSeedOrder(n: number) {
    let seeds = [1, 2]
    while (seeds.length < n) {
        const total = seeds.length * 2 + 1
        const next: number[] = []
        for (const s of seeds) next.push(s, total - s)
        seeds = next
    }
    return seeds
}

function makeMatch(id: string, bracketType: TournamentMatch['bracketType'], round: number, matchIndex: number, pool: number | null = null): TournamentMatch {
    return {
        id: pool === null ? id : `p${pool + 1}-${id}`,
        ...(pool !== null && { pool }),
        bracketType,
        round,
        matchIndex,
        slot1: null,
        slot2: null,
        winnerUid: null,
        loserUid: null,
        score: null,
        status: 'pending',
        nextMatchId: null,
        nextMatchSlot: null,
        nextLoserMatchId: null,
        nextLoserMatchSlot: null,
    }
}

function makeSlot(participant: Participant | TournamentMatchSlot | null | undefined): TournamentMatchSlot {
    if (!participant || !participant.uid) return { uid: null, userName: null, isBye: true }
    return { uid: participant.uid, userName: participant.userName, isBye: false }
}

function findMatch(matches: TournamentMatch[], id: string) {
    const m = matches.find((x) => x.id === id)
    if (!m) throw new Error(`Unknown match id: ${id}`)
    return m
}

const isPlayed = (match: TournamentMatch) => match.status === 'reported'
const slotKey = (slotNum: SlotNumber | null) => (slotNum === 1 ? 'slot1' : 'slot2')

/** Marks a match with two known slots as ready, or passes its player straight on when the other slot is empty. */
function settleMatch(matches: TournamentMatch[], match: TournamentMatch) {
    if (!match.slot1 || !match.slot2) return
    if (match.slot1.isBye || match.slot2.isBye) {
        finishMatch(matches, match, match.slot1.isBye ? match.slot2 : match.slot1, makeSlot(null), 'bye')
    } else {
        match.status = 'ready'
    }
}

function fillSlot(matches: TournamentMatch[], matchId: string, slotNum: SlotNumber | null, slot: TournamentMatchSlot) {
    const match = findMatch(matches, matchId)
    match[slotKey(slotNum)] = makeSlot(slot)
    settleMatch(matches, match)
}

function finishMatch(
    matches: TournamentMatch[],
    match: TournamentMatch,
    winner: TournamentMatchSlot,
    loser: TournamentMatchSlot,
    status: 'reported' | 'bye',
) {
    match.winnerUid = winner.uid
    match.loserUid = loser.uid
    match.status = status
    if (match.nextMatchId) fillSlot(matches, match.nextMatchId, match.nextMatchSlot, winner)
    if (match.nextLoserMatchId) fillSlot(matches, match.nextLoserMatchId, match.nextLoserMatchSlot, loser)
}

function linkToNext(match: TournamentMatch, nextMatch: TournamentMatch, nextSlotNum: SlotNumber) {
    match.nextMatchId = nextMatch.id
    match.nextMatchSlot = nextSlotNum
}

function linkLoserToNext(match: TournamentMatch, nextMatch: TournamentMatch, nextSlotNum: SlotNumber) {
    match.nextLoserMatchId = nextMatch.id
    match.nextLoserMatchSlot = nextSlotNum
}

/** Without first round players, which the caller puts in. */
function buildWinnersBracket(size: number, matches: TournamentMatch[], pool: number | null) {
    const rounds: TournamentMatch[][] = []
    for (let r = 1; size / Math.pow(2, r) >= 1; r++) {
        const round: TournamentMatch[] = []
        for (let m = 1; m <= size / Math.pow(2, r); m++) round.push(makeMatch(`w-r${r}-m${m}`, 'winners', r, m, pool))
        matches.push(...round)
        if (r > 1) rounds[r - 2].forEach((match, i) => linkToNext(match, round[Math.floor(i / 2)], i % 2 === 0 ? 1 : 2))
        rounds.push(round)
    }
    return rounds
}

/** The losers of the first winners round play each other, unless there are pool survivors with a loss to play first. */
function buildLosersBracket(
    winnersRounds: TournamentMatch[][],
    matches: TournamentMatch[],
    pool: number | null,
    poolSurvivors: TournamentMatch[] | null,
) {
    let round = 0
    const addRound = (size: number) => {
        round++
        const added: TournamentMatch[] = []
        for (let m = 1; m <= size; m++) added.push(makeMatch(`l-r${round}-m${m}`, 'losers', round, m, pool))
        matches.push(...added)
        return added
    }

    let survivors = poolSurvivors ?? addRound(winnersRounds[0].length / 2)
    if (!poolSurvivors) {
        winnersRounds[0].forEach((match, i) => linkLoserToNext(match, survivors[Math.floor(i / 2)], i % 2 === 0 ? 1 : 2))
    }

    const firstDrop = poolSurvivors ? 0 : 1
    for (let w = firstDrop; w < winnersRounds.length; w++) {
        const drops = winnersRounds[w]
        if (survivors.length > drops.length) {
            const halved = addRound(drops.length)
            survivors.forEach((match, i) => linkToNext(match, halved[Math.floor(i / 2)], i % 2 === 0 ? 1 : 2))
            survivors = halved
        }
        const next = addRound(drops.length)
        survivors.forEach((match, i) => linkToNext(match, next[i], 1))
        // Every other round drops in reverse, so players do not meet whoever just beat them.
        const isReversed = (w - firstDrop) % 2 === 0
        drops.forEach((match, i) => linkLoserToNext(match, next[isReversed ? drops.length - 1 - i : i], 2))
        survivors = next
    }
    return survivors[0]
}

/** Everyone plays everyone once. The first player stays put while the others rotate around them. */
function buildRoundRobin(participants: Participant[]) {
    const ring = participants.map(makeSlot)
    if (ring.length % 2 === 1) ring.push(makeSlot(null))

    const matches: TournamentMatch[] = []
    for (let round = 1; round < ring.length; round++) {
        let index = 0
        for (let i = 0; i < ring.length / 2; i++) {
            const [slot1, slot2] = [ring[i], ring[ring.length - 1 - i]]
            if (slot1.isBye || slot2.isBye) continue
            index++
            matches.push({ ...makeMatch(`rr-r${round}-m${index}`, 'round-robin', round, index), slot1, slot2, status: 'ready' })
        }
        ring.splice(1, 0, ring.pop()!)
    }
    return matches
}

export const POOL_SIZES = [8, 16, 32]

/** 0 when everyone fits in one pool, so there is just the one bracket. */
export function getPoolCount(players: number, format: TournamentFormat, poolSize: number | null | undefined): number {
    return !poolSize || format === 'round-robin' || players <= poolSize ? 0 : nextPowerOfTwo(players) / poolSize
}

const hasPools = (matches: TournamentMatch[]) => matches.some((m) => m.pool != null)

/** Whether players start here, instead of coming from an earlier match. */
export const isFirstMatch = (matches: TournamentMatch[], match: TournamentMatch) =>
    match.bracketType === 'winners' && match.round === 1 && (match.pool != null || !hasPools(matches))

/** A, B, … Z, AA, AB, … */
export const poolName = (pool: number): string =>
    (pool >= 26 ? poolName(Math.floor(pool / 26) - 1) : '') + String.fromCharCode(65 + (pool % 26))

/** Participants are given best seed first. With a pool size, a large field is split into pools that lead to a final bracket. */
export function generateBracket(participants: Participant[], format: TournamentFormat, poolSize: number | null = null): { matches: TournamentMatch[] } {
    if (!MAX_PLAYERS[format]) throw new Error(`Unknown format: ${format}`)
    if (participants.length < MIN_PLAYERS[format]) throw new Error(`This format needs at least ${MIN_PLAYERS[format]} players`)
    if (participants.length > MAX_PLAYERS[format]) throw new Error(`This format allows up to ${MAX_PLAYERS[format]} players`)

    if (format === 'round-robin') return { matches: buildRoundRobin(participants) }

    const matches: TournamentMatch[] = []
    const slots = standardSeedOrder(nextPowerOfTwo(participants.length)).map((seed) => makeSlot(participants[seed - 1]))
    const poolCount = getPoolCount(participants.length, format, poolSize)
    const isDouble = format === 'double-elim'
    const build = (size: number, pool: number | null, poolSurvivors: TournamentMatch[] | null = null) => {
        const winners = buildWinnersBracket(size, matches, pool)
        return { winners, losersFinal: isDouble ? buildLosersBracket(winners, matches, pool, poolSurvivors) : null }
    }

    const pools = Array.from({ length: poolCount }, (_, pool) => build(slots.length / poolCount, pool))
    const { winners, losersFinal } = poolCount
        ? build(poolCount, null, isDouble ? pools.map((pool) => pool.losersFinal!) : null)
        : build(slots.length, null)
    pools.forEach((pool, i) => {
        linkToNext(pool.winners[pool.winners.length - 1][0], winners[0][Math.floor(i / 2)], i % 2 === 0 ? 1 : 2)
    })
    if (losersFinal) {
        const grandFinal = makeMatch('gf1', 'grand-finals', 1, 1)
        matches.push(grandFinal)
        linkToNext(winners[winners.length - 1][0], grandFinal, 1)
        linkToNext(losersFinal, grandFinal, 2)
    }

    const firstMatches = poolCount ? pools.flatMap((pool) => pool.winners[0]) : winners[0]
    firstMatches.forEach((match, i) => {
        match.slot1 = slots[i * 2]
        match.slot2 = slots[i * 2 + 1]
    })
    for (const match of firstMatches) settleMatch(matches, match)
    return { matches }
}

/**
 * Best first. Level players are split by the matches between them, then by games won and lost, and share a rank if
 * that is level too. Disqualified players come last.
 */
export function getStandings(matches: TournamentMatch[], out: string[] = []) {
    const rows = new Map<string, Standing>()
    for (const match of matches) {
        for (const slot of [match.slot1, match.slot2]) {
            if (slot && slot.uid && !rows.has(slot.uid)) {
                rows.set(slot.uid, { uid: slot.uid, userName: slot.userName!, wins: 0, losses: 0, gamesWon: 0, gamesLost: 0, rank: 1 })
            }
        }
    }
    const played = matches.filter(isPlayed)
    for (const { slot1, slot2, winnerUid, loserUid, score } of played) {
        rows.get(winnerUid!)!.wins++
        rows.get(loserUid!)!.losses++
        if (!score) continue
        const [first, second] = [rows.get(slot1!.uid!)!, rows.get(slot2!.uid!)!]
        first.gamesWon += score[0]
        first.gamesLost += score[1]
        second.gamesWon += score[1]
        second.gamesLost += score[0]
    }

    const table = [...rows.values()]
    const winsAgainstLevel = new Map(
        table.map((row) => [
            row.uid,
            played.filter((m) => m.winnerUid === row.uid && rows.get(m.loserUid!)!.wins === row.wins).length,
        ])
    )
    const compare = (a: Standing, b: Standing) =>
        Number(out.includes(a.uid)) - Number(out.includes(b.uid)) ||
        b.wins - a.wins ||
        winsAgainstLevel.get(b.uid)! - winsAgainstLevel.get(a.uid)! ||
        b.gamesWon - b.gamesLost - (a.gamesWon - a.gamesLost)
    table.sort(compare)
    table.forEach((row, i) => {
        row.rank = i > 0 && compare(table[i - 1], row) === 0 ? table[i - 1].rank : i + 1
    })
    return table
}

function eliminationLabel(matches: TournamentMatch[], match: TournamentMatch) {
    if (match.pool != null) return `Eliminated in pool ${poolName(match.pool)}`
    if (hasPools(matches)) return 'Eliminated in the finals'
    if (match.bracketType === 'winners') return `Eliminated in winners round ${match.round}`
    if (match.bracketType === 'losers') return `Eliminated in losers round ${match.round}`
    return 'Eliminated'
}

function isDecided(matches: TournamentMatch[]) {
    if (matches.some((m) => m.bracketType === 'round-robin')) return matches.every(isPlayed)
    const final = matches.find((m) => m.id === 'gf2') || matches.find((m) => !m.nextMatchId)!
    return final.winnerUid !== null
}

/** Only for a bracket that is decided. */
export function getPlacements(matches: TournamentMatch[], out: string[] = []): Placement[] {
    return rankPlayers(matches, out).map((p) => (out.includes(p.uid) ? { uid: p.uid, placement: null, note: 'Disqualified' } : p))
}

function rankPlayers(matches: TournamentMatch[], out: string[]): Placement[] {
    if (matches[0].bracketType === 'round-robin') {
        return getStandings(matches, out).map(({ uid, rank }) => ({ uid, placement: rank }))
    }
    const final = matches.find((m) => m.id === 'gf2') || matches.find((m) => !m.nextMatchId)!
    const placements: Placement[] = [{ uid: final.winnerUid!, placement: 1 }]
    if (final.loserUid) placements.push({ uid: final.loserUid, placement: 2 })

    for (const match of matches) {
        // Losing a match that leads to the losers bracket does not put anyone out.
        if (!match.loserUid || match.nextLoserMatchId) continue
        const uid = match.loserUid
        if (!placements.some((p) => p.uid === uid)) placements.push({ uid, placement: null, note: eliminationLabel(matches, match) })
    }
    // Players who were replaced never lost, but still took part.
    for (const slot of matches.flatMap((m) => [m.slot1, m.slot2])) {
        if (slot && slot.uid && !placements.some((p) => p.uid === slot.uid)) {
            placements.push({ uid: slot.uid, placement: null, note: 'Eliminated' })
        }
    }
    return placements
}

export const BEST_OF = [1, 3, 5, 7]

/** How many games the match can take. Finals can be longer than the rest. */
export function getBestOf(tournament: Pick<Tournament, 'bestOf' | 'finalsBestOf'>, matches: TournamentMatch[], match: TournamentMatch) {
    const usual = tournament.bestOf ?? 1
    if (!tournament.finalsBestOf || match.bracketType === 'round-robin' || match.pool != null) return usual
    const isLastRound = !matches.some((m) => m.pool == null && m.bracketType === match.bracketType && m.round > match.round)
    return isLastRound || match.bracketType === 'grand-finals' ? tournament.finalsBestOf : usual
}

/** The most wins one player can have when the match has no set length. */
export const MAX_GAMES = 99

/** A score is the games won by slot 1 and slot 2. Without a set length, any score with a winner is fine. It can be left out, such as when someone did not show up. */
export function checkScore(match: TournamentMatch, winnerUid: string, score: unknown, bestOf: number): MatchScore | null {
    if (score == null) return null
    const isScore = Array.isArray(score) && score.length === 2 && score.every((games) => Number.isInteger(games) && games >= 0)
    const [won, lost]: number[] = !isScore ? [] : match.slot1?.uid === winnerUid ? score : [...score].reverse()
    if (bestOf === 1) {
        if (!(won > lost && won <= MAX_GAMES)) throw new Error(`The winner needs more games than the other player, up to ${MAX_GAMES}`)
        return score as MatchScore
    }
    const needed = Math.ceil(bestOf / 2)
    if (won !== needed || !(lost < needed)) throw new Error(`The winner needs ${needed} games in a best of ${bestOf}`)
    return score as MatchScore
}

export function advanceMatch(existingMatches: TournamentMatch[], matchId: string, winnerUid: string, score: MatchScore | null = null, out: string[] = []) {
    const matches = existingMatches.map((m) => ({ ...m }))
    const match = findMatch(matches, matchId)
    if (match.status !== 'ready') throw new Error(`Match ${matchId} is not ready to be reported (status: ${match.status})`)

    const winner = [match.slot1, match.slot2].find((slot) => slot && slot.uid && slot.uid === winnerUid)
    if (!winner) throw new Error(`${winnerUid} is not a participant in match ${matchId}`)
    match.score = score
    finishMatch(matches, match, winner, (winner === match.slot1 ? match.slot2 : match.slot1)!, 'reported')

    // Slot 1 of the grand final is the player who has not lost yet, so losing it leads to one more match.
    if (match.id === 'gf1' && winner === match.slot2) {
        matches.push({ ...makeMatch('gf2', 'grand-finals', 2, 1), slot1: match.slot1, slot2: match.slot2, status: 'ready' })
    }

    return withForfeits(matches, out)
}

/** Players who are out lose every match they are in, as soon as it has an opponent for them. */
function withForfeits(matches: TournamentMatch[], out: string[]) {
    const isOut = (slot: TournamentMatchSlot | null) => !!slot && !!slot.uid && out.includes(slot.uid)
    for (;;) {
        const match = matches.find((m) => m.status === 'ready' && (isOut(m.slot1) || isOut(m.slot2)))
        if (!match) break
        const [winner, loser] = isOut(match.slot2) ? [match.slot1!, match.slot2!] : [match.slot2!, match.slot1!]
        match.forfeit = true
        finishMatch(matches, match, winner, loser, 'reported')
    }
    const completed = isDecided(matches)
    return { matches, completed, placements: completed ? getPlacements(matches, out) : null }
}

/** Takes back forfeits, except those that a later result depends on. */
function undoForfeits(matches: TournamentMatch[]) {
    for (let changed = true; changed; ) {
        changed = false
        for (const { id } of matches.filter((m) => m.forfeit)) {
            const attempt = matches.map((m) => ({ ...m }))
            const match = findMatch(attempt, id)
            try {
                clearResult(attempt, match)
            } catch {
                continue
            }
            match.status = 'ready'
            matches = attempt
            changed = true
        }
    }
    return matches
}

/** Gives a player's places and results to someone else, or to the same player under a new name. */
export function replacePlayer(matches: TournamentMatch[], uid: string, player: Participant) {
    const inSlot = (slot: TournamentMatchSlot | null) => (slot && slot.uid === uid ? makeSlot(player) : slot)
    const inResult = (other: string | null) => (other === uid ? player.uid : other)
    return matches.map((m) => ({
        ...m,
        slot1: inSlot(m.slot1),
        slot2: inSlot(m.slot2),
        winnerUid: inResult(m.winnerUid),
        loserUid: inResult(m.loserUid),
    }))
}

/** `out` are the players who were disqualified before. */
export function disqualifyPlayer(existingMatches: TournamentMatch[], uid: string, out: string[]) {
    if (out.includes(uid) || !isStillIn(existingMatches, uid)) throw new Error('This player is already out')
    return withForfeits(existingMatches.map((m) => ({ ...m })), [...out, uid])
}

export function bringBackPlayer(existingMatches: TournamentMatch[], uid: string, out: string[]) {
    if (!out.includes(uid)) throw new Error('This player was not disqualified')
    const matches = undoForfeits(existingMatches.map((m) => ({ ...m })))
    if (matches.some((m) => m.forfeit && m.loserUid === uid)) {
        throw new Error('An opponent who got through has played on, so undo that result first')
    }
    return withForfeits(matches, out.filter((other) => other !== uid))
}

export function hasPlayed(matches: TournamentMatch[], uid: string) {
    return matches.some((m) => isPlayed(m) && (m.slot1?.uid === uid || m.slot2?.uid === uid))
}

const hasPlayer = (match: TournamentMatch, uid: string) => [match.slot1, match.slot2].some((slot) => slot && slot.uid === uid)

/** Whether the player still has a match to play. A bye only counts until they have played. */
export function isStillIn(matches: TournamentMatch[], uid: string) {
    const played = hasPlayed(matches, uid)
    return matches.some((m) => hasPlayer(m, uid) && !isPlayed(m) && !(played && m.status === 'bye'))
}

/** Trades the places of two players in every match still to come. What they already played stays as it was. */
function swapPlayers(matches: TournamentMatch[], a: Participant, b: Participant) {
    const keepByes = hasPlayed(matches, a.uid) || hasPlayed(matches, b.uid)
    const swap = (slot: TournamentMatchSlot | null) =>
        slot && slot.uid === a.uid ? makeSlot(b) : slot && slot.uid === b.uid ? makeSlot(a) : slot
    return matches.map((m) => {
        if (isPlayed(m) || (keepByes && m.status === 'bye')) return m
        const [slot1, slot2] = [swap(m.slot1), swap(m.slot2)]
        return { ...m, slot1, slot2, winnerUid: m.status === 'bye' ? slot1!.uid || slot2!.uid : m.winnerUid }
    })
}

/** The results that would bring a player to an undecided place, or null if they cannot get there. */
function findPath(matches: TournamentMatch[], uid: string, matchId: string, slotNum: SlotNumber): { matchId: string; wins: boolean }[] | null {
    const wins = matches.find((m) => m.nextMatchId === matchId && m.nextMatchSlot === slotNum)
    const feeder = wins || matches.find((m) => m.nextLoserMatchId === matchId && m.nextLoserMatchSlot === slotNum)
    if (!feeder) return null
    const step = { matchId: feeder.id, wins: feeder === wins }
    if (hasPlayer(feeder, uid)) return [step]
    for (const n of ([1, 2] as const)) {
        const path = feeder[slotKey(n)] ? null : findPath(matches, uid, feeder.id, n)
        if (path) return [...path, step]
    }
    return null
}

function movePlayerForward(matches: TournamentMatch[], player: Participant, matchId: string, slotNum: SlotNumber) {
    const path = findPath(matches, player.uid, matchId, slotNum)
    if (!path) throw new Error(`${player.userName} cannot get to that place from where they are`)
    for (const step of path) {
        const match = findMatch(matches, step.matchId)
        if (match.status !== 'ready') throw new Error(`${player.userName} has no opponent yet`)
        const opponent = match.slot1!.uid === player.uid ? match.slot2 : match.slot1
        matches = advanceMatch(matches, match.id, step.wins ? player.uid : opponent!.uid!).matches
    }
    return matches
}

/** Changes a first round match that may have let a player through without playing. */
function refillMatch(matches: TournamentMatch[], match: TournamentMatch, field: 'slot1' | 'slot2', player: Participant | null) {
    if (match.status === 'bye') clearResult(matches, match)
    match.status = 'pending'
    match[field] = makeSlot(player)
    settleMatch(matches, match)
}

/**
 * Puts a player in any place of a match that was not played yet: they swap with whoever is there, move forward to a
 * place that is not decided, or take an empty one. No participant empties a first round place.
 */
export function assignSlot(
    existingMatches: TournamentMatch[],
    matchId: string,
    slotNum: SlotNumber,
    participant: Participant | null,
    canReport = true,
    out: string[] = [],
) {
    const current = existingMatches.find((m) => m.id === matchId)?.[slotKey(slotNum)]
    if ([participant, current].some((player) => player?.uid && out.includes(player.uid))) {
        throw new Error('Disqualified players cannot be moved')
    }
    return { matches: withForfeits(placePlayer(existingMatches, matchId, slotNum, participant, canReport), out).matches }
}

function placePlayer(
    existingMatches: TournamentMatch[],
    matchId: string,
    slotNum: SlotNumber,
    participant: Participant | null,
    canReport: boolean,
): TournamentMatch[] {
    const matches = existingMatches.map((m) => ({ ...m }))
    const target = findMatch(matches, matchId)
    const field = slotKey(slotNum)
    const current = target[field]
    const firstRound = matches.filter((m) => isFirstMatch(matches, m))
    const isFirstRound = firstRound.includes(target)
    if (target.bracketType === 'round-robin') throw new Error('Players cannot be moved in a round robin')
    if (isPlayed(target)) throw new Error('This match has already been played')
    if (participant && current && current.uid === participant.uid) return matches

    if (participant) {
        const played = hasPlayed(matches, participant.uid)
        const stillIn = isStillIn(matches, participant.uid)
        if (played && !stillIn) throw new Error(`${participant.userName} is already out`)
        if (!current) {
            if (!canReport) throw new Error('Players can only move forward while the tournament is in progress')
            return movePlayerForward(matches, participant, matchId, slotNum)
        }
        if (target.status === 'bye' && (played || (current.uid && hasPlayed(matches, current.uid)))) {
            throw new Error('Someone who has already played cannot go back to this place')
        }
        if (current.uid) return swapPlayers(matches, current as Participant, participant)
    }

    if (!isFirstRound || !current) throw new Error('Only first round places can be changed like that')
    const other = target[slotKey(slotNum === 1 ? 2 : 1)]
    if (!participant && !other!.uid) throw new Error('A match needs at least one player')

    const source = participant && firstRound.find((m) => hasPlayer(m, participant.uid))
    if (source === target) return swapSides(matches, target)
    if (participant && !source && isStillIn(matches, participant.uid)) {
        throw new Error(`${participant.userName} was moved ahead, so swap them with another player instead`)
    }
    if (source) {
        if (isPlayed(source)) throw new Error('Someone who has already played cannot go back to this place')
        refillMatch(matches, source, source.slot1!.uid === participant!.uid ? 'slot1' : 'slot2', null)
    }
    refillMatch(matches, target, field, participant)
    if (isDecided(matches)) throw new Error('A bracket needs at least 2 players')
    return matches
}

function swapSides(matches: TournamentMatch[], match: TournamentMatch) {
    return matches.map((m) => (m === match ? { ...m, slot1: m.slot2, slot2: m.slot1 } : m))
}

/** Empties a place filled by an earlier match, undoing any match that only passed its player on. */
function clearSlot(matches: TournamentMatch[], matchId: string, slotNum: SlotNumber | null, uid: string | null) {
    const match = findMatch(matches, matchId)
    if (isPlayed(match)) throw new Error('The next match has already been played, so this result cannot be changed')
    if (match[slotKey(slotNum)]!.uid !== uid) throw new Error('Players were moved after this match, so move them back first')
    if (match.status === 'bye') clearResult(matches, match)
    match[slotKey(slotNum)] = null
    match.status = 'pending'
}

function clearResult(matches: TournamentMatch[], match: TournamentMatch) {
    if (match.nextMatchId) clearSlot(matches, match.nextMatchId, match.nextMatchSlot, match.winnerUid)
    if (match.nextLoserMatchId) clearSlot(matches, match.nextLoserMatchId, match.nextLoserMatchSlot, match.loserUid)
    match.winnerUid = null
    match.loserUid = null
    match.score = null
    delete match.forfeit
}

/** Whether someone who came out of this match went on to win by forfeit. */
function leadsToForfeit(matches: TournamentMatch[], match: TournamentMatch): boolean {
    return [match.nextMatchId, match.nextLoserMatchId].some((id) => {
        const next = id && findMatch(matches, id)
        return !!next && (!!next.forfeit || (next.status === 'bye' && leadsToForfeit(matches, next)))
    })
}

export function revertMatch(existingMatches: TournamentMatch[], matchId: string, out: string[] = []) {
    if (existingMatches.some((m) => m.id === matchId && m.forfeit)) {
        throw new Error('This player was disqualified, so bring them back instead')
    }
    let matches = existingMatches.map((m) => ({ ...m }))
    if (leadsToForfeit(matches, findMatch(matches, matchId))) matches = undoForfeits(matches)
    const match = findMatch(matches, matchId)
    if (!isPlayed(match)) throw new Error(`Match ${matchId} has not been reported and cannot be reverted`)

    if (match.id === 'gf1') {
        if (matches.some((m) => m.id === 'gf2' && isPlayed(m))) {
            throw new Error('The next match has already been played, so this result cannot be changed')
        }
        matches = matches.filter((m) => m.id !== 'gf2')
    }
    clearResult(matches, match)
    match.status = 'ready'
    return { matches: withForfeits(matches, out).matches, wasFinal: isDecided(existingMatches) }
}
