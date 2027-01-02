import { useMemo, useState, type ReactNode } from 'react'
import type { TournamentAction } from '../../tournaments/tournamentRules'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import type { TournamentView } from '../../types'
import { PlayerDialog } from './PlayerDialog'
import { PlayerLinksContext } from './PlayerLinks'

type PlayerCardsProps = {
  view: TournamentView
  isOrganizer: boolean
  problem: string | null
  onAct: (action: TournamentAction) => void
  /** Leave out where profiles cannot be shown. */
  onOpenProfile?: (uid: string) => void
  /** Leave out where accounts cannot be searched. */
  onSearch?: TournamentSource['searchPlayers']
  children: ReactNode
}

/** Makes player names inside it open that player's details. */
export function PlayerCards({ view, isOrganizer, problem, onAct, onOpenProfile, onSearch, children }: PlayerCardsProps) {
  const [openUid, setOpenUid] = useState<string | null>(null)
  const [matchRequest, setMatchRequest] = useState<{ matchId: string } | null>(null)
  const links = useMemo(() => ({
    openPlayer: setOpenUid,
    matchRequest,
    tags: new Map(view.registrations.flatMap((r) => (r.tag ? [[r.uid, r.tag] as const] : []))),
  }), [matchRequest, view.registrations])
  const player = view.registrations.find((r) => r.uid === openUid)
  const hasProfile = !!onOpenProfile && !!player && !player.isGuest && !player.isMock

  return (
    <PlayerLinksContext.Provider value={links}>
      {children}
      {player && (
        <PlayerDialog
          key={player.uid}
          view={view}
          player={player}
          isOrganizer={isOrganizer}
          problem={problem}
          onSearch={onSearch}
          onAct={(action) => {
            onAct(action)
            // Keeps showing them under their new account.
            if (action.type === 'linkPlayer') setOpenUid(action.player.uid)
            if (action.type === 'unlinkPlayer') setOpenUid(action.newUid)
          }}
          onShowMatch={(matchId) => {
            setOpenUid(null)
            setMatchRequest({ matchId })
          }}
          onOpenProfile={hasProfile ? () => {
            setOpenUid(null)
            onOpenProfile(player.uid)
          } : undefined}
          onClose={() => setOpenUid(null)}
        />
      )}
    </PlayerLinksContext.Provider>
  )
}
