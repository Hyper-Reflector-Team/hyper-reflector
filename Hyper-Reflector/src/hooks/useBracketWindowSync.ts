import { useEffect } from 'react'
import { onBracketReport, sendBracketView, useOpenBracket } from '../tournaments/bracketWindow'
import { getTournamentEditor } from '../tournaments/tournamentEditor'
import { canManage } from '../tournaments/tournamentRules'
import { useTournamentSocket, type TournamentSocketTransport } from './useTournamentSocket'

/** Keeps the bracket window up to date, and makes the changes asked for there. Works on any page of the app. */
export function useBracketWindowSync(currentUid: string | null, liveUpdates: TournamentSocketTransport) {
  const bracket = useOpenBracket((s) => s.bracket)
  const refreshSignal = useTournamentSocket(bracket && !bracket.source.isLocal ? bracket.tournamentId : null, liveUpdates)
  const editor = bracket && getTournamentEditor(bracket.source, bracket.tournamentId)

  useEffect(() => {
    void editor?.reload()
  }, [editor, refreshSignal])

  useEffect(() => {
    if (!bracket || !editor) return
    const show = () => {
      const { view, failed, deleted, error } = editor.getState()
      void sendBracketView({
        view,
        failed,
        deleted,
        problem: error,
        currentUid,
        isOrganizer: bracket.source.isLocal || (!!view && canManage(view.tournament, currentUid)),
      }).catch(() => {})
    }
    show()
    const stopWatching = editor.subscribe(show)
    const stopListening = onBracketReport((report) => {
      if (report.type === 'ready') show()
      else editor.act(report.action)
    })
    return () => {
      stopWatching()
      stopListening()
    }
  }, [bracket, editor, currentUid])
}
