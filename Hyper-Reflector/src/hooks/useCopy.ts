import { useEffect, useRef, useState } from 'react'

const SHOWN_MS = 2_000

/** Copies text, and says for a moment that it did. */
export function useCopy(onFail: () => void) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), SHOWN_MS)
    } catch {
      onFail()
    }
  }
  return { copied, copy }
}
