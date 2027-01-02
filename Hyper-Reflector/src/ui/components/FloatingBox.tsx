import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import styled from '@emotion/styled'
import { Popover } from './Popover'

const GAP = 4
const EDGE = 8

const Box = styled(Popover)`
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 0;
  color: ${({ theme }) => theme.colors.text};
  font-size: ${({ theme }) => theme.font.size.md};
`

type FloatingBoxProps = {
  anchor: RefObject<HTMLElement | null>
  onClose: () => void
  matchWidth?: boolean
  children: ReactNode
}

/** A Popover that is never cut off, for use inside a Modal. Render it only while it should be open. */
export function FloatingBox({ anchor, onClose, matchWidth, children }: FloatingBoxProps) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const place = () => {
      if (!anchor.current) return
      const target = anchor.current.getBoundingClientRect()
      if (matchWidth) box.style.width = `${target.width}px`
      const { width, height } = box.getBoundingClientRect()
      const below = target.bottom + GAP
      const above = target.top - GAP - height
      const top = below + height > window.innerHeight - EDGE && above >= EDGE ? above : below
      box.style.top = `${Math.round(Math.max(EDGE, Math.min(top, window.innerHeight - EDGE - height)))}px`
      box.style.left = `${Math.round(Math.max(EDGE, Math.min(target.left, window.innerWidth - EDGE - width)))}px`
    }
    const onScroll = (e: Event) => { if (!box.contains(e.target as Node)) place() }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!box.contains(target) && !anchor.current?.contains(target)) close.current()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      close.current()
    }
    // Emotion does not pass popover on as a prop.
    box.popover = 'manual'
    box.showPopover()
    place()
    const observer = new ResizeObserver(place)
    observer.observe(box)
    window.addEventListener('resize', place)
    document.addEventListener('scroll', onScroll, true)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [anchor, matchWidth])

  return <Box ref={ref}>{children}</Box>
}
