import type { TournamentSource } from './tournamentSource'

const WEBSITE_URL = 'https://hyper-reflector.com/pools/'

type Connection = {
  /** The app and the website send requests in different ways. */
  fetch: (url: string, init?: { method: string; headers: Record<string, string>; body: string }) => Promise<Response>
  apiUrl: string
  getIdToken: () => Promise<string | undefined>
}

/** Viewing needs no account. Everything else needs the player to be signed in. */
export function createOnlineTournaments({ fetch, apiUrl, getIdToken }: Connection): TournamentSource {
  const request = async (path: string, body?: Record<string, unknown>) => {
    try {
      const response = await fetch(
        apiUrl + path,
        body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      )
      const data = await response.json()
      return response.ok ? data : { error: data?.error || 'Server error' }
    } catch (error) {
      console.error('Tournament request failed', path, error)
      return { error: 'Could not reach the server' }
    }
  }
  const act = async (action: string, body: Record<string, unknown>) => {
    const idToken = await getIdToken().catch(() => undefined)
    return idToken ? request(`/tournament/${action}`, { idToken, ...body }) : { error: 'Sign in first' }
  }
  const change = (action: string, tournamentId: string, body = {}) => act(action, { tournamentId, ...body })

  return {
    isLocal: false,
    list: cursor => request(`/tournaments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`),
    view: id => request(`/tournaments/${encodeURIComponent(id)}`),
    create: details => act('create', details),
    update: (id, details) => change('update', id, details),
    addPlayer: (id, player) => change('add-player', id, player),
    removePlayer: (id, uid) => change('remove-player', id, { uid }),
    setSeeds: (id, uids) => change('set-seeds', id, { uids }),
    generateBracket: id => change('generate-bracket', id),
    start: id => change('start', id),
    pause: id => change('pause', id),
    resume: id => change('resume', id),
    cancel: id => change('cancel', id),
    assignSlot: (id, matchId, slotNum, uid) => change('assign-slot', id, { matchId, slotNum, uid }),
    swapPlayers: (id, uidA, uidB) => change('swap-players', id, { uidA, uidB }),
    reportMatch: (id, matchId, winnerUid) => change('report-match', id, { matchId, winnerUid }),
    revertMatch: (id, matchId) => change('revert-match', id, { matchId }),
    searchPlayers: query => act('search-players', { query }),
    register: id => change('register', id),
    withdraw: id => change('withdraw', id),
    addMockPlayers: (id, count) => change('add-mock-players', id, { count }),
    getWebUrl: id => `${WEBSITE_URL}?t=${encodeURIComponent(id)}`,
  }
}
