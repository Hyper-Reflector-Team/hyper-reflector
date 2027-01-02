import type { Tournament, TournamentFormat, TournamentRegistration, TournamentView } from '../types'
import type { TournamentAction, TournamentDetails } from './tournamentRules'

export type NewTournament = TournamentDetails & { format: TournamentFormat }

export type FoundPlayer = Pick<TournamentRegistration, 'uid' | 'userName' | 'countryCode' | 'tag' | 'userProfilePic' | 'userTitle'>

export type Result<T = unknown> = Promise<Partial<T> & {
  error?: string
  /** The server gave no answer, so trying again may work. */
  unreachable?: boolean
  /** It was deleted, or never existed. */
  notFound?: boolean
}>

/** Where tournaments are kept. Use a tournament editor to change one, so that changes show at once. */
export type TournamentSource = {
  /** Tournaments kept on this PC belong to whoever is using it. */
  isLocal: boolean
  list(cursor: string | null): Result<{ tournaments: Tournament[]; nextCursor: string | null }>
  view(id: string): Result<TournamentView>
  create(details: NewTournament): Result<{ tournament: Tournament }>
  send(id: string, action: TournamentAction): Result
  searchPlayers?(query: string): Result<{ players: FoundPlayer[] }>
  remove?(id: string): Result
  /** The unlisted tournaments of whoever is signed in. */
  listOwnUnlisted?(): Result<{ tournaments: Tournament[] }>
  /** A page that only shows the bracket, for streaming software. */
  getObsUrl?(id: string): string
  /** Where others can watch it. */
  getWebUrl?(id: string): string
}
