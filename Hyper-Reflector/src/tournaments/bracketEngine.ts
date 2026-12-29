import type { TournamentFormat, TournamentMatch, TournamentMatchSlot } from '../types'

// Copy of the backend's src/express-server/tournamentEngine.js. Change both together: `npm test` compares them.

type SlotNumber = 1 | 2
export type Participant = { uid: string; userName: string }
type Placement = { uid: string | null; placement: number | null; note?: string }

function nextPowerOfTwo(n: number) {
    let p = 1
    while (p < n) p *= 2
    return p
}

function isPowerOfTwo(n: number) {
    return n > 0 && (n & (n - 1)) === 0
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

function makeSlot(participant: Participant | TournamentMatchSlot | null): TournamentMatchSlot {
    if (!participant) return { uid: null, userName: null, isBye: true }
    return { uid: participant.uid, userName: participant.userName, isBye: false }
}

function findMatch(matches: TournamentMatch[], id: string) {
    const m = matches.find((x) => x.id === id)
    if (!m) throw new Error(`Unknown match id: ${id}`)
    return m
}

function fillSlot(matches: TournamentMatch[], matchId: string, slotNum: SlotNumber | null, slotData: TournamentMatchSlot) {
    const match = findMatch(matches, matchId)
    if (slotNum === 1) match.slot1 = slotData
    else match.slot2 = slotData

    if (match.slot1 && match.slot2) {
        if (match.slot1.isBye && !match.slot2.isBye) {
            resolveMatch(matches, matchId, match.slot2.uid, { auto: true })
        } else if (match.slot2.isBye && !match.slot1.isBye) {
            resolveMatch(matches, matchId, match.slot1.uid, { auto: true })
        } else if (!match.slot1.isBye && !match.slot2.isBye) {
            match.status = 'ready'
        }
    }
}

function resolveMatch(matches: TournamentMatch[], matchId: string, winnerUid: string | null, opts: { auto?: boolean } = {}) {
    const match = findMatch(matches, matchId)
    if (match.status === 'reported' || match.status === 'bye') {
        throw new Error(`Match ${matchId} has already been resolved`)
    }
    const slot1IsWinner = match.slot1 && match.slot1.uid === winnerUid
    const slot2IsWinner = match.slot2 && match.slot2.uid === winnerUid
    if (!slot1IsWinner && !slot2IsWinner) {
        throw new Error(`${winnerUid} is not a participant in match ${matchId}`)
    }
    const winnerSlot = slot1IsWinner ? match.slot1 : match.slot2
    const loserSlot = slot1IsWinner ? match.slot2 : match.slot1

    match.winnerUid = winnerUid
    match.loserUid = loserSlot && !loserSlot.isBye ? loserSlot.uid : null
    match.status = opts.auto ? 'bye' : 'reported'

    if (match.nextMatchId) {
        fillSlot(matches, match.nextMatchId, match.nextMatchSlot, makeSlot(winnerSlot))
    }
    if (match.nextLoserMatchId && match.loserUid) {
        fillSlot(matches, match.nextLoserMatchId, match.nextLoserMatchSlot, makeSlot(loserSlot))
    }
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
    const bracketSize = slots.length
    const numRounds = Math.log2(bracketSize)
    const rounds: TournamentMatch[][] = []
    let prevRound: TournamentMatch[] | null = null

    for (let r = 1; r <= numRounds; r++) {
        const matchesInRound = bracketSize / Math.pow(2, r)
        const round: TournamentMatch[] = []
        for (let m = 1; m <= matchesInRound; m++) {
            const match = makeMatch(`w-r${r}-m${m}`, 'winners', r, m)
            round.push(match)
            matches.push(match)
        }
        if (r === 1) {
            for (let m = 0; m < round.length; m++) {
                round[m].slot1 = slots[m * 2]
                round[m].slot2 = slots[m * 2 + 1]
            }
        } else if (prevRound) {
            for (let m = 0; m < prevRound.length; m++) {
                const targetIdx = Math.floor(m / 2)
                const slotNum = m % 2 === 0 ? 1 : 2
                linkToNext(prevRound[m], round[targetIdx], slotNum)
            }
        }
        rounds.push(round)
        prevRound = round
    }
    return { rounds }
}

function buildLosersBracket(winnersRounds: TournamentMatch[][], matches: TournamentMatch[]) {
    const k = winnersRounds.length
    if (k < 2) return { rounds: [], champion: null }

    const rounds: TournamentMatch[][] = []
    let lrIndex = 1
    let wbRoundIndex = 0

    const wr1 = winnersRounds[0]
    let survivors: TournamentMatch[] = []
    let round: TournamentMatch[] = []
    for (let m = 0; m < wr1.length / 2; m++) {
        const match = makeMatch(`l-r${lrIndex}-m${m + 1}`, 'losers', lrIndex, m + 1)
        matches.push(match)
        round.push(match)
        linkLoserToNext(wr1[m * 2], match, 1)
        linkLoserToNext(wr1[m * 2 + 1], match, 2)
    }
    rounds.push(round)
    survivors = round
    wbRoundIndex = 1
    lrIndex++

    while (wbRoundIndex < k || survivors.length > 1) {
        const freshDrops = wbRoundIndex < k ? winnersRounds[wbRoundIndex] : null
                const nextRound: TournamentMatch[] = []

        if (freshDrops && freshDrops.length === survivors.length) {
            for (let i = 0; i < survivors.length; i++) {
                const match = makeMatch(`l-r${lrIndex}-m${i + 1}`, 'losers', lrIndex, i + 1)
                matches.push(match)
                nextRound.push(match)
                linkToNext(survivors[i], match, 1)
                linkLoserToNext(freshDrops[i], match, 2)
            }
            wbRoundIndex++
        } else {
            for (let i = 0; i < survivors.length / 2; i++) {
                const match = makeMatch(`l-r${lrIndex}-m${i + 1}`, 'losers', lrIndex, i + 1)
                matches.push(match)
                nextRound.push(match)
                linkToNext(survivors[i * 2], match, 1)
                linkToNext(survivors[i * 2 + 1], match, 2)
            }
        }

        rounds.push(nextRound)
        survivors = nextRound
        lrIndex++
    }

    return { rounds, champion: survivors[0] }
}

export function generateBracket(participants: Participant[], format: TournamentFormat) {
    if (!Array.isArray(participants) || participants.length < 2) {
        throw new Error('At least 2 participants are required')
    }
    if (format !== 'single-elim' && format !== 'double-elim') {
        throw new Error(`Unknown format: ${format}`)
    }
    if (format === 'double-elim' && participants.length < 4) {
        throw new Error('Double elimination needs at least 4 players')
    }
    if (format === 'double-elim' && !isPowerOfTwo(participants.length)) {
        throw new Error('Double elimination requires a power-of-2 participant count in this version — byes are single-elimination only for now.')
    }

    const bracketSize = nextPowerOfTwo(participants.length)
    const seedOrder = standardSeedOrder(bracketSize)
    const slots = seedOrder.map((seedNum) => makeSlot(participants[seedNum - 1] || null))

    const matches: TournamentMatch[] = []
    const { rounds: winnersRounds } = buildWinnersBracket(slots, matches)
    const winnersFinal = winnersRounds[winnersRounds.length - 1][0]

    if (format === 'double-elim') {
        const { champion: losersChampion } = buildLosersBracket(winnersRounds, matches)
        const gf1 = makeMatch('gf1', 'grand-finals', 1, 1)
        matches.push(gf1)
        linkToNext(winnersFinal, gf1, 1)
        if (losersChampion) linkToNext(losersChampion, gf1, 2)
    }

    let changed = true
    while (changed) {
        changed = false
        for (const match of matches) {
            if (match.status !== 'pending') continue
            if (match.slot1 && match.slot2) {
                if (match.slot1.isBye && !match.slot2.isBye) {
                    resolveMatch(matches, match.id, match.slot2.uid, { auto: true })
                    changed = true
                } else if (match.slot2.isBye && !match.slot1.isBye) {
                    resolveMatch(matches, match.id, match.slot1.uid, { auto: true })
                    changed = true
                } else if (!match.slot1.isBye && !match.slot2.isBye) {
                    match.status = 'ready'
                }
            }
        }
    }

    return { format, bracketSize, matches }
}

function eliminationLabel(match: TournamentMatch) {
    if (match.bracketType === 'winners') return `Eliminated in winners round ${match.round}`
    if (match.bracketType === 'losers') return `Eliminated in losers round ${match.round}`
    return 'Eliminated'
}

export function advanceMatch(existingMatches: TournamentMatch[], matchId: string, winnerUid: string) {
    const matches = existingMatches.map((m) => ({ ...m }))
    const match = findMatch(matches, matchId)
    if (match.status !== 'ready') {
        throw new Error(`Match ${matchId} is not ready to be reported (status: ${match.status})`)
    }

    resolveMatch(matches, matchId, winnerUid)

    if (match.bracketType === 'grand-finals' && match.id === 'gf1') {
        const winnersFinalist = existingMatches.find((m) => m.nextMatchId === 'gf1' && m.nextMatchSlot === 1)
        const isResetNeeded = winnersFinalist && winnersFinalist.winnerUid !== winnerUid
        if (isResetNeeded) {
            const gf2 = makeMatch('gf2', 'grand-finals', 2, 1)
            gf2.slot1 = match.slot1
            gf2.slot2 = match.slot2
            gf2.status = 'ready'
            matches.push(gf2)
            return { matches, completed: false, placements: null }
        }
    }

    const isDoubleElim = matches.some((m) => m.bracketType === 'grand-finals')
    const isFinal = isDoubleElim ? match.id === 'gf1' || match.id === 'gf2' : !match.nextMatchId
    if (!isFinal) {
        return { matches, completed: false, placements: null }
    }

    const championUid = match.winnerUid
    const runnerUpUid = match.loserUid
    const placements: Placement[] = [{ uid: championUid, placement: 1 }]
    if (runnerUpUid) placements.push({ uid: runnerUpUid, placement: 2 })

    const placed = new Set(placements.map((p) => p.uid))
    for (const m of matches) {
        if (m.loserUid && !placed.has(m.loserUid) && m.status !== 'pending') {
            placements.push({ uid: m.loserUid, placement: null, note: eliminationLabel(m) })
            placed.add(m.loserUid)
        }
    }

    return { matches, completed: true, placements }
}

export function assignSlot(existingMatches: TournamentMatch[], matchId: string, slotNum: SlotNumber, participant: Participant | null) {
    const matches = existingMatches.map((m) => ({ ...m }))
    const target = findMatch(matches, matchId)
    const targetField = slotNum === 1 ? 'slot1' : 'slot2'
    const firstRound = matches.filter((m) => m.bracketType === 'winners' && m.round === 1)

    if (!firstRound.includes(target)) {
        throw new Error('Only winners-bracket round-1 slots can be reassigned')
    }
    if (target.status === 'reported' || target.status === 'bye') {
        throw new Error('This match has already been played and can no longer be reassigned')
    }
    if (!participant && matches.some((m) => m.bracketType === 'grand-finals')) {
        throw new Error('Double elimination slots cannot be left empty')
    }

    const changed = new Set([target])
    if (participant) {
        for (const match of firstRound) {
            for (const field of ['slot1', 'slot2'] as const) {
                if (match[field]?.uid !== participant.uid || (match === target && field === targetField)) continue
                if (match.status === 'reported' || match.status === 'bye') {
                    throw new Error('That player has already played and can no longer be moved')
                }
                match[field] = target[targetField]
                changed.add(match)
            }
        }
    }
    target[targetField] = makeSlot(participant)

    for (const match of changed) {
        if (!match.slot1?.uid && !match.slot2?.uid) throw new Error('A match needs at least one player')
        if (match.slot1 && match.slot2) match.status = 'ready'
    }
    return { matches, changed: [...changed] }
}

export function revertMatch(existingMatches: TournamentMatch[], matchId: string) {
    const matches = existingMatches.map((m) => ({ ...m }))
    const match = findMatch(matches, matchId)
    if (match.status !== 'reported') {
        throw new Error(`Match ${matchId} has not been reported and cannot be reverted`)
    }

    const next = match.nextMatchId ? findMatch(matches, match.nextMatchId) : null
    if (next && (next.status === 'reported' || next.status === 'bye')) {
        throw new Error('The next match has already been played — cannot revert')
    }
    const nextLoser = match.nextLoserMatchId ? findMatch(matches, match.nextLoserMatchId) : null
    if (nextLoser && (nextLoser.status === 'reported' || nextLoser.status === 'bye')) {
        throw new Error('The next match has already been played — cannot revert')
    }
    if (match.id === 'gf1' && matches.some((m) => m.id === 'gf2')) {
        throw new Error('Grand Finals has already moved to a bracket reset — cannot revert')
    }

    const isDoubleElim = matches.some((m) => m.bracketType === 'grand-finals')
    const wasFinal = isDoubleElim ? match.id === 'gf1' || match.id === 'gf2' : !match.nextMatchId

    match.winnerUid = null
    match.loserUid = null
    match.status = 'ready'

    if (next) {
        next[match.nextMatchSlot === 1 ? 'slot1' : 'slot2'] = null
        if (next.status === 'ready') next.status = 'pending'
    }
    if (nextLoser) {
        nextLoser[match.nextLoserMatchSlot === 1 ? 'slot1' : 'slot2'] = null
        if (nextLoser.status === 'ready') nextLoser.status = 'pending'
    }

    return { matches, wasFinal }
}
