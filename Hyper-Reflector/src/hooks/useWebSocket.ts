import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { useSettingsStore } from '../state/store'
// @ts-ignore
import { SIGNAL_URL } from '../external-api/serverUrls'
import type { V2User, V2Message, V2Lobby, ConnectionStatus } from '../types'
import { isLabTestMatchActive, isMockUserId, startMockMatch, startMockSpectateMatch, startProxyMatch } from '../match'
import api from '../external-api/requests'
import { auth } from '../utils/firebase'
import { isTauriEnv } from '../utils/pathSettings'
import {
  readMatchCommandFile,
  clearMatchCommandFile,
  readMatchStatsFile,
  clearMatchStatsFile,
} from '../utils/matchFiles'
import { onMatchRelayLost } from '../match/relayMatch'
import { onMatchEnd, parseMatchStart } from '../match/matchStart'
import { useCodeMatch } from './useCodeMatch'
import { useMatchStreams } from './useMatchStreams'
import { useMatchRelay } from './useMatchRelay'
import { useSentChallenges } from './useSentChallenges'
import { usePings } from './usePings'
import { useConnectionProblem } from './useConnectionProblem'
import { useEloMatch } from './useEloMatch'
import { useRelayTest } from './useRelayTest'
import { useRequeue } from './useRequeue'
import { useRights } from './useRights'
import { DEFAULT_GAME_ROM } from '../games'
import { answerMockChallenge, MOCK_CHALLENGERS, MOCK_USER_1, MOCK_USER_2, getMockUser, isDebugLobbyId, startingMessages, withMockUsers } from '../debug/mockLobby'
import { createMatchReport, currentMatchReport, recordGame, type MatchReport } from '../match/matchReport'
import { parseConnectionQuality, type ConnectionQuality } from '../pings/connectionQuality'
import i18n from '../i18n'



const DEFAULT_LOBBY_ID = 'Hyper Reflector'
/** The server closes the connection with this code when too much comes from one network. */
const RATE_LIMITED_CLOSE_CODE = 4029
const RATE_LIMITED_WAIT_MS = 60_000
const BANNED_CLOSE_CODE = 4003
const JOIN_REFUSED_CLOSE_CODE = 4001
const REFUSED_WAIT_MS = 2 * 60_000

/** Never gives up, but asks less often after about five minutes. The random part keeps players from all coming back at once. */
function reconnectDelay(attempt: number): number {
  const wait = attempt < 12 ? Math.min(2000 * 2 ** attempt, 30_000) : 60_000
  return wait * (1 + Math.random() / 4)
}
const MAX_MESSAGES = 50
const MAX_SUBSCRIPTIONS = 5
const STORAGE_KEY = 'v2_subscribed_lobbies'
const PASSWORDS_STORAGE_KEY = 'v2_lobby_passwords'

/** Someone in the ranked queue, from any lobby. */
type SearchingPlayer = { user: V2User; gameName: string }

type MockLaunch = { opponent: V2User; gameName: string | null; playerSlot: 0 | 1; playerName?: string; mustRecord?: boolean; watchOnly?: boolean; relayed?: boolean }

// ── User normalizer ───────────────────────────────────────────────────────────

function normalizeUser(data: any): V2User | null {
  if (!data || (!data.uid && !data.id)) return null
  return {
    uid: data.uid || data.id || 'unknown',
    userName: data.userName || data.name || data.uid || 'Unknown',
    tag: typeof data.tag === 'string' ? data.tag : undefined,
    accountElo: typeof data.accountElo === 'number' ? data.accountElo : 1200,
    countryCode: typeof data.countryCode === 'string' ? data.countryCode : '',
    userTitle: data.userTitle,
    // What we measured ourselves never comes from here, so these are estimates.
    lastKnownPings: Array.isArray(data.lastKnownPings)
      ? data.lastKnownPings.map((p: any) => ({ ...p, source: p?.source ?? 'estimated' }))
      : [],
    knownAliases: Array.isArray(data.knownAliases) ? data.knownAliases : [],
    userProfilePic: data.userProfilePic || '',
    gravEmail: data.gravEmail || '',
    userEmail: data.userEmail || '',
    isRankQueued: data.isRankQueued === true,
    isAfk: data.isAfk === true,
    isModerator: data.isModerator === true,
    connectionQuality: parseConnectionQuality(data.connectionQuality),
    pingRelay: typeof data.pingRelay === 'string' ? data.pingRelay : undefined,
    currentMatchId: typeof data.currentMatchId === 'string' && data.currentMatchId ? data.currentMatchId : undefined,
    winStreak: typeof data.winStreak === 'number' ? data.winStreak : undefined,
    longestWinStreak: typeof data.longestWinStreak === 'number' ? data.longestWinStreak : undefined,
  }
}

function loadSavedPasswords(): Record<string, string> {
  try {
    const raw = localStorage.getItem(PASSWORDS_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    if (typeof parsed === 'object' && parsed !== null) return parsed
  } catch {}
  return {}
}

function loadSavedLobbies(): string[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    const parsed = saved ? (JSON.parse(saved) as string[]) : []
    const valid = Array.isArray(parsed)
      ? parsed.filter(id => typeof id === 'string' && id.trim())
      : []
    if (!valid.includes(DEFAULT_LOBBY_ID)) valid.unshift(DEFAULT_LOBBY_ID)
    return valid.slice(0, MAX_SUBSCRIPTIONS)
  } catch {
    return [DEFAULT_LOBBY_ID]
  }
}

// ── Sound helpers ─────────────────────────────────────────────────────────────

function playChallengeSound(muted: boolean) {
  if (muted) return
  const { notifChallengeSound, notifChallengeSoundPath, allSoundsMuted } = useSettingsStore.getState()
  if (allSoundsMuted || !notifChallengeSound || !notifChallengeSoundPath) return
  invoke('play_sound', { path: notifChallengeSoundPath }).catch(() => {})
}

function playMentionSound(muted: boolean) {
  if (muted) return
  const { notifiAtSound, notifAtSoundPath, allSoundsMuted } = useSettingsStore.getState()
  if (allSoundsMuted || !notifiAtSound || !notifAtSoundPath) return
  invoke('play_sound', { path: notifAtSoundPath }).catch(() => {})
}

// ── Types ─────────────────────────────────────────────────────────────────────

type RankedPlayer = {
  uid: string
  userName: string
  countryCode: string
  accountElo: number
  ping: number | null
  pingSource?: 'measured' | 'estimated'
  connectionQuality?: ConnectionQuality
}

