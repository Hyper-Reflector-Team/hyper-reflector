/** Stickers are sent as plain text, such as ":gg:". */
export const stickerText = (code: string) => `:${code}:`

/** The code when a message is nothing but a sticker. */
export const readStickerCode = (text: string) => text.trim().match(/^:([a-z0-9_-]+):$/i)?.[1].toLowerCase()
