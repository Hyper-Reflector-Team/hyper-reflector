import { useTranslation } from 'react-i18next'
import { UserPlus } from 'lucide-react'
import { newGuestUid, type AddedPlayer } from '../../tournaments/tournamentRules'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import { PlayerSearchBox } from './PlayerSearchBox'

type AddPlayerBoxProps = {
  /** Leave out to add players by name only. */
  onSearch?: TournamentSource['searchPlayers']
  takenUids: string[]
  /** Returns false when the player could not be added. */
  onAdd: (player: AddedPlayer) => boolean
}

export function AddPlayerBox({ onSearch, takenUids, onAdd }: AddPlayerBoxProps) {
  const { t } = useTranslation()
  return (
    <PlayerSearchBox
      onSearch={onSearch}
      takenUids={takenUids}
      submitLabel={t('tournamentPage.addPlayer')}
      onPick={onAdd}
      lastOption={{
        key: 'guest',
        label: (name) => t('tournamentPage.addWithoutAccount', { name }),
        icon: <UserPlus size={14} style={{ flexShrink: 0 }} />,
        onPick: (userName) => onAdd({ uid: newGuestUid(), userName, isGuest: true }),
      }}
    />
  )
}
