import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import type { TournamentRegistration } from '../../types'
import { Text } from '../../ui'
import { PlayerCard } from '../PlayerCard'
import { useOpenPlayer } from './PlayerLinks'

const ratingOf = (player: TournamentRegistration) => (player.isGuest || player.isMock ? null : player.accountElo)

export const hasRatings = (players: TournamentRegistration[]) => players.some((player) => ratingOf(player) !== null)

type TournamentPlayerCardProps = Omit<ComponentProps<typeof PlayerCard>, 'user' | 'elo' | 'onView' | 'onOpen' | 'marks'> & {
  player: TournamentRegistration
  /** Whether anyone in the list has a rating. Lines up the cards of those who do not. */
  withRatings: boolean
  /** Shows the code after the name, or why there is none. */
  showCode?: boolean
}

/** The player card of the leaderboard, for someone in a tournament. The name opens their details. */
export function TournamentPlayerCard({ player, withRatings, showCode, ...card }: TournamentPlayerCardProps) {
  const { t } = useTranslation()
  const openPlayer = useOpenPlayer()
  const code = player.tag ? `#${player.tag}` : player.isMock ? t('tournamentPage.mockLabel') : player.isGuest ? t('tournamentPage.noAccount') : ''
  return (
    <PlayerCard
      user={{ ...player, accountElo: ratingOf(player) ?? undefined }}
      elo={withRatings ? ratingOf(player) : undefined}
      onOpen={() => openPlayer(player.uid)}
      marks={showCode && code && <Text size="sm" tone="muted" style={{ whiteSpace: 'nowrap' }}>{code}</Text>}
      {...card}
    />
  )
}
