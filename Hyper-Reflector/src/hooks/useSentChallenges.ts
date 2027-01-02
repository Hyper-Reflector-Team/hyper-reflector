import { useCallback, useMemo, useRef, useState } from 'react'

// The server ends a challenge after 60 seconds. This is for when its message about that never comes.
const GIVE_UP_MS = 75_000

/** The players who still have to answer our challenge. */
export function useSentChallenges() {
  const [challengedUids, setChallengedUids] = useState<ReadonlySet<string>>(new Set())
  const timersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const publish = useCallback(() => setChallengedUids(new Set(timersRef.current.keys())), [])

  const resolve = useCallback((uid: unknown) => {
    if (typeof uid !== 'string' || !timersRef.current.has(uid)) return
    clearTimeout(timersRef.current.get(uid))
    timersRef.current.delete(uid)
    publish()
  }, [publish])

  const add = useCallback((uid: string) => {
    clearTimeout(timersRef.current.get(uid))
    timersRef.current.set(uid, setTimeout(() => resolve(uid), GIVE_UP_MS))
    publish()
  }, [publish, resolve])

  const clear = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer))
    timersRef.current.clear()
    publish()
  }, [publish])

  const has = useCallback((uid: string) => timersRef.current.has(uid), [])

  return useMemo(() => ({ challengedUids, add, resolve, clear, has }), [challengedUids, add, resolve, clear, has])
}
