import { useEffect, useMemo, useState } from 'react'
import api from '../external-api/requests'
import { isMockUserId } from '../match'
import type { UserTitleData, V2User } from '../types'
import { auth } from '../utils/firebase'

/** Gives the mock players titles from the real list, picked evenly from across it. */
export function useMockTitles(users: V2User[], isDebugLobby: boolean, ownUid?: string): V2User[] {
  const [titles, setTitles] = useState<UserTitleData[]>([])

  useEffect(() => {
    if (!isDebugLobby || !ownUid) return
    let isCancelled = false
    void api.getAllTitles(auth, ownUid).then((data: any) => {
      const list = data?.titleData?.titles
      if (!isCancelled && Array.isArray(list)) setTitles(list.filter((entry) => entry?.title))
    })
    return () => { isCancelled = true }
  }, [isDebugLobby, ownUid])

  return useMemo(() => {
    if (!isDebugLobby || titles.length === 0) return users
    const mockUids = users.map(({ uid }) => uid).filter(isMockUserId)
    const step = Math.max(1, Math.floor(titles.length / mockUids.length))
    return users.map((user) => {
      const i = mockUids.indexOf(user.uid)
      return i < 0 ? user : { ...user, userTitle: titles[(i * step) % titles.length] }
    })
  }, [users, titles, isDebugLobby])
}
