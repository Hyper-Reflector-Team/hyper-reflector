import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Grid, ListButton, Panel, PanelHeader, Row, Stack, Text } from '../../ui'
import { countGames, type Pool } from '../../tournaments/pools'
import type { TournamentMatch } from '../../types'

const Card = styled(ListButton)`
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  flex: none;
  padding: ${({ theme }) => theme.space.md};
  background: ${({ theme }) => theme.colors.background};
`

const Track = styled.div`
  height: 4px;
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.colors.raisedHover};

  div { height: 100%; background: ${({ theme }) => theme.colors.accent}; }
`

function StageCard({ title, played, total, isMine, onOpen, children }: {
  title: string
  played: number
  total: number
  isMine?: boolean
  onOpen: () => void
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Card type="button" onClick={onOpen}>
      <Row justify="space-between">
        <Text bold tone={isMine ? 'accent' : 'text'}>{title}</Text>
        <Text size="xs" tone="muted">{t('tournamentPage.matchesPlayed', { played, total })}</Text>
      </Row>
      <Track><div style={{ width: `${total ? (played / total) * 100 : 0}%` }} /></Track>
      {children}
    </Card>
  )
}

type PoolsOverviewProps = {
  pools: Pool[]
  finals: TournamentMatch[]
  currentUid: string | null
  fill?: boolean
  /** Sits beside the title. */
  actions: React.ReactNode
  header: React.ReactNode
  onOpenPool: (index: number) => void
  onOpenFinals: () => void
}

/** Every pool at a glance: who is in it, how far it is and who goes on to the finals. */
export function PoolsOverview({ pools, finals, currentUid, fill, actions, header, onOpenPool, onOpenFinals }: PoolsOverviewProps) {
  const { t } = useTranslation()
  const goingOn = pools.reduce((count, pool) => count + pool.advanced.length, 0)
  const decided = pools.flatMap((pool) => pool.advanced).filter((player) => !!player).length
  return (
    <Panel style={fill ? { flex: 1, border: 0, borderRadius: 0 } : undefined}>
      <PanelHeader>
        {t('tournamentPage.pools')}
        <Row wrap justify="end">{actions}</Row>
      </PanelHeader>
      <div style={fill ? { flex: 1, minHeight: 0, overflowY: 'auto' } : undefined}>
        <Stack gap="md" style={{ padding: '4px 16px 16px' }}>
          {header}
          <StageCard title={t('tournamentPage.finalsOf', { count: goingOn })} {...countGames(finals)} onOpen={onOpenFinals}>
            <Text size="sm" tone="muted">{t('tournamentPage.placesDecided', { decided, total: goingOn })}</Text>
          </StageCard>
          <Grid columns="repeat(auto-fill, minmax(220px, 1fr))">
            {pools.map((pool) => (
              <StageCard
                key={pool.index}
                title={t('tournamentPage.poolNamed', { name: pool.name })}
                played={pool.played}
                total={pool.total}
                isMine={pool.players.some((p) => p.uid === currentUid)}
                onOpen={() => onOpenPool(pool.index)}
              >
                <Text size="sm">
                  <Text size="sm" tone="muted">{t('tournamentPage.advancing')} </Text>
                  {pool.advanced.map((player) => player?.userName ?? '—').join(', ')}
                </Text>
                <Text size="xs" tone="muted" style={{ overflowWrap: 'anywhere' }}>
                  {t('tournamentPage.playersIn', { count: pool.players.length })} {pool.players.map((p) => p.userName).join(', ')}
                </Text>
              </StageCard>
            ))}
          </Grid>
        </Stack>
      </div>
    </Panel>
  )
}
