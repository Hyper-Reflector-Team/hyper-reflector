import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { isMockUserId } from '../match'
import type { ModerationTools } from '../moderation/types'
import type { V2User } from '../types'
import { EmptyText, Panel, PanelBody, PanelHeader, PlayerRow } from '../ui'
import { groupPlayers, type LobbyMatch } from '../utils/lobbyMatches'
import { HostBadge } from './lobby/HostBadge'
import { LobbyPlayer } from './lobby/LobbyPlayer'
import { MatchPair } from './lobby/MatchPair'
import type { MockTools } from './lobby/MockMatchTools'
import { ProfileButton } from './lobby/ProfileButton'
import { ModBadge } from './moderation/ModBadge'
import { ModerateButton } from './moderation/ModerateButton'

const STREAK_GAME = 'sfiii3nr1'

const GroupHeader = styled(PanelHeader)`
  position: sticky;
  z-index: 1;
  top: 0;
`

const GroupBody = styled.div`
  padding: 0 ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.sm};
`

const AwayPlayer = styled.div`
  padding: 0 ${({ theme }) => theme.space.sm};
`

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <GroupHeader>{title}</GroupHeader>
      <GroupBody>{children}</GroupBody>
    </section>
  )
}

type PlayerListProps = {
  users: V2User[]
  currentUser?: V2User | null
  lobbyGame?: string
  hostUid?: string
  onViewProfile?: (uid: string) => void
  onChallenge?: (uid: string) => void
  challengeDisabled?: boolean
  challengedUids: ReadonlySet<string>
  /** Mock players can still be challenged, since those matches stay on this PC. */
  matchesOffReason?: string
  measuringUids?: ReadonlySet<string>
  unreachableUids?: ReadonlySet<string>
  onMeasurePing?: (uid: string) => void
  matches: LobbyMatch[]
  onWatchMatch?: (matchId: string, title: string) => void
  onWatchMock?: () => void
  mockTools?: MockTools
  moderation?: ModerationTools
}

export function PlayerList({
  users, currentUser, lobbyGame, hostUid, onViewProfile, onChallenge, challengeDisabled, challengedUids, matchesOffReason, measuringUids, unreachableUids,
  onMeasurePing, matches, onWatchMatch, onWatchMock, mockTools, moderation,
}: PlayerListProps) {
  const { t } = useTranslation()
  const { available, away, inMatch } = useMemo(() => groupPlayers(users, matches), [users, matches])

  return (
    <Panel>
      <PanelBody style={{ padding: 0 }}>
        <Group title={t('playerList.playersCount', { count: available.length })}>
          {users.length === 0 && <EmptyText>{t('playerList.noPlayersInLobby')}</EmptyText>}
          {available.map((user) => (
            <LobbyPlayer
              key={user.uid}
              user={user}
              currentUser={currentUser}
              isHost={user.uid === hostUid}
              showStreak={!lobbyGame || lobbyGame === STREAK_GAME}
              challengeDisabled={challengeDisabled}
              challenged={challengedUids.has(user.uid)}
              matchesOffReason={isMockUserId(user.uid) ? undefined : matchesOffReason}
              measuring={measuringUids?.has(user.uid)}
              unreachable={unreachableUids?.has(user.uid)}
              onViewProfile={onViewProfile}
              onChallenge={onChallenge}
              onMeasurePing={onMeasurePing}
              moderation={moderation}
            />
          ))}
        </Group>

        {inMatch.length > 0 && (
          <Group title={t('playerList.inMatchCount', { count: inMatch.flatMap(({ here }) => here).length })}>
            {inMatch.map((group) => (
              <MatchPair
                key={group.here[0].uid}
                group={group}
                currentUserUid={currentUser?.uid}
                hostUid={hostUid}
                onWatch={onWatchMatch}
                onWatchMock={onWatchMock}
                mockTools={mockTools}
              />
            ))}
          </Group>
        )}

        {away.length > 0 && (
          <Group title={t('playerList.afkCount', { count: away.length })}>
            {away.map((user) => (
              <AwayPlayer key={user.uid}>
                <PlayerRow
                  name={user.userName}
                  tag={user.tag}
                  country={user.countryCode}
                  away
                  marks={<><ModBadge show={user.isModerator} /><HostBadge show={user.uid === hostUid} /></>}
                >
                  <ModerateButton user={user} currentUserUid={currentUser?.uid} moderation={moderation} />
                  {user.uid !== currentUser?.uid && <ProfileButton uid={user.uid} onView={onViewProfile} />}
                </PlayerRow>
              </AwayPlayer>
            ))}
          </Group>
        )}
      </PanelBody>
    </Panel>
  )
}
