import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { getGameName } from '../../games'
import type { Tournament } from '../../types'
import { Badge, ListButton, PHONE, Text, type Tone } from '../../ui'
import { formatViewerLocal } from '../../utils/timezone'
import { CountryText } from '../CountryText'
import { FORMAT_LABELS } from './formats'
import { PlayerCount } from './PlayerCount'

export const STATUS: Record<Tournament['status'], { key: string; tone: Tone }> = {
  registration_open: { key: 'tournamentPage.statusRegistrationOpen', tone: 'accent' },
  seeding: { key: 'tournamentPage.statusSeeding', tone: 'warn' },
  in_progress: { key: 'tournamentPage.statusInProgress', tone: 'good' },
  paused: { key: 'tournamentPage.statusPaused', tone: 'warn' },
  completed: { key: 'tournamentPage.statusCompleted', tone: 'muted' },
  cancelled: { key: 'tournamentPage.statusCancelled', tone: 'bad' },
}

const Card = styled(ListButton)`
  padding: ${({ theme }) => theme.space.md} ${({ theme }) => theme.space.lg};
  background: ${({ theme }) => theme.colors.panel};
  border-radius: ${({ theme }) => theme.radius.lg};

  /* The status goes under the details. */
  ${PHONE} {
    display: grid;
    grid-template-columns: 1fr auto;
    & > :nth-of-type(1) { grid-column: 1; }
    & > span { grid-area: 2 / 1; justify-self: start; }
    & > :last-child { grid-area: 1 / 2 / span 2; }
  }
`

type TournamentCardProps = { tournament: Tournament; onClick: () => void }

export function TournamentCard({ tournament, onClick }: TournamentCardProps) {
  const { t } = useTranslation()
  const status = STATUS[tournament.status]
  const details = [
    t(FORMAT_LABELS[tournament.format]),
    getGameName(tournament.gameName ?? undefined),
    tournament.startDate && t('tournamentPage.startsOn', { date: formatViewerLocal(tournament.startDate) }),
  ].filter(Boolean)

  return (
    <Card type="button" onClick={onClick}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Text as="div" size="xl" bold truncate style={{ lineHeight: 1.3 }}>{tournament.name}</Text>
        <Text as="div" size="sm" tone="muted">
          {details.join(' · ')}
          {tournament.country && <> · <CountryText code={tournament.country} /></>}
        </Text>
      </div>
      <Badge tone={status.tone}>{t(status.key)}</Badge>
      <PlayerCount count={tournament.registrationCount ?? 0} max={tournament.maxParticipants} />
    </Card>
  )
}
