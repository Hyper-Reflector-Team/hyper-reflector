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

export const getRank = (elo: number) => RANKS.find(({ minElo }) => elo >= minElo) ?? RANKS[RANKS.length - 1]
