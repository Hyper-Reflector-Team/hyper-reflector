import { useEffect, useRef, useState } from 'react'

const DELAY_MS = 500
const MS_PER_POINT = 70
const MIN_COUNT_MS = 500
const MAX_COUNT_MS = 2500

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts from the first number to the target, and on from there if the target changes. */
export function useCountTo(from: number, target: number): number {
  const [shown, setShown] = useState(from)
  const shownRef = useRef(from)

  useEffect(() => {
    const show = (value: number) => {
      shownRef.current = value
      setShown(value)
    }
    if (prefersReducedMotion()) return show(target)

    const origin = shownRef.current
    const countMs = Math.min(MAX_COUNT_MS, Math.max(MIN_COUNT_MS, Math.abs(target - origin) * MS_PER_POINT))
    let startedAt: number | null = null
    let frame = requestAnimationFrame(function tick(now) {
      startedAt ??= now + DELAY_MS
      const progress = Math.min(1, Math.max(0, (now - startedAt) / countMs))
      show(origin + (target - origin) * (1 - (1 - progress) ** 2))
      if (progress < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [target])

  return shown
}
