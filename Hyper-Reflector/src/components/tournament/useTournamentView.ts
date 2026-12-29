import { useCallback, useEffect, useRef, useState } from 'react'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import type { TournamentView } from '../../types'

/** Loads a tournament, and loads it again whenever `refreshSignal` is different. */
export function useTournamentView(source: TournamentSource, id: string, refreshSignal?: unknown) {
  const [view, setView] = useState<TournamentView | null>(null)
  const [failed, setFailed] = useState(false)
  const latestLoad = useRef(0)

  const reload = useCallback(async () => {
    const load = ++latestLoad.current
    const { error, tournament, registrations = [], matches = [] } = await source.view(id)
    // An answer that was overtaken by a newer request may be out of date.
    if (load !== latestLoad.current) return
    setFailed(!!error || !tournament)
    if (tournament) setView({ tournament, registrations, matches })
  }, [source, id])

  useEffect(() => {
    void reload()
  }, [reload, refreshSignal])

  return { view, failed, reload }
}
