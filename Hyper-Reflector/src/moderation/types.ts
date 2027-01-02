export type Role = 'owner' | 'moderator' | 'user'

/** Lasts until it's lifted when `until` is null. */
export type Mute = { until: number | null; reason: string }
export type Ban = { until: number | null; reason?: string; /** The address is blocked, not this account. */ isNetwork?: boolean }

export type PunishmentKind = 'mute' | 'ban'
export type Punishment = { until: number | null; reason: string; at: number; byName: string }

export type PunishedPlayer = { uid: string; userName: string; mute: Punishment | null; ban: Punishment | null }
export type ModeratedPlayer = PunishedPlayer & { canModerate: boolean }

export type LogAction = PunishmentKind | 'unmute' | 'unban' | 'add-moderator' | 'remove-moderator' | 'delete-message'
export type LogEntry = {
  id: string
  action: LogAction
  targetUid: string
  targetName: string
  byName: string
  at: number
  reason?: string
  /** Null is until lifted. */
  minutes?: number | null
}

/** What moderators can do from the lobby. Missing for everyone else. */
export type ModerationTools = {
  role: Role
  onModerate: (player: { uid: string; name: string }) => void
  onDeleteMessage: (messageId: string) => void
}

export const isStaff = (role: Role) => role !== 'user'
