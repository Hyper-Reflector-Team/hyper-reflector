import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Pool } from '../../tournaments/pools'
import { getStandingRows } from '../../tournaments/standings'
import type { TournamentMatch, TournamentRegistration } from '../../types'
import { Row, ScrollArea, Select, Tabs, Text } from '../../ui'
import { FindPlayer } from './FindPlayer'
import { ResultTags, WhereBadge } from './standingParts'
import { TournamentPlayerCard, hasRatings } from './TournamentPlayerCard'

const SIZES = [3, 8, 16, 32]

type StandingsTabProps = {
  matches: TournamentMatch[]
  pools: Pool[]
  registrations: TournamentRegistration[]
  /** Players who were disqualified. */
  out: string[]
  currentUid: string | null
  onShowMatch: (matchId: string) => void
}

/** How everyone is doing, and who they beat and lost to. */
export function StandingsTab({ matches, pools, registrations, out, currentUid, onShowMatch }: StandingsTabProps) {
  const { t } = useTranslation()
  const [poolIndex, setPoolIndex] = useState<number | null>(null)
  const [top, setTop] = useState('all')
  const [found, setFound] = useState<{ uid: string } | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const pool = poolIndex === null ? undefined : pools[poolIndex]
  const rows = useMemo(
    () => getStandingRows(matches, out, pool, new Map(registrations.map((r, i) => [r.uid, i]))),
    [matches, out, pool, registrations],
  )
  const sizes = SIZES.filter((size) => size < rows.length).map(String)
  // A pool can have fewer players than the size that was picked.
  const shownTop = sizes.includes(top) ? top : 'all'
  const shown = shownTop === 'all' ? rows : rows.slice(0, Number(shownTop))
  const players = useMemo(() => new Map(registrations.map((r) => [r.uid, r])), [registrations])
  const withRatings = hasRatings(registrations)

  useEffect(() => {
    if (found) listRef.current?.querySelector('[data-found]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [found])

  const findPlayer = (uid: string | null) => {
    if (uid && pool && !pool.players.some((p) => p.uid === uid)) setPoolIndex(null)
    if (uid && !shown.some((row) => row.uid === uid)) setTop('all')
    setFound(uid ? { uid } : null)
  }

  return (
    <>
      <Row pad="md" wrap justify="space-between">
        {sizes.length > 0 && (
          <Tabs
            label={t('tournamentPage.placements')}
            size="sm"
            active={shownTop}
            onChange={setTop}
            items={['all', ...sizes].map((id) => ({
              id,
              label: id === 'all' ? t('tournamentPage.allPlaces') : t('tournamentPage.top', { count: Number(id) }),
            }))}
          />
        )}
        <Row wrap justify="end" style={{ marginLeft: 'auto' }}>
          {pools.length > 0 && (
            <Select
              aria-label={t('tournamentPage.pools')}
              value={pool ? String(pool.index) : ''}
              style={{ width: 'auto', height: 26 }}
              onChange={(e) => setPoolIndex(e.target.value === '' ? null : Number(e.target.value))}
            >
              <option value="">{t('tournamentPage.everyone')}</option>
              {pools.map(({ index, name }) => (
                <option key={index} value={index}>{t('tournamentPage.poolNamed', { name })}</option>
              ))}
            </Select>
          )}
          <FindPlayer players={registrations} onFind={findPlayer} />
        </Row>
      </Row>
      <ScrollArea as="ol" ref={listRef}>
        {shown.map((row) => {
          const player = players.get(row.uid)
          if (!player) return null
          const games = row.gamesWon + row.gamesLost > 0 && t('tournamentPage.gamesLine', { won: row.gamesWon, lost: row.gamesLost })
          return (
            <TournamentPlayerCard
              key={row.uid}
              player={player}
              withRatings={withRatings}
              place={row.rank}
              statLine={t('tournamentPage.winsLine', { wins: row.wins, losses: row.losses })}
              badge={<WhereBadge row={row} pools={pool ? undefined : pools} />}
              highlight={row.uid === currentUid}
              away={row.where === 'disqualified' || row.where === 'out'}
              found={found?.uid === row.uid}
            >
              {row.results.length > 0 && (
                <Row gap="sm" align="start">
                  <ResultTags results={row.results} onShowMatch={onShowMatch} />
                  {games && <Text size="sm" tone="muted" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>{games}</Text>}
                </Row>
              )}
            </TournamentPlayerCard>
          )
        })}
      </ScrollArea>
    </>
  )
}