export type RankQueuePendingData = {
  matchId: string
  playerA: RankedPlayer
  playerB: RankedPlayer
  expiresAt: number
  isMock?: boolean
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useWebSocket(user: V2User | null, notifMuted = false) {
  const socketRef = useRef<WebSocket | null>(null)
  const userRef = useRef(user)
  const notifMutedRef = useRef(notifMuted)

  // Per-lobby message/user state (plain objects for easy spread-clone)
  const allLobbyMessagesRef = useRef<Record<string, V2Message[]>>({})
  const allLobbyUsersRef = useRef<Record<string, V2User[]>>({})
  const [allLobbyMessages, setAllLobbyMessages] = useState<Record<string, V2Message[]>>({})
  const [allLobbyUsers, setAllLobbyUsers] = useState<Record<string, V2User[]>>({})

  const initialLobbies = useRef(loadSavedLobbies())
  const [subscribedLobbyIds, setSubscribedLobbyIds] = useState<string[]>(initialLobbies.current)
  // Always start on the default lobby tab regardless of saved tab order
  const [activeLobbyId, setActiveLobbyId] = useState(DEFAULT_LOBBY_ID)
  const [status, setStatus] = useState<ConnectionStatus>('disconnected')
  const [lobbyList, setLobbyList] = useState<V2Lobby[]>([])
  const [isInMatch, setIsInMatch] = useState(false)
  const [isRankQueued, setIsRankQueued] = useState(false)
  const [searchingPlayers, setSearchingPlayers] = useState<SearchingPlayer[]>([])
  const isRankQueuedRef = useRef(false)
  // Tournament viewer relay: tournamentId -> timestamp of the last change signal
  // received for it. useTournamentSocket watches this to know when to refetch.
  const [tournamentChangeSignals, setTournamentChangeSignals] = useState<Record<string, number>>({})
  const [rankQueuePending, setRankQueuePending] = useState<RankQueuePendingData | null>(null)
  const initialPasswords = useRef(loadSavedPasswords())
  const [lobbyPasswords, setLobbyPasswords] = useState<Record<string, string>>(initialPasswords.current)
  const lobbyPasswordsRef = useRef<Record<string, string>>(initialPasswords.current)
  const [lobbyJoinError, setLobbyJoinError] = useState<string | null>(null)

  // Reconnect state
  const [reconnectTick, setReconnectTick] = useState(0)
  /** The server has let us in, which comes a moment after connecting. */
  const [isJoined, setIsJoined] = useState(false)
  const reconnectAttemptRef = useRef(0)
  const [closeReason, setCloseReason] = useState<'server' | 'limited' | 'login'>('server')
  const rateLimitToldRef = useRef(false)
  const joinRefusalsRef = useRef(0)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Stable refs for use inside async/socket callbacks
  const lobbyListRef = useRef<V2Lobby[]>([])
  const subscribedLobbyIdsRef = useRef(initialLobbies.current)
  const activeLobbyIdRef = useRef(DEFAULT_LOBBY_ID)
  const isInMatchRef = useRef(false)
  // Who we are about to play, from the challenge until `match-start`.
  const challengedUidRef = useRef<string | null>(null)
  const pendingChallengesRef = useRef(new Map<string, string>())
  const pendingByUserRef = useRef(new Map<string, string>())
  const sentChallenges = useSentChallenges()
  const eloMatch = useEloMatch(isInMatch)
  const sentMatchRequestRef = useRef(new Set<string>())
  const outgoingChallengeStatusMsgRef = useRef(new Map<string, string>())
  const rankQueuePendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rankQueueGameNameRef = useRef<string>('sfiii3nr1')

  const sendOnSocket = useCallback((payload: unknown): boolean => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return false
    socketRef.current.send(JSON.stringify(payload))
    return true
  }, [])
  const codeMatch = useCodeMatch(sendOnSocket)
  const { handleCodeMessage, resetCode, connectionLost } = codeMatch
  const relayLimitRef = useRef(() => {})
  const { connect: connectRelay, finish: finishRelay, handleRelayMessage } = useMatchRelay(
    sendOnSocket,
    useCallback(() => relayLimitRef.current(), []),
  )
  const streams = useMatchStreams(sendOnSocket)
  const { handlePingMessage, pings: selfPings, measuringUids, unreachableUids, measurePingNow, relayProblem } = usePings({
    send: sendOnSocket, isJoined, isInMatch, myUid: user?.uid, lobbies: allLobbyUsers, activeLobbyId,
  })
  const { handleStreamMessage, matchStarted, mockMatchStarted, matchEnded, connectionLost: streamsLost } = streams

  const { role, mute, ban, handleRightsMessage, resetRights } = useRights()

  // Match tracking for hyper_track_match file polling
  const activeMatchIdRef = useRef<string | null>(null)
  const matchReportRef = useRef<MatchReport | null>(null)
  const wasRankedMatchRef = useRef(false)

  // Keep refs in sync
  useEffect(() => { userRef.current = user }, [user])
  useEffect(() => { notifMutedRef.current = notifMuted }, [notifMuted])

  // Persist subscribed lobbies and passwords to localStorage whenever they change
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(subscribedLobbyIds)) } catch {}
  }, [subscribedLobbyIds])

  useEffect(() => {
    try { localStorage.setItem(PASSWORDS_STORAGE_KEY, JSON.stringify(lobbyPasswords)) } catch {}
  }, [lobbyPasswords])

  // ── Helpers ──────────────────────────────────────────────────────────────────

  const setLobbyUsersForId = useCallback((lobbyId: string, users: V2User[]) => {
    allLobbyUsersRef.current = { ...allLobbyUsersRef.current, [lobbyId]: users }
    setAllLobbyUsers(prev => ({ ...prev, [lobbyId]: users }))
  }, [])

  const addMessageToLobby = useCallback((lobbyId: string, msg: V2Message) => {
    const existing = allLobbyMessagesRef.current[lobbyId] ?? []
    const next = [...existing, msg].slice(-MAX_MESSAGES)
    allLobbyMessagesRef.current = { ...allLobbyMessagesRef.current, [lobbyId]: next }
    setAllLobbyMessages(prev => ({ ...prev, [lobbyId]: next }))
  }, [])

  const setActiveLobbyIdBoth = useCallback((id: string) => {
    activeLobbyIdRef.current = id
    setActiveLobbyId(id)
  }, [])

  const sendRankQueueJoin = useCallback((): void => {
    const socket = socketRef.current
    const currentUser = userRef.current
    if (socket?.readyState !== WebSocket.OPEN || !currentUser?.uid) return
    try {
      socket.send(JSON.stringify({
        type: 'updateSocketState',
        data: {
          uid: currentUser.uid,
          lobbyId: activeLobbyIdRef.current,
          stateToUpdate: { key: 'isRankQueued', value: true },
          rankQueueGameName: rankQueueGameNameRef.current,
        },
      }))
    } catch {}
  }, [])

  const joinRankQueue = useCallback((): void => {
    if (!userRef.current) return
    isRankQueuedRef.current = true
    setIsRankQueued(true)
    sendRankQueueJoin()
  }, [sendRankQueueJoin])

  const requeueAfterElo = useRequeue({
    isShowingElo: !!eloMatch.finished,
    isBusy: isInMatch || isRankQueued || !!rankQueuePending,
    join: joinRankQueue,
  })

  const setIsInMatchBoth = useCallback((val: boolean, opponentUid?: string) => {
    isInMatchRef.current = val
    setIsInMatch(val)

    if (!val) {
      matchEnded()
      if (matchReportRef.current) matchReportRef.current.endedAt ??= Date.now()
      const socket = socketRef.current
      const currentUser = userRef.current
      if (wasRankedMatchRef.current) {
        wasRankedMatchRef.current = false
        requeueAfterElo()
      } else if (isRankQueuedRef.current) {
        // Challenge match ended while rank-queued — clear the queue
        isRankQueuedRef.current = false
        setIsRankQueued(false)
        if (socket?.readyState === WebSocket.OPEN && currentUser?.uid) {
          try {
            socket.send(JSON.stringify({
              type: 'updateSocketState',
              data: {
                uid: currentUser.uid,
                lobbyId: activeLobbyIdRef.current,
                stateToUpdate: { key: 'isRankQueued', value: false },
              },
            }))
          } catch {}
        }
      }
    }

    // Both the current user AND the opponent get stamped with the same matchId so they
    // form a pair in the PlayerList "In Match" section.
    const matchId = val && opponentUid ? `local-match-${opponentUid}` : undefined
    const myUid = userRef.current?.uid

    if (opponentUid) {
      setAllLobbyUsers(prev => {
        const next: Record<string, V2User[]> = {}
        for (const [lid, users] of Object.entries(prev)) {
          next[lid] = users.map(u => {
            if (u.uid === opponentUid || (myUid && u.uid === myUid)) {
              return { ...u, currentMatchId: matchId }
            }
            return u
          })
        }
        allLobbyUsersRef.current = next
        return next
      })
    } else if (!val) {
      // Match ended — clear all local match IDs (opponent + self)
      setAllLobbyUsers(prev => {
        const next: Record<string, V2User[]> = {}
        for (const [lid, users] of Object.entries(prev)) {
          next[lid] = users.map(u =>
            u.currentMatchId?.startsWith('local-match-')
              ? { ...u, currentMatchId: getMockUser(u.uid)?.currentMatchId }
              : u
          )
        }
        allLobbyUsersRef.current = next
        return next
      })
    }
  }, [])

  const addSystemMessage = useCallback((text: string) => {
    addMessageToLobby(activeLobbyIdRef.current, {
      id: `sys-${Date.now()}-${Math.random()}`,
      role: 'system',
      text,
      timeStamp: Date.now(),
    })
  }, [addMessageToLobby])

  const resolveUserNameForUid = useCallback((uid: string): string => {
    const lobbyId = activeLobbyIdRef.current || DEFAULT_LOBBY_ID
    const activeUsers = allLobbyUsersRef.current[lobbyId] ?? []
    const foundActive = activeUsers.find(u => u.uid === uid)
    if (foundActive?.userName) return foundActive.userName
    for (const users of Object.values(allLobbyUsersRef.current)) {
      const found = users.find(u => u.uid === uid)
      if (found?.userName) return found.userName
    }
    return uid
  }, [])

  // Patch a challenge message wherever it lives across all lobbies
  const updateChallengeMessage = useCallback((messageId: string, patch: Partial<V2Message>) => {
    setAllLobbyMessages(prev => {
      const next = { ...prev }
      for (const lid of Object.keys(next)) {
        if (next[lid].some(m => m.id === messageId)) {
          next[lid] = next[lid].map(m => m.id === messageId ? { ...m, ...patch } : m)
          allLobbyMessagesRef.current = next
          break
        }
      }
      return next
    })
  }, [])

  const removeMessage = useCallback((lobbyId: string, messageId: string) => {
    const next = (allLobbyMessagesRef.current[lobbyId] ?? []).filter(m => m.id !== messageId)
    allLobbyMessagesRef.current = { ...allLobbyMessagesRef.current, [lobbyId]: next }
    setAllLobbyMessages(prev => ({ ...prev, [lobbyId]: next }))
  }, [])

  // Decline every pending challenge except the one being accepted
  const declineAllPendingExcept = useCallback((exceptMessageId?: string) => {
    const currentUser = userRef.current
    for (const [msgId, from] of pendingChallengesRef.current.entries()) {
      if (msgId === exceptMessageId) continue
      sendOnSocket({ type: 'challenge-decline', to: from })
      updateChallengeMessage(msgId, { challengeStatus: 'declined', challengeResponder: currentUser?.userName })
      pendingByUserRef.current.delete(from)
      pendingChallengesRef.current.delete(msgId)
    }
  }, [sendOnSocket, updateChallengeMessage])

  // Clear the rank queue pending state and its timer
  const clearRankQueuePending = useCallback(() => {
    if (rankQueuePendingTimerRef.current) {
      clearTimeout(rankQueuePendingTimerRef.current)
      rankQueuePendingTimerRef.current = null
    }
    setRankQueuePending(null)
  }, [])

  // ── Socket lifecycle ─────────────────────────────────────────────────────────

  useEffect(() => {
    if (!user) {
      resetRights()
      setStatus('disconnected')
      if (socketRef.current) {
        socketRef.current.close()
        socketRef.current = null
      }
      return
    }

    setStatus('connecting')
    const url = SIGNAL_URL
    const socket = new WebSocket(url)
    socketRef.current = socket


    const loginToken = auth.currentUser
      ?.getIdToken(joinRefusalsRef.current > 0)
      .catch((err) => {
        console.error('[v2] Could not get a login token:', err)
        return null
      })

    socket.onopen = async () => {
      const idToken = await loginToken
      if (socketRef.current !== socket || socket.readyState !== WebSocket.OPEN) return
      if (!idToken) {
        socket.close()
        return
      }

      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
      // Challenges from before the drop are gone on the server too.
      sentMatchRequestRef.current.clear()
      pendingChallengesRef.current.clear()
      pendingByUserRef.current.clear()
      challengedUidRef.current = null
      sentChallenges.clear()
      outgoingChallengeStatusMsgRef.current.clear()

      // Mark any still-pending challenge UI messages as declined so they don't
      // remain interactive after the connection dropped and offers are gone.
      const staleMessages: Record<string, V2Message[]> = {}
      let anyStale = false
      for (const [lid, msgs] of Object.entries(allLobbyMessagesRef.current)) {
        const patched = msgs.map(m => {
          if (m.role === 'challenge' && !m.challengeStatus) {
            anyStale = true
            return { ...m, challengeStatus: 'declined' as const }
          }
          return m
        })
        staleMessages[lid] = patched
      }
      if (anyStale) {
        allLobbyMessagesRef.current = staleMessages
        setAllLobbyMessages(staleMessages)
      }
      setStatus('connected')
      const primaryLobby = subscribedLobbyIdsRef.current[0] ?? DEFAULT_LOBBY_ID
      socket.send(JSON.stringify({
        type: 'join',
        idToken,
        user: { lobbyId: primaryLobby, lastKnownPings: userRef.current?.lastKnownPings ?? [] },
        pass: lobbyPasswordsRef.current[primaryLobby] ?? '',
      }))
      // Re-subscribe to any additional saved lobbies
      for (const lobbyId of subscribedLobbyIdsRef.current.slice(1)) {
        try {
          socket.send(JSON.stringify({
            type: 'subscribeLobby',
            lobbyId,
            pass: lobbyPasswordsRef.current[lobbyId] ?? '',
          }))
        } catch {}
      }

      // The server drops ranked queue entries and unconfirmed matches with the old connection
      clearRankQueuePending()
      if (!isInMatchRef.current) {
        wasRankedMatchRef.current = false
        if (isRankQueuedRef.current) sendRankQueueJoin()
      }
    }

    socket.onerror = () => { if (socketRef.current === socket) setStatus('error') }
    socket.onclose = ({ code }) => {
      // Signing out and trying again replace the socket, and this one must not connect again then.
      if (socketRef.current !== socket) return
      socketRef.current = null
      connectionLost()
      streamsLost()
      setStatus('disconnected')
      setSearchingPlayers([])
      setIsJoined(false)

      if (!userRef.current) return
      const isRefused = code === JOIN_REFUSED_CLOSE_CODE && joinRefusalsRef.current > 1
      setCloseReason(code === RATE_LIMITED_CLOSE_CODE ? 'limited' : isRefused ? 'login' : 'server')

      if (code === BANNED_CLOSE_CODE) {
        reconnectAttemptRef.current = 0
        return
      }

      if (code === RATE_LIMITED_CLOSE_CODE) {
        reconnectAttemptRef.current = Math.max(1, reconnectAttemptRef.current)
        if (!rateLimitToldRef.current) addSystemMessage(i18n.t('appV2.networkLimited'))
        rateLimitToldRef.current = true
        const delay = RATE_LIMITED_WAIT_MS * (1 + Math.random() / 4)
        reconnectTimerRef.current = setTimeout(() => setReconnectTick(t => t + 1), delay)
        return
      }

      const delay = isRefused ? REFUSED_WAIT_MS : reconnectDelay(reconnectAttemptRef.current)
      reconnectAttemptRef.current++
      reconnectTimerRef.current = setTimeout(() => setReconnectTick(t => t + 1), delay)
    }

    socket.onmessage = async (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data as string)
        if (!payload?.type || handleCodeMessage(payload) || handleStreamMessage(payload) || handleRightsMessage(payload) || handleRelayMessage(payload) || handlePingMessage(payload)) return

        const myUid = userRef.current?.uid

        switch (payload.type) {

          case 'join-refused':
            joinRefusalsRef.current++
            // The first refusal is retried with a fresh token before bothering the player
            if (joinRefusalsRef.current === 2) {
              addSystemMessage('Could not verify your login. Try signing out and back in.')
            }
            break

          case 'connected-users': {
            reconnectAttemptRef.current = 0
            joinRefusalsRef.current = 0
            setIsJoined(true)
            rateLimitToldRef.current = false
            if (!Array.isArray(payload.users)) break
            const targetLobby =
              typeof payload.lobbyId === 'string' && payload.lobbyId.trim()
                ? payload.lobbyId.trim()
                : activeLobbyIdRef.current
            const normalized = (payload.users as any[])
              .map((u: any) => normalizeUser(u))
              .filter((u: V2User | null): u is V2User => u !== null)
            setLobbyUsersForId(targetLobby, withMockUsers(normalized, targetLobby))
            break
          }

          case 'getRoomMessage': {
            const sender = payload.sender || {}
            const msgLobbyId =
              typeof sender.lobbyId === 'string' && sender.lobbyId.trim()
                ? sender.lobbyId.trim()
                : activeLobbyIdRef.current
            const messageText = String(payload.message || '')
            addMessageToLobby(msgLobbyId, {
              id: payload.id || `msg-${Date.now()}`,
              role: 'user',
              text: messageText,
              timeStamp: typeof payload.timeStamp === 'number' ? payload.timeStamp : Date.now(),
              senderUid: sender.uid,
              senderTag: typeof sender.tag === 'string' ? sender.tag : undefined,
              userName: sender.userName || sender.name || sender.uid || 'Unknown',
            })
            const currentUserName = userRef.current?.userName
            if (currentUserName && messageText.toLowerCase().includes(`@${currentUserName.toLowerCase()}`)) {
              playMentionSound(notifMutedRef.current)
            }
            break
          }

          case 'message-deleted':
            removeMessage(payload.lobbyId, payload.messageId)
            break

          case 'lobby-user-counts': {
            const rawLobbies = payload.updates ?? payload.lobbies
            if (!Array.isArray(rawLobbies)) break
            const lobbyMap = new Map<string, V2Lobby>()
            for (const entry of rawLobbies) {
              if (typeof entry?.name === 'string' && entry.name.trim()) {
                const name = entry.name.trim()
                lobbyMap.set(name, {
                  name,
                  users: typeof entry.users === 'number' ? entry.users : 0,
                  isPrivate: entry.isPrivate === true,
                  gameName: typeof entry.gameName === 'string' && entry.gameName ? entry.gameName : undefined,
                  ownerUid: typeof entry.ownerUid === 'string' && entry.ownerUid ? entry.ownerUid : undefined,
                })
              }
            }
            if (!lobbyMap.has(DEFAULT_LOBBY_ID)) {
              lobbyMap.set(DEFAULT_LOBBY_ID, { name: DEFAULT_LOBBY_ID, users: 0 })
            }
            const nextList = Array.from(lobbyMap.values())
            lobbyListRef.current = nextList
            setLobbyList(nextList)
            break
          }

          case 'rank-queue':
            if (!Array.isArray(payload.players)) break
            setSearchingPlayers(payload.players.flatMap((player: any) => {
              const searching = normalizeUser(player)
              return searching ? [{ user: searching, gameName: String(player.gameName) }] : []
            }))
            break

          case 'rating-changed':
            eloMatch.receive(payload)
            break

          case 'rate-limited':
            addSystemMessage(i18n.t(payload.action === 'new-lobby' ? 'appV2.tooManyLobbies' : 'stream.chatTooFast'))
            break

          case 'error': {
            const errMsg = typeof payload.message === 'string' ? payload.message : 'An error occurred'
            setLobbyJoinError(errMsg)
            break
          }

          case 'lobby-joined': {
            const newId = typeof payload.lobbyId === 'string' ? payload.lobbyId.trim() : ''
            if (!newId) break
            setLobbyJoinError(null)

            if (payload.isSubscription) {
              // Only switch active tab for genuinely new subscriptions, not reconnect restores
              const isNew = !subscribedLobbyIdsRef.current.includes(newId)
              setSubscribedLobbyIds(prev => {
                if (prev.includes(newId)) return prev
                const next = [...prev, newId].slice(0, MAX_SUBSCRIPTIONS)
                subscribedLobbyIdsRef.current = next
                return next
              })
              if (isNew) setActiveLobbyIdBoth(newId)
              if (!allLobbyMessagesRef.current[newId]) {
                const chat = startingMessages(newId, userRef.current)
                allLobbyMessagesRef.current = { ...allLobbyMessagesRef.current, [newId]: chat }
                setAllLobbyMessages(prev => ({ ...prev, [newId]: chat }))
              }
              if (!allLobbyUsersRef.current[newId]) {
                const withMocks = withMockUsers([], newId)
                allLobbyUsersRef.current = { ...allLobbyUsersRef.current, [newId]: withMocks }
                setAllLobbyUsers(prev => ({ ...prev, [newId]: withMocks }))
              }
            } else {
              // Single-lobby switch (changeLobby / createLobby): replace everything
              subscribedLobbyIdsRef.current = [newId]
              setSubscribedLobbyIds([newId])
              setActiveLobbyIdBoth(newId)
              const chat = startingMessages(newId, userRef.current)
              allLobbyMessagesRef.current = { [newId]: chat }
              setAllLobbyMessages({ [newId]: chat })
              allLobbyUsersRef.current = { [newId]: withMockUsers([], newId) }
              setAllLobbyUsers({ [newId]: withMockUsers([], newId) })
            }
            break
          }

          case 'lobby-closed': {
            if (typeof payload.lobbyId !== 'string') break
            const closedId = payload.lobbyId.trim()
            setLobbyList(prev => {
              const next = prev.filter(l => l.name !== closedId)
              if (!next.some(l => l.name === DEFAULT_LOBBY_ID)) {
                next.push({ name: DEFAULT_LOBBY_ID, users: 0 })
              }
              return next
            })
            setSubscribedLobbyIds(prev => {
              const next = prev.filter(id => id !== closedId)
              if (next.length === 0) next.push(DEFAULT_LOBBY_ID)
              subscribedLobbyIdsRef.current = next
              return next
            })
            if (activeLobbyIdRef.current === closedId) {
              setActiveLobbyIdBoth(subscribedLobbyIdsRef.current[0] ?? DEFAULT_LOBBY_ID)
            }
            break
          }

          case 'rank-queue-pending': {
            const { matchId, playerA, playerB } = payload
            if (!matchId || !playerA || !playerB) break
            isRankQueuedRef.current = false
            setIsRankQueued(false)
            clearRankQueuePending()
            setRankQueuePending({ matchId, playerA, playerB, expiresAt: Date.now() + 30_000 })
            rankQueuePendingTimerRef.current = setTimeout(() => {
              setRankQueuePending(null)
              // Auto-decline on timeout
              if (socketRef.current?.readyState === WebSocket.OPEN && userRef.current?.uid) {
                try { socketRef.current.send(JSON.stringify({ type: 'rank-queue-decline', matchId, uid: userRef.current.uid })) } catch {}
              }
            }, 30_000)
            break
          }

          case 'rank-queue-timeout':
          case 'rank-queue-cancelled':
            clearRankQueuePending()
            wasRankedMatchRef.current = false
            if (payload.reason === 'profile-unavailable') {
              isRankQueuedRef.current = false
              setIsRankQueued(false)
              addSystemMessage('Your profile has not loaded yet, so ranked is unavailable. Try again in a minute.')
              break
            }
            addSystemMessage(
              payload.type === 'rank-queue-cancelled' && payload.reason === 'opponent-declined'
                ? 'Your opponent declined the ranked match.'
                : 'Ranked match expired.'
            )
            break

          case 'challenge': {
            if (!myUid || !payload.from) break
            // TODO: also decline if the challenger is spectating once spectating exists
            if (
              isInMatchRef.current ||
              isRankQueuedRef.current ||
              challengedUidRef.current !== null ||
              useSettingsStore.getState().isUserMuted(payload.from as string)
            ) {
              sendOnSocket({ type: 'challenge-decline', to: payload.from })
              break
            }

            const existingMsgId = pendingByUserRef.current.get(payload.from as string)
            const messageId = existingMsgId || `incoming-challenge-${payload.from}-${Date.now()}`

            pendingChallengesRef.current.set(messageId, payload.from as string)
            pendingByUserRef.current.set(payload.from as string, messageId)

            let challengerName = String(payload.from)
            for (const users of Object.values(allLobbyUsersRef.current)) {
              const found = users.find(u => u.uid === payload.from)
              if (found) { challengerName = found.userName; break }
            }

            const senderLobbyId = (payload.lobbyId as string | undefined) && subscribedLobbyIdsRef.current.includes(payload.lobbyId as string)
              ? (payload.lobbyId as string)
              : activeLobbyIdRef.current
            const activeLobbyGame = lobbyListRef.current.find(l => l.name === senderLobbyId)?.gameName

            if (existingMsgId) {
              updateChallengeMessage(existingMsgId, {
                timeStamp: Date.now(),
                challengeStatus: undefined,
                challengeResponder: undefined,
                challengeGameName: activeLobbyGame,
              })
            } else {
              playChallengeSound(notifMutedRef.current)
              addMessageToLobby(senderLobbyId, {
                id: messageId,
                role: 'challenge',
                text: `${challengerName} wants to challenge you!`,
                timeStamp: Date.now(),
                userName: challengerName,
                senderUid: payload.from as string,
                challengeChallengerId: payload.from as string,
                challengeOpponentId: myUid,
                challengeGameName: activeLobbyGame,
              })
            }
            break
          }

          case 'challenge-accept': {
            if (!payload.from) break
            // Update the "You challenged X" local feedback message (caller side)
            // to confirm the opponent accepted.
            if (payload.from) {
              const fromUid = payload.from as string
              const msgId = outgoingChallengeStatusMsgRef.current.get(fromUid)
              if (msgId) {
                const displayName = resolveUserNameForUid(fromUid)
                updateChallengeMessage(msgId, {
                  text: `${displayName} accepted your challenge.`,
                  timeStamp: Date.now(),
                })
                outgoingChallengeStatusMsgRef.current.delete(fromUid)
              }
            }

            const lobbyForMatch = activeLobbyIdRef.current || DEFAULT_LOBBY_ID
            const inferredGameName = lobbyListRef.current.find(l => l.name === lobbyForMatch)?.gameName
            const requesterUid = userRef.current?.uid

            if (
              !isInMatchRef.current &&
              requesterUid &&
              payload.from &&
              !isMockUserId(payload.from as string) &&
              !sentMatchRequestRef.current.has(payload.from as string)
            ) {
              challengedUidRef.current = payload.from
              socket.send(JSON.stringify({
                type: 'request-match',
                challengerId: requesterUid,
                opponentId: payload.from,
                requestedBy: requesterUid,
                lobbyId: lobbyForMatch,
                gameName: inferredGameName,
              }))
              sentMatchRequestRef.current.add(payload.from as string)
            }
            break
          }

          case 'challenge-decline': {
            if (payload.from) {
              const fromUid = payload.from as string
              const msgId = outgoingChallengeStatusMsgRef.current.get(fromUid)
              if (msgId) {
                const displayName = resolveUserNameForUid(fromUid)
                updateChallengeMessage(msgId, {
                  text: `${displayName} declined your challenge.`,
                  timeStamp: Date.now(),
                })
                outgoingChallengeStatusMsgRef.current.delete(fromUid)
              }
              sentMatchRequestRef.current.delete(payload.from as string)
              if (challengedUidRef.current === fromUid) challengedUidRef.current = null
              sentChallenges.resolve(fromUid)
              addSystemMessage('Challenge was declined.')
            }
            break
          }

          // Nobody answered in time, or the other player left.
          case 'challenge-over': {
            const otherUid = payload.with
            if (typeof otherUid !== 'string') break
            if (challengedUidRef.current === otherUid) challengedUidRef.current = null
            sentChallenges.resolve(otherUid)
            sentMatchRequestRef.current.delete(otherUid)
            const sentId = outgoingChallengeStatusMsgRef.current.get(otherUid)
            if (sentId) {
              const key = payload.reason === 'left' ? 'challengeLeft' : 'challengeUnanswered'
              updateChallengeMessage(sentId, { text: i18n.t(`appV2.${key}`, { name: resolveUserNameForUid(otherUid) }) })
              outgoingChallengeStatusMsgRef.current.delete(otherUid)
            }
            const receivedId = pendingByUserRef.current.get(otherUid)
            if (receivedId) {
              updateChallengeMessage(receivedId, { challengeStatus: 'expired' })
              pendingChallengesRef.current.delete(receivedId)
              pendingByUserRef.current.delete(otherUid)
            }
            break
          }

          case 'match-start': {
            if (isInMatchRef.current) break
            const start = parseMatchStart(payload)
            const player = userRef.current
            if (!start || !player) break
            const { matchId, opponentUid, hasGuest } = start
            resetCode()
            // Clear any pending ranked match popup now that the match is starting
            clearRankQueuePending()
            challengedUidRef.current = null
            sentChallenges.resolve(opponentUid)
            activeMatchIdRef.current = matchId
            // Results need two accounts, so matches against guests are never uploaded.
            matchReportRef.current = hasGuest ? null : createMatchReport(matchId, start.ticket, start.gameName)
            eloMatch.start(matchId)
            setIsInMatchBoth(true, opponentUid)
            matchStarted(matchId)
            try {
              const relayPeer = start.isDirect ? undefined : await connectRelay(start)
              const isOver = () => activeMatchIdRef.current !== matchId || !isInMatchRef.current
              if (isOver()) break
              await startProxyMatch({ ...start, relayPeer, player: { uid: player.uid, name: player.userName || 'Player' } })
              finishRelay(matchId, true)
              if (isOver()) void invoke('stop_proxy').catch(() => {})
            } catch (err) {
              console.error('[v2] Failed to start proxy match:', err)
              const isOwnFailure = start.isDirect || finishRelay(matchId)
              if (!isOwnFailure || activeMatchIdRef.current !== matchId) break
              if (!start.isDirect) addSystemMessage(i18n.t('appV2.relayFailed'))
              // Back into the queue it would likely fail again.
              wasRankedMatchRef.current = false
              challengedUidRef.current = null
              sendOnSocket({ type: 'matchEnd', userUID: player.uid })
              setIsInMatchBoth(false)
            }
            sentMatchRequestRef.current.delete(opponentUid)
            break
          }

          case 'match-force-close': {
            if (!isInMatchRef.current) break
            if (payload.matchId && payload.matchId !== activeMatchIdRef.current) break
            if (finishRelay(activeMatchIdRef.current)) addSystemMessage(i18n.t('appV2.opponentFailed'))
            setIsInMatchBoth(false)
            challengedUidRef.current = null
            break
          }

          case 'match-start-error': {
            sentChallenges.resolve(challengedUidRef.current)
            sentChallenges.resolve(payload.opponentId)
            sentChallenges.resolve(payload.challengerId)
            challengedUidRef.current = null
            wasRankedMatchRef.current = false
            setIsInMatchBoth(false)
            if (typeof payload.opponentId === 'string') sentMatchRequestRef.current.delete(payload.opponentId)
            if (typeof payload.challengerId === 'string') sentMatchRequestRef.current.delete(payload.challengerId)
            addSystemMessage(
              String(payload.reason).startsWith('relay-')
                ? i18n.t(`codeMatch.errors.${payload.reason}`)
                : 'Match failed to start. Please try again.'
            )
            break
          }

          case 'tournament-changed': {
            const tournamentId = payload.tournamentId
            if (typeof tournamentId === 'string') {
              setTournamentChangeSignals(prev => ({ ...prev, [tournamentId]: Date.now() }))
            }
            break
          }

          default:
            break
        }
      } catch (err) {
        console.error('[v2] Failed to process socket message:', err)
      }
    }

    return () => {
      streamsLost()
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
      socket.close()
      if (socketRef.current === socket) socketRef.current = null
      setSearchingPlayers([])
      setIsJoined(false)
    }
  }, [user?.uid, reconnectTick, setLobbyUsersForId, addMessageToLobby, setActiveLobbyIdBoth, setIsInMatchBoth, sendOnSocket, addSystemMessage, updateChallengeMessage, clearRankQueuePending, sendRankQueueJoin, resolveUserNameForUid, removeMessage, handleRightsMessage, resetRights, connectRelay, finishRelay, handleRelayMessage])

  // ── Mock challenge interval (debug lobby only) ────────────────────────────

  useEffect(() => {
    if (!user?.uid) return

    const MOCK_INTERVAL_MS = 8000
    const MOCK_CHALLENGE_LINES = [
      'wants to run a FT3 if you are up for it.',
      'is sending over a challenge request right now.',
      'thinks you owe them a rematch.',
    ]
    const MOCK_MENTION_LINES = [
      'Hey @{player}, ready for a quick set?',
      'I have a new combo to test on you, @{player}.',
      'Your defense is looking sharp @{player}, mind if I poke at it?',
      'Anyone else here? Guess it is just you and me @{player}.',
    ]

    const tick = () => {
      const lobbyId = activeLobbyIdRef.current
      if (!isDebugLobbyId(lobbyId)) return
      if (isInMatchRef.current) return
      if (Math.random() >= 0.5) return

      const mockUser = MOCK_CHALLENGERS[Math.floor(Math.random() * MOCK_CHALLENGERS.length)]
      const now = Date.now()
      const myUid = userRef.current?.uid
      const myName = userRef.current?.userName ?? 'Player'
      if (!myUid) return

      if (useSettingsStore.getState().isUserMuted(mockUser.uid)) return

      // 50/50 between a challenge and an @mention
      if (Math.random() < 0.5) {
        // — Challenge —
        const existing = allLobbyMessagesRef.current[lobbyId] ?? []
        const hasPending = existing.some(
          m => m.role === 'challenge' && m.senderUid === mockUser.uid && !m.challengeStatus
        )
        if (hasPending) return

        const activeLobbyGame = lobbyListRef.current.find(l => l.name === lobbyId)?.gameName
        const line = MOCK_CHALLENGE_LINES[Math.floor(Math.random() * MOCK_CHALLENGE_LINES.length)]
        const messageId = `mock-challenge-${mockUser.uid}-${now}`

        pendingChallengesRef.current.set(messageId, mockUser.uid)
        pendingByUserRef.current.set(mockUser.uid, messageId)

        playChallengeSound(notifMutedRef.current)
        addMessageToLobby(lobbyId, {
          id: messageId,
          role: 'challenge',
          text: `${mockUser.userName} ${line}`,
          timeStamp: now,
          userName: mockUser.userName,
          senderUid: mockUser.uid,
          challengeChallengerId: mockUser.uid,
          challengeOpponentId: myUid,
          challengeGameName: activeLobbyGame,
        })
      } else {
        // — @mention —
        const line = MOCK_MENTION_LINES[Math.floor(Math.random() * MOCK_MENTION_LINES.length)]
        const text = line.replace('{player}', myName)

        playMentionSound(notifMutedRef.current)
        addMessageToLobby(lobbyId, {
          id: `mock-mention-${mockUser.uid}-${now}`,
          role: 'user',
          text,
          timeStamp: now,
          userName: mockUser.userName,
          senderUid: mockUser.uid,
        })
      }
    }

    const id = window.setInterval(tick, MOCK_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [user?.uid, addMessageToLobby])

  // ── Tauri emulator-exit listener ─────────────────────────────────────────

  useEffect(() => {
    const handleEnd = (endedMatchId?: string) => {
      if (!isInMatchRef.current) return
      if (endedMatchId && endedMatchId !== activeMatchIdRef.current) return

      const socket = socketRef.current
      const uid = userRef.current?.uid
      if (socket?.readyState === WebSocket.OPEN && uid) {
        try { socket.send(JSON.stringify({ type: 'matchEnd', userUID: uid })) } catch {}
      }
      // The server refuses to re-queue a player it still considers in a match, so matchEnd goes first.
      setIsInMatchBoth(false)
      challengedUidRef.current = null
    }

    return onMatchEnd(handleEnd)
  }, [setIsInMatchBoth])

  relayLimitRef.current = () => addSystemMessage(i18n.t('appV2.relayEnding'))
  useEffect(() => onMatchRelayLost((matchId) => {
    if (isInMatchRef.current && matchId === activeMatchIdRef.current) addSystemMessage(i18n.t('appV2.relayLost'))
  }), [addSystemMessage])

  // ── Public API ────────────────────────────────────────────────────────────────

  // Tournament viewer relay — thin transport only, no tournament domain logic
  // here (that lives in useTournamentSocket.ts and src/tournaments).
  // These exist because the relay must ride this hook's own socket connection:
  // the backend targets a user by whatever ws it registered during 'join', so a
  // second independent connection wouldn't be reachable by the relay at all.
  const sendTournamentSubscribe = useCallback((tournamentId: string): void => {
    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser?.uid) return
    try { socket.send(JSON.stringify({ type: 'tournament-subscribe', tournamentId, uid: currentUser.uid })) } catch {}
  }, [])

  const sendTournamentUnsubscribe = useCallback((tournamentId: string): void => {
    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser?.uid) return
    try { socket.send(JSON.stringify({ type: 'tournament-unsubscribe', tournamentId, uid: currentUser.uid })) } catch {}
  }, [])

  const sendMessage = useCallback((text: string): boolean => {
    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser) return false
    try {
      socket.send(JSON.stringify({
        type: 'sendMessage',
        message: text,
        messageId: `${currentUser.uid}-${Date.now()}`,
        sender: { lobbyId: activeLobbyIdRef.current },
      }))
      return true
    } catch { return false }
  }, [])

  /** Only works for owners and moderators. */
  const deleteMessage = useCallback((messageId: string) => {
    sendOnSocket({ type: 'delete-message', lobbyId: activeLobbyIdRef.current, messageId })
  }, [sendOnSocket])

  const subscribeLobby = useCallback((lobbyId: string, pass?: string): boolean => {
    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser) return false
    if (subscribedLobbyIdsRef.current.includes(lobbyId)) {
      setActiveLobbyIdBoth(lobbyId)
      return true
    }
    if (subscribedLobbyIdsRef.current.length >= MAX_SUBSCRIPTIONS) return false
    try {
      socket.send(JSON.stringify({
        type: 'subscribeLobby',
        lobbyId,
        pass: pass ?? '',
      }))
      if (pass) { lobbyPasswordsRef.current = { ...lobbyPasswordsRef.current, [lobbyId]: pass }; setLobbyPasswords(lobbyPasswordsRef.current) }
      return true
    } catch { return false }
  }, [setActiveLobbyIdBoth])

  const unsubscribeLobby = useCallback((lobbyId: string): void => {
    const socket = socketRef.current
    if (socket?.readyState === WebSocket.OPEN) {
      try { socket.send(JSON.stringify({ type: 'unsubscribeLobby', lobbyId })) } catch {}
    }
    setSubscribedLobbyIds(prev => {
      const next = prev.filter(id => id !== lobbyId)
      if (next.length === 0) next.push(DEFAULT_LOBBY_ID)
      subscribedLobbyIdsRef.current = next
      return next
    })
    if (activeLobbyIdRef.current === lobbyId) {
      setActiveLobbyIdBoth(subscribedLobbyIdsRef.current[0] ?? DEFAULT_LOBBY_ID)
    }
    setAllLobbyMessages(prev => { const n = { ...prev }; delete n[lobbyId]; allLobbyMessagesRef.current = n; return n })
    setAllLobbyUsers(prev => { const n = { ...prev }; delete n[lobbyId]; allLobbyUsersRef.current = n; return n })
    const { [lobbyId]: _, ...remainingPasswords } = lobbyPasswordsRef.current
    lobbyPasswordsRef.current = remainingPasswords
    setLobbyPasswords(remainingPasswords)
  }, [setActiveLobbyIdBoth])

  const createLobby = useCallback((lobbyId: string, pass: string, isPrivate: boolean, gameName?: string): boolean => {
    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser) return false
    try {
      socket.send(JSON.stringify({
        type: 'createLobby',
        lobbyId,
        pass,
        isPrivate,
        gameName: gameName || undefined,
      }))
      if (pass) { lobbyPasswordsRef.current = { ...lobbyPasswordsRef.current, [lobbyId]: pass }; setLobbyPasswords(lobbyPasswordsRef.current) }
      return true
    } catch { return false }
  }, [])

  const relayTest = useRelayTest(addSystemMessage)

  /** Saved by the server for the developer's account only. For everyone else it's just a local match. */
  const launchMockMatch = useCallback(async ({ opponent, gameName, playerSlot, playerName, mustRecord = false, watchOnly = false, relayed = false }: MockLaunch): Promise<void> => {
    const pendingId = crypto.randomUUID()
    activeMatchIdRef.current = pendingId
    matchReportRef.current = null
    setIsInMatchBoth(true, opponent.uid)
    try {
      const saved = watchOnly || relayed ? null : await api.startMockMatch(auth, { gameName, playerSlot, playerName: playerName ?? userRef.current?.userName ?? 'Player' })
      if (activeMatchIdRef.current !== pendingId || !isInMatchRef.current) return
      if (mustRecord && !saved?.replay) {
        throw new Error(saved ? 'the replay appliance is not running on the server' : 'the server did not accept the match')
      }
      const matchId = saved?.matchId ?? pendingId
      if (saved) {
        activeMatchIdRef.current = matchId
        matchReportRef.current = createMatchReport(matchId, saved.ticket, gameName ?? undefined)
        eloMatch.start(matchId)
        addSystemMessage(`Saving this match to your history ${saved.replay ? 'and recording a replay' : 'without a replay'}.`)
      }
      const relayPorts = relayed ? await relayTest.start(matchId) : undefined
      if (activeMatchIdRef.current !== matchId || !isInMatchRef.current) return relayTest.stop()
      mockMatchStarted(matchId, watchOnly ? `${playerName} vs ${opponent.userName}` : undefined)
      await startMockMatch({ matchId, playerName, opponentName: opponent.userName, gameName, playerSlot, replay: saved?.replay, relayPorts })
    } catch (err) {
      relayTest.stop()
      console.error('[v2] Failed to start mock match:', err)
      addSystemMessage(`Could not start the mock match: ${err instanceof Error ? err.message : String(err)}.`)
      setIsInMatchBoth(false)
    }
  }, [addSystemMessage, mockMatchStarted, relayTest.start, relayTest.stop, setIsInMatchBoth])

  const sendChallenge = useCallback(async (targetUid: string): Promise<void> => {
    const currentUser = userRef.current
    if (!currentUser?.uid || isInMatchRef.current || isRankQueuedRef.current || sentChallenges.has(targetUid)) return

    const lobbyIdForMessage = activeLobbyIdRef.current || DEFAULT_LOBBY_ID
    const opponentName = isMockUserId(targetUid)
      ? (getMockUser(targetUid)?.userName ?? targetUid)
      : resolveUserNameForUid(targetUid)

    const statusMsgId = `sys-challenge-${Date.now()}-${Math.random()}`
    outgoingChallengeStatusMsgRef.current.set(targetUid, statusMsgId)
    addMessageToLobby(lobbyIdForMessage, {
      id: statusMsgId,
      role: 'system',
      text: `You challenged ${opponentName}.`,
      timeStamp: Date.now(),
    })

    if (isMockUserId(targetUid)) {
      const lobbyId = activeLobbyIdRef.current
      const gameName = lobbyListRef.current.find(l => l.name === lobbyId)?.gameName ?? null
      sentChallenges.add(targetUid)
      const answer = await answerMockChallenge(targetUid)
      // Gone when the connection dropped in the meantime.
      if (!sentChallenges.has(targetUid)) return
      sentChallenges.resolve(targetUid)
      outgoingChallengeStatusMsgRef.current.delete(targetUid)
      if (answer !== 'accept') {
        updateChallengeMessage(statusMsgId, {
          text: answer === 'decline' ? `${opponentName} declined your challenge.` : i18n.t('appV2.challengeUnanswered', { name: opponentName }),
        })
        return
      }
      if (isInMatchRef.current) return
      await launchMockMatch({ opponent: getMockUser(targetUid) ?? MOCK_USER_1, gameName, playerSlot: 0 })
      return
    }

    sentMatchRequestRef.current.delete(targetUid)
    if (sendOnSocket({ type: 'challenge', to: targetUid, lobbyId: activeLobbyIdRef.current })) {
      challengedUidRef.current = targetUid
      sentChallenges.add(targetUid)
    }
  }, [sentChallenges.add, sentChallenges.has, sentChallenges.resolve, updateChallengeMessage, launchMockMatch, sendOnSocket, addMessageToLobby, resolveUserNameForUid])

  const acceptChallenge = useCallback(async (messageId: string): Promise<void> => {
    const currentUser = userRef.current
    if (!currentUser?.uid || isInMatchRef.current) return

    const from = pendingChallengesRef.current.get(messageId)
    if (!from) {
      addSystemMessage('Could not accept challenge (it has expired). Ask them to re-challenge.')
      updateChallengeMessage(messageId, { challengeStatus: 'declined', challengeResponder: currentUser.userName })
      return
    }

    if (isMockUserId(from)) {
      pendingChallengesRef.current.delete(messageId)
      pendingByUserRef.current.delete(from)
      const gameName = lobbyListRef.current.find(l => l.name === activeLobbyIdRef.current)?.gameName ?? null
      await launchMockMatch({ opponent: getMockUser(from) ?? MOCK_USER_1, gameName, playerSlot: 1 })
      return
    }

    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      addSystemMessage('Could not accept challenge (not connected).')
      updateChallengeMessage(messageId, { challengeStatus: 'declined', challengeResponder: currentUser.userName })
      pendingChallengesRef.current.delete(messageId)
      pendingByUserRef.current.delete(from)
      return
    }

    declineAllPendingExcept(messageId)
    updateChallengeMessage(messageId, { challengeStatus: 'accepted', challengeResponder: currentUser.userName })
    challengedUidRef.current = from

    if (isRankQueuedRef.current) {
      isRankQueuedRef.current = false
      setIsRankQueued(false)
      clearRankQueuePending()
      const socket2 = socketRef.current
      if (socket2?.readyState === WebSocket.OPEN) {
        try {
          socket2.send(JSON.stringify({
            type: 'updateSocketState',
            data: { uid: currentUser.uid, lobbyId: activeLobbyIdRef.current, stateToUpdate: { key: 'isRankQueued', value: false } },
          }))
        } catch {}
      }
    }

    sendOnSocket({ type: 'challenge-accept', to: from })
    pendingChallengesRef.current.delete(messageId)
    pendingByUserRef.current.delete(from)
  }, [launchMockMatch, sendOnSocket, updateChallengeMessage, declineAllPendingExcept, addSystemMessage, clearRankQueuePending])

  const declineChallenge = useCallback(async (messageId: string): Promise<void> => {
    const currentUser = userRef.current
    const from = pendingChallengesRef.current.get(messageId)
    updateChallengeMessage(messageId, { challengeStatus: 'declined', challengeResponder: currentUser?.userName })

    if (!from) return
    sendOnSocket({ type: 'challenge-decline', to: from })
    pendingChallengesRef.current.delete(messageId)
    pendingByUserRef.current.delete(from)
  }, [sendOnSocket, updateChallengeMessage])

  const markMatchEnded = useCallback(() => {
    setIsInMatchBoth(false)
    challengedUidRef.current = null
  }, [setIsInMatchBoth])

  const mockRankTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const toggleRankQueue = useCallback((isQueue: boolean, gameName?: string): void => {
    console.log('ranked queue selected game', gameName)
    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser) return
    if (isQueue && isInMatchRef.current) return

    isRankQueuedRef.current = isQueue
    setIsRankQueued(isQueue)
    if (isQueue) rankQueueGameNameRef.current = gameName ?? 'sfiii3nr1'

    try {
      socket.send(JSON.stringify({
        type: 'updateSocketState',
        data: {
          uid: currentUser.uid,
          lobbyId: activeLobbyIdRef.current,
          stateToUpdate: { key: 'isRankQueued', value: isQueue },
          rankQueueGameName: isQueue ? (gameName ?? 'sfiii3nr1') : undefined,
        },
      }))
    } catch {}

    // Clear any existing mock rank timer
    if (mockRankTimerRef.current) {
      clearTimeout(mockRankTimerRef.current)
      mockRankTimerRef.current = null
    }

    if (!isQueue) {
      // If cancelling the queue, also dismiss any pending popup
      clearRankQueuePending()
      return
    }

    // In the debug lobby, simulate a match-found popup after ~3s
    if (isDebugLobbyId(activeLobbyIdRef.current)) {
      mockRankTimerRef.current = setTimeout(() => {
        if (isInMatchRef.current || !userRef.current) return
        const myUser = userRef.current
        const mockUser = MOCK_USER_1
        const mockMatchId = `mock-rank-${Date.now()}`
        clearRankQueuePending()
        setRankQueuePending({
          matchId: mockMatchId,
          playerA: { uid: myUser.uid, userName: myUser.userName, countryCode: myUser.countryCode, accountElo: myUser.accountElo, ping: 46, pingSource: 'measured', connectionQuality: myUser.connectionQuality },
          playerB: { uid: mockUser.uid, userName: mockUser.userName, countryCode: mockUser.countryCode, accountElo: mockUser.accountElo, ping: 46, pingSource: 'measured', connectionQuality: mockUser.connectionQuality },
          expiresAt: Date.now() + 30_000,
          isMock: true,
        })
        rankQueuePendingTimerRef.current = setTimeout(() => {
          setRankQueuePending(null)
        }, 30_000)
      }, 3000)
    }
  }, [clearRankQueuePending])

  const rankQueueAccept = useCallback(async (matchId: string, isMock?: boolean): Promise<void> => {
    if (isInMatchRef.current) return
    clearRankQueuePending()
    declineAllPendingExcept()

    if (isMock) {
      if (!userRef.current) return
      const gameName = lobbyListRef.current.find(l => l.name === activeLobbyIdRef.current)?.gameName ?? null
      wasRankedMatchRef.current = true
      await launchMockMatch({ opponent: MOCK_USER_1, gameName, playerSlot: 0 })
      return
    }

    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !userRef.current) return
    try {
      wasRankedMatchRef.current = true
      socket.send(JSON.stringify({ type: 'rank-queue-accept', matchId, uid: userRef.current.uid }))
    } catch {}
  }, [clearRankQueuePending, launchMockMatch, declineAllPendingExcept])

  const rankQueueDecline = useCallback((matchId: string, isMock?: boolean): void => {
    clearRankQueuePending()

    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser) return

    if (!isMock) {
      try {
        socket.send(JSON.stringify({ type: 'rank-queue-decline', matchId, uid: currentUser.uid }))
      } catch {}
    }

    joinRankQueue()
  }, [clearRankQueuePending, joinRankQueue])

  const setAfk = useCallback((val: boolean): void => {
    const socket = socketRef.current
    const currentUser = userRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || !currentUser) return

    // Optimistic update — immediately reflect in every lobby so the UI doesn't
    // wait for the server roundtrip before moving the user to the AFK section.
    const myUid = currentUser.uid
    setAllLobbyUsers(prev => {
      const next: Record<string, V2User[]> = {}
      for (const [lid, users] of Object.entries(prev)) {
        next[lid] = users.map(u => u.uid === myUid ? { ...u, isAfk: val } : u)
      }
      allLobbyUsersRef.current = next
      return next
    })

    try {
      socket.send(JSON.stringify({
        type: 'updateSocketState',
        data: {
          uid: currentUser.uid,
          lobbyId: activeLobbyIdRef.current,
          stateToUpdate: { key: 'isAfk', value: val },
        },
      }))
    } catch {}
  }, [])

  const reorderLobbies = useCallback((newOrder: string[]) => {
    subscribedLobbyIdsRef.current = newOrder
    setSubscribedLobbyIds(newOrder)
  }, [])

  const updateLobbyGame = useCallback((lobbyId: string, gameName: string): void => {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) return
    try {
      socket.send(JSON.stringify({ type: 'updateLobbyGame', lobbyId, gameName }))
      const updated = lobbyListRef.current.map(l =>
        l.name === lobbyId ? { ...l, gameName: gameName || undefined } : l
      )
      lobbyListRef.current = updated
      setLobbyList(updated)
    } catch {}
  }, [])

  // Derived: active-tab slice
  const lobbyUsers = allLobbyUsers[activeLobbyId] ?? []
  const messages = allLobbyMessages[activeLobbyId] ?? []

  useEffect(() => {
    if (!isTauriEnv()) return

    let cancelled = false
    let busy = false

    const poll = async () => {
      if (cancelled || busy) return
      busy = true
      try {
        const report = currentMatchReport(matchReportRef.current, activeMatchIdRef.current)
        const activeLobby = lobbyListRef.current.find(l => l.name === activeLobbyIdRef.current)
        const gameRom = report?.gameName ?? activeLobby?.gameName ?? 'sfiii3nr1'
        if (gameRom !== 'sfiii3nr1') return

        const command = await readMatchCommandFile()
        if (!command?.trim()) return
        await clearMatchCommandFile()
        if (!command.toLowerCase().includes('read-tracking-file')) return

        const { winSound, winSoundPath, allSoundsMuted } = useSettingsStore.getState()
        if (!allSoundsMuted && winSound && winSoundPath) {
          invoke('play_sound', { path: winSoundPath }).catch(() => {})
        }

        const rawStats = await readMatchStatsFile()
        await clearMatchStatsFile()
        if (!report || isLabTestMatchActive()) return
        const result = recordGame(report, rawStats)
        if (result) void api.uploadMatchResult(auth, result)
      } catch (error) {
        console.error('[match-tracker] Failed to process match tracking data', error)
      } finally {
        busy = false
      }
    }

    const intervalId = window.setInterval(() => { void poll() }, 1000)
    return () => {
      cancelled = true
      window.clearInterval(intervalId)
    }
  }, [userRef.current?.uid])

  const retryConnection = useCallback(() => setReconnectTick((tick) => tick + 1), [])
  const connectionProblem = useConnectionProblem(!!user, isJoined, closeReason, retryConnection)

  const isReconnecting = status === 'disconnected' && reconnectAttemptRef.current > 0

  // Dev/test tool (debug lobby only, see LobbyPage's gating): launches a full spectating
  // pipeline — two local bot processes playing each other plus a third watching them via the
  // spectate relay — with no real opponent or backend matchmaking involved. See
  // startMockSpectateMatch (../match) for what actually gets spawned.
  const startMockSpectateTest = useCallback(async (): Promise<void> => {
    const lobbyId = activeLobbyIdRef.current
    if (!isDebugLobbyId(lobbyId)) return
    try {
      await startMockSpectateMatch({ gameName: lobbyListRef.current.find(l => l.name === lobbyId)?.gameName ?? null })
    } catch (err) {
      console.error('[v2] Failed to start mock spectate test:', err)
    }
  }, [])

  const recordMockReplay = useCallback(async (): Promise<void> => {
    if (!isDebugLobbyId(activeLobbyIdRef.current) || isInMatchRef.current) return
    await launchMockMatch({ opponent: MOCK_USER_2, playerName: MOCK_USER_1.userName, gameName: DEFAULT_GAME_ROM, playerSlot: 0, mustRecord: true })
  }, [launchMockMatch])

  /** Two local bots play each other and the match is streamed back through the server. Nothing is saved. */
  const watchMockMatch = useCallback(async (): Promise<void> => {
    if (!isDebugLobbyId(activeLobbyIdRef.current) || isInMatchRef.current) return
    if (!streams.serverReady) {
      addSystemMessage('Could not start the live match: streaming is not running on the server.')
      return
    }
    await launchMockMatch({ opponent: MOCK_USER_2, playerName: MOCK_USER_1.userName, gameName: DEFAULT_GAME_ROM, playerSlot: 0, watchOnly: true })
  }, [addSystemMessage, launchMockMatch, streams.serverReady])

  /** Two local bots play each other through Cloudflare's relay. Nothing is saved. */
  const playRelayedMockMatch = useCallback(async (): Promise<void> => {
    if (!isDebugLobbyId(activeLobbyIdRef.current) || isInMatchRef.current) return
    await launchMockMatch({ opponent: MOCK_USER_2, playerName: MOCK_USER_1.userName, gameName: DEFAULT_GAME_ROM, playerSlot: 0, relayed: true })
  }, [launchMockMatch])

  return {
    status,
    isReconnecting,
    subscribedLobbyIds,
    activeLobbyId,
    setActiveLobbyId: setActiveLobbyIdBoth,
    lobbyUsers,
    messages,
    allLobbyMessages,
    allLobbyUsers,
    lobbyList,
    isInMatch,
    isRankQueued,
    searchingPlayers,
    selfPings,
    eloMatch,
    rankQueuePending,
    sendMessage,
    subscribeLobby,
    unsubscribeLobby,
    reorderLobbies,
    updateLobbyGame,
    createLobby,
    sendChallenge,
    acceptChallenge,
    declineChallenge,
    markMatchEnded,
    toggleRankQueue,
    rankQueueAccept,
    rankQueueDecline,
    setAfk,
    lobbyPasswords,
    lobbyJoinError,
    clearLobbyJoinError: () => setLobbyJoinError(null),
    measuringUids,
    challengedUids: sentChallenges.challengedUids,
    unreachableUids,
    measurePingNow,
    tournamentChangeSignals,
    sendTournamentSubscribe,
    sendTournamentUnsubscribe,
    startMockSpectateTest,
    recordMockReplay,
    watchMockMatch,
    playRelayedMockMatch,
    codeMatch,
    streams,
    role,
    mute,
    ban,
    deleteMessage,
    retryConnection,
    connectionProblem,
    relayProblem,
  }
}
