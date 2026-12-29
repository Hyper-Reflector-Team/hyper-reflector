import api from '../external-api/requests'
import { auth } from '../utils/firebase'
import type { Tournament, TournamentFormat, TournamentMatch, TournamentRegistration } from '../types'

export type TournamentDetails = {
  name: string
  description: string
  gameName: string
  maxParticipants: number | null
  startDate: string | null
  timezone: string | null
}
export type NewTournament = TournamentDetails & { format: TournamentFormat }
export type SeedBy = 'registration' | 'rating'

type Result<T = unknown> = Promise<Partial<T> & { error?: string }>

export type TournamentSource = {
  list(cursor: string | null): Result<{ tournaments: Tournament[]; nextCursor: string | null }>
  get(id: string): Result<{ tournament: Tournament }>
  registrations(id: string): Result<{ registrations: TournamentRegistration[] }>
  matches(id: string): Result<{ matches: TournamentMatch[] }>
  create(details: NewTournament): Result<{ tournament: Tournament }>
  update(id: string, details: Partial<TournamentDetails>): Result
  removePlayer(id: string, uid: string): Result
  generateBracket(id: string, seedBy: SeedBy): Result
  start(id: string, seedBy: SeedBy): Result
  pause(id: string): Result
  resume(id: string): Result
  cancel(id: string): Result
  assignSlot(id: string, matchId: string, slotNum: 1 | 2, uid: string | null): Result
  reportMatch(id: string, matchId: string, winnerUid: string): Result
  revertMatch(id: string, matchId: string): Result
}

export const onlineTournaments: TournamentSource = {
  list: cursor => api.listTournaments(auth, 25, cursor),
  get: id => api.getTournament(auth, id),
  registrations: id => api.listTournamentRegistrations(auth, id),
  matches: id => api.listTournamentMatches(auth, id),
  create: details => api.createTournament(auth, details),
  update: (id, details) => api.updateTournament(auth, id, details),
  removePlayer: (id, uid) => api.removeTournamentRegistration(auth, id, uid),
  generateBracket: (id, seedBy) => api.generateTournamentBracket(auth, id, seedBy),
  start: (id, seedBy) => api.startTournament(auth, id, seedBy),
  pause: id => api.pauseTournament(auth, id),
  resume: id => api.resumeTournament(auth, id),
  cancel: id => api.cancelTournament(auth, id),
  assignSlot: (id, matchId, slotNum, uid) => api.assignTournamentSlot(auth, id, matchId, slotNum, uid),
  reportMatch: (id, matchId, winnerUid) => api.reportTournamentMatch(auth, id, matchId, winnerUid),
  revertMatch: (id, matchId) => api.revertTournamentMatch(auth, id, matchId),
}
