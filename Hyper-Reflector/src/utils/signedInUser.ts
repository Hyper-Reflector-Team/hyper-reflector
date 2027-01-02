import type { User } from 'firebase/auth'
import api from '../external-api/requests'
import { useUserStore } from '../state/store'
import type { V2User } from '../types'
import { auth } from './firebase'

const DEFAULT_TITLE = { bgColor: '#1f1f24', border: '#37373f', color: '#f2f2f7', title: 'Contender' }

function mapToV2User(data: any, fallbackEmail?: string | null): V2User {
  return {
    uid: data.uid || '',
    userName: data.userName || 'Player',
    accountElo: typeof data.accountElo === 'number' ? data.accountElo : 1200,
    countryCode: data.countryCode || '',
    tag: data.tag,
    userTitle: data.userTitle,
    lastKnownPings: Array.isArray(data.lastKnownPings)
      ? data.lastKnownPings
      : [],
    knownAliases: Array.isArray(data.knownAliases) ? data.knownAliases : [],
    userProfilePic: data.userProfilePic || '',
    gravEmail: data.gravEmail || '',
    userEmail: data.userEmail || fallbackEmail || '',
    isRankQueued: false,
    winStreak: typeof data.winStreak === 'number' ? data.winStreak : undefined,
    longestWinStreak: typeof data.longestWinStreak === 'number' ? data.longestWinStreak : undefined,
  }
}

/** Null when the server can't give us one. */
export async function loadProfile({ uid, email }: User): Promise<V2User | null> {
  try {
    const data = await api.getUserByAuth(auth)
    return data?.uid === uid ? mapToV2User(data, email) : null
  } catch {
    return null
  }
}

/** Stands in until the server can give us the real profile. */
export function placeholderUser({ uid, displayName, email }: User): V2User {
  const userName = sessionStorage.getItem('v2_pending_display_name') || displayName || email?.split('@')[0]
  return mapToV2User({ uid, userName }, email)
}

/** For the parts of the app that read the user from the store. */
export function rememberUser(user: V2User) {
  useUserStore.getState().setGlobalUser({
    uid: user.uid,
    userName: user.userName,
    accountElo: user.accountElo,
    countryCode: user.countryCode,
    gravEmail: user.gravEmail,
    knownAliases: user.knownAliases,
    userEmail: user.userEmail,
    userProfilePic: user.userProfilePic,
    userTitle: user.userTitle ?? DEFAULT_TITLE,
    lastKnownPings: user.lastKnownPings,
    role: 'user',
    winStreak: 0,
    rpsElo: 1200,
    sidePreferences: {},
  })
}
