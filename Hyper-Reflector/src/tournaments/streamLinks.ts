// cleanStreamLink follows the same rules as the backend's src/express-server/streamLinks.js.

export const MAX_STREAMS = 4

const TWITCH_HOSTS = ['twitch.tv', 'www.twitch.tv', 'm.twitch.tv']
const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com']
const TWITCH_PAGES = ['directory', 'downloads', 'jobs', 'p', 'search', 'settings', 'subscriptions', 'videos', 'wallet']
const VIDEO_ID = /^[\w-]{11}$/

/** Returns the plain address of a Twitch or YouTube stream, or null for anything else. */
export function cleanStreamLink(text: string): string | null {
  if (typeof text !== 'string' || text.length > 300) return null
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`)
  } catch {
    return null
  }
  const [first = '', second = ''] = url.pathname.split('/').filter(Boolean)

  if (TWITCH_HOSTS.includes(url.hostname)) {
    if (first === 'videos') return /^\d{1,20}$/.test(second) ? `https://www.twitch.tv/videos/${second}` : null
    const name = first.toLowerCase()
    return /^\w{3,25}$/.test(name) && !TWITCH_PAGES.includes(name) ? `https://www.twitch.tv/${name}` : null
  }
  if (YOUTUBE_HOSTS.includes(url.hostname) || url.hostname === 'youtu.be') {
    if (first === 'channel') return /^UC[\w-]{22}$/.test(second) ? `https://www.youtube.com/channel/${second}/live` : null
    const id = url.hostname === 'youtu.be' ? first : first === 'watch' ? url.searchParams.get('v') : ['live', 'embed'].includes(first) ? second : ''
    return VIDEO_ID.test(id ?? '') ? `https://www.youtube.com/watch?v=${id}` : null
  }
  return null
}

export type Stream = {
  link: string
  site: 'Twitch' | 'YouTube'
  /** The Twitch channel, when the link has one. */
  channel: string | null
  /** Null when the site would refuse to play inside this page. */
  playerUrl: string | null
}

type Page = Pick<Location, 'protocol' | 'hostname'>

/** Twitch only plays on secure pages, and has to be told which one it is on. */
function twitchPlayer(query: string, { protocol, hostname }: Page) {
  const isAllowed = protocol === 'https:' || ['localhost', '127.0.0.1'].includes(hostname)
  return isAllowed ? `https://player.twitch.tv/?${query}&parent=${hostname}&autoplay=true` : null
}

export function readStream(text: string, page: Page): Stream | null {
  const link = cleanStreamLink(text)
  if (!link) return null
  const url = new URL(link)
  const [first, second] = url.pathname.split('/').filter(Boolean)
  if (url.hostname === 'www.twitch.tv') {
    return second
      ? { link, site: 'Twitch', channel: null, playerUrl: twitchPlayer(`video=v${second}`, page) }
      : { link, site: 'Twitch', channel: first, playerUrl: twitchPlayer(`channel=${first}`, page) }
  }
  const path = first === 'channel' ? `live_stream?channel=${second}&` : `${url.searchParams.get('v')}?`
  return { link, site: 'YouTube', channel: null, playerUrl: `https://www.youtube-nocookie.com/embed/${path}autoplay=1` }
}
