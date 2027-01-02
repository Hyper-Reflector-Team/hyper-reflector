import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import type { Pool } from '../../tournaments/pools'
import type { StandingResult, StandingRow } from '../../tournaments/standings'
import { Badge, Row, ownProps, type Tone } from '../../ui'

const ResultTag = styled('button', ownProps('won'))<{ won: boolean }>`
  max-width: 100%;
  overflow: hidden;
  padding: 2px 6px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: color-mix(in srgb, currentColor 14%, transparent);
  color: ${({ theme, won }) => (won ? theme.colors.good : theme.colors.bad)};
  font: inherit;
  font-size: ${({ theme }) => theme.font.size.xs};
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;

  &:hover { background: color-mix(in srgb, currentColor 26%, transparent); }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.accent}; }
`

/** Who a player beat and lost to. Each one opens its match. */
export function ResultTags({ results, onShowMatch }: { results: StandingResult[]; onShowMatch: (matchId: string) => void }) {
  const { t } = useTranslation()
  return (
    <Row gap="xs" wrap>
      {results.map(({ matchId, opponent, won, score, forfeit }) => {
        const detail = forfeit ? t('tournamentPage.dq') : score ? score.join('–') : ''
        const title = `${t(won ? 'tournamentPage.beat' : 'tournamentPage.lostTo', { name: opponent })} ${detail}`.trim()
        return (
          <ResultTag key={matchId} type="button" won={won} title={title} aria-label={title} onClick={() => onShowMatch(matchId)}>
            {opponent} {detail}
          </ResultTag>
        )
      })}
    </Row>
  )
}

const TONES: Partial<Record<NonNullable<StandingRow['where']>, Tone>> = {
  champion: 'accent', advanced: 'good', grandFinals: 'good', winnersSide: 'good', stillIn: 'good', losersSide: 'warn', disqualified: 'bad',
}

/** Where a player is now. Give the pools to say which one they are playing in. */
export function WhereBadge({ row: { where, pool }, pools = [] }: { row: StandingRow; pools?: Pool[] }) {
  const { t } = useTranslation()
  if (!where) return null
  const place = t(`tournamentPage.where.${where}`)
  const isPlaying = where === 'winnersSide' || where === 'losersSide' || where === 'stillIn'
  const stage = pools.length > 0 && isPlaying &&
    (pool === null ? t('tournamentPage.finalsTab') : t('tournamentPage.poolNamed', { name: pools[pool]?.name }))
  return <Badge tone={TONES[where]}>{!stage ? place : where === 'stillIn' ? stage : `${stage} · ${place}`}</Badge>
}
