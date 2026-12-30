import { useTranslation } from 'react-i18next'
import type { V2User } from '../types'
import { Button, Panel, PanelBody, PanelHeader, PlayerRow, Row, Text, Versus } from '../ui'
import { CountryFlag } from './CountryFlag'
import { LobbyPlayer } from './lobby/LobbyPlayer'
import { isMockUserId } from '../match'

const STREAK_GAME = 'sfiii3nr1'

function groupPlayers(users: V2User[]) {
  const available: V2User[] = []
  const away: V2User[] = []
  const matches = new Map<string, V2User[]>()

  for (const user of users) {
    if (user.isAfk) away.push(user)
    else if (user.currentMatchId) matches.set(user.currentMatchId, [...(matches.get(user.currentMatchId) ?? []), user])
    else available.push(user)
  }

  // With only one player here, the opponent is in another lobby, so list them as away.
  const pairs = [...matches.values()].filter((group) => {
    if (group.length > 1) return true
    away.push(group[0])
    return false
  })
  return { available, away, pairs }
}

function MatchSide({ user, end }: { user: V2User; end?: boolean }) {
  return (
    <Row style={{ flexDirection: end ? 'row-reverse' : 'row' }}>
      <CountryFlag code={user.countryCode} />
      <Text truncate title={user.userName}>{user.userName}</Text>
    </Row>
  )
}

type MatchPairProps = {
  players: V2User[]
  currentUserUid?: string
  onSpectate?: (matchId: string) => void
  onRecord?: () => void
}

function MatchPair({ players: [p1, p2], currentUserUid, onSpectate, onRecord }: MatchPairProps) {
  const { t } = useTranslation()
  const matchId = p1.currentMatchId
  const isOwnMatch = p1.uid === currentUserUid || p2.uid === currentUserUid
  const canSpectate = !!onSpectate && !!matchId && !isOwnMatch
  const canRecord = !!onRecord && isMockUserId(p1.uid) && isMockUserId(p2.uid)
  return (
    <div>
      <Versus left={<MatchSide user={p1} />} right={<MatchSide user={p2} end />}>
        <Text size="xs" tone="muted">{t('playerList.vs')}</Text>
      </Versus>
      {(canSpectate || canRecord) && (
        <Row>
          {canSpectate && (
            <Button
              type="button"
              size="sm"
              block
              title="Debug: launches this match for real (two local bot processes) plus a third process watching it via the spectate relay."
              onClick={() => onSpectate(matchId)}
            >
              Spectate
            </Button>
          )}
          {canRecord && (
            <Button
              type="button"
              size="sm"
              block
              title="Debug: launches this match for real (two local games) and records it with the replay appliance set up in the Lab."
              onClick={onRecord}
            >
              Record
            </Button>
          )}
        </Row>
      )}
    </div>
  )
}

type PlayerListProps = {
  users: V2User[]
  currentUser?: V2User | null
  lobbyGame?: string
  onViewProfile?: (uid: string) => void
  onChallenge?: (uid: string) => void
  challengeDisabled?: boolean
  measuringUids?: ReadonlySet<string>
  unreachableUids?: ReadonlySet<string>
  onMeasurePing?: (uid: string) => void
  onSpectateMatch?: (matchId: string) => void
  onRecordMatch?: () => void
}

export function PlayerList({
  users, currentUser, lobbyGame, onViewProfile, onChallenge, challengeDisabled, measuringUids, unreachableUids,
  onMeasurePing, onSpectateMatch, onRecordMatch,
}: PlayerListProps) {
  const { t } = useTranslation()
  const { available, away, pairs } = groupPlayers(users)

  return (
    <Panel>
      {pairs.length > 0 && (
        <>
          <PanelHeader>{t('playerList.inMatchCount', { count: pairs.flat().length })}</PanelHeader>
          <PanelBody style={{ flex: '0 1 auto', minHeight: 44, maxHeight: 180, paddingBlock: 0 }}>
            {pairs.map((players) => (
              <MatchPair
                key={players[0].uid}
                players={players}
                currentUserUid={currentUser?.uid}
                onSpectate={onSpectateMatch}
                onRecord={onRecordMatch}
              />
            ))}
          </PanelBody>
        </>
      )}

      <PanelHeader>{t('playerList.playersCount', { count: available.length })}</PanelHeader>
      <PanelBody style={{ flex: '1 1 0', padding: 4, paddingTop: 0 }}>
        {users.length === 0 && (
          <Text as="p" size="sm" tone="muted" style={{ padding: 24, textAlign: 'center' }}>
            {t('playerList.noPlayersInLobby')}
          </Text>
        )}
        {available.map((user) => (
          <LobbyPlayer
            key={user.uid}
            user={user}
            currentUser={currentUser}
            showStreak={!lobbyGame || lobbyGame === STREAK_GAME}
            challengeDisabled={challengeDisabled}
            measuring={measuringUids?.has(user.uid)}
            unreachable={unreachableUids?.has(user.uid)}
            onViewProfile={onViewProfile}
            onChallenge={onChallenge}
            onMeasurePing={onMeasurePing}
          />
        ))}
      </PanelBody>

      {away.length > 0 && (
        <>
          <PanelHeader>{t('playerList.afkCount', { count: away.length })}</PanelHeader>
          <PanelBody style={{ flex: '0 1 auto', minHeight: 36, maxHeight: 110, paddingBlock: 0 }}>
            {away.map((user) => (
              <PlayerRow key={user.uid} name={user.userName} country={user.countryCode} away>
                <Text size="xs" tone="muted">{t('playerList.afk')}</Text>
              </PlayerRow>
            ))}
          </PanelBody>
        </>
      )}
    </Panel>
  )
}
