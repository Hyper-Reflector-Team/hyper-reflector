import type { MatchScore, Tournament, TournamentFormat, TournamentRegistration, TournamentStatus, TournamentView } from '../types'
import {
  BEST_OF, MAX_PLAYERS, POOL_SIZES, advanceMatch, assignSlot, bringBackPlayer, checkScore, disqualifyPlayer, generateBracket, getBestOf, replacePlayer, revertMatch,
} from './bracketEngine'

// The same rules as the backend's src/express-server/tournamentData.js, so a change can be shown before it is saved.

export const MAX_PLAYER_NAME_LENGTH = 32
export const MAX_CO_ORGANIZERS = 5

export type TournamentDetails = {
  name: string
  description: string
  country: string | null
  unlisted: boolean
  gameName: string
  maxParticipants: number | null
  startDate: string | null
  timezone: string | null
  bestOf: number
  finalsBestOf: number | null
  /** The most players in a pool, or null for a single bracket. */
  poolSize: number | null
  streams: string[]
}

export type AddedPlayer = Pick<TournamentRegistration, 'uid' | 'userName' | 'isGuest' | 'tag' | 'userProfilePic' | 'userTitle'> & { countryCode?: string }

export type TournamentAction =
  | { type: 'update'; details: Partial<TournamentDetails & { format: TournamentFormat }> }
  | { type: 'register'; player: AddedPlayer }
  | { type: 'withdraw'; uid: string }
  /** Guests get a uid here, which the server replaces with its own. */
  | { type: 'addPlayer'; player: AddedPlayer }
  | { type: 'addMockPlayers'; uids: string[] }
  | { type: 'removePlayer'; uid: string }
  /** Best seed first. Remakes a bracket that was already made. */
  | { type: 'setSeeds'; uids: string[] }
  | { type: 'setCheckIn'; open: boolean }
  | { type: 'checkIn'; uid: string; isCheckedIn: boolean }
  /** Removes everyone who did not check in. */
  | { type: 'removeAbsent' }
  | { type: 'addCoOrganizer'; player: { uid: string; userName: string } }
  | { type: 'removeCoOrganizer'; uid: string }
  | { type: 'generateBracket' }
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'cancel' }
  /** Swaps with whoever is there, or moves the player forward to a place that is not decided yet. */
  | { type: 'assignSlot'; matchId: string; slotNum: 1 | 2; uid: string | null }
  | { type: 'reportMatch'; matchId: string; winnerUid: string; score?: MatchScore | null }
  | { type: 'revertMatch'; matchId: string }
  /** They lose every match they still have to play. */
  | { type: 'disqualify'; uid: string }
  | { type: 'bringBack'; uid: string }
  /** Only in this tournament. Their account keeps its name. */
  | { type: 'renamePlayer'; uid: string; userName: string }
  /** An account takes over everything this player has in the tournament. */
  | { type: 'linkPlayer'; uid: string; player: AddedPlayer }
  | { type: 'unlinkPlayer'; uid: string; userName: string; newUid: string }

const NOT_STARTED: TournamentStatus[] = ['registration_open', 'seeding']
const NOT_FINISHED: TournamentStatus[] = [...NOT_STARTED, 'in_progress', 'paused']

const makeRegistration = (player: AddedPlayer & { isMock?: boolean }): TournamentRegistration => ({
  countryCode: '',
  accountElo: null,
  seed: null,
  registeredAt: Date.now(),
  ...player,
})

const buildBracket = ({ tournament, registrations }: TournamentView) =>
  generateBracket(registrations.map(({ uid, userName }) => ({ uid, userName })), tournament.format, tournament.poolSize).matches

/** Changing the bracket type or the pools makes the bracket again, which would lose any results. */
export const canChangeFormat = ({ tournament, registrations, matches }: TournamentView) =>
  NOT_FINISHED.includes(tournament.status) && !matches.some(m => m.status === 'reported') && getDisqualified(registrations).length === 0

