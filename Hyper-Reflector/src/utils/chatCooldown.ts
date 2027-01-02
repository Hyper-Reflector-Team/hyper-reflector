import { readStickerCode } from './stickerCode'

// The server enforces the same waits (services/chat-cooldown.ts).
const MESSAGE_WAIT_MS = 2_000
const STICKER_WAIT_MS = 5_000

// Outside of React, so leaving the page and coming back doesn't reset it.
const lastSent = { messageAt: 0, stickerAt: 0 }

export function startChatCooldown(text: string) {
  lastSent.messageAt = Date.now()
  if (readStickerCode(text)) lastSent.stickerAt = lastSent.messageAt
}

/** How long until the next message and the next sticker, in milliseconds. */
export function chatCooldownLeft(now = Date.now()) {
  const message = Math.max(0, lastSent.messageAt + MESSAGE_WAIT_MS - now)
  return { message, sticker: Math.max(message, lastSent.stickerAt + STICKER_WAIT_MS - now) }
}
