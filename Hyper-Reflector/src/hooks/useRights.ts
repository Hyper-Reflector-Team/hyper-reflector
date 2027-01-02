import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Ban, Mute, Role } from '../moderation/types'

/** The longest a browser timer can wait. */
const MAX_TIMER_MS = 2 ** 31 - 1

/** What the server says this player may do right now. */
export function useRights() {
  const [role, setRole] = useState<Role>('user')
  const [mute, setMute] = useState<Mute | null>(null)
  const [ban, setBan] = useState<Ban | null>(null)

  useEffect(() => {
    if (!mute || mute.until === null) return
    const timer = setTimeout(() => setMute(null), Math.min(Math.max(mute.until - Date.now(), 0), MAX_TIMER_MS))
    return () => clearTimeout(timer)
  }, [mute])

  const handleRightsMessage = useCallback((payload: any): boolean => {
    switch (payload.type) {
      case 'rights':
        setRole(payload.role ?? 'user')
        setMute(payload.mute ?? null)
        setBan(null)
        return true
      case 'muted':
        setMute({ until: payload.until, reason: payload.reason })
        return true
      case 'banned':
        setBan({ until: payload.until, reason: payload.reason, isNetwork: payload.isNetwork === true })
        return true
      default:
        return false
    }
  }, [])

  const resetRights = useCallback(() => {
    setRole('user')
    setMute(null)
    setBan(null)
  }, [])

  return useMemo(() => ({ role, mute, ban, handleRightsMessage, resetRights }), [role, mute, ban, handleRightsMessage, resetRights])
}
