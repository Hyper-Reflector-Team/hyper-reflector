import bronze from './assets/images/bronze.png'
import silver from './assets/images/silver.png'
import gold from './assets/images/gold.png'
import platinum from './assets/images/platinum.png'
import master from './assets/images/master.png'
import grandmaster from './assets/images/grandmaster.png'

/** Lowest first. Each tier starts at its own Elo. New players start at 1200. */
const RANK_TIERS = [
  { id: 'bronze', image: bronze, tiers: [800, 900, 1000] },
  { id: 'silver', image: silver, tiers: [1100, 1170, 1240] },
  { id: 'gold', image: gold, tiers: [1300, 1370, 1440] },
  { id: 'platinum', image: platinum, tiers: [1500, 1570, 1640] },
  { id: 'master', image: master, tiers: [1700, 1770, 1840] },
  { id: 'grandmaster', image: grandmaster, tiers: [1900] },
]

const NUMERALS = ['I', 'II', 'III']

export type Rank = { id: string; image: string; minElo: number; /** Empty for a rank with one tier. */ tier: string }

/** Every tier of every rank, lowest first. */
export const RANKS: Rank[] = RANK_TIERS.flatMap(({ id, image, tiers }) =>
  tiers.map((minElo, i) => ({ id, image, minElo, tier: tiers.length > 1 ? NUMERALS[i] : '' }))
)

const getRankIndex = (elo: number) => Math.max(0, RANKS.filter(({ minElo }) => elo >= minElo).length - 1)

export const getRank = (elo: number) => RANKS[getRankIndex(elo)]

/** How far into their tier a player is, from 0 to 1. The highest rank has no next one and is always full. */
export function getRankProgress(elo: number) {
  const index = getRankIndex(elo)
  const { minElo } = RANKS[index]
  const next = RANKS[index + 1] ?? null
  if (!next) return { next, progress: 1 }
  return { next, progress: Math.max(0, (elo - minElo) / (next.minElo - minElo)) }
}
