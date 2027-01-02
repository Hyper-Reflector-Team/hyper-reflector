import { fetch } from '@tauri-apps/plugin-http'
import type { LogEntry, ModeratedPlayer, PunishedPlayer, PunishmentKind } from '../moderation/types'
import { auth } from '../utils/firebase'
import { API_URL } from './serverUrls'

/** Fails with the server's reason, such as "not-allowed". */
async function post<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  if (!auth.currentUser) throw new Error('not-logged-in')
  const idToken = await auth.currentUser.getIdToken()
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, ...body }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : `status-${response.status}`)
  return data
}

export const getModeratedPlayer = (targetUid: string) => post<ModeratedPlayer>('/mod/player', { targetUid })

/** Leave minutes null to punish until it's lifted. */
export const punishPlayer = (kind: PunishmentKind, targetUid: string, minutes: number | null, reason: string) =>
  post(`/mod/${kind}`, { targetUid, minutes, reason })

export const liftPunishment = (kind: PunishmentKind, targetUid: string) => post(`/mod/un${kind}`, { targetUid })

export const getPunishedPlayers = () => post<{ players: PunishedPlayer[] }>('/mod/list')

export const getModerationLog = (cursor?: string | null) =>
  post<{ entries: LogEntry[]; nextCursor: string | null }>('/mod/log', { cursor })

export const setModerator = (targetUid: string, isModerator: boolean) => post('/admin/set-moderator', { targetUid, isModerator })

export const setPriority = (targetUid: string, isPriority: boolean) => post('/admin/set-priority', { targetUid, isPriority })
