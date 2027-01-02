import type { ReactNode } from 'react'
import { keyframes } from '@emotion/react'
import styled from '@emotion/styled'
import tile from '../../assets/images/background_test.png'

const TILE_SIZE = 256
// The picture is solid white, so this keeps it faint. Themes and players scale it further.
const TILE_STRENGTH = 0.1

// The travel has to be a whole number of tiles in each direction or the loop visibly jumps.
const TRAVEL = TILE_SIZE * 2

const drift = keyframes`
  to { transform: translate(-${TRAVEL}px, ${TRAVEL}px); }
`

const Frame = styled.div`
  position: relative;
  isolation: isolate;
  height: 100%;
  overflow: clip;
  background: ${({ theme }) => theme.colors.background};
`

const Tiles = styled.div`
  position: absolute;
  z-index: -1;
  inset: -${TRAVEL}px -${TRAVEL}px 0 0;
  background: url('${tile}') 0 0 / ${TILE_SIZE}px ${TILE_SIZE}px;
  opacity: ${({ theme }) => theme.pattern.opacity * TILE_STRENGTH};
  filter: ${({ theme }) => theme.pattern.filter};
  mix-blend-mode: ${({ theme }) => theme.pattern.blend};
  pointer-events: none;
  animation: ${drift} 30s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

export function TiledBackground({ children }: { children?: ReactNode }) {
  return (
    <Frame>
      <Tiles aria-hidden="true" />
      {children}
    </Frame>
  )
}
