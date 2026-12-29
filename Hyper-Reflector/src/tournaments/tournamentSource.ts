import type { Tournament, TournamentFormat, TournamentView } from '../types'

export type TournamentDetails = {
  name: string
  description: string
  gameName: string
  maxParticipants: number | null
  startDate: string | null
  timezone: string | null
}
export type NewTournament = TournamentDetails & { format: TournamentFormat }

export type FoundPlayer = { uid: string; userName: string; countryCode: string }
/** Someone with an account, or just a name. */
export type NewPlayer = { uid: string } | { name: string }

type Result<T = unknown> = Promise<Partial<T> & { error?: string }>

/** Where tournaments are kept. Optional actions are hidden in the UI when a source does not have them. */
export type TournamentSource = {
  /** Tournaments kept on this PC belong to whoever is using it. */
  isLocal: boolean
  list(cursor: string | null): Result<{ tournaments: Tournament[]; nextCursor: string | null }>
  view(id: string): Result<TournamentView>
  create(details: NewTournament): Result<{ tournament: Tournament }>
  update(id: string, details: Partial<TournamentDetails>): Result
  addPlayer(id: string, player: NewPlayer): Result
  removePlayer(id: string, uid: string): Result
  /** Best seed first. Remakes a bracket that was already made. */
  setSeeds(id: string, uids: string[]): Result
  generateBracket(id: string): Result
  start(id: string): Result
  pause(id: string): Result
  resume(id: string): Result
  cancel(id: string): Result
  assignSlot(id: string, matchId: string, slotNum: 1 | 2, uid: string | null): Result
  swapPlayers(id: string, uidA: string, uidB: string): Result
  reportMatch(id: string, matchId: string, winnerUid: string): Result
  revertMatch(id: string, matchId: string): Result
  searchPlayers?(query: string): Result<{ players: FoundPlayer[] }>
  register?(id: string): Result
  withdraw?(id: string): Result
  addMockPlayers?(id: string, count: number): Result
  remove?(id: string): Result
  /** Where others can watch it. */
  getWebUrl?(id: string): string
}
