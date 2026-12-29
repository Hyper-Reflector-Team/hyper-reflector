import { parseMatchData } from '../utils/matchParser'
import { buildCondensedMatchPayload } from '../utils/matchUtils'

// The last game's stats file can arrive just after the emulator closes.
const LATE_STATS_MS = 15_000

export type MatchReport = {
    matchId: string
    ticket: string
    gameName?: string
    gamesPlayed: number
    lastMatchUuid?: string
    endedAt?: number
}

export type GameResult = {
    ticket: string
    game: number
    matchData: { raw: string }
}

export function createMatchReport(matchId: string, ticket: string, gameName?: string): MatchReport {
    return { matchId, ticket, gameName, gamesPlayed: 0 }
}

export function currentMatchReport(
    report: MatchReport | null,
    activeMatchId: string | null,
    now = Date.now()
): MatchReport | null {
    if (!report || report.matchId !== activeMatchId) return null
    if (report.endedAt !== undefined && now - report.endedAt > LATE_STATS_MS) return null
    return report
}

// Both players number games independently, so every finished game has to advance the
// count, even one whose stats turn out to be unusable.
export function recordGame(report: MatchReport, rawStats: string | null | undefined): GameResult | null {
    const parsed = parseMatchData(rawStats)
    const payload = parsed ? buildCondensedMatchPayload(parsed) : null
    if (payload?.matchUuid) {
        if (payload.matchUuid === report.lastMatchUuid) return null
        report.lastMatchUuid = payload.matchUuid
    }
    report.gamesPlayed += 1
    if (!payload?.winner) return null
    return { ticket: report.ticket, game: report.gamesPlayed, matchData: { raw: JSON.stringify(payload) } }
}
