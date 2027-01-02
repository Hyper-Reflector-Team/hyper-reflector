import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { getGameName } from '../../games'
import type { Tournament } from '../../types'
import { Badge, ListButton, Text, type Tone } from '../../ui'
import { formatViewerLocal } from '../../utils/timezone'
import { FORMAT_LABELS } from './formats'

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
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.lg};
`

type TournamentCardProps = { tournament: Tournament; onClick: () => void }

export function TournamentCard({ tournament, onClick }: TournamentCardProps) {
  const { t } = useTranslation()
  const status = STATUS[tournament.status]
  const count = tournament.registrationCount ?? 0
  const details = [
    t(FORMAT_LABELS[tournament.format]),
    getGameName(tournament.gameName ?? undefined),
    tournament.maxParticipants
      ? t('tournamentPage.registeredCountMax', { count, max: tournament.maxParticipants })
      : t('tournamentPage.registeredCount', { count }),
    tournament.startDate && t('tournamentPage.startsOn', { date: formatViewerLocal(tournament.startDate) }),
  ].filter(Boolean)

  return (
    <Card type="button" onClick={onClick}>
      <div style={{ minWidth: 0 }}>
        <Text as="div" bold truncate>{tournament.name}</Text>
        <Text as="div" size="sm" tone="muted">{details.join(' · ')}</Text>
      </div>
      <Badge tone={status.tone}>{t(status.key)}</Badge>
    </Card>
  )
}
