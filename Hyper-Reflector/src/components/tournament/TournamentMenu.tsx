import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Pool } from '../../tournaments/pools'
import { getStandingRows } from '../../tournaments/standings'
import type { TournamentMatch, TournamentRegistration } from '../../types'
import { Divider, Panel, Row, Tabs, Text } from '../../ui'
import { PlayerLink } from './PlayerLinks'
import { PlayersTab } from './PlayersTab'
import { StandingsTab } from './StandingsTab'

type TournamentMenuProps = {
  matches: TournamentMatch[]
  pools: Pool[]
  /** Best seed first. */
  registrations: TournamentRegistration[]
  /** Players who were disqualified. */
  out: string[]
  currentUid: string | null
  /** More than one when they are level, none until it is over. */
  champions: TournamentRegistration[]
  /** Goes on the right of the bar. */
  actions?: ReactNode
  onShowMatch: (matchId: string) => void
}

/** A bar above the bracket that opens the list of players or the standings. */
export function TournamentMenu({
  matches, pools, registrations, out, currentUid, champions, actions, onShowMatch,
}: TournamentMenuProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<'players' | 'standings' | null>(null)
  const rows = useMemo(() => getStandingRows(matches, out), [matches, out])

  return (
    <Panel style={{ flexShrink: 0 }}>
      <Row pad="md" wrap justify="space-between" style={{ minHeight: 58 }}>
        <Tabs
          label={t('tournamentPage.playersAndStandings')}
          active={open}
          onChange={(tab) => setOpen(tab === open ? null : tab)}
          items={[
            { id: 'players', label: t('tournamentPage.players') },
            { id: 'standings', label: t('tournamentPage.standings') },
          ]}
        />
        <Row wrap justify="end">
          {champions.length > 0 && (
            <>
              <Text tone="muted">{t(champions.length > 1 ? 'tournamentPage.sharedFirst' : 'tournamentPage.champion')}</Text>
              {champions.map(({ uid, userName }) => <PlayerLink key={uid} uid={uid} name={userName} size="lg" bold tone="accent" />)}
            </>
          )}
          {actions}
        </Row>
      </Row>
      {open && <Divider />}
      {open === 'players' && <PlayersTab players={registrations} rows={rows} pools={pools} currentUid={currentUid} />}
      {open === 'standings' && (
        <StandingsTab
          matches={matches}
          pools={pools}
          registrations={registrations}
          out={out}
          currentUid={currentUid}
          onShowMatch={onShowMatch}
        />
      )}
    </Panel>
  )
}
