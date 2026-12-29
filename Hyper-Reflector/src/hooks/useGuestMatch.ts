import { useCallback, useEffect, useRef, useState } from 'react'
// @ts-ignore
import keys from '../private/keys'
import { startProxyMatch } from '../match'
import { onMatchEnd, parseMatchStart } from '../match/matchStart'
import { useCodeMatch } from './useCodeMatch'

/** Playing by code without an account. Connects only once the player makes or enters a code. */
export function useGuestMatch(playerName: string) {
  const socketRef = useRef<WebSocket | null>(null)
  const matchIdRef = useRef<string | null>(null)
  const playerNameRef = useRef(playerName)
  const receiveRef = useRef<(payload: any) => void>(() => {})
  const connectionLostRef = useRef<() => void>(() => {})
  const [isInMatch, setIsInMatch] = useState(false)

  useEffect(() => { playerNameRef.current = playerName }, [playerName])

  const send = useCallback((payload: unknown): boolean => {
    const message = JSON.stringify(payload)
    const current = socketRef.current
    if (current?.readyState === WebSocket.OPEN) {
      current.send(message)
      return true
    }
    if (current?.readyState === WebSocket.CONNECTING) return false

    const socket = new WebSocket(`ws://${keys.COTURN_IP}:${keys.SIGNAL_PORT ?? '3004'}`)
    socketRef.current = socket
    socket.onopen = () => socket.send(message)
    socket.onmessage = event => {
      if (socketRef.current === socket) receiveRef.current(JSON.parse(event.data as string))
    }
    socket.onclose = () => {
      if (socketRef.current !== socket) return
      socketRef.current = null
      connectionLostRef.current()
    }
    return true
  }, [])

  const codeMatch = useCodeMatch(send)
  const { handleCodeMessage, resetCode, connectionLost } = codeMatch

  const endMatch = useCallback(() => {
    matchIdRef.current = null
    setIsInMatch(false)
  }, [])

  const leaveMatch = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) send({ type: 'matchEnd' })
    endMatch()
  }, [send, endMatch])

  const receive = useCallback(async (payload: any) => {
    if (!payload?.type || handleCodeMessage(payload)) return
    if (payload.type === 'match-force-close') {
      if (payload.matchId === matchIdRef.current) endMatch()
      return
    }
    if (payload.type !== 'match-start' || matchIdRef.current) return

    const start = parseMatchStart(payload)
    if (!start?.playerUid) return
    matchIdRef.current = start.matchId
    setIsInMatch(true)
    resetCode()
    try {
      await startProxyMatch({ ...start, player: { uid: start.playerUid, name: playerNameRef.current.trim() || 'Guest' } })
    } catch (err) {
      console.error('Failed to start guest match:', err)
      if (matchIdRef.current !== start.matchId) return
      leaveMatch()
      resetCode('start-failed')
    }
  }, [handleCodeMessage, resetCode, endMatch, leaveMatch])

  useEffect(() => {
    receiveRef.current = receive
    connectionLostRef.current = connectionLost
  }, [receive, connectionLost])

  useEffect(() => onMatchEnd(matchId => {
    if (!matchIdRef.current || (matchId && matchId !== matchIdRef.current)) return
    leaveMatch()
  }), [leaveMatch])

  useEffect(() => () => {
    const socket = socketRef.current
    socketRef.current = null
    socket?.close()
  }, [])

  return { codeMatch, isInMatch }
}
