import type { TournamentAction } from './tournamentRules'
import type { TournamentSource } from './tournamentSource'

const WEBSITE_URL = 'https://hyper-reflector.com/pools/'

type Connection = {
  /** The app and the website send requests in different ways. */
  fetch: (url: string, init?: { method: string; headers: Record<string, string>; body: string }) => Promise<Response>
  apiUrl: string
  getIdToken: () => Promise<string | undefined>
}

function toRequest(action: TournamentAction): { type: string; [field: string]: unknown } {
  switch (action.type) {
    case 'update': return { ...action.details, type: 'update' }
    case 'register': return { type: 'register' }
    case 'withdraw': return { type: 'withdraw' }
    case 'addPlayer': {
      const { uid, userName, isGuest } = action.player
      return { type: 'add-player', ...(isGuest ? { name: userName } : { uid }) }
    }
    case 'addMockPlayers': return { type: 'add-mock-players', count: action.uids.length }
    case 'linkPlayer': return { type: 'link-player', uid: action.uid, accountUid: action.player.uid }
    case 'addCoOrganizer': return { type: 'add-co-organizer', uid: action.player.uid }
    default: return { ...action, type: action.type.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`) }
  }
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
      return response.ok ? data : { error: data?.error || 'Server error', notFound: response.status === 404 }
    } catch (error) {
      console.error('Tournament request failed', path, error)
      return { error: 'Could not reach the server', unreachable: true }
    }
  }
  const act = async (action: string, body: Record<string, unknown>) => {
    const idToken = await getIdToken().catch(() => undefined)
    return idToken ? request(`/tournament/${action}`, { idToken, ...body }) : { error: 'Sign in first' }
  }

  return {
    isLocal: false,
    list: cursor => request(`/tournaments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`),
    view: id => request(`/tournaments/${encodeURIComponent(id)}`),
    create: details => act('create', details),
    send: (id, action) => {
      const { type, ...body } = toRequest(action)
      return act(type, { tournamentId: id, ...body })
    },
    remove: id => act('delete', { tournamentId: id }),
    searchPlayers: query => act('search-players', { query }),
    listOwnUnlisted: () => act('own-unlisted', {}),
    getObsUrl: id => `${WEBSITE_URL}?t=${encodeURIComponent(id)}&obs`,
    getWebUrl: id => `${WEBSITE_URL}?t=${encodeURIComponent(id)}`,
  }
}
