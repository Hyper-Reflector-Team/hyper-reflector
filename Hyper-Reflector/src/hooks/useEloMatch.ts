import { useCallback, useEffect, useState } from 'react'
import { addEloChange, newEloMatch, type EloMatch } from '../match/eloSummary'

/** The last game is usually confirmed moments after the emulator closes. */
const SETTLE_MS = 2000

/** Collects the Elo changes of our current match, and hands them over once it has ended. */
export function useEloMatch(isInMatch: boolean) {
  const [match, setMatch] = useState<EloMatch | null>(null)
  const [isSettled, setIsSettled] = useState(false)

  useEffect(() => {
    setIsSettled(false)
    if (isInMatch) return
    const timer = setTimeout(() => setIsSettled(true), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [isInMatch])

  const start = useCallback((matchId: string) => setMatch(newEloMatch(matchId)), [])
  const receive = useCallback((message: Record<string, unknown>) => setMatch((prev) => addEloChange(prev, message)), [])
  const dismiss = useCallback(() => setMatch(null), [])

  return { finished: isSettled && match?.changes.length ? match : null, start, receive, dismiss, preview: setMatch }
}
