import { emitTo, listen } from '@tauri-apps/api/event'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { create } from 'zustand'
import type { TournamentView } from '../types'
import type { TournamentAction } from './tournamentRules'
import type { TournamentSource } from './tournamentSource'

const BRACKET_WINDOW = 'bracket'
const VIEW_EVENT = 'bracket-window-view'
const REPORT_EVENT = 'bracket-window-report'

/** Everything the bracket window shows. The main window keeps the tournament, and sends all of this after every change. */
export type BracketWindowView = {
  view: TournamentView | null
  isOrganizer: boolean
  currentUid: string | null
  problem: string | null
  failed: boolean
  deleted: boolean
}

export type BracketWindowReport = { type: 'ready' } | { type: 'act'; action: TournamentAction }

type OpenBracket = { source: TournamentSource; tournamentId: string }

/** The tournament in the bracket window, or null while that window is closed. */
export const useOpenBracket = create<{ bracket: OpenBracket | null }>(() => ({ bracket: null }))

const listenTo = <T>(event: string, handler: (payload: T) => void) => {
  const listener = listen<T>(event, ({ payload }) => handler(payload))
  return () => void listener.then((stop) => stop()).catch(() => {})
}

export const onBracketView = (handler: (view: BracketWindowView) => void) => listenTo(VIEW_EVENT, handler)
export const onBracketReport = (handler: (report: BracketWindowReport) => void) => listenTo(REPORT_EVENT, handler)
export const sendBracketView = (view: BracketWindowView) => emitTo(BRACKET_WINDOW, VIEW_EVENT, view)
export const sendBracketReport = (report: BracketWindowReport) => emitTo('main', REPORT_EVENT, report)

/** There is one bracket window. Opening another tournament shows it there instead. */
export async function openBracketWindow(source: TournamentSource, tournamentId: string, title: string) {
  useOpenBracket.setState({ bracket: { source, tournamentId } })
  try {
    const existing = await WebviewWindow.getByLabel(BRACKET_WINDOW)
    if (existing) {
      await existing.setTitle(title)
      await existing.unminimize()
      return await existing.setFocus()
    }
    const opened = new WebviewWindow(BRACKET_WINDOW, {
      url: 'index.html?window=bracket',
      title,
      width: 1100,
      height: 750,
      minWidth: 480,
      minHeight: 360,
      backgroundColor: '#000000',
    })
    void opened.once('tauri://destroyed', () => useOpenBracket.setState({ bracket: null }))
    await new Promise<void>((resolve, reject) => {
      void opened.once('tauri://created', () => resolve())
      void opened.once('tauri://error', ({ payload }) => reject(new Error(String(payload))))
    })
  } catch (error) {
    useOpenBracket.setState({ bracket: null })
    throw error
  }
}
