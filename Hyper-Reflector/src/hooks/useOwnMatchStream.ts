import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { useSettingsStore } from '../state/store'
import type { NoPicture } from '../stream/capture'
import { publishEmulator, type Publisher } from '../stream/publisher'
import { isTauriEnv } from '../utils/pathSettings'

const CHECK_EVERY_MS = 2000

type Picture = 'ready' | NoPicture
/** What keeps this player's stream off until they press the button again. */
type Blocked = 'stopped' | 'not-allowed' | 'failed'
export type OwnStreamState = 'off' | 'ready' | NoPicture | Blocked

/**
 * Offers this player's match for watching while they've opted in and the emulator can be captured.
 * Nothing is captured until the server says somebody is watching.
 */
export function useOwnMatchStream(send: (payload: unknown) => boolean, serverReady: boolean) {
  const streamMatches = useSettingsStore((s) => s.streamMatches)
  const [matchId, setMatchId] = useState<string | null>(null)
  const [isMock, setIsMock] = useState(false)
  const [picture, setPicture] = useState<Picture>('closed')
  const [blocked, setBlocked] = useState<Blocked | null>(null)
  const publisherRef = useRef<Publisher | null>(null)

  const stopPublishing = useCallback(() => {
    publisherRef.current?.stop()
    publisherRef.current = null
  }, [])

  // Mock matches are only ever shown to the person running them, so they don't need the setting.
  const isOn = !!matchId && (streamMatches || isMock) && serverReady && isTauriEnv()
  const isWatchingEmulator = isOn && !blocked
  const canOffer = isWatchingEmulator && picture === 'ready'

  useEffect(() => {
    if (!isWatchingEmulator) return
    let last: Picture = 'closed'
    let cancelled = false
    const check = async () => {
      const next = await invoke<Picture>('capture_status').catch((): Picture => 'closed')
      if (cancelled) return
      // The window is gone for a moment whenever the emulator switches in or out of full screen.
      if (next !== 'closed' || last === 'closed') setPicture(next)
      last = next
    }
    void check()
    const timer = setInterval(check, CHECK_EVERY_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
      setPicture('closed')
    }
  }, [isWatchingEmulator])

  useEffect(() => {
    if (!canOffer) return
    send({ type: 'stream-offer', matchId, mock: isMock })
    return () => {
      stopPublishing()
      send({ type: 'stream-withdraw', matchId })
    }
  }, [canOffer, matchId, isMock, send, stopPublishing])

  const setMatch = useCallback((id: string | null, mock = false) => {
    setMatchId(id)
    setIsMock(mock)
    setBlocked(null)
  }, [])

  const handleMessage = useCallback((payload: any) => {
    switch (payload.type) {
      case 'stream-go':
        stopPublishing()
        publisherRef.current = publishEmulator({ height: payload.height, kbps: payload.kbps }, {
          onOffer: (sdp) => send({ type: 'stream-publish', matchId: payload.matchId, sdp }),
          onLost: (reason) => (reason === 'failed' ? setBlocked('failed') : setPicture('closed')),
        })
        break
      case 'stream-answer':
        void publisherRef.current?.accept(payload.sdp)
        break
      case 'stream-stop':
        stopPublishing()
        if (payload.reason === 'not-allowed') setBlocked('not-allowed')
        else if (['failed', 'lost', 'too-fast'].includes(payload.reason)) setBlocked('failed')
        break
    }
  }, [send, stopPublishing])

  const stop = useCallback(() => setBlocked('stopped'), [])
  const start = useCallback(() => setBlocked(null), [])
  // The server only takes mock matches from test accounts, which isn't worth mentioning to anyone else.
  const isHidden = !isOn || (isMock && blocked === 'not-allowed')
  const state: OwnStreamState = isHidden ? 'off' : blocked ?? picture

  return useMemo(
    () => ({ matchId, isMock, state, setMatch, handleMessage, stop, start }),
    [matchId, isMock, state, setMatch, handleMessage, stop, start]
  )
}
