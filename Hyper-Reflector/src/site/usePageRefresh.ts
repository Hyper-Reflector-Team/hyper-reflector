import { useEffect, useState } from 'react'

/** Changes every `ms` while the page is being looked at, and when someone comes back to it. */
export function usePageRefresh(ms: number) {
  const [count, setCount] = useState(0)

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setCount((n) => n + 1)
    }
    const timer = setInterval(refresh, ms)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [ms])

  return count
}
