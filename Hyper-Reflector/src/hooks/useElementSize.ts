import { useLayoutEffect, useRef, useState } from 'react'

/** Keeps up with the size of an element. Null until it is on the page. */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => setSize({ width, height }))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return { ref, size }
}
