import { useEffect, useSyncExternalStore } from 'react'
import { getTournamentEditor } from '../../tournaments/tournamentEditor'
import type { TournamentSource } from '../../tournaments/tournamentSource'

/** Loads a tournament for viewing and changing, and loads it again whenever `refreshSignal` is different. */
export function useTournamentEditor(source: TournamentSource, id: string, refreshSignal?: unknown) {
  const editor = getTournamentEditor(source, id)
  const state = useSyncExternalStore(editor.subscribe, editor.getState)

  useEffect(() => {
    void editor.reload()
  }, [editor, refreshSignal])

  useEffect(() => () => void editor.save(), [editor])

  useEffect(() => {
    if (!state.saving) return
    const warn = (e: BeforeUnloadEvent) => {
      void editor.save()
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [editor, state.saving])

  return { ...state, editor }
}
