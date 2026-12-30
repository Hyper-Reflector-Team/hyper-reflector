import type { TournamentFormat, TournamentMatch, TournamentMatchSlot } from '../types'

// Copy of the backend's src/express-server/tournamentEngine.js. Change both together: `npm test` compares them.

type SlotNumber = 1 | 2
export type Participant = { uid: string; userName: string }
export type Placement = { uid: string; placement: number | null; note?: string }
export type Standing = { uid: string; userName: string; wins: number; losses: number; rank: number }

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

function makeMatch(id: string, bracketType: TournamentMatch['bracketType'], round: number, matchIndex: number): TournamentMatch {
    return {
        id,
        bracketType,
        round,
        matchIndex,
        slot1: null,
        slot2: null,
        winnerUid: null,
        loserUid: null,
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

function buildWinnersBracket(slots: TournamentMatchSlot[], matches: TournamentMatch[]) {
    const rounds: TournamentMatch[][] = []
    for (let r = 1; slots.length / Math.pow(2, r) >= 1; r++) {
        const round: TournamentMatch[] = []
        for (let m = 1; m <= slots.length / Math.pow(2, r); m++) round.push(makeMatch(`w-r${r}-m${m}`, 'winners', r, m))
        matches.push(...round)
        if (r > 1) rounds[r - 2].forEach((match, i) => linkToNext(match, round[Math.floor(i / 2)], i % 2 === 0 ? 1 : 2))
        rounds.push(round)
    }
    rounds[0].forEach((match, i) => {
        match.slot1 = slots[i * 2]
        match.slot2 = slots[i * 2 + 1]
    })
    return rounds
}

function buildLosersBracket(winnersRounds: TournamentMatch[][], matches: TournamentMatch[]) {
    let round = 0
    const addRound = (size: number) => {
        round++
        const added: TournamentMatch[] = []
        for (let m = 1; m <= size; m++) added.push(makeMatch(`l-r${round}-m${m}`, 'losers', round, m))
        matches.push(...added)
        return added
    }

    let survivors = addRound(winnersRounds[0].length / 2)
    winnersRounds[0].forEach((match, i) => linkLoserToNext(match, survivors[Math.floor(i / 2)], i % 2 === 0 ? 1 : 2))

    for (let w = 1; w < winnersRounds.length; w++) {
        const drops = winnersRounds[w]
        if (survivors.length > drops.length) {
            const halved = addRound(drops.length)
            survivors.forEach((match, i) => linkToNext(match, halved[Math.floor(i / 2)], i % 2 === 0 ? 1 : 2))
            survivors = halved
        }
        const next = addRound(drops.length)
        survivors.forEach((match, i) => linkToNext(match, next[i], 1))
        // Every other round drops in reverse, so players do not meet whoever just beat them.
        drops.forEach((match, i) => linkLoserToNext(match, next[w % 2 === 1 ? drops.length - 1 - i : i], 2))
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

/** Participants are given best seed first. */
export function generateBracket(participants: Participant[], format: TournamentFormat): { matches: TournamentMatch[] } {
    if (!MAX_PLAYERS[format]) throw new Error(`Unknown format: ${format}`)
    if (participants.length < MIN_PLAYERS[format]) throw new Error(`This format needs at least ${MIN_PLAYERS[format]} players`)
    if (participants.length > MAX_PLAYERS[format]) throw new Error(`This format allows up to ${MAX_PLAYERS[format]} players`)

    if (format === 'round-robin') return { matches: buildRoundRobin(participants) }

    const matches: TournamentMatch[] = []
    const slots = standardSeedOrder(nextPowerOfTwo(participants.length)).map((seed) => makeSlot(participants[seed - 1]))
    const winnersRounds = buildWinnersBracket(slots, matches)

    if (format === 'double-elim') {
        const losersFinal = buildLosersBracket(winnersRounds, matches)
        const grandFinal = makeMatch('gf1', 'grand-finals', 1, 1)
        matches.push(grandFinal)
        linkToNext(winnersRounds[winnersRounds.length - 1][0], grandFinal, 1)
        linkToNext(losersFinal, grandFinal, 2)
    }

    for (const match of winnersRounds[0]) settleMatch(matches, match)
    return { matches }
}

/**
 * Best first. Level players are split by the matches between them, and share a rank if that is level too.
 */
export function getStandings(matches: TournamentMatch[]) {
    const rows = new Map<string, Standing>()
    for (const match of matches) {
        for (const slot of [match.slot1, match.slot2]) {
            if (slot && slot.uid && !rows.has(slot.uid)) {
                rows.set(slot.uid, { uid: slot.uid, userName: slot.userName!, wins: 0, losses: 0, rank: 1 })
            }
        }
    }
    const played = matches.filter(isPlayed)
    for (const { winnerUid, loserUid } of played) {
        rows.get(winnerUid!)!.wins++
        rows.get(loserUid!)!.losses++
    }

    const table = [...rows.values()]
    const winsAgainstLevel = new Map(
        table.map((row) => [
            row.uid,
            played.filter((m) => m.winnerUid === row.uid && rows.get(m.loserUid!)!.wins === row.wins).length,
        ])
    )
    const compare = (a: Standing, b: Standing) =>
        b.wins - a.wins || winsAgainstLevel.get(b.uid)! - winsAgainstLevel.get(a.uid)!
    table.sort(compare)
    table.forEach((row, i) => {
        row.rank = i > 0 && compare(table[i - 1], row) === 0 ? table[i - 1].rank : i + 1
    })
    return table
}

function eliminationLabel(match: TournamentMatch) {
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
export function getPlacements(matches: TournamentMatch[]): Placement[] {
    if (matches[0].bracketType === 'round-robin') {
        return getStandings(matches).map(({ uid, rank }) => ({ uid, placement: rank }))
    }
    const final = matches.find((m) => m.id === 'gf2') || matches.find((m) => !m.nextMatchId)!
    const placements: Placement[] = [{ uid: final.winnerUid!, placement: 1 }]
    if (final.loserUid) placements.push({ uid: final.loserUid, placement: 2 })

    const lastLoss = new Map<string, TournamentMatch>()
    for (const match of matches) if (match.loserUid) lastLoss.set(match.loserUid, match)
    for (const [uid, match] of lastLoss) {
        if (!placements.some((p) => p.uid === uid)) placements.push({ uid, placement: null, note: eliminationLabel(match) })
    }
    // Players who were replaced never lost, but still took part.
    for (const slot of matches.flatMap((m) => [m.slot1, m.slot2])) {
        if (slot && slot.uid && !placements.some((p) => p.uid === slot.uid)) {
            placements.push({ uid: slot.uid, placement: null, note: 'Eliminated' })
        }
    }
    return placements
}

export function advanceMatch(existingMatches: TournamentMatch[], matchId: string, winnerUid: string) {
    const matches = existingMatches.map((m) => ({ ...m }))
    const match = findMatch(matches, matchId)
    if (match.status !== 'ready') throw new Error(`Match ${matchId} is not ready to be reported (status: ${match.status})`)

    const winner = [match.slot1, match.slot2].find((slot) => slot && slot.uid && slot.uid === winnerUid)
    if (!winner) throw new Error(`${winnerUid} is not a participant in match ${matchId}`)
    finishMatch(matches, match, winner, (winner === match.slot1 ? match.slot2 : match.slot1)!, 'reported')

    // Slot 1 of the grand final is the player who has not lost yet, so losing it leads to one more match.
    if (match.id === 'gf1' && winner === match.slot2) {
        matches.push({ ...makeMatch('gf2', 'grand-finals', 2, 1), slot1: match.slot1, slot2: match.slot2, status: 'ready' })
    }

    const completed = isDecided(matches)
    return { matches, completed, placements: completed ? getPlacements(matches) : null }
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
) {
    const matches = existingMatches.map((m) => ({ ...m }))
    const target = findMatch(matches, matchId)
    const field = slotKey(slotNum)
    const current = target[field]
    const firstRound = matches.filter((m) => m.bracketType === 'winners' && m.round === 1)
    const isFirstRound = firstRound.includes(target)
    if (target.bracketType === 'round-robin') throw new Error('Players cannot be moved in a round robin')
    if (isPlayed(target)) throw new Error('This match has already been played')
    if (participant && current && current.uid === participant.uid) return { matches }

    if (participant) {
        const played = hasPlayed(matches, participant.uid)
        const stillIn = isStillIn(matches, participant.uid)
        if (played && !stillIn) throw new Error(`${participant.userName} is already out`)
        if (!current) {
            if (!canReport) throw new Error('Players can only move forward while the tournament is in progress')
            return { matches: movePlayerForward(matches, participant, matchId, slotNum) }
        }
        if (target.status === 'bye' && (played || (current.uid && hasPlayed(matches, current.uid)))) {
            throw new Error('Someone who has already played cannot go back to this place')
        }
        if (current.uid) return { matches: swapPlayers(matches, current as Participant, participant) }
    }

    if (!isFirstRound || !current) throw new Error('Only first round places can be changed like that')
    const other = target[slotKey(slotNum === 1 ? 2 : 1)]
    if (!participant && !other!.uid) throw new Error('A match needs at least one player')

    const source = participant && firstRound.find((m) => hasPlayer(m, participant.uid))
    if (source === target) return { matches: swapSides(matches, target) }
    if (participant && !source && isStillIn(matches, participant.uid)) {
        throw new Error(`${participant.userName} was moved ahead, so swap them with another player instead`)
    }
    if (source) {
        if (isPlayed(source)) throw new Error('Someone who has already played cannot go back to this place')
        refillMatch(matches, source, source.slot1!.uid === participant!.uid ? 'slot1' : 'slot2', null)
    }
    refillMatch(matches, target, field, participant)
    if (isDecided(matches)) throw new Error('A bracket needs at least 2 players')
    return { matches }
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
}

export function revertMatch(existingMatches: TournamentMatch[], matchId: string) {
    let matches = existingMatches.map((m) => ({ ...m }))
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
    return { matches, wasFinal: isDecided(existingMatches) }
}
