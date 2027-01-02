import popUrl from '../assets/dragon-studio-pop-402323.mp3'
import rankUpUrl from '../assets/freesound_community-cash-register-purchase-87313.mp3'

const POP_VOLUME = 0.35
const RANK_UP_VOLUME = 0.6
/** Pitch limits in semitones from the original sound. Gains never go above the highest, losses never below the lowest. */
const HIGHEST_SEMITONE = 7
const LOWEST_SEMITONE = -7
const GAIN_START_SEMITONE = -5
const LOSS_START_SEMITONE = 5
const SILENCE = 0.02

type Sound = { buffer: AudioBuffer; start: number }
type EloSounds = { context: AudioContext; pop: Sound; rankUp: Sound }

let loading: Promise<EloSounds> | null = null

async function load(): Promise<EloSounds> {
  const context = new AudioContext()
  const read = async (url: string): Promise<Sound> => {
    const buffer = await context.decodeAudioData(await (await fetch(url)).arrayBuffer())
    const firstLoud = buffer.getChannelData(0).findIndex((sample) => Math.abs(sample) > SILENCE)
    return { buffer, start: Math.max(0, firstLoud) / buffer.sampleRate }
  }
  const [pop, rankUp] = await Promise.all([read(popUrl), read(rankUpUrl)])
  return { context, pop, rankUp }
}

/** Loads the sounds ahead of time, so the first one isn't late. */
export async function prepareEloSounds(): Promise<EloSounds> {
  loading ??= load().catch((err) => {
    loading = null
    throw err
  })
  const sounds = await loading
  if (sounds.context.state === 'suspended') void sounds.context.resume()
  return sounds
}

async function play(name: 'pop' | 'rankUp', volume: number, semitones = 0) {
  try {
    const { context, [name]: sound } = await prepareEloSounds()
    // Otherwise they would pile up and all play at once later.
    if (context.state !== 'running') return
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = sound.buffer
    source.playbackRate.value = 2 ** (semitones / 12)
    gain.gain.value = volume
    source.connect(gain).connect(context.destination)
    source.start(0, sound.start)
  } catch (err) {
    console.error('Could not play an Elo sound', err)
  }
}

/** Pops once for a point gained, or lost when it's negative. Gains sound higher with every point and losses lower. */
export function playPop(point: number, total: number) {
  const start = point > 0 ? GAIN_START_SEMITONE : LOSS_START_SEMITONE
  const range = (point > 0 ? HIGHEST_SEMITONE : LOWEST_SEMITONE) - start
  const steps = Math.max(Math.abs(range), Math.abs(total) - 1)
  return play('pop', POP_VOLUME, start + range * Math.min(1, (Math.abs(point) - 1) / steps))
}

export const playRankUp = () => play('rankUp', RANK_UP_VOLUME)
