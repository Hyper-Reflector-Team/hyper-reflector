import { useTranslation } from 'react-i18next'
import type { BracketWindowView } from '../../tournaments/bracketWindow'
import type { TournamentAction } from '../../tournaments/tournamentRules'
import { Centered, EmptyText, Spinner } from '../../ui'
import { BracketView } from './BracketView'

/** Nothing but the bracket, filling its window. */
export function BracketScreen({ state, onAct }: { state: BracketWindowView | null; onAct: (action: TournamentAction) => void }) {
  const { t } = useTranslation()
  if (!state?.view) {
    if (!state?.failed) return <Centered><Spinner /></Centered>
    return <Centered><EmptyText>{t(state.deleted ? 'tournamentPage.noLongerExists' : 'tournamentPage.loadFailed')}</EmptyText></Centered>
  }
  const { tournament, matches, registrations } = state.view
  if (matches.length === 0) return <Centered><EmptyText>{t('tournamentPage.noBracketYet')}</EmptyText></Centered>
  return (
    <BracketView
      key={tournament.id}
      fill
      tournament={tournament}
      matches={matches}
      registrations={registrations}
      isOrganizer={state.isOrganizer}
      currentUid={state.currentUid}
      problem={state.problem ?? (state.failed ? t('tournamentPage.refreshFailed') : null)}
      onReportWinner={(matchId, winnerUid, score) => onAct({ type: 'reportMatch', matchId, winnerUid, score })}
      onAssignSlot={(matchId, slotNum, uid) => onAct({ type: 'assignSlot', matchId, slotNum, uid })}
      onRevertMatch={(matchId) => onAct({ type: 'revertMatch', matchId })}
    />
  )
}
