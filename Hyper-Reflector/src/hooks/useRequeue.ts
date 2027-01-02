import { useCallback, useEffect, useRef, useState } from 'react'

/** How long a result can take to be confirmed before we stop waiting for it. */
const NO_RESULT_MS = 6000

type RequeueOptions = {
  isShowingElo: boolean
  /** The player already queued or started another match. */
  isBusy: boolean
  join: () => void
}

/** Puts a player back in the ranked queue once they close the Elo pop-up, or soon after when there is none. */
export function useRequeue({ isShowingElo, isBusy, join }: RequeueOptions) {
  const [isDue, setIsDue] = useState(false)
  const wasShownRef = useRef(false)

  useEffect(() => {
    if (!isDue) return
    if (isBusy) return setIsDue(false)
    if (isShowingElo) {
      wasShownRef.current = true
      return
    }
    const requeue = () => {
      setIsDue(false)
      join()
    }
    if (wasShownRef.current) return requeue()
    const timer = setTimeout(requeue, NO_RESULT_MS)
    return () => clearTimeout(timer)
  }, [isDue, isShowingElo, isBusy, join])

  return useCallback(() => {
    wasShownRef.current = false
    setIsDue(true)
  }, [])
}
