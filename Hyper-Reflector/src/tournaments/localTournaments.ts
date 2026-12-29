import type { Tournament, TournamentView } from '../types'
import { applyAction } from './tournamentRules'
import type { TournamentSource } from './tournamentSource'

export const LOCAL_TOURNAMENTS_KEY = 'hyper-reflector-local-tournaments'
export const LOCAL_ORGANIZER_UID = 'local'

type StoredTournaments = Record<string, TournamentView>

export type LocalTournamentSource = TournamentSource & Required<Pick<TournamentSource, 'remove'>>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isLocalTournament = (value: unknown) =>
  isRecord(value) && isRecord(value.tournament) && Array.isArray(value.registrations) && Array.isArray(value.matches)

function parseStored(raw: string): StoredTournaments | null {
  try {
    const tournaments = JSON.parse(raw)?.tournaments
    return isRecord(tournaments) && Object.values(tournaments).every(isLocalTournament)
      ? (tournaments as StoredTournaments)
      : null
  } catch {
    return null
  }
}

export function createLocalTournaments(storage: Pick<Storage, 'getItem' | 'setItem'>): LocalTournamentSource {
  const read = (): StoredTournaments => {
    const raw = storage.getItem(LOCAL_TOURNAMENTS_KEY)
    if (!raw) return {}
    const stored = parseStored(raw)
    // Never carry on with an empty list here: the next save would overwrite what is there.
    if (!stored) throw new Error('The tournaments saved on this PC could not be read')
    return stored
  }

  const write = (tournaments: StoredTournaments) => {
    try {
      storage.setItem(LOCAL_TOURNAMENTS_KEY, JSON.stringify({ version: 1, tournaments }))
    } catch {
      throw new Error('Could not save on this PC. The storage may be full.')
    }
  }

  const find = (tournaments: StoredTournaments, id: string) => {
    const entry = tournaments[id]
    if (!entry) throw new Error('Tournament not found')
    return entry
  }

  const run = async <T extends object>(action: () => T): Promise<Partial<T> & { error?: string }> => {
    try {
      return action()
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Something went wrong' } as Partial<T> & { error: string }
    }
  }

  const change = (id: string, action: (entry: TournamentView) => void) =>
    run(() => {
      const tournaments = read()
      action(find(tournaments, id))
      write(tournaments)
      return {}
    })

  return {
    isLocal: true,
    list: () =>
      run(() => ({
        tournaments: Object.values(read())
          .map(entry => ({ ...entry.tournament, registrationCount: entry.registrations.length }))
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)),
        nextCursor: null,
      })),
    view: id => run(() => find(read(), id)),

    create: details =>
      run(() => {
        const { maxParticipants } = details
        if (!details.name.trim()) throw new Error('A name is required')
        if (maxParticipants !== null && !(maxParticipants >= 2)) throw new Error('There must be room for at least 2 players')
        const tournaments = read()
        const tournament: Tournament = {
          ...details,
          id: crypto.randomUUID(),
          organizerUid: LOCAL_ORGANIZER_UID,
          status: 'registration_open',
          createdAt: Date.now(),
          startedAt: null,
          completedAt: null,
          cancelledAt: null,
        }
        tournaments[tournament.id] = { tournament, registrations: [], matches: [] }
        write(tournaments)
        return { tournament }
      }),

    send: (id, action) =>
      change(id, entry => {
        Object.assign(entry, applyAction(entry, action))
      }),

    remove: id =>
      run(() => {
        const tournaments = read()
        find(tournaments, id)
        delete tournaments[id]
        write(tournaments)
        return {}
      }),
  }
}

export const localTournaments = createLocalTournaments(localStorage)
