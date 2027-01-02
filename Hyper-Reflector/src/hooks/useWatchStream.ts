import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { closeStreamWindow, onStreamReport, openStreamWindow, type StreamChatMessage, type StreamReport, type StreamView } from '../stream/streamWindow'
import { isTauriEnv } from '../utils/pathSettings'

const MAX_FAILURES = 2
const MAX_MESSAGES = 100

export type WatchState = Omit<StreamView, 'startMuted' | 'ownUid' | 'ownName' | 'isStaff' | 'mute'> & { matchId: string }

/**
 * Watches one match at a time in its own window. The server says when to connect, also after the
 * stream changes hands.
 */
export function useWatchStream(send: (payload: unknown) => boolean) {
  const [watching, setWatching] = useState<WatchState | null>(null)
  /** Missing once the server is done with us, while the window may still show why. */
  const matchIdRef = useRef<string | null>(null)
  const connectionRef = useRef(0)
  const failuresRef = useRef(0)

  const update = useCallback((patch: Partial<WatchState>) => {
    setWatching((prev) => prev && { ...prev, ...patch })
  }, [])

  const addMessage = useCallback((message: StreamChatMessage) => {
    setWatching((prev) => prev && { ...prev, messages: [...prev.messages, message].slice(-MAX_MESSAGES) })
  }, [])

  const finish = useCallback((patch: Partial<WatchState>) => {
    matchIdRef.current = null
    update({ ...patch, connection: undefined, answer: undefined, viewers: undefined })
  }, [update])

  const watch = useCallback((matchId: string, title: string) => {
    failuresRef.current = 0
    matchIdRef.current = matchId
    setWatching({ matchId, title, status: 'connecting', messages: [] })
    openStreamWindow(title).catch((error) => console.error('[stream] Could not open the window:', error))
    if (!send({ type: 'stream-watch', matchId })) finish({ status: 'refused', reason: 'unavailable' })
  }, [finish, send])

  const leave = useCallback(() => {
    if (matchIdRef.current) send({ type: 'stream-leave' })
    matchIdRef.current = null
    setWatching(null)
  }, [send])

  const pause = useCallback(() => {
    if (matchIdRef.current) update({ status: 'paused', connection: undefined, answer: undefined })
  }, [update])

  /** Asks again after the connection to the server came back. */
  const resume = useCallback(() => {
    if (matchIdRef.current) send({ type: 'stream-watch', matchId: matchIdRef.current })
  }, [send])

  const handleReport = useCallback((report: StreamReport) => {
    if (report.type === 'closed') return leave()
    if (report.type === 'chat') {
      if (matchIdRef.current) send({ type: 'stream-chat', matchId: matchIdRef.current, text: report.text })
      return
    }
    if (report.type === 'ready' || report.connection !== connectionRef.current || !matchIdRef.current) return
    const matchId = matchIdRef.current
    if (report.type === 'offer') send({ type: 'stream-join', matchId, sdp: report.sdp })
    else if (report.type === 'connected') {
      failuresRef.current = 0
      update({ status: 'live' })
    } else if (++failuresRef.current >= MAX_FAILURES) {
      send({ type: 'stream-leave' })
      finish({ status: 'refused', reason: 'no-connection' })
    } else {
      pause()
      send({ type: 'stream-watch', matchId })
    }
  }, [finish, leave, pause, send, update])

  useEffect(() => (isTauriEnv() ? onStreamReport(handleReport) : undefined), [handleReport])

  const isWatching = !!watching
  useEffect(() => {
    if (!isWatching && isTauriEnv()) void closeStreamWindow().catch(() => {})
  }, [isWatching])

  const handleMessage = useCallback((payload: any) => {
    if (payload.matchId !== matchIdRef.current) return
    switch (payload.type) {
      case 'stream-live':
        update({ status: 'connecting', connection: ++connectionRef.current, answer: undefined })
        break
      case 'stream-answer':
        update({ answer: payload.sdp })
        break
      case 'stream-viewers':
        update({ viewers: payload.viewers })
        break
      case 'stream-chat':
        addMessage({ id: payload.id, sentAt: payload.sentAt, text: payload.text, sender: payload.sender })
        break
      case 'stream-chat-refused':
        addMessage({ id: crypto.randomUUID(), sentAt: Date.now(), notice: payload.reason === 'muted' ? 'muted' : 'too-fast' })
        break
      case 'stream-paused':
        pause()
        break
      case 'stream-ended':
        finish({ status: 'ended' })
        break
      case 'stream-refused':
        finish({ status: 'refused', reason: payload.reason })
        break
    }
  }, [addMessage, finish, pause, update])

  return useMemo(
    () => ({ watching, watch, leave, pause, resume, handleMessage }),
    [watching, watch, leave, pause, resume, handleMessage]
  )
}
