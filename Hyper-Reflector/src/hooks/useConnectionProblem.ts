import { useEffect, useRef, useState } from 'react'

/** Long enough for a quick reconnect to go unnoticed. */
const NOTICE_DELAY_MS = 5_000

export type ConnectionProblem = 'internet' | 'server' | 'limited' | 'login'

/** Why we have no connection to the server, once it lasts. Connects again as soon as the internet is back. */
export function useConnectionProblem(
  isSignedIn: boolean, isJoined: boolean, reason: Exclude<ConnectionProblem, 'internet'>, retry: () => void,
): ConnectionProblem | null {
  const [isLasting, setIsLasting] = useState(false)
  const [hasInternet, setHasInternet] = useState(navigator.onLine)
  const isMissing = isSignedIn && !isJoined
  const retryRef = useRef(retry)
  retryRef.current = retry

  useEffect(() => {
    if (!isMissing) return
    const timer = setTimeout(() => setIsLasting(true), NOTICE_DELAY_MS)
    return () => {
      clearTimeout(timer)
      setIsLasting(false)
    }
  }, [isMissing])

  useEffect(() => {
    const update = () => setHasInternet(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  const hadInternetRef = useRef(hasInternet)
  useEffect(() => {
    if (hasInternet && !hadInternetRef.current && isMissing) retryRef.current()
    hadInternetRef.current = hasInternet
  }, [hasInternet, isMissing])

  if (!isMissing || !isLasting) return null
  return hasInternet ? reason : 'internet'
}
