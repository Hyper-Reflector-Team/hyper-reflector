import bronze from './assets/images/bronze.png'
import silver from './assets/images/silver.png'
import gold from './assets/images/gold.png'
import platinum from './assets/images/platinum.png'
import master from './assets/images/master.png'
import grandmaster from './assets/images/grandmaster.png'

/** Highest first. A player has the first rank whose minElo they reach. New players start at 1200. */
export const RANKS = [
  { id: 'grandmaster', minElo: 1900, image: grandmaster },
  { id: 'master', minElo: 1700, image: master },
  { id: 'platinum', minElo: 1500, image: platinum },
  { id: 'gold', minElo: 1300, image: gold },
  { id: 'silver', minElo: 1100, image: silver },
  { id: 'bronze', minElo: -Infinity, image: bronze },
] as const

/** Where the progress bar of the lowest rank starts. */
const LOWEST_ELO = 800

export const getRank = (elo: number) => RANKS.find(({ minElo }) => elo >= minElo) ?? RANKS[RANKS.length - 1]

/** How far into their rank a player is, from 0 to 1. The highest rank has no next one and is always full. */
export function getRankProgress(elo: number) {
  const index = RANKS.indexOf(getRank(elo))
  const next = index > 0 ? RANKS[index - 1] : null
  if (!next) return { next, progress: 1 }
  const floor = Math.max(RANKS[index].minElo, LOWEST_ELO)
  return { next, progress: Math.min(1, Math.max(0, (elo - floor) / (next.minElo - floor))) }
}
