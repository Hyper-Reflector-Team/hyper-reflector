import { useCallback, useMemo, useState } from 'react'

export type CodeMatchState = {
  status: 'idle' | 'pending' | 'waiting'
  /** The form that was used last, so its errors can be shown there. */
  from?: 'create' | 'join'
  gameName?: string
  code?: string
  expiresAt?: number
  error?: string
}

const IDLE: CodeMatchState = { status: 'idle' }

/** Room code state for one connection. `send` returns false when the message could not be sent. */
export function useCodeMatch(send: (payload: unknown) => boolean) {
  const [state, setState] = useState<CodeMatchState>(IDLE)

  const request = useCallback((payload: unknown, request: Pick<CodeMatchState, 'from' | 'gameName'>) => {
    setState(send(payload) ? { ...request, status: 'pending' } : { ...request, status: 'idle', error: 'offline' })
  }, [send])

  const createCode = useCallback((gameName: string, direct = false) => request({ type: 'code-create', gameName, direct }, { from: 'create', gameName }), [request])
  const joinCode = useCallback((code: string, direct = false) => request({ type: 'code-join', code, direct }, { from: 'join' }), [request])
  const cancelCode = useCallback(() => {
    send({ type: 'code-cancel' })
    setState(IDLE)
  }, [send])
  const resetCode = useCallback((error?: string) => setState(({ from }) => ({ status: 'idle', from, error })), [])
  const connectionLost = useCallback(
    () => setState(prev => (prev.status === 'idle' ? prev : { status: 'idle', from: prev.from, error: 'offline' })),
    []
  )

  const handleCodeMessage = useCallback((payload: any): boolean => {
    switch (payload.type) {
      case 'code-created':
        setState(({ gameName }) => ({
          status: 'waiting',
          from: 'create',
          gameName,
          code: payload.code,
          expiresAt: Date.now() + payload.expiresInMs,
        }))
        return true
      case 'code-expired':
        resetCode('expired')
        return true
      case 'code-error':
        resetCode(payload.reason)
        return true
      default:
        return false
    }
  }, [resetCode])

  return useMemo(
    () => ({ state, createCode, joinCode, cancelCode, resetCode, connectionLost, handleCodeMessage }),
    [state, createCode, joinCode, cancelCode, resetCode, connectionLost, handleCodeMessage]
  )
}

export type CodeMatch = ReturnType<typeof useCodeMatch>