export const isOwner = (tournament: Tournament, uid: string | null) => !!uid && tournament.organizerUid === uid

/** Everything but cancelling, deleting and choosing co-organizers. */
export const canManage = (tournament: Tournament, uid: string | null) =>
  isOwner(tournament, uid) || (!!uid && !!tournament.coOrganizers?.some(c => c.uid === uid))

export const canCheckIn = (tournament: Tournament) => !!tournament.isCheckInOpen && NOT_STARTED.includes(tournament.status)

/** Mock players are always there. */
export const isPresent = (registration: TournamentRegistration) => !!registration.isCheckedIn || !!registration.isMock

export const newGuestUid = () => `guest-${crypto.randomUUID()}`

function checkName(text: string) {
  const name = text.trim()
  if (!name) throw new Error('Enter a player name')
  if (name.length > MAX_PLAYER_NAME_LENGTH) throw new Error(`Player names can be up to ${MAX_PLAYER_NAME_LENGTH} characters`)
  return name
}

/** Returns the name to use, or throws an error to show the user. */
export function checkNewName(registrations: TournamentRegistration[], uid: string, text: string) {
  const name = checkName(text)
  if (registrations.some(r => r.uid !== uid && r.userName.toLowerCase() === name.toLowerCase())) {
    throw new Error(`${name} is already in this tournament`)
  }
  return name
}

export const getDisqualified = (registrations: TournamentRegistration[]) =>
  registrations.filter(r => r.isDisqualified).map(r => r.uid)

