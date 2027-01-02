import type { V2Message, V2User } from '../types'
import type { LobbyMatch } from '../utils/lobbyMatches'

export const isDebugLobbyId = (lobbyId: string) => lobbyId.trim().toLowerCase() === 'debug'

const WIRED = { adapter: 'wired', issue: null, lossPercent: 0, jitterMs: 1 } as const
const WIFI = { adapter: 'wifi', issue: null, lossPercent: 0, jitterMs: 3 } as const

/** Extra buttons on the mock pair: emulator spectate, record and play through Cloudflare. */
export const SHOW_MATCH_TOOLS: boolean = false

/** The pair that is always in a match, so its debug buttons can launch one for real. */
export const MOCK_DEMO_MATCH_ID = 'mock-demo-match'

const mockUser = (user: Partial<V2User> & Pick<V2User, 'uid' | 'userName' | 'accountElo'>): V2User => ({
  countryCode: '',
  lastKnownPings: [],
  knownAliases: [],
  userProfilePic: '',
  gravEmail: '',
  userEmail: '',
  isRankQueued: false,
  ...user,
})

export const MOCK_USER_1 = mockUser({
  uid: 'mock-opponent',
  userName: 'Mock Opponent',
  accountElo: 1625,
  countryCode: 'US',
  lastKnownPings: [{ id: 'mock-opponent-2', ping: 92 }],
  connectionQuality: WIRED,
  knownAliases: ['TrainingBot', 'MockOpponent'],
  userEmail: 'mock@hyper-reflector.test',
  winStreak: 99,
  longestWinStreak: 99,
  currentMatchId: MOCK_DEMO_MATCH_ID,
})

export const MOCK_USER_2 = mockUser({
  uid: 'mock-opponent-2',
  userName: 'Mock Challenger',
  accountElo: 1580,
  countryCode: 'JP',
  lastKnownPings: [{ id: 'mock-opponent', ping: 92 }],
  connectionQuality: { adapter: 'wifi', issue: 'loss', lossPercent: 3, jitterMs: 14 },
  knownAliases: ['PracticeBot', 'MockChallenger'],
  userEmail: 'mock2@hyper-reflector.test',
  currentMatchId: MOCK_DEMO_MATCH_ID,
})

/** One player for each thing the lobby can show. */
const DUMMY_USERS: V2User[] = [
  mockUser({ uid: 'mock-moderator', userName: 'Mika', accountElo: 1985, countryCode: 'FR', isModerator: true, connectionQuality: WIRED }),
  mockUser({ uid: 'mock-streak', userName: 'Zed', accountElo: 1790, countryCode: 'US', winStreak: 9, longestWinStreak: 12, connectionQuality: WIRED }),
  mockUser({ uid: 'mock-searching', userName: 'Rolento', accountElo: 1560, countryCode: 'CA', isRankQueued: true, connectionQuality: WIRED }),
  mockUser({ uid: 'mock-long-name', userName: 'A Very Long Player Name', accountElo: 1385, countryCode: 'BR', connectionQuality: WIFI }),
  mockUser({ uid: 'mock-same-name', userName: 'Kuro', tag: '0412', accountElo: 1200, countryCode: 'JP' }),
  mockUser({
    uid: 'mock-unstable', userName: '山田太郎', accountElo: 980, countryCode: 'JP', winStreak: 2,
    connectionQuality: { adapter: 'wifi', issue: 'loss', lossPercent: 6, jitterMs: 22 },
  }),
  mockUser({ uid: 'mock-watched-1', userName: 'Q_enjoyer', accountElo: 1610, countryCode: 'GB', currentMatchId: 'mock-watched-match' }),
  mockUser({ uid: 'mock-watched-2', userName: 'Jin', accountElo: 1475, countryCode: 'KR', currentMatchId: 'mock-watched-match' }),
  mockUser({ uid: 'mock-elsewhere', userName: 'Sakura', accountElo: 1330, countryCode: 'JP', currentMatchId: 'mock-elsewhere-match' }),
  mockUser({ uid: 'mock-afk', userName: 'Kuro', tag: '7731', accountElo: 1120, countryCode: 'DE', isAfk: true }),
]

/** Shown as the host when nobody made the debug lobby. */
export const MOCK_HOST_UID = 'mock-streak'

/** Null never answers. */
const MOCK_PINGS: Record<string, number | null> = {
  'mock-moderator': 18,
  'mock-streak': 47,
  'mock-searching': 85,
  'mock-long-name': 142,
  'mock-same-name': null,
  'mock-unstable': 236,
}

