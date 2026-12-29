import type { ReactNode } from 'react'
import { keyframes } from '@emotion/react'
import styled from '@emotion/styled'
import tile from '../../assets/bgImage.svg'

const TILE_WIDTH = 720
const TILE_HEIGHT = 280

// The travel has to be a whole number of tiles in each direction or the loop visibly jumps.
const TRAVEL_X = TILE_WIDTH
const TRAVEL_Y = TILE_HEIGHT * 2

const drift = keyframes`
  to { transform: translate(-${TRAVEL_X}px, ${TRAVEL_Y}px); }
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
  inset: -${TRAVEL_Y}px -${TRAVEL_X}px 0 0;
  background: url('${tile}') 0 0 / ${TILE_WIDTH}px ${TILE_HEIGHT}px;
  opacity: ${({ theme }) => theme.pattern.opacity};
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