/** Returns the tournament as it is after the action, or throws an error to show the user. */
export function applyAction(view: TournamentView, action: TournamentAction): TournamentView {
  const { tournament, registrations, matches } = view
  const out = getDisqualified(registrations)

  const requireStatus = (allowed: TournamentStatus[], message?: string) => {
    if (allowed.includes(tournament.status)) return
    throw new Error(message ?? `Cannot do that while the tournament is ${tournament.status.replace('_', ' ')}`)
  }
  const withTournament = (changes: Partial<TournamentView['tournament']>): TournamentView => ({
    ...view,
    tournament: { ...tournament, ...changes },
  })
  /** New players or seeds change a bracket that was already made but not started. */
  const withPlayers = (players: TournamentRegistration[]): TournamentView => {
    const next = { ...view, registrations: players }
    return tournament.status === 'seeding' ? { ...next, matches: buildBracket(next) } : next
  }
  const limit = Math.min(tournament.maxParticipants ?? Infinity, MAX_PLAYERS[tournament.format])
  const requireRoom = () => {
    if (registrations.length >= limit) throw new Error('This tournament is full')
  }

  const withResult = (result: { matches: TournamentView['matches']; completed: boolean }): TournamentView => ({
    ...(result.completed ? withTournament({ status: 'completed', completedAt: Date.now() }) : view),
    matches: result.matches,
  })
  const withDisqualified = (uid: string, isDisqualified: boolean) =>
    registrations.map(r => (r.uid === uid ? { ...r, isDisqualified } : r))

  const withReplaced = (uid: string, player: AddedPlayer): TournamentView => {
    const old = registrations.find(r => r.uid === uid)
    if (!old) throw new Error('Player not found')
    if (registrations.some(r => r !== old && r.uid === player.uid)) throw new Error(`${player.userName} is already in this tournament`)
    const { seed, registeredAt, isDisqualified, isCheckedIn } = old
    const next = { ...makeRegistration(player), seed, registeredAt, ...(isDisqualified && { isDisqualified }), ...(isCheckedIn && { isCheckedIn }) }
    return {
      ...view,
      registrations: registrations.map(r => (r === old ? next : r)),
      matches: replacePlayer(matches, uid, player),
    }
  }

  switch (action.type) {
    case 'update': {
      const { details } = action
      if (details.name !== undefined && !details.name.trim()) throw new Error('A name is required')
      const max = details.maxParticipants
      if (max != null && !(max >= Math.max(2, registrations.length))) throw new Error('The player limit is too low')
      if (details.bestOf !== undefined && !BEST_OF.includes(details.bestOf)) throw new Error('Unknown match length')
      if (details.poolSize != null && !POOL_SIZES.includes(details.poolSize)) throw new Error('Unknown pool size')
      const next = withTournament(details)
      const { format } = next.tournament
      if (format === tournament.format && (next.tournament.poolSize ?? null) === (tournament.poolSize ?? null)) return next
      if (!canChangeFormat(view)) throw new Error('The bracket type and pools cannot be changed once results are in')
      if (registrations.length > MAX_PLAYERS[format]) throw new Error(`This format allows up to ${MAX_PLAYERS[format]} players`)
      return matches.length > 0 ? { ...next, matches: buildBracket(next) } : next
    }
    case 'register':
      requireStatus(['registration_open'])
      if (registrations.some(r => r.uid === action.player.uid)) throw new Error('Already registered')
      requireRoom()
      return withPlayers([...registrations, { ...makeRegistration(action.player), isCheckedIn: !!tournament.isCheckInOpen }])
    case 'withdraw':
      requireStatus(['registration_open'], 'The bracket has been made, so ask the organizer to remove you')
      return withPlayers(registrations.filter(r => r.uid !== action.uid))
    case 'addPlayer': {
      requireStatus(NOT_STARTED, 'Players can only be added before the tournament starts')
      const { player } = action
      const userName = checkName(player.userName)
      const isSame = (r: TournamentRegistration) =>
        r.uid === player.uid || (player.isGuest && r.userName.toLowerCase() === userName.toLowerCase())
      if (registrations.some(isSame)) throw new Error(`${userName} is already in this tournament`)
      requireRoom()
      return withPlayers([...registrations, makeRegistration({ ...player, userName })])
    }
    case 'addMockPlayers': {
      requireStatus(NOT_STARTED)
      requireRoom()
      const added = action.uids.slice(0, limit - registrations.length).map((uid, i) =>
        makeRegistration({ uid, userName: `Mock Player ${registrations.length + i + 1}`, isMock: true }))
      return withPlayers([...registrations, ...added])
    }
    case 'removePlayer':
      requireStatus(NOT_STARTED, 'Players can only be removed before the tournament starts')
      return withPlayers(registrations.filter(r => r.uid !== action.uid))
    case 'setSeeds': {
      requireStatus(NOT_STARTED, 'Seeds can only be changed before the tournament starts')
      const place = new Map(action.uids.map((uid, i) => [uid, i]))
      const last = action.uids.length
      return withPlayers(
        [...registrations]
          .sort((a, b) => (place.get(a.uid) ?? last) - (place.get(b.uid) ?? last))
          .map((r, i) => ({ ...r, seed: i + 1 })),
      )
    }
    case 'setCheckIn':
      requireStatus(NOT_STARTED, 'This tournament has already started')
      return withTournament({ isCheckInOpen: action.open })
    case 'checkIn':
      requireStatus(NOT_STARTED, 'This tournament has already started')
      if (!tournament.isCheckInOpen) throw new Error('Check-in is not open')
      if (!registrations.some(r => r.uid === action.uid)) throw new Error('Player not found')
      return { ...view, registrations: registrations.map(r => (r.uid === action.uid ? { ...r, isCheckedIn: action.isCheckedIn } : r)) }
    case 'removeAbsent': {
      requireStatus(NOT_STARTED, 'This tournament has already started')
      if (!tournament.isCheckInOpen) throw new Error('Check-in is not open')
      const present = registrations.filter(isPresent)
      if (present.length === 0) throw new Error('Nobody has checked in yet')
      return withPlayers(present)
    }
    case 'addCoOrganizer': {
      const { coOrganizers = [] } = tournament
      if (canManage(tournament, action.player.uid)) throw new Error(`${action.player.userName} already runs this tournament`)
      if (coOrganizers.length >= MAX_CO_ORGANIZERS) throw new Error(`There can be up to ${MAX_CO_ORGANIZERS} co-organizers`)
      return withTournament({ coOrganizers: [...coOrganizers, action.player] })
    }
    case 'removeCoOrganizer':
      return withTournament({ coOrganizers: tournament.coOrganizers?.filter(c => c.uid !== action.uid) })
    case 'generateBracket':
      requireStatus(NOT_STARTED, 'This tournament has already started')
      return { ...withTournament({ status: 'seeding' }), matches: buildBracket(view) }
    case 'start':
      requireStatus(NOT_STARTED, 'This tournament has already started')
      return {
        ...withTournament({ status: 'in_progress', isCheckInOpen: false, startedAt: Date.now() }),
        matches: tournament.status === 'registration_open' ? buildBracket(view) : matches,
      }
    case 'pause':
      requireStatus(['in_progress'])
      return withTournament({ status: 'paused' })
    case 'resume':
      requireStatus(['paused'])
      return withTournament({ status: 'in_progress' })
    case 'cancel':
      requireStatus(NOT_FINISHED)
      return withTournament({ status: 'cancelled', isCheckInOpen: false, cancelledAt: Date.now() })
    case 'assignSlot': {
      requireStatus(NOT_FINISHED, 'This tournament is over')
      const player = action.uid ? registrations.find(r => r.uid === action.uid) : null
      if (player === undefined) throw new Error('Player not found')
      const canReport = tournament.status === 'in_progress'
      return { ...view, matches: assignSlot(matches, action.matchId, action.slotNum, player, canReport, out).matches }
    }
    case 'reportMatch': {
      requireStatus(['in_progress'], 'Results can only be reported while the tournament is in progress')
      const match = matches.find(m => m.id === action.matchId)
      const score = match ? checkScore(match, action.winnerUid, action.score, getBestOf(tournament, matches, match)) : null
      const result = advanceMatch(matches, action.matchId, action.winnerUid, score, out)
      return withResult(result)
    }
    case 'revertMatch': {
      requireStatus(['in_progress', 'paused', 'completed'], 'This result can no longer be changed')
      const result = revertMatch(matches, action.matchId, out)
      const reopened = result.wasFinal && tournament.status === 'completed'
      const after = reopened ? withTournament({ status: 'in_progress', completedAt: null }) : view
      return { ...after, matches: result.matches }
    }
    case 'renamePlayer': {
      if (!registrations.some(r => r.uid === action.uid)) throw new Error('Player not found')
      const userName = checkNewName(registrations, action.uid, action.userName)
      return {
        ...view,
        registrations: registrations.map(r => (r.uid === action.uid ? { ...r, userName } : r)),
        matches: replacePlayer(matches, action.uid, { uid: action.uid, userName }),
      }
    }
    case 'linkPlayer':
      return withReplaced(action.uid, action.player)
    case 'unlinkPlayer': {
      const userName = checkNewName(registrations, action.uid, action.userName)
      return withReplaced(action.uid, { uid: action.newUid, userName, isGuest: true })
    }
    case 'disqualify':
      requireStatus(['in_progress', 'paused'], 'Players can only be disqualified while the tournament is running')
      return { ...withResult(disqualifyPlayer(matches, action.uid, out)), registrations: withDisqualified(action.uid, true) }
    case 'bringBack': {
      requireStatus(['in_progress', 'paused', 'completed'], 'This player can no longer be brought back')
      const result = bringBackPlayer(matches, action.uid, out)
      const reopened = tournament.status === 'completed' && !result.completed
      const after = reopened ? withTournament({ status: 'in_progress', completedAt: null }) : view
      return { ...after, matches: result.matches, registrations: withDisqualified(action.uid, false) }
    }
  }
}
