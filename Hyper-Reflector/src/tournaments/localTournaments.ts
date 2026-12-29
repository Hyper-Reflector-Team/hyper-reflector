import type { Tournament, TournamentMatch, TournamentRegistration, TournamentStatus } from '../types'
import { advanceMatch, assignSlot, generateBracket, revertMatch } from './bracketEngine'
import type { TournamentSource } from './tournamentSource'

export const LOCAL_TOURNAMENTS_KEY = 'hyper-reflector-local-tournaments'
export const LOCAL_ORGANIZER_UID = 'local'
export const MAX_PLAYER_NAME_LENGTH = 32
const MAX_PLAYERS = 256

type LocalTournament = {
  tournament: Tournament
  registrations: TournamentRegistration[]
  matches: TournamentMatch[]
}
type StoredTournaments = Record<string, LocalTournament>

export type LocalTournamentSource = TournamentSource & {
  addPlayer(id: string, name: string): Promise<{ error?: string }>
  remove(id: string): Promise<{ error?: string }>
}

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

  const change = (id: string, action: (entry: LocalTournament) => void) =>
    run(() => {
      const tournaments = read()
      action(find(tournaments, id))
      write(tournaments)
      return {}
    })

  const requireStatus = ({ tournament }: LocalTournament, allowed: TournamentStatus[], message: string) => {
    if (!allowed.includes(tournament.status)) throw new Error(message)
  }

  const setStatus = (id: string, from: TournamentStatus[], to: TournamentStatus, dateField?: 'cancelledAt') =>
    change(id, entry => {
      requireStatus(entry, from, `Cannot do that while the tournament is ${entry.tournament.status.replace('_', ' ')}`)
      entry.tournament.status = to
      if (dateField) entry.tournament[dateField] = Date.now()
    })

  const buildBracket = (entry: LocalTournament) => {
    entry.matches = generateBracket(
      entry.registrations.map(({ uid, userName }) => ({ uid, userName })),
      entry.tournament.format,
    ).matches
  }

  return {
    list: () =>
      run(() => ({
        tournaments: Object.values(read())
          .map(entry => entry.tournament)
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)),
        nextCursor: null,
      })),
    get: id => run(() => ({ tournament: find(read(), id).tournament })),
    registrations: id => run(() => ({ registrations: find(read(), id).registrations })),
    matches: id => run(() => ({ matches: find(read(), id).matches })),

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

    update: (id, details) =>
      change(id, entry => {
        if (details.name !== undefined && !details.name.trim()) throw new Error('A name is required')
        const max = details.maxParticipants
        if (max != null && !(max >= Math.max(2, entry.registrations.length))) {
          throw new Error('The player limit is too low')
        }
        Object.assign(entry.tournament, details)
      }),

    addPlayer: (id, name) =>
      change(id, entry => {
        requireStatus(entry, ['registration_open'], 'Players can only be added before the bracket is made')
        const userName = name.trim()
        if (!userName) throw new Error('Enter a player name')
        if (userName.length > MAX_PLAYER_NAME_LENGTH) {
          throw new Error(`Player names can be up to ${MAX_PLAYER_NAME_LENGTH} characters`)
        }
        if (entry.registrations.some(r => r.userName.toLowerCase() === userName.toLowerCase())) {
          throw new Error(`${userName} is already in this tournament`)
        }
        if (entry.registrations.length >= (entry.tournament.maxParticipants ?? MAX_PLAYERS)) {
          throw new Error('This tournament is full')
        }
        const uid = crypto.randomUUID()
        entry.registrations.push({
          id: uid,
          uid,
          userName,
          countryCode: '',
          accountElo: 1200,
          seed: null,
          registeredAt: Date.now(),
        })
      }),

    removePlayer: (id, uid) =>
      change(id, entry => {
        requireStatus(entry, ['registration_open'], 'Players can only be removed before the bracket is made')
        entry.registrations = entry.registrations.filter(r => r.uid !== uid)
      }),

    generateBracket: id =>
      change(id, entry => {
        requireStatus(entry, ['registration_open', 'seeding'], 'This tournament has already started')
        buildBracket(entry)
        entry.tournament.status = 'seeding'
      }),

    start: id =>
      change(id, entry => {
        requireStatus(entry, ['registration_open', 'seeding'], 'This tournament has already started')
        if (entry.tournament.status === 'registration_open') buildBracket(entry)
        entry.tournament.status = 'in_progress'
        entry.tournament.startedAt = Date.now()
      }),

    pause: id => setStatus(id, ['in_progress'], 'paused'),
    resume: id => setStatus(id, ['paused'], 'in_progress'),
    cancel: id =>
      setStatus(id, ['registration_open', 'seeding', 'in_progress', 'paused'], 'cancelled', 'cancelledAt'),

    assignSlot: (id, matchId, slotNum, uid) =>
      change(id, entry => {
        if (entry.tournament.status === 'cancelled') throw new Error('This tournament was cancelled')
        const participant = uid ? entry.registrations.find(r => r.uid === uid) : null
        if (participant === undefined) throw new Error('Player not found')
        entry.matches = assignSlot(entry.matches, matchId, slotNum, participant).matches
      }),

    reportMatch: (id, matchId, winnerUid) =>
      change(id, entry => {
        requireStatus(entry, ['in_progress'], 'Results can only be reported while the tournament is in progress')
        const { matches, completed } = advanceMatch(entry.matches, matchId, winnerUid)
        entry.matches = matches
        if (completed) {
          entry.tournament.status = 'completed'
          entry.tournament.completedAt = Date.now()
        }
      }),

    revertMatch: (id, matchId) =>
      change(id, entry => {
        requireStatus(entry, ['in_progress', 'paused', 'completed'], 'This result can no longer be changed')
        const { matches, wasFinal } = revertMatch(entry.matches, matchId)
        entry.matches = matches
        if (wasFinal && entry.tournament.status === 'completed') {
          entry.tournament.status = 'in_progress'
          entry.tournament.completedAt = null
        }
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
