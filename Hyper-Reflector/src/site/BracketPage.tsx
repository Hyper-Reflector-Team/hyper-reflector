import { BracketScreen } from '../components/tournament/BracketScreen'
import { useTournamentEditor } from '../components/tournament/useTournamentEditor'
import { canManage } from '../tournaments/tournamentRules'
import type { TournamentSource } from '../tournaments/tournamentSource'

type BracketPageProps = { source: TournamentSource; tournamentId: string; currentUid: string | null; refreshSignal: unknown }

/** The website's separate bracket window. */
export function BracketPage({ source, tournamentId, currentUid, refreshSignal }: BracketPageProps) {
  const { view, failed, deleted, error, editor } = useTournamentEditor(source, tournamentId, refreshSignal)
  const isOrganizer = !!view && canManage(view.tournament, currentUid)
  return (
    <BracketScreen
      state={{ view, failed, deleted, problem: error, currentUid, isOrganizer }}
      onAct={(action) => editor.act(action)}
    />
  )
}
