import { listen } from '@tauri-apps/api/event'
import type { RelayLogin } from '../external-api/relay'
import { isTauriEnv } from '../utils/pathSettings'

/** The server's recording of a match. Missing when the match isn't recorded. */
export type MatchRecording = { port: number; sessionId: number }

export type MatchStart = {
    matchId: string
    ticket: string
    opponentUid: string
    playerSlot: 0 | 1
    playerUid?: string
    serverHost?: string
    serverPort?: number
    gameName?: string
    hasGuest: boolean
    /** Only for codes: both players chose it, or one has no account. Everything else goes through Cloudflare. */
    isDirect: boolean
    relay?: RelayLogin
    replay?: MatchRecording
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined)

export function parseRecording(value: unknown): MatchRecording | undefined {
    const { port, sessionId } = (value ?? {}) as Partial<MatchRecording>
    const isUsable = (id: unknown): id is number => Number.isSafeInteger(id) && Number(id) > 0
    return isUsable(port) && port <= 65535 && isUsable(sessionId) ? { port, sessionId } : undefined
}

function parseLogin(value: unknown): RelayLogin | undefined {
    const { username, credential } = (value ?? {}) as Partial<RelayLogin>
    return text(username) && text(credential) ? { username: username!, credential: credential! } : undefined
}

export function parseMatchStart(payload: Record<string, unknown>): MatchStart | null {
    const matchId = text(payload.matchId)
    const ticket = text(payload.ticket)
    const opponentUid = text(payload.opponentUid)
    if (!matchId || !ticket || !opponentUid || payload.playerSlot === undefined) return null
    return {
        matchId,
        ticket,
        opponentUid,
        playerSlot: Number(payload.playerSlot) === 0 ? 0 : 1,
        playerUid: text(payload.playerUid),
        serverHost: text(payload.serverHost),
        serverPort: payload.serverPort !== undefined ? Number(payload.serverPort) : undefined,
        gameName: text(payload.gameName),
        hasGuest: payload.hasGuest === true,
        isDirect: payload.isDirect === true,
        relay: parseLogin(payload.relay),
        replay: parseRecording(payload.replay),
    }
}

/** Calls back when the emulator exits or the connection fails. Returns a function that stops listening. */
export function onMatchEnd(handler: (matchId?: string) => void): () => void {
    if (!isTauriEnv()) return () => {}
    const listeners = ['endMatch', 'endMatchUI'].map((name) =>
        listen<{ matchId?: string | null } | null>(name, (event) => handler(event.payload?.matchId ?? undefined))
    )
    return () => listeners.forEach((listener) => listener.then((stop) => stop()).catch(() => {}))
}