export async function measureMockPing(uid: string): Promise<number | null> {
  await new Promise((resolve) => setTimeout(resolve, 800 + Math.random() * 1800))
  const ping = MOCK_PINGS[uid]
  if (ping === null) return null
  return Math.round(ping === undefined ? 20 + Math.random() * 180 : ping + Math.random() * 6)
}

/** How a mock player responds to our challenge. The others accept. */
const MOCK_ANSWERS: Record<string, 'decline' | 'ignore'> = { 'mock-unstable': 'decline', 'mock-same-name': 'ignore' }

export async function answerMockChallenge(uid: string): Promise<'accept' | 'decline' | 'ignore'> {
  const answer = MOCK_ANSWERS[uid] ?? 'accept'
  await new Promise((resolve) => setTimeout(resolve, answer === 'ignore' ? 10_000 : 3_000))
  return answer
}

const MOCK_USERS = [MOCK_USER_1, MOCK_USER_2, ...DUMMY_USERS]

/** The ones free to challenge us or chat. */
export const MOCK_CHALLENGERS = DUMMY_USERS.filter((user) => !user.currentMatchId && !user.isAfk && !user.isRankQueued)

export const MOCK_SEARCHING_COUNT = DUMMY_USERS.filter((user) => user.isRankQueued).length

export const getMockUser = (uid: string): V2User | null => MOCK_USERS.find((user) => user.uid === uid) ?? null

export function withMockUsers(users: V2User[], lobbyId: string): V2User[] {
  if (!isDebugLobbyId(lobbyId)) return users
  const here = new Set(users.map(({ uid }) => uid))
  return [...users, ...MOCK_USERS.filter(({ uid }) => !here.has(uid))]
}

const openedAt = Date.now()
const minutesAgo = (minutes: number) => openedAt - minutes * 60_000

const inMatch = (...uids: string[]) => uids.map((uid) => getMockUser(uid)!)

const MOCK_MATCHES: LobbyMatch[] = [
  { id: MOCK_DEMO_MATCH_ID, gameName: 'sfiii3nr1', startedAt: minutesAgo(0), players: inMatch('mock-opponent', 'mock-opponent-2'), viewers: 0 },
  { id: 'mock-watched-match', gameName: 'vsavj', startedAt: minutesAgo(12), players: inMatch('mock-watched-1', 'mock-watched-2'), viewers: 3 },
  {
    id: 'mock-elsewhere-match',
    gameName: 'ssf2xjr1',
    startedAt: minutesAgo(51),
    players: [...inMatch('mock-elsewhere'), { uid: 'mock-far-away', userName: 'Far Away Rival', countryCode: 'KR' }],
  },
]

/** Leaves out the match of a mock player who is playing us instead. */
export function withMockMatches(matches: LobbyMatch[], users: V2User[]): LobbyMatch[] {
  const matchIds = new Map(users.map(({ uid, currentMatchId }) => [uid, currentMatchId]))
  const running = MOCK_MATCHES.filter(({ id, players }) => players.every(({ uid }) => !matchIds.has(uid) || matchIds.get(uid) === id))
  return [...matches, ...running]
}

/** What a lobby's chat starts with: nothing, except in the debug lobby. */
export function startingMessages(lobbyId: string, viewer: V2User | null): V2Message[] {
  if (!isDebugLobbyId(lobbyId)) return []
  const now = Date.now()
  const say = (uid: string, minutes: number, text: string): V2Message => {
    const { userName, tag } = getMockUser(uid)!
    return { id: `mock-chat-${uid}-${minutes}`, role: 'user', text, timeStamp: now - minutes * 60_000, userName, senderUid: uid, senderTag: tag }
  }
  return [
    say('mock-same-name', 14, 'anyone up for some sets?'),
    say('mock-streak', 13, 'I can play in 5'),
    say('mock-streak', 12.8, 'just finishing training mode'),
    say('mock-streak', 12.5, 'Ken or Yun?'),
    say('mock-moderator', 11, 'ggs @Zed'),
    say('mock-moderator', 10.9, ':gg:'),
    say('mock-long-name', 9, 'this is a much longer message, the kind someone writes about their last match, so you can see how it wraps onto the next line when the window is small'),
    say('mock-unstable', 8, 'よろしくお願いします'),
    say('mock-afk', 7, 'brb, getting food'),
    {
      id: 'mock-chat-expired', role: 'challenge', text: 'Rolento challenged you', timeStamp: now - 6 * 60_000, userName: 'Rolento',
      senderUid: 'mock-searching', challengeChallengerId: 'mock-searching', challengeOpponentId: viewer?.uid,
      challengeStatus: 'expired', challengeGameName: 'sfiii3nr1',
    },
    say('mock-streak', 5, ':bg:'),
    say('mock-same-name', 3, `@${viewer?.userName ?? 'Player'} want to play?`),
  ]
}
