import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Pool } from '../../tournaments/pools'
import type { StandingRow } from '../../tournaments/standings'
import type { TournamentRegistration } from '../../types'
import { Input, Row, ScrollArea, Text } from '../../ui'
import { fuzzyFilter } from '../../utils/fuzzyMatch'
import { WhereBadge } from './standingParts'
import { TournamentPlayerCard, hasRatings } from './TournamentPlayerCard'

type PlayersTabProps = {
  /** Best seed first. */
  players: TournamentRegistration[]
  rows: StandingRow[]
  pools: Pool[]
  currentUid: string | null
}

/** Everyone in the tournament by seed. Their names open their details. */
export function PlayersTab({ players, rows, pools, currentUid }: PlayersTabProps) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const seeds = new Map(players.map((p, i) => [p.uid, i + 1]))
  const withRatings = hasRatings(players)
  const standings = new Map(rows.map((row) => [row.uid, row]))

  const wanted = text.trim()
  const shown = !wanted ? players
    : wanted.startsWith('#') ? players.filter((p) => p.tag?.startsWith(wanted.slice(1)))
    : fuzzyFilter(players, wanted, (p) => p.userName)

  return (
    <>
      <Row pad="md" justify="space-between">
        <Text size="sm" tone="muted">{t('tournamentPage.playersHint')}</Text>
        <Input
          type="search"
          aria-label={t('tournamentPage.findPlayer')}
          placeholder={t('tournamentPage.findPlayer')}
          autoComplete="off"
          value={text}
          style={{ width: 180, height: 26, flexShrink: 0 }}
          onChange={(e) => setText(e.target.value)}
        />
      </Row>
      <ScrollArea as="ol">
        {shown.map((player) => {
          const row = standings.get(player.uid)
          return (
            <TournamentPlayerCard
              key={player.uid}
              data-player-row={player.userName}
              player={player}
              withRatings={withRatings}
              showCode
              place={seeds.get(player.uid)}
              highlight={player.uid === currentUid}
              badge={row && <WhereBadge row={row} pools={pools} />}
            />
          )
        })}
        {shown.length === 0 && <li><Text tone="muted">{t('tournamentPage.nobodyFound')}</Text></li>}
      </ScrollArea>
    </>
  )
}
