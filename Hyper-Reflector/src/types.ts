import type { ConnectionQuality } from './pings/connectionQuality'

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export type UserTitleData = {
  bgColor: string
  border: string
  color: string
  title: string
}

type Ping = { id: string; ping: number | string; source?: 'measured' | 'estimated' }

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
  /** Two letters, such as JP. */
  country?: string | null
  gameName: string | null
  format: TournamentFormat
  organizerUid: string
  /** They can run it too, but not cancel or delete it. */
  coOrganizers?: { uid: string; userName: string }[]
  /** Left out of the list, so only people with the link find it. */
  unlisted?: boolean
  /** Before the start, players say whether they are there. */
  isCheckInOpen?: boolean
  maxParticipants: number | null
  /** 1, 3, 5 or 7 games. */
  bestOf?: number
  /** Null when finals are as long as the rest. */
  finalsBestOf?: number | null
  poolSize?: number | null
  /** Links to Twitch and YouTube. */
  streams?: string[]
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
  /** Tells players with the same name apart. Only accounts have one. */
  tag?: string
  userProfilePic?: string
  userTitle?: UserTitleData
  isDisqualified?: boolean
  isCheckedIn?: boolean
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

/** Games won by slot 1 and slot 2. */
export type MatchScore = [number, number]

export type TournamentMatch = {
  id: string
  bracketType: 'winners' | 'losers' | 'grand-finals' | 'round-robin'
  /** Counts from 0. Left out for the final bracket, and when there are no pools. */
  pool?: number
  round: number
  matchIndex: number
  slot1: TournamentMatchSlot | null
  slot2: TournamentMatchSlot | null
  winnerUid: string | null
  loserUid: string | null
  score?: MatchScore | null
  status: 'pending' | 'ready' | 'reported' | 'bye'
  /** Decided because the loser was disqualified. */
  forfeit?: boolean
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
