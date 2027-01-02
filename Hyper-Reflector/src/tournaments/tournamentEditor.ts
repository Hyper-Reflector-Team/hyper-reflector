import type { TournamentRegistration, TournamentView } from '../types'
import { applyAction, type TournamentAction } from './tournamentRules'
import type { TournamentSource } from './tournamentSource'

const QUIET_MS = 600
const MAX_WAIT_MS = 3_000
const RETRIES = 3
const RETRY_MS = 2_000

export type EditorState = {
  /** Includes changes that are still being saved. */
  view: TournamentView | null
  saving: boolean
  /** The last load failed, so the view may be missing or out of date. */
  failed: boolean
  error: string | null
  /** Someone deleted it, so there is nothing left to show. */
  deleted: boolean
}

const isUndoOf = (last: TournamentAction, next: TournamentAction) =>
  (last.type === 'reportMatch' && next.type === 'revertMatch' && last.matchId === next.matchId) ||
  (last.type === 'addPlayer' && next.type === 'removePlayer' && last.player.uid === next.uid) ||
  (last.type === 'disqualify' && next.type === 'bringBack' && last.uid === next.uid)

/** Adds an action, merging it with the last one if the server only needs to hear about the outcome. */
function enqueue(queue: TournamentAction[], next: TournamentAction): TournamentAction[] {
  const last: TournamentAction | undefined = queue[queue.length - 1]
  const rest = queue.slice(0, -1)
  if (last && isUndoOf(last, next)) return rest
  if (last?.type === 'setSeeds' && next.type === 'setSeeds') return [...rest, next]
  if (last?.type === 'update' && next.type === 'update') {
    return [...rest, { type: 'update', details: { ...last.details, ...next.details } }]
  }
  return [...queue, next]
}

/** Points an action at the uids the server chose for players who were added here. */
function replaceUids(action: TournamentAction, uids: Map<string, string>): TournamentAction {
  if (uids.size === 0) return action
  return JSON.parse(JSON.stringify(action), (_key, value) => uids.get(value) ?? value)
}

function findNewUids(before: TournamentRegistration[], expected: TournamentRegistration[], after: TournamentRegistration[]) {
  const known = new Set(before.map(r => r.uid))
  const arrived = after.filter(r => !known.has(r.uid))
  const uids = new Map<string, string>()
  for (const { uid, userName } of expected.filter(r => !known.has(r.uid))) {
    const i = arrived.findIndex(r => r.uid === uid || r.userName === userName)
    if (i >= 0) uids.set(uid, arrived.splice(i, 1)[0].uid)
  }
  return uids
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Shows every change at once, and saves in the background after a short pause.
 * If the server refuses a change, it and everything made on top of it is taken back.
 */
export function createTournamentEditor(source: TournamentSource, id: string, timing: { quiet?: number; retry?: number } = {}) {
  const { quiet = QUIET_MS, retry = RETRY_MS } = timing
  const listeners = new Set<() => void>()
  let state: EditorState = { view: null, saving: false, failed: false, error: null, deleted: false }
  let saved: TournamentView | null = null
  let queue: TournamentAction[] = []
  let isSending = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let waitingSince = 0
  let loads = 0

  const show = (changes: Partial<EditorState> = {}) => {
    let view = saved
    for (const action of queue) {
      try {
        view = view && applyAction(view, action)
      } catch {
        // It no longer fits what others changed. The server decides when it is sent.
      }
    }
    state = { ...state, view, saving: isSending || queue.length > 0, ...changes }
    for (const listener of listeners) listener()
  }

  const reload = async () => {
    // A view read while a change is being saved may or may not include it. The end of saving loads again.
    if (isSending) return
    const load = ++loads
    const { tournament, registrations = [], matches = [], notFound = false } = await source.view(id)
    if (load !== loads) return
    if (notFound) {
      saved = null
      queue = []
    }
    if (tournament) saved = { tournament, registrations, matches }
    show({ failed: !tournament, deleted: notFound })
  }

  const send = async (action: TournamentAction) => {
    for (let attempt = 1; ; attempt++) {
      const result = await source.send(id, action)
      if (!result.unreachable || attempt > RETRIES) return result
      await wait(retry)
    }
  }

  const save = async () => {
    clearTimeout(timer)
    if (isSending || queue.length === 0) return
    isSending = true
    // Anything still loading was read before these changes.
    loads++
    while (queue.length > 0) {
      const action = queue[0]
      const { error } = await send(action)
      if (error) {
        queue = []
        show({ error })
        break
      }
      queue = queue.slice(1)
      if (!saved) break

      const before = saved.registrations
      try {
        saved = applyAction(saved, action)
      } catch {
        // The view was out of date. Loading at the end puts it right.
      }
      if (action.type === 'addPlayer' || action.type === 'addMockPlayers') {
        const expected = saved.registrations
        const { tournament, registrations = [], matches = [] } = await source.view(id)
        if (tournament) {
          const uids = findNewUids(before, expected, registrations)
          saved = { tournament, registrations, matches }
          queue = queue.map(queued => replaceUids(queued, uids))
        }
      }
      show()
    }
    isSending = false
    show()
    await reload()
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    reload,
    /** Saves now instead of after the pause. */
    save,
    /** Returns false when the change is against the rules, with the reason in the state. */
    act(action: TournamentAction) {
      if (!state.view) return false
      try {
        applyAction(state.view, action)
      } catch (error) {
        show({ error: error instanceof Error ? error.message : 'Something went wrong' })
        return false
      }
      if (queue.length === 0) waitingSince = Date.now()
      // The first action may be on its way already, so nothing can be merged into it.
      const sending = isSending ? queue.slice(0, 1) : []
      queue = [...sending, ...enqueue(queue.slice(sending.length), action)]
      show({ error: null })
      clearTimeout(timer)
      timer = setTimeout(() => void save(), Math.max(0, Math.min(quiet, waitingSince + MAX_WAIT_MS - Date.now())))
      return true
    },
  }
}

export type TournamentEditor = ReturnType<typeof createTournamentEditor>

const editors = new WeakMap<TournamentSource, Map<string, TournamentEditor>>()

/** One editor per tournament, so leaving and coming back never misses a change that is still being saved. */
export function getTournamentEditor(source: TournamentSource, id: string): TournamentEditor {
  if (!editors.has(source)) editors.set(source, new Map())
  const known = editors.get(source)!
  if (!known.has(id)) known.set(id, createTournamentEditor(source, id, source.isLocal ? { quiet: 0 } : {}))
  return known.get(id)!
}
