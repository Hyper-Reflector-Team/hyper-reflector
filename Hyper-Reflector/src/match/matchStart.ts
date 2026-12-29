import { listen } from '@tauri-apps/api/event'
import { isTauriEnv } from '../utils/pathSettings'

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
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined)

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
