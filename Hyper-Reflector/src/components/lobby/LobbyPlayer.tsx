import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Flame, User, Volume2, VolumeX } from 'lucide-react'
import type { ModerationTools } from '../../moderation/types'
import { useSettingsStore } from '../../state/store'
import type { V2User } from '../../types'
import { Avatar, Button, IconButton, Row, StatusDot, Text } from '../../ui'
import { AdapterIcon, UnstableMark } from '../ConnectionMarks'
import { CountryFlag } from '../CountryFlag'
import { ModBadge } from '../moderation/ModBadge'
import { ModerateButton } from '../moderation/ModerateButton'
import { PlayerTag } from '../PlayerTag'
import { UserTitle } from '../UserTitle'
import { resolvePing } from './ping'
import { PingBars } from './PingBars'

const Card = styled.article`
  padding: 5px ${({ theme }) => theme.space.sm};
  border-radius: ${({ theme }) => theme.radius.md};

  &:hover, &:focus-within { background: ${({ theme }) => theme.colors.raised}; }
  &:hover .challenge, &:focus-within .challenge { background: ${({ theme }) => theme.colors.raisedHover}; }
  .ping { padding: 0 2px; }
  .ping, .ping:hover { background: none; }
`

const Details = styled(Row)`
  height: 26px;
  padding-left: 34px;

  .facts { overflow: hidden; }
  .facts > * { flex-shrink: 0; }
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
  /** For when someone else here has the same name. */
  showTag?: boolean
  showStreak?: boolean
  challengeDisabled?: boolean
  matchesOffReason?: string
  measuring?: boolean
  unreachable?: boolean
  onViewProfile?: (uid: string) => void
  onChallenge?: (uid: string) => void
  onMeasurePing?: (uid: string) => void
  moderation?: ModerationTools
}

export function LobbyPlayer({
  user, currentUser, showTag, showStreak, challengeDisabled, matchesOffReason, measuring, unreachable, onViewProfile, onChallenge, onMeasurePing,
  moderation,
}: LobbyPlayerProps) {
  const { t } = useTranslation()
  const isMuted = useSettingsStore((s) => s.isUserMuted(user.uid))
  const toggleMutedUser = useSettingsStore((s) => s.toggleMutedUser)
  const isSelf = user.uid === currentUser?.uid
  const muted = !isSelf && isMuted
  const MuteIcon = isMuted ? VolumeX : Volume2
  const muteLabel = isMuted ? t('playerList.unmutePlayer') : t('playerList.mutePlayer')
  const ping = resolvePing(user, currentUser)
  const streak = showStreak ? (user.winStreak ?? 0) : 0
  const challengeHint = muted
    ? t('playerList.unmuteToChallenge')
    : challengeDisabled
      ? t('playerList.cannotChallenge')
      : matchesOffReason

  return (
    <Card style={{ opacity: muted ? 0.6 : 1, ...streakStyle(streak) }}>
      <Row style={{ minHeight: 28 }}>
        <Avatar name={user.userName} src={user.userProfilePic} size={26} />
        <CountryFlag code={user.countryCode} />
        <Text truncate title={user.userName} tone={isSelf ? 'nameSelf' : 'text'}>{user.userName}</Text>
        {showTag && <PlayerTag tag={user.tag} />}
        {isSelf && <Text size="xs" tone="muted">{t('playerList.you')}</Text>}
        <AdapterIcon quality={user.connectionQuality} />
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
            className="challenge"
            size="sm"
            disabled={!!challengeHint}
            title={challengeHint}
            onClick={() => onChallenge(user.uid)}
          >
            {t('playerList.challenge')}
          </Button>
        )}
      </Row>

      <Details>
        <Row grow className="facts" title={user.userTitle?.title}>
          {user.isRankQueued && (
            <Row gap="xs" title={t('playerList.searchingForRankedMatch')}>
              <StatusDot tone="warn" pulsing />
              <Text size="xs" tone="warn">{t('playerList.searching')}</Text>
            </Row>
          )}
          <UnstableMark quality={user.connectionQuality} />
          <Text size="xs" tone="muted" title={t('playerList.elo', { elo: user.accountElo })}>{user.accountElo}</Text>
          {streak > 0 && (
            <Row gap="xs" title={t('playerList.streakCount', { count: streak })}>
              <Flame size={12} color="#f97316" />
              <Text size="xs" bold>{streak}</Text>
            </Row>
          )}
          <ModBadge show={user.isModerator} />
          <UserTitle title={user.userTitle} />
        </Row>
        {!isSelf && (
          <Row gap="none">
            <ModerateButton user={user} currentUserUid={currentUser?.uid} moderation={moderation} />
            {onViewProfile && (
              <IconButton
                type="button"
                size="sm"
                variant="ghost"
                title={t('playerList.profile')}
                aria-label={t('playerList.profile')}
                onClick={() => onViewProfile(user.uid)}
              >
                <User size={14} />
              </IconButton>
            )}
            <IconButton
              type="button"
              size="sm"
              variant="ghost"
              title={muteLabel}
              aria-label={muteLabel}
              aria-pressed={isMuted}
              onClick={() => toggleMutedUser(user.uid)}
            >
              <MuteIcon size={14} />
            </IconButton>
          </Row>
        )}
      </Details>
    </Card>
  )
}
