import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isMockUserId } from '../match'
import { PingManager } from '../pings/PingManager'
import { mergePings, type PingRecord } from '../pings/pingRecords'
import { measureRelayPing, onRelayPings } from '../pings/relayPings'
import type { V2User } from '../types'
import { isTauriEnv } from '../utils/pathSettings'
import { useConnectionQuality } from './useConnectionQuality'
import { usePingRelay } from './usePingRelay'

const REPORT_DELAY_MS = 3_000
const NOBODY: ReadonlySet<string> = new Set()

type PingOptions = {
  send: (payload: unknown) => boolean
  isJoined: boolean
  isInMatch: boolean
  myUid?: string
  /** Players by lobby. Only the ones in the open lobby are measured. */
  lobbies: Record<string, V2User[]>
  activeLobbyId: string
}

async function pretendToMeasure() {
  await new Promise((resolve) => setTimeout(resolve, 800 + Math.random() * 1800))
  return Math.round(20 + Math.random() * 180)
}

const measure = ({ uid, pingRelay }: V2User) => (isMockUserId(uid) ? pretendToMeasure() : measureRelayPing(pingRelay!))

/** Pings to the players in our lobbies: the server's estimate first, then what we measured. */
export function usePings({ send, isJoined, isInMatch, myUid, lobbies, activeLobbyId }: PingOptions) {
  const [pings, setPings] = useState<PingRecord[]>([])
  const [measuringUids, setMeasuringUids] = useState(NOBODY)
  const [unreachableUids, setUnreachableUids] = useState(NOBODY)
  const unsentRef = useRef(new Map<string, number>())
  const players = useMemo(() => Object.values(lobbies).flat(), [lobbies])
  const pingsRef = useRef(pings)
  pingsRef.current = pings
  const playersRef = useRef(players)
  playersRef.current = players

  useConnectionQuality(send, isJoined, isInMatch)
  const relay = usePingRelay(send, isJoined, players, myUid)

  const manager = useMemo(() => new PingManager(measure, {
    onMeasured: (uid, ping) => {
      setPings((current) => mergePings(current, [{ id: uid, ping, source: 'measured' }]))
      if (!isMockUserId(uid)) unsentRef.current.set(uid, ping)
    },
    onMeasuringChanged: setMeasuringUids,
    onUnreachableChanged: setUnreachableUids,
  }), [])

  useEffect(() => {
    manager.start()
    return () => manager.stop()
  }, [manager])

  const activePlayers = lobbies[activeLobbyId]
  useEffect(() => manager.setPlayers(activePlayers ?? [], myUid ?? ''), [manager, activePlayers, myUid])
  useEffect(() => manager.setPaused(isInMatch || !isJoined), [manager, isInMatch, isJoined])

  useEffect(() => {
    if (!isTauriEnv()) return
    return onRelayPings(({ address, ms }) => {
      const player = playersRef.current.find(({ pingRelay }) => pingRelay === address)
      if (player) manager.takeShared(player.uid, ms)
    }, relay.handleClosed)
  }, [manager, relay.handleClosed])

  // The server uses them to match ranked players.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!unsentRef.current.size) return
      const results = [...unsentRef.current].map(([id, ping]) => ({ id, ping }))
      if (send({ type: 'relay-ping-results', pings: results })) unsentRef.current.clear()
    }, REPORT_DELAY_MS)
    return () => clearInterval(timer)
  }, [send])

  // It forgets them when the connection to it drops.
  useEffect(() => {
    if (!isJoined) return
    for (const { id, ping, source } of pingsRef.current) {
      if (source === 'measured' && !isMockUserId(id)) unsentRef.current.set(id, Number(ping))
    }
  }, [isJoined])

  /** Returns false for messages that aren't about pings. */
  const handlePingMessage = useCallback((payload: any): boolean => {
    if (payload.type !== 'update-user-pinged') return relay.handleMessage(payload)
    const estimates = payload.data?.isNewPing ? [payload.data] : payload.data?.lastKnownPings
    if (Array.isArray(estimates)) {
      setPings((current) => mergePings(current, estimates.map(({ id, ping }) => ({ id: String(id), ping, source: 'estimated' }))))
    }
    return true
  }, [relay.handleMessage])

  const measurePingNow = useCallback((uid: string) => manager.measureNow(uid), [manager])

  return { pings, measuringUids, unreachableUids, measurePingNow, handlePingMessage, relayProblem: relay.problem }
}
