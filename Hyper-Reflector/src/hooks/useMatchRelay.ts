import { useCallback, useEffect, useRef } from 'react'
import { closeMatchRelay, openMatchRelay, renewMatchLogin } from '../match/relayMatch'
import type { RelayLogin } from '../external-api/relay'
import { onMatchEnd, type MatchStart } from '../match/matchStart'

const OPPONENT_LIMIT_MS = 20_000
/** Logins last ten minutes. */
const RENEW_AFTER_MS = 4 * 60_000
const RENEW_RETRY_MS = 30_000

type Waiting = { matchId: string; resolve: (address: string) => void; reject: (error: Error) => void }

/** Opens our side at Cloudflare for a real match, waits for the opponent's, and keeps it open while they play. */
export function useMatchRelay(send: (payload: unknown) => boolean, onLimitReached: () => void) {
  const waitingRef = useRef<Waiting | null>(null)
  const connectingRef = useRef<string | null>(null)
  const runningRef = useRef<{ matchId: string; ticket: string; isLimitTold?: boolean } | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Asks again until an answer comes, since the server may be restarting.
  const renewIn = useCallback((ms: number) => {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      if (!runningRef.current) return
      send({ type: 'match-relay-renew', ticket: runningRef.current.ticket })
      renewIn(RENEW_RETRY_MS)
    }, ms)
  }, [send])

  const stopRenewing = useCallback(() => {
    clearTimeout(timerRef.current)
    runningRef.current = null
  }, [])

  // The game can go on after the server thinks it ended, so only the emulator closing counts.
  useEffect(() => onMatchEnd((matchId) => {
    if (!matchId || matchId === runningRef.current?.matchId) stopRenewing()
  }), [stopRenewing])
  useEffect(() => stopRenewing, [stopRenewing])

  /** Resolves to where the opponent is at Cloudflare. */
  const connect = useCallback(async ({ matchId, ticket, relay }: MatchStart): Promise<string> => {
    if (!relay) throw new Error('the server sent no way to reach the opponent')
    connectingRef.current = matchId
    runningRef.current = { matchId, ticket }
    renewIn(RENEW_AFTER_MS)
    const opponent = new Promise<string>((resolve, reject) => {
      waitingRef.current = { matchId, resolve, reject }
    })
    const timer = setTimeout(() => waitingRef.current?.reject(new Error('the opponent did not connect')), OPPONENT_LIMIT_MS)
    opponent.catch(() => {})
    try {
      const address = await openMatchRelay(matchId, relay)
      if (!send({ type: 'match-relay-address', matchId, address })) throw new Error('not connected to the server')
      return await opponent
    } finally {
      clearTimeout(timer)
      if (waitingRef.current?.matchId === matchId) waitingRef.current = null
    }
  }, [send, renewIn])

  /** Returns false for messages that aren't about this. */
  const handleRelayMessage = useCallback((payload: { type: string; matchId?: unknown; address?: unknown; login?: RelayLogin; reason?: unknown }): boolean => {
    const running = runningRef.current
    if (payload.type === 'match-relay-login') {
      if (!running || payload.matchId !== running.matchId || !payload.login) return true
      renewMatchLogin(running.matchId, payload.login).then(
        () => { if (runningRef.current === running) renewIn(RENEW_AFTER_MS) },
        (err) => console.warn('[relay] Could not renew the login:', err),
      )
      return true
    }
    if (payload.type === 'match-relay-refused') {
      if (!running || payload.matchId !== running.matchId) return true
      // Anything else can pass before the login runs out, and we ask again soon.
      const isLimit = payload.reason === 'relay-limit' || payload.reason === 'relay-player-limit'
      if (isLimit && !running.isLimitTold) {
        running.isLimitTold = true
        onLimitReached()
      }
      return true
    }
    if (payload.type !== 'match-relay-ready') return false
    if (payload.matchId === waitingRef.current?.matchId) waitingRef.current?.resolve(String(payload.address))
    return true
  }, [onLimitReached, renewIn])

  /** Call it when the match runs or is over. Returns true when it was still connecting. */
  const finish = useCallback((matchId: string | null, isRunning = false): boolean => {
    if (!matchId || connectingRef.current !== matchId) return false
    connectingRef.current = null
    waitingRef.current?.reject(new Error('the match is over'))
    if (!isRunning) {
      stopRenewing()
      void closeMatchRelay(matchId)
    }
    return true
  }, [stopRenewing])

  return { connect, finish, handleRelayMessage }
}
