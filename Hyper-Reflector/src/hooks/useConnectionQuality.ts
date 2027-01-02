import { useEffect, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { isWorthReporting, type ConnectionReport } from '../pings/connectionQuality'
import { isTauriEnv } from '../utils/pathSettings'

const MIN_REPORT_INTERVAL_MS = 30_000

/** Watches this PC's own connection outside of matches and tells the server when it changes. */
export function useConnectionQuality(send: (payload: unknown) => boolean, isJoined: boolean, isInMatch: boolean) {
  const lastRef = useRef<{ report: ConnectionReport; at: number } | null>(null)
  const isActive = isJoined && !isInMatch && isTauriEnv()

  // The server forgets it when the connection to it drops.
  useEffect(() => {
    if (isJoined && lastRef.current) send({ type: 'connection-quality', ...lastRef.current.report })
  }, [isJoined, send])

  useEffect(() => {
    if (!isActive) return
    const listener = listen<ConnectionReport>('connection-quality', ({ payload: report }) => {
      const last = lastRef.current
      if (last && Date.now() - last.at < MIN_REPORT_INTERVAL_MS) return
      if (!isWorthReporting(report, last?.report ?? null)) return
      if (send({ type: 'connection-quality', ...report })) lastRef.current = { report, at: Date.now() }
    })
    invoke('watch_connection').catch((err) => console.warn('[ping] Could not watch the connection:', err))
    return () => {
      listener.then((stop) => stop()).catch(() => {})
      invoke('stop_watching_connection').catch(() => {})
    }
  }, [isActive, send])
}
