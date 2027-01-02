import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RelayLogin } from '../external-api/relay'
import { allowPingPeers, closePingRelay, openPingRelay, renewPingLogin } from '../pings/relayPings'
import type { V2User } from '../types'
import { isTauriEnv } from '../utils/pathSettings'

/** Logins last ten minutes, so this leaves time to replace them. */
const RENEW_MARGIN_MS = 5 * 60_000
const RETRY_MS = 10 * 60_000
const REOPEN_MS = 30_000
const ALLOW_DELAY_MS = 300
/** How soon to try again when this PC can't get through, by how often it failed. */
const BLOCKED_RETRY_MS = [30_000, 2 * 60_000]
/** So that not everyone asks the server at the same moment. */
const RECOVERY_SPREAD_MS = 10_000

/** Why no match can start through Cloudflare. 'blocked' means that only this PC can't reach it. */
export type RelayProblem = 'relay-limit' | 'relay-unavailable' | 'blocked'

/** Keeps this PC reachable for pings through Cloudflare, and lets the players in our lobbies measure it. */
export function usePingRelay(send: (payload: unknown) => boolean, isJoined: boolean, players: V2User[], myUid?: string) {
  const openRef = useRef<{ address: string; until: number } | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const failuresRef = useRef(0)
  const [isBlocked, setIsBlocked] = useState(false)
  const [serverReason, setServerReason] = useState<RelayProblem | null>(null)
  const isActive = isJoined && isTauriEnv()

  // The same list as text, so it only changes when an address does.
  const addressList = useMemo(
    () => [...new Set(players.flatMap(({ uid, pingRelay }) => (pingRelay && uid !== myUid ? [pingRelay] : [])))].sort().join(),
    [players, myUid],
  )
  const addressListRef = useRef(addressList)
  addressListRef.current = addressList

  const allowPeers = useCallback(
    () => allowPingPeers(addressListRef.current ? addressListRef.current.split(',') : []),
    [],
  )

  const askAgainIn = useCallback((ms: number) => {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => send({ type: 'relay-ping-login' }), ms)
  }, [send])

  useEffect(() => {
    if (!isActive) return
    const open = openRef.current
    if (open && open.until > Date.now()) {
      send({ type: 'relay-ping-address', address: open.address })
      askAgainIn(open.until - Date.now())
    } else {
      askAgainIn(0)
    }
    return () => clearTimeout(timerRef.current)
  }, [isActive, askAgainIn, send])

  useEffect(() => {
    if (!isActive) return
    let retry: ReturnType<typeof setTimeout>
    const update = () => {
      if (!openRef.current) return
      allowPeers().catch((err) => {
        console.warn('[ping] Could not update who may measure us:', err)
        retry = setTimeout(update, REOPEN_MS)
      })
    }
    retry = setTimeout(update, ALLOW_DELAY_MS)
    return () => clearTimeout(retry)
  }, [isActive, addressList, allowPeers])

  // The server says it again after joining.
  useEffect(() => {
    if (!isJoined) setServerReason(null)
  }, [isJoined])

  useEffect(() => {
    if (myUid) return
    failuresRef.current = 0
    setIsBlocked(false)
    openRef.current = null
    if (isTauriEnv()) void closePingRelay()
  }, [myUid])

  /** Returns false for messages that aren't about this. */
  const handleMessage = useCallback((payload: { type: string; login?: RelayLogin; seconds?: number; reason?: unknown }): boolean => {
    if (payload.type === 'relay-status') {
      setServerReason(payload.reason ? (payload.reason === 'relay-limit' ? 'relay-limit' : 'relay-unavailable') : null)
      if (!payload.reason && !openRef.current) askAgainIn(Math.random() * RECOVERY_SPREAD_MS)
      return true
    }
    if (payload.type === 'relay-ping-unavailable') {
      askAgainIn(RETRY_MS)
      return true
    }
    if (payload.type !== 'relay-ping-login' || !payload.login) return false
    const until = Date.now() + Number(payload.seconds) * 1000 - RENEW_MARGIN_MS
    void (async () => {
      try {
        if (openRef.current) {
          const isRenewed = await renewPingLogin(payload.login!).then(() => true, () => false)
          if (isRenewed && openRef.current) {
            openRef.current = { ...openRef.current, until }
            askAgainIn(until - Date.now())
            return
          }
        }
        const address = await openPingRelay(payload.login!)
        openRef.current = { address, until }
        failuresRef.current = 0
        setIsBlocked(false)
        await allowPeers()
        send({ type: 'relay-ping-address', address })
        askAgainIn(until - Date.now())
      } catch (err) {
        console.warn('[ping] Could not connect to the relay:', err)
        if (openRef.current) return askAgainIn(RETRY_MS)
        const failures = ++failuresRef.current
        setIsBlocked(failures > 1)
        askAgainIn(BLOCKED_RETRY_MS[Math.min(failures, BLOCKED_RETRY_MS.length) - 1])
      }
    })()
    return true
  }, [allowPeers, askAgainIn, send])

  const handleClosed = useCallback((address: string, isFlooded: boolean) => {
    if (openRef.current?.address !== address) return
    openRef.current = null
    send({ type: 'relay-ping-address', address: null })
    askAgainIn(isFlooded ? RETRY_MS : REOPEN_MS)
  }, [askAgainIn, send])

  const problem: RelayProblem | null = serverReason ?? (isBlocked ? 'blocked' : null)
  return { handleMessage, handleClosed, problem }
}
