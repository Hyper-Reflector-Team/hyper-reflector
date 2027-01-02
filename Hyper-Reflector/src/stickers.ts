import bg from './assets/images/bg_sticker.png'
import gg from './assets/images/gg_sticker.png'
import nice from './assets/images/nice_sticker.png'

export type Sticker = { code: string; name: string; image: string }

/** To add one, put the image in assets/images and add a line here. Codes use a-z, 0-9, _ and -. */
export const STICKERS: Sticker[] = [
  { code: 'gg', name: 'GG', image: gg },
  { code: 'bg', name: 'BG', image: bg },
  { code: 'nice', name: 'Nice', image: nice },
]
