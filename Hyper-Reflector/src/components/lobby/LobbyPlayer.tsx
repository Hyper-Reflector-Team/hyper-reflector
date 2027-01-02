import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Volume2, VolumeX } from 'lucide-react'
import type { ModerationTools } from '../../moderation/types'
import { useSettingsStore } from '../../state/store'
import type { V2User } from '../../types'
import { Avatar, Button, IconButton, Row, StatusDot, Text } from '../../ui'
import { CountryFlag } from '../CountryFlag'
import { ModBadge } from '../moderation/ModBadge'
import { ModerateButton } from '../moderation/ModerateButton'
import { PlayerName } from '../PlayerName'
import { Rating } from '../Rating'
import { UserTitle } from '../UserTitle'
import { WinStreak } from '../WinStreak'
import { ChallengeButton } from './ChallengeButton'
import { HostBadge } from './HostBadge'
import { resolvePing } from './ping'
import { PingBars } from './PingBars'
import { ProfileButton } from './ProfileButton'

const Card = styled.article`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  padding: 3px ${({ theme }) => theme.space.sm};
  border-radius: ${({ theme }) => theme.radius.md};

  &:hover, &:focus-within { background: ${({ theme }) => theme.colors.raised}; }
  &:hover .challenge, &:focus-within .challenge { background: ${({ theme }) => theme.colors.raisedHover}; }
  .ping { padding: 0 2px; }
  .ping, .ping:hover { background: none; }
`

const Lines = styled.div`
  flex: 1;
  min-width: 0;
`

const Details = styled(Row)`
  height: 22px;

  .facts { overflow: hidden; }
  .facts > * { flex-shrink: 0; }
  .facts > .title { display: flex; flex-shrink: 1; min-width: 0; }
  .title > span { flex-shrink: 1; overflow: hidden; text-overflow: ellipsis; }
  button { height: 22px; }
`

type LobbyPlayerProps = {
  user: V2User
  currentUser?: V2User | null
  showStreak?: boolean
  isHost?: boolean
  challengeDisabled?: boolean
  /** They still have to answer our challenge. */
  challenged?: boolean
  matchesOffReason?: string
  measuring?: boolean
  unreachable?: boolean
  onViewProfile?: (uid: string) => void
  onChallenge?: (uid: string) => void
  onMeasurePing?: (uid: string) => void
  moderation?: ModerationTools
}

export function LobbyPlayer({
  user, currentUser, showStreak, isHost, challengeDisabled, challenged, matchesOffReason, measuring, unreachable, onViewProfile, onChallenge, onMeasurePing,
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
    : challenged
      ? t('playerList.waitingForAnswer')
      : challengeDisabled
        ? t('playerList.cannotChallenge')
        : matchesOffReason

  return (
    <Card style={{ opacity: muted ? 0.6 : 1 }}>
      <Avatar name={user.userName} src={user.userProfilePic} size={34} badge={isHost && <HostBadge show />} bottomBadge={streak > 0 && <WinStreak count={streak} />} />
      <Lines>
        <Row style={{ minHeight: 26 }}>
          <CountryFlag code={user.countryCode} />
          <PlayerName name={user.userName} tag={user.tag}>
            <Text truncate tone={isSelf ? 'nameSelf' : 'text'}>{user.userName}</Text>
          </PlayerName>
          <ModBadge show={user.isModerator} />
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
              <PingBars {...ping} quality={user.connectionQuality} measuring={measuring} unreachable={unreachable} />
            </Button>
          )}
          {!isSelf && onChallenge && (
            <ChallengeButton challenged={challenged} hint={challengeHint} onClick={() => onChallenge(user.uid)} />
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
            <Rating elo={user.accountElo} />
            <div className="title"><UserTitle title={user.userTitle} /></div>
          </Row>
          {!isSelf && (
            <Row gap="none">
              <ModerateButton user={user} currentUserUid={currentUser?.uid} moderation={moderation} />
              <ProfileButton uid={user.uid} onView={onViewProfile} />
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
      </Lines>
    </Card>
  )
}
