import { emitTo, listen } from '@tauri-apps/api/event'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import type { Mute } from '../moderation/types'
import type { V2User } from '../types'

/** A notice comes from the app itself, not from a person. */
export type StreamChatMessage = {
    id: string
    sentAt: number
    text?: string
    notice?: 'too-fast' | 'muted'
    sender?: { uid: string; userName?: string; userProfilePic?: string; userTitle?: V2User['userTitle']; isModerator?: boolean }
}

export const STREAM_WINDOW = 'stream'
const VIEW_EVENT = 'stream-window-view'
const REPORT_EVENT = 'stream-window-report'

/**
 * What the stream window should show. The main window talks to the server and sends the whole view after
 * every change, so the stream window can open late or reload without missing anything.
 */
export type StreamView = {
    title: string
    status: 'connecting' | 'live' | 'paused' | 'ended' | 'refused'
    reason?: string
    /** Goes up for each new connection. Missing while there is nothing to connect to. */
    connection?: number
    answer?: string
    viewers?: number
    startMuted: boolean
    messages: StreamChatMessage[]
    ownUid?: string
    ownName?: string
    isStaff?: boolean
    mute?: Mute | null
}

export type StreamReport =
    | { type: 'ready' }
    | { type: 'closed' }
    | { type: 'offer'; connection: number; sdp: string }
    | { type: 'chat'; text: string }
    | { type: 'connected' | 'failed'; connection: number }

const listenTo = <T>(event: string, handler: (payload: T) => void) => {
    const listener = listen<T>(event, ({ payload }) => handler(payload))
    return () => void listener.then((stop) => stop()).catch(() => {})
}

export const onStreamView = (handler: (view: StreamView) => void) => listenTo(VIEW_EVENT, handler)
export const onStreamReport = (handler: (report: StreamReport) => void) => listenTo(REPORT_EVENT, handler)
export const sendStreamView = (view: StreamView) => emitTo(STREAM_WINDOW, VIEW_EVENT, view)
export const sendStreamReport = (report: StreamReport) => emitTo('main', REPORT_EVENT, report)

export async function openStreamWindow(title: string) {
    const existing = await WebviewWindow.getByLabel(STREAM_WINDOW)
    if (existing) {
        await existing.setTitle(title)
        await existing.unminimize()
        return existing.setFocus()
    }
    const opened = new WebviewWindow(STREAM_WINDOW, {
        url: 'index.html?window=stream',
        title,
        width: 1060,
        height: 600,
        minWidth: 480,
        minHeight: 240,
        backgroundColor: '#000000',
    })
    await new Promise<void>((resolve, reject) => {
        void opened.once('tauri://created', () => resolve())
        void opened.once('tauri://error', ({ payload }) => reject(new Error(String(payload))))
    })
    void opened.once('tauri://destroyed', () => void sendStreamReport({ type: 'closed' }))
}

export async function closeStreamWindow() {
    await (await WebviewWindow.getByLabel(STREAM_WINDOW))?.close()
}
