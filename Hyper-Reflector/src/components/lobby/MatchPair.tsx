import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Eye } from 'lucide-react'
import { MOCK_DEMO_MATCH_ID, SHOW_MATCH_TOOLS } from '../../debug/mockLobby'
import { getGameName } from '../../games'
import { useNow } from '../../hooks/useNow'
import type { V2User } from '../../types'
import { Button, Row, Text, Versus } from '../../ui'
import type { LobbyMatch, MatchGroup, MatchPlayer } from '../../utils/lobbyMatches'
import { CountryFlag } from '../CountryFlag'
import { PlayerName } from '../PlayerName'
import { ModBadge } from '../moderation/ModBadge'
import { HostBadge } from './HostBadge'
import { MockMatchTools, type MockTools } from './MockMatchTools'

const Pair = styled.div`
  padding: ${({ theme }) => `${theme.space.xs} ${theme.space.sm}`};

  .sides { min-height: 24px; }
  .facts { min-height: 22px; }
`

const WatchButton = styled(Button)`
  flex-shrink: 0;
  height: 22px;
  padding: 0 ${({ theme }) => theme.space.xs};
  margin-right: -${({ theme }) => theme.space.xs};
`

function MatchSide({ player, tag, marks, end }: { player?: MatchPlayer; tag?: string; marks?: ReactNode; end?: boolean }) {
  const { t } = useTranslation()
  return (
    <Row style={{ flexDirection: end ? 'row-reverse' : 'row' }}>
      <CountryFlag code={player?.countryCode} />
      {player ? <PlayerName name={player.userName} tag={tag} /> : <Text truncate tone="muted">{t('playerList.guest')}</Text>}
      {marks}
    </Row>
  )
}

function MatchFacts({ match }: { match: LobbyMatch }) {
  const { t } = useTranslation()
  const minutes = Math.floor((useNow(15_000) - match.startedAt) / 60_000)
  const time = minutes < 1 ? t('playerList.justStarted') : t('playerList.matchMinutes', { count: minutes })
  const facts = [match.gameName && getGameName(match.gameName), match.startedAt > 0 && time].filter(Boolean).join(' · ')
  return <Text size="xs" tone="muted" truncate title={facts}>{facts}</Text>
}

export type MatchActions = {
  onWatch?: (matchId: string, title: string) => void
  onWatchMock?: () => void
  mockTools?: MockTools
}

type MatchPairProps = MatchActions & {
  group: MatchGroup
  currentUserUid?: string
  hostUid?: string
}

export function MatchPair({
  group: { here, elsewhere, match }, currentUserUid, hostUid, onWatch, onWatchMock, mockTools,
}: MatchPairProps) {
  const { t } = useTranslation()
  const [p1, p2] = here
  const opponent = p2 ?? elsewhere
  const isOwnMatch = here.some(({ uid }) => uid === currentUserUid)
  const isMockPair = match?.id === MOCK_DEMO_MATCH_ID
  const viewers = match?.viewers
  const watch = isMockPair
    ? onWatchMock
    : match && onWatch && (() => onWatch(match.id, t('stream.matchTitle', { p1: p1.userName, p2: opponent?.userName ?? t('playerList.guest') })))
  const watchLabel = `${t('stream.watchLive')} · ${t('stream.watchingCount', { count: viewers ?? 0 })}`

  const marksOf = (user: V2User) => <><ModBadge show={user.isModerator} /><HostBadge show={user.uid === hostUid} /></>

  return (
    <Pair>
      <Versus className="sides" left={<MatchSide player={p1} tag={p1.tag} marks={marksOf(p1)} />} right={<MatchSide player={opponent} tag={p2?.tag} marks={p2 && marksOf(p2)} end />}>
        <Text size="xs" tone="muted">{t('playerList.vs')}</Text>
      </Versus>
      {match && (
        <Row justify="space-between" className="facts">
          <MatchFacts match={match} />
          {viewers !== undefined && (
            <WatchButton
              type="button"
              size="sm"
              variant="ghost"
              disabled={!watch || isOwnMatch}
              title={watchLabel}
              aria-label={watchLabel}
              onClick={watch}
            >
              <Eye size={14} /> {viewers}
            </WatchButton>
          )}
        </Row>
      )}
      {SHOW_MATCH_TOOLS && isMockPair && mockTools && <MockMatchTools {...mockTools} />}
    </Pair>
  )
}
