import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSettingsStore } from '../state/store'
import { readMatches, type LobbyMatch } from '../utils/lobbyMatches'
import { useOwnMatchStream } from './useOwnMatchStream'
import { useWatchStream } from './useWatchStream'

/** Match id -> how many are watching. Only has matches that can be watched. */
export type LiveMatches = Record<string, number>

function readLiveMatches(matches: LobbyMatch[]): LiveMatches {
  return Object.fromEntries(matches.flatMap(({ id, viewers }) => (viewers === undefined ? [] : [[id, viewers]])))
}

/** Everything about watching matches live, for one connection to the server. */
export function useMatchStreams(send: (payload: unknown) => boolean) {
  const streamMatches = useSettingsStore((s) => s.streamMatches)
  const allowOpponent = useSettingsStore((s) => s.allowOpponentStream)
  const [matches, setMatches] = useState<LobbyMatch[]>([])
  const liveMatches = useMemo(() => readLiveMatches(matches), [matches])
  const [isJoined, setIsJoined] = useState(false)
  const [serverReady, setServerReady] = useState(false)
  /** Title of a mock match to open as soon as it can be watched. */
  const openWhenReadyRef = useRef<string | null>(null)

  // Has to come before useOwnMatchStream, so the server knows the settings when a match is offered.
  useEffect(() => {
    if (isJoined) send({ type: 'stream-settings', streamMatches, allowOpponent })
  }, [isJoined, streamMatches, allowOpponent, send])

  const own = useOwnMatchStream(send, serverReady)
  const watch = useWatchStream(send)
  const { setMatch, handleMessage: handleOwn } = own
  const { watch: startWatching, leave, pause, resume, handleMessage: handleWatch } = watch

  useEffect(() => {
    if (isJoined) resume()
  }, [isJoined, resume])

  // Has to come after useOwnMatchStream, which offers the match in the same update.
  useEffect(() => {
    if (!own.matchId || own.state !== 'ready' || !openWhenReadyRef.current) return
    startWatching(own.matchId, openWhenReadyRef.current)
    openWhenReadyRef.current = null
  }, [own.matchId, own.state, startWatching])

  const matchStarted = useCallback((matchId: string) => {
    leave()
    setMatch(matchId)
  }, [leave, setMatch])

  const mockMatchStarted = useCallback((matchId: string, openAs?: string) => {
    leave()
    openWhenReadyRef.current = openAs ?? null
    setMatch(matchId, true)
  }, [leave, setMatch])

  const matchEnded = useCallback(() => {
    openWhenReadyRef.current = null
    setMatch(null)
  }, [setMatch])

  const connectionLost = useCallback(() => {
    setIsJoined(false)
    setServerReady(false)
    setMatches([])
    matchEnded()
    pause()
  }, [matchEnded, pause])

  const handleStreamMessage = useCallback((payload: any): boolean => {
    if (payload.type === 'match-list') {
      // The server sends the first one when the login is done. It ignores anything sent before that.
      setIsJoined(true)
      if (Array.isArray(payload.matches)) setMatches(readMatches(payload.matches))
      return true
    }
    if (!payload.type.startsWith('stream-')) return false
    if (payload.type === 'stream-config') setServerReady(payload.enabled === true)
    else if (['stream-go', 'stream-stop'].includes(payload.type) || payload.role === 'sender') handleOwn(payload)
    else handleWatch(payload)
    return true
  }, [handleOwn, handleWatch])

  return useMemo(
    () => ({ serverReady, own, watch, matches, liveMatches, matchStarted, mockMatchStarted, matchEnded, connectionLost, handleStreamMessage }),
    [serverReady, own, watch, matches, liveMatches, matchStarted, mockMatchStarted, matchEnded, connectionLost, handleStreamMessage]
  )
}

export type MatchStreams = ReturnType<typeof useMatchStreams>
