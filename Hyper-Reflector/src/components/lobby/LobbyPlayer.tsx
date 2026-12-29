import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { BellOff, Flame } from 'lucide-react'
import { useSettingsStore } from '../../state/store'
import type { V2User } from '../../types'
import { Avatar, Badge, Button, Row, StatusDot, Text } from '../../ui'
import { CountryFlag } from '../CountryFlag'
import { UserTitle } from '../UserTitle'
import { resolvePing } from './ping'
import { PingBars } from './PingBars'

const Card = styled.article`
  padding: 5px ${({ theme }) => theme.space.sm};
  border-radius: ${({ theme }) => theme.radius.md};

  .more { display: grid; grid-template-rows: 0fr; visibility: hidden; transition: grid-template-rows 0.2s ease-out; }
  .more > div { overflow: hidden; }

  &:hover, &:focus-within { background: ${({ theme }) => theme.colors.raised}; }
  &:hover .more, &:focus-within .more { grid-template-rows: 1fr; visibility: visible; }
  &:hover button, &:focus-within button { background-color: ${({ theme }) => theme.colors.raisedHover}; }
  button.ping { padding: 0 2px; background: none; }
`

const ZoomOnHover = styled.span`
  display: flex;
  transform-origin: left center;
  transition: transform 0.15s;

  &:hover { position: relative; z-index: 2; transform: scale(2); }
`

function streakStyle(streak: number): React.CSSProperties {
  if (streak <= 0) return {}
  const strength = Math.min(streak, 10) / 10
  const alpha = (amount: number) => Math.round(strength * amount).toString(16).padStart(2, '0')
  return {
    boxShadow: `inset 0 0 ${4 + strength * 18}px #f97316${alpha(180)}, inset 2px 0 0 #f97316${alpha(255)}`,
  }
}

type LobbyPlayerProps = {
  user: V2User
  currentUser?: V2User | null
  showStreak?: boolean
  challengeDisabled?: boolean
  measuring?: boolean
  unreachable?: boolean
  onViewProfile?: (uid: string) => void
  onChallenge?: (uid: string) => void
  onMeasurePing?: (uid: string) => void
}

export function LobbyPlayer({
  user, currentUser, showStreak, challengeDisabled, measuring, unreachable, onViewProfile, onChallenge, onMeasurePing,
}: LobbyPlayerProps) {
  const { t } = useTranslation()
  const isMuted = useSettingsStore((s) => s.isUserMuted(user.uid))
  const toggleMutedUser = useSettingsStore((s) => s.toggleMutedUser)
  const isSelf = user.uid === currentUser?.uid
  const muted = !isSelf && isMuted
  const ping = resolvePing(user, currentUser)
  const streak = showStreak ? (user.winStreak ?? 0) : 0
  const challengeHint = muted
    ? t('playerList.unmuteToChallenge')
    : challengeDisabled
      ? t('playerList.cannotChallenge')
      : undefined

  return (
    <Card style={{ opacity: muted ? 0.6 : 1, ...streakStyle(streak) }}>
      <Row style={{ minHeight: 28 }}>
        <ZoomOnHover><Avatar name={user.userName} src={user.userProfilePic} size={26} /></ZoomOnHover>
        <CountryFlag code={user.countryCode} />
        <Text truncate title={user.userName} tone={isSelf ? 'nameSelf' : 'text'}>{user.userName}</Text>
        {isSelf && <Text size="xs" tone="muted">{t('playerList.you')}</Text>}
        <div style={{ flex: 1 }} />
        {!isSelf && (
          <Button
            type="button"
            className="ping"
            size="sm"
            variant="ghost"
            disabled={!onMeasurePing}
            title={t('playerList.clickToMeasurePing')}
            onClick={() => onMeasurePing?.(user.uid)}
          >
            {ping.ping !== null || measuring || unreachable
              ? <PingBars {...ping} measuring={measuring} unreachable={unreachable} />
              : t('playerList.noPingDash')}
          </Button>
        )}
        {!isSelf && onChallenge && (
          <Button
            type="button"
            size="sm"
            disabled={!!challengeHint}
            title={challengeHint}
            onClick={() => onChallenge(user.uid)}
          >
            {t('playerList.challenge')}
          </Button>
        )}
      </Row>

      {(muted || user.userTitle?.title || user.isRankQueued) && (
        <Row wrap gap="xs" style={{ paddingLeft: 34 }}>
          <UserTitle title={user.userTitle} />
          {muted && <Badge><BellOff size={10} />&nbsp;{t('playerList.muted')}</Badge>}
          {user.isRankQueued && (
            <Row gap="xs" title={t('playerList.searchingForRankedMatch')}>
              <StatusDot tone="warn" pulsing />
              <Text size="xs" tone="warn">{t('playerList.searching')}</Text>
            </Row>
          )}
        </Row>
      )}

      <div className="more">
        <div>
          <Row wrap style={{ padding: '4px 0 2px 34px' }}>
            <Text size="xs" tone="muted">{t('playerList.elo', { elo: user.accountElo })}</Text>
            {streak > 0 && (
              <Row gap="xs">
                <Flame size={12} color="#f97316" />
                <Text size="xs" bold>{t('playerList.streakCount', { count: streak })}</Text>
              </Row>
            )}
            <div style={{ flex: 1 }} />
            {!isSelf && onViewProfile && (
              <Button type="button" size="sm" onClick={() => onViewProfile(user.uid)}>
                {t('playerList.profile')}
              </Button>
            )}
            {!isSelf && (
              <Button
                type="button"
                size="sm"
                title={isMuted ? t('playerList.unmutePlayer') : t('playerList.mutePlayer')}
                onClick={() => toggleMutedUser(user.uid)}
              >
                {isMuted ? t('playerList.unmute') : t('playerList.mute')}
              </Button>
            )}
          </Row>
        </div>
      </div>
    </Card>
  )
}
