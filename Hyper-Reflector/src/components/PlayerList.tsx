import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye } from 'lucide-react'
import type { LiveMatches } from '../hooks/useMatchStreams'
import type { ModerationTools } from '../moderation/types'
import type { V2User } from '../types'
import { Button, Panel, PanelBody, PanelHeader, PlayerRow, Row, Text, Versus } from '../ui'
import { CountryFlag } from './CountryFlag'
import { PlayerTag } from './PlayerTag'
import { LobbyPlayer } from './lobby/LobbyPlayer'
import { ModerateButton } from './moderation/ModerateButton'
import { isMockUserId } from '../match'
import { findSharedNames } from '../utils/sharedNames'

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

function MatchSide({ user, showTag, end, action }: { user: V2User; showTag?: boolean; end?: boolean; action?: ReactNode }) {
  return (
    <Row style={{ flexDirection: end ? 'row-reverse' : 'row' }}>
      <CountryFlag code={user.countryCode} />
      <Text truncate title={user.userName}>{user.userName}</Text>
      {showTag && <PlayerTag tag={user.tag} />}
      {action}
    </Row>
  )
}

type MatchPairProps = {
  players: V2User[]
  sharedNames: ReadonlySet<string>
  currentUserUid?: string
  liveMatches?: LiveMatches
  onWatch?: (matchId: string, title: string) => void
  onWatchMock?: () => void
  onSpectate?: (matchId: string) => void
  onRecord?: () => void
  onRelay?: () => void
  moderation?: ModerationTools
}

function MatchPair({
  players: [p1, p2], sharedNames, currentUserUid, liveMatches, onWatch, onWatchMock, onSpectate, onRecord, onRelay, moderation,
}: MatchPairProps) {
  const { t } = useTranslation()
  const matchId = p1.currentMatchId
  const isOwnMatch = p1.uid === currentUserUid || p2.uid === currentUserUid
  const canSpectate = !!onSpectate && !!matchId && !isOwnMatch
  const viewers = matchId ? liveMatches?.[matchId] : undefined
  const canWatch = !!onWatch && !isOwnMatch && viewers !== undefined
  const isMockPair = isMockUserId(p1.uid) && isMockUserId(p2.uid)
  const canRecord = !!onRecord && isMockPair
  const moderate = (user: V2User) => <ModerateButton user={user} currentUserUid={currentUserUid} moderation={moderation} />
  return (
    <div>
      <Versus left={<MatchSide user={p1} showTag={sharedNames.has(p1.uid)} action={moderate(p1)} />} right={<MatchSide user={p2} showTag={sharedNames.has(p2.uid)} end action={moderate(p2)} />}>
        <Text size="xs" tone="muted">{t('playerList.vs')}</Text>
      </Versus>
      {canWatch && (
        <Button
          type="button"
          size="sm"
          block
          onClick={() => onWatch(matchId!, t('stream.matchTitle', { p1: p1.userName, p2: p2.userName }))}
        >
          <Eye size={13} /> {t('stream.watchLive')}{viewers > 0 && ` · ${t('stream.watchingCount', { count: viewers })}`}
        </Button>
      )}
      {isMockPair && onWatchMock && (
        <Button
          type="button"
          size="sm"
          block
          title="Debug: launches this match for real (two local games) and streams it back to you through the server."
          onClick={onWatchMock}
        >
          <Eye size={13} /> {t('stream.watchLive')}
        </Button>
      )}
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
              Emulator spectate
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
      {isMockPair && onRelay && (
        <Button
          type="button"
          size="sm"
          block
          title="Debug: launches this match for real (two local games) with every packet going through Cloudflare, then reports the data used."
          onClick={onRelay}
        >
          Play through Cloudflare
        </Button>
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
  /** Mock players can still be challenged, since those matches stay on this PC. */
  matchesOffReason?: string
  measuringUids?: ReadonlySet<string>
  unreachableUids?: ReadonlySet<string>
  onMeasurePing?: (uid: string) => void
  liveMatches?: LiveMatches
  onWatchMatch?: (matchId: string, title: string) => void
  onWatchMock?: () => void
  onSpectateMatch?: (matchId: string) => void
  onRecordMatch?: () => void
  onRelayMatch?: () => void
  moderation?: ModerationTools
}

export function PlayerList({
  users, currentUser, lobbyGame, onViewProfile, onChallenge, challengeDisabled, matchesOffReason, measuringUids, unreachableUids,
  onMeasurePing, liveMatches, onWatchMatch, onWatchMock, onSpectateMatch, onRecordMatch, onRelayMatch, moderation,
}: PlayerListProps) {
  const { t } = useTranslation()
  const { available, away, pairs } = groupPlayers(users)
  const sharedNames = useMemo(() => findSharedNames(users), [users])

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
                sharedNames={sharedNames}
                currentUserUid={currentUser?.uid}
                liveMatches={liveMatches}
                onWatch={onWatchMatch}
                onWatchMock={onWatchMock}
                onSpectate={onSpectateMatch}
                onRecord={onRecordMatch}
                onRelay={onRelayMatch}
                moderation={moderation}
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
            showTag={sharedNames.has(user.uid)}
            showStreak={!lobbyGame || lobbyGame === STREAK_GAME}
            challengeDisabled={challengeDisabled}
            matchesOffReason={isMockUserId(user.uid) ? undefined : matchesOffReason}
            measuring={measuringUids?.has(user.uid)}
            unreachable={unreachableUids?.has(user.uid)}
            onViewProfile={onViewProfile}
            onChallenge={onChallenge}
            onMeasurePing={onMeasurePing}
            moderation={moderation}
          />
        ))}
      </PanelBody>

      {away.length > 0 && (
        <>
          <PanelHeader>{t('playerList.afkCount', { count: away.length })}</PanelHeader>
          <PanelBody style={{ flex: '0 1 auto', minHeight: 36, maxHeight: 110, paddingBlock: 0 }}>
            {away.map((user) => (
              <PlayerRow
                key={user.uid}
                name={user.userName}
                tag={sharedNames.has(user.uid) ? user.tag : undefined}
                country={user.countryCode}
                away
              >
                <ModerateButton user={user} currentUserUid={currentUser?.uid} moderation={moderation} />
                <Text size="xs" tone="muted">{t('playerList.afk')}</Text>
              </PlayerRow>
            ))}
          </PanelBody>
        </>
      )}
    </Panel>
  )
}
