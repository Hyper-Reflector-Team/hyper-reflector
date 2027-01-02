import type { V2User } from '../types'

export type MatchPlayer = { uid: string; userName: string; countryCode: string }

/** A match in progress, from any lobby. */
export type LobbyMatch = {
  id: string
  gameName: string | null
  startedAt: number
  players: MatchPlayer[]
  /** Only there when the match can be watched. */
  viewers?: number
}

export function readMatches(matches: any[]): LobbyMatch[] {
  return matches
    .filter((match) => typeof match?.id === 'string' && Array.isArray(match.players))
    .map((match) => ({
      id: match.id,
      gameName: match.gameName || null,
      startedAt: Number(match.startedAt) || 0,
      players: match.players.map((player: any) => ({
        uid: String(player?.uid ?? ''),
        userName: player?.userName || '',
        countryCode: player?.countryCode || '',
      })),
      viewers: typeof match.stream?.viewers === 'number' ? match.stream.viewers : undefined,
    }))
}

export type MatchGroup = {
  /** Players of this match who are in the lobby. */
  here: V2User[]
  /** The opponent, when they are in another lobby. */
  elsewhere?: MatchPlayer
  /** Missing for matches the server doesn't list, such as ones against a guest. */
  match?: LobbyMatch
}

/** Everyone here by what they are doing. Players in the ranked queue are included from every lobby. */
export function groupPlayers(users: V2User[], matches: LobbyMatch[], queue: V2User[] = []) {
  const available: V2User[] = []
  const searching: V2User[] = []
  const away: V2User[] = []
  const groups = new Map<string, MatchGroup>()
  // Looked up by player, because our own match has a local id until the server's list arrives.
  const matchOf = new Map(matches.flatMap((match) => match.players.map(({ uid }) => [uid, match] as const)))

  for (const user of users) {
    if (!user.currentMatchId) {
      ;(user.isRankQueued ? searching : user.isAfk ? away : available).push(user)
      continue
    }
    const match = matchOf.get(user.uid)
    const key = match?.id ?? user.currentMatchId
    const group = groups.get(key) ?? { here: [], match }
    group.here.push(user)
    groups.set(key, group)
  }

  const here = new Set(users.map(({ uid }) => uid))
  searching.push(...queue.filter(({ uid }) => !here.has(uid)))

  const inMatch = [...groups.values()].map((group) => {
    if (group.here.length > 1) return group
    return { ...group, elsewhere: group.match?.players.find(({ uid }) => uid !== group.here[0].uid) }
  })
  return { available, searching, away, inMatch }
}
