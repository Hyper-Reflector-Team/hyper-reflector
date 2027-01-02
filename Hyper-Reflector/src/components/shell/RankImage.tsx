import styled from '@emotion/styled'
import { RANKS, type Rank } from '../../ranks'

const WINDOW = 160

const Window = styled.div`
  width: ${WINDOW}px;
  margin: 16px 0;
  overflow: hidden;
`

// Goes slightly past the new rank before settling, like a slot machine reel.
const Reel = styled.div`
  display: flex;
  transition: transform 0.6s cubic-bezier(0.3, 1.3, 0.5, 1);

  img {
    flex-shrink: 0;
    width: ${WINDOW}px;
    height: 96px;
    object-fit: contain;
  }

  @media (prefers-reduced-motion: reduce) { transition: none; }
`

/** Every tier on one reel, which slides sideways when the rank changes. */
export function RankImage({ rank }: { rank: Rank }) {
  return (
    <Window>
      <Reel style={{ transform: `translateX(${-RANKS.indexOf(rank) * WINDOW}px)` }}>
        {RANKS.map(({ minElo, image }) => <img key={minElo} src={image} alt="" />)}
      </Reel>
    </Window>
  )
}
