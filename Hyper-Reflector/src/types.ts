import type { ConnectionQuality } from './pings/connectionQuality'

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export type UserTitleData = {
  bgColor: string
  border: string
  color: string
  title: string
}

type Ping = { id: string; ping: number | string; source?: 'measured' | 'estimated'; estimate?: number | string }

export type V2User = {
  uid: string
  userName: string
  /** Tells players with the same name apart. It never changes. */
  tag?: string
  accountElo: number
  countryCode: string
  userTitle?: UserTitleData
  lastKnownPings: Ping[]
  knownAliases: string[]
  userProfilePic: string
  gravEmail: string
  userEmail: string
  isRankQueued: boolean
  isAfk?: boolean
  currentMatchId?: string
  isModerator?: boolean
  connectionQuality?: ConnectionQuality
  /** Where their app can be measured through Cloudflare. */
  pingRelay?: string
  winStreak?: number
  longestWinStreak?: number
  createdAt?: number
}

export type V2Message = {
  id: string
  role: 'user' | 'system' | 'challenge'
  text: string
  timeStamp: number
  userName?: string
  senderUid?: string
  senderTag?: string
  // Challenge-specific
  challengeChallengerId?: string
  challengeOpponentId?: string
  challengeStatus?: 'accepted' | 'declined' | 'expired'
  challengeResponder?: string
  challengeGameName?: string   // ROM key, e.g. 'sfiii3nr1'
}

export type V2Lobby = {
  name: string
  users: number
  isPrivate?: boolean
  gameName?: string   // ROM key stored in lobbyMeta
  ownerUid?: string   // UID of the user who created this lobby
}

// ── Tournament ─────────────────────────────────────────────────────────────────

export type TournamentFormat = 'single-elim' | 'double-elim' | 'round-robin'

export type TournamentStatus =
  | 'registration_open'
  | 'seeding'
  | 'in_progress'
  | 'paused'
  | 'completed'
  | 'cancelled'

export type Tournament = {
  id: string
  name: string
  description: string
  gameName: string | null
  format: TournamentFormat
  organizerUid: string
  maxParticipants: number | null
  status: TournamentStatus
  startDate?: string | null
  timezone?: string | null
  createdAt?: number
  startedAt?: number | null
  completedAt?: number | null
  cancelledAt?: number | null
  registrationCount?: number
}

export type TournamentRegistration = {
  uid: string
  userName: string
  countryCode: string
  /** Null until the server has filled it in. */
  accountElo: number | null
  seed: number | null
  isMock?: boolean
  /** Added by name, without an account. */
  isGuest?: boolean
  registeredAt?: number | null
}

export type TournamentMatchSlot = {
  uid: string | null
  userName: string | null
  isBye: boolean
}

export type TournamentView = {
  tournament: Tournament
  /** Best seed first. */
  registrations: TournamentRegistration[]
  matches: TournamentMatch[]
}

export type TournamentMatch = {
  id: string
  bracketType: 'winners' | 'losers' | 'grand-finals' | 'round-robin'
  round: number
  matchIndex: number
  slot1: TournamentMatchSlot | null
  slot2: TournamentMatchSlot | null
  winnerUid: string | null
  loserUid: string | null
  status: 'pending' | 'ready' | 'reported' | 'bye'
  nextMatchId: string | null
  nextMatchSlot: 1 | 2 | null
  nextLoserMatchId: string | null
  nextLoserMatchSlot: 1 | 2 | null
}

export type TournamentHistoryEntry = {
  id: string   // == tournamentId
  tournamentName: string
  format: TournamentFormat
  placement: number | null
  note: string | null
  participantCount: number
  completedAt?: number
}
