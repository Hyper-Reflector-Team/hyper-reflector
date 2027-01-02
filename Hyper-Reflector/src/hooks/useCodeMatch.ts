import { useCallback, useMemo, useState } from 'react'

export type CodeMatchState = {
  status: 'idle' | 'pending' | 'waiting'
  code?: string
  error?: string
}

const IDLE: CodeMatchState = { status: 'idle' }

/** Room code state for one connection. `send` returns false when the message could not be sent. */
export function useCodeMatch(send: (payload: unknown) => boolean) {
  const [state, setState] = useState<CodeMatchState>(IDLE)

  const request = useCallback((payload: unknown) => {
    setState(send(payload) ? { status: 'pending' } : { status: 'idle', error: 'offline' })
  }, [send])

  const createCode = useCallback((gameName: string, direct = false) => request({ type: 'code-create', gameName, direct }), [request])
  const joinCode = useCallback((code: string, direct = false) => request({ type: 'code-join', code, direct }), [request])
  const cancelCode = useCallback(() => {
    send({ type: 'code-cancel' })
    setState(IDLE)
  }, [send])
  const resetCode = useCallback((error?: string) => setState({ status: 'idle', error }), [])
  const connectionLost = useCallback(
    () => setState(prev => (prev.status === 'idle' ? prev : { status: 'idle', error: 'offline' })),
    []
  )

  const handleCodeMessage = useCallback((payload: any): boolean => {
    switch (payload.type) {
      case 'code-created':
        setState({ status: 'waiting', code: payload.code })
        return true
      case 'code-expired':
        setState({ status: 'idle', error: 'expired' })
        return true
      case 'code-error':
        setState({ status: 'idle', error: payload.reason })
        return true
      default:
        return false
    }
  }, [])

  return useMemo(
    () => ({ state, createCode, joinCode, cancelCode, resetCode, connectionLost, handleCodeMessage }),
    [state, createCode, joinCode, cancelCode, resetCode, connectionLost, handleCodeMessage]
  )
}

export type CodeMatch = ReturnType<typeof useCodeMatch>
