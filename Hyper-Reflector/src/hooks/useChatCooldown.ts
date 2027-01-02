import { useCallback, useEffect, useState } from 'react'
import { chatCooldownLeft, startChatCooldown } from '../utils/chatCooldown'

const seconds = (ms: number) => Math.ceil(ms / 1000)

/** Seconds until the next message and sticker can be sent. Always 0 for whoever is exempt. */
export function useChatCooldown(isExempt: boolean) {
  const [, redraw] = useState(0)
  const left = chatCooldownLeft()
  const isWaiting = !isExempt && left.sticker > 0

  useEffect(() => {
    if (!isWaiting) return
    const id = setInterval(() => redraw((n) => n + 1), 100)
    return () => clearInterval(id)
  }, [isWaiting])

  const start = useCallback((text: string) => {
    startChatCooldown(text)
    redraw((n) => n + 1)
  }, [])

  return { messageWait: isExempt ? 0 : seconds(left.message), stickerWait: isExempt ? 0 : seconds(left.sticker), start }
}
