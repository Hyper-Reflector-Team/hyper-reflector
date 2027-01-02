import { useEffect } from 'react'
import { onStreamReport, sendStreamView } from '../stream/streamWindow'
import type { Mute } from '../moderation/types'
import type { V2User } from '../types'
import type { MatchStreams } from './useMatchStreams'

/** Keeps the stream window showing the match that is being watched. */
export function useStreamWindowSync({ own, watch: { watching } }: MatchStreams, user: V2User | null, mute: Mute | null, isStaff: boolean) {
  const ownUid = user?.uid
  const ownName = user?.userName
  // A mock match is already making the same sound on this PC.
  const startMuted = !!watching && watching.matchId === own.matchId

  useEffect(() => {
    if (!watching) return
    const { matchId: _, ...view } = watching
    const show = () => void sendStreamView({ ...view, startMuted, ownUid, ownName, isStaff, mute }).catch(() => {})
    show()
    return onStreamReport((report) => {
      if (report.type === 'ready') show()
    })
  }, [watching, startMuted, ownUid, ownName, isStaff, mute])
}
