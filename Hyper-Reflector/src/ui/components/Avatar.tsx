import { useState, type ReactNode } from 'react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'

const Frame = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.raised};
  border-radius: ${({ theme }) => theme.radius.md};
  color: ${({ theme }) => theme.colors.muted};
  font-weight: ${({ theme }) => theme.font.weight.bold};

  img { width: 100%; height: 100%; object-fit: cover; }
`

const Holder = styled.span`
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
`

const Corner = styled('span', ownProps('bottom'))<{ bottom?: boolean }>`
  position: absolute;
  ${({ bottom }) => (bottom ? 'bottom' : 'top')}: -7px;
  left: -7px;
  display: inline-flex;
`

type AvatarProps = {
  name: string
  src?: string | null
  size?: number
  /** Sits on the top left corner. */
  badge?: ReactNode
  /** Sits on the bottom left corner. */
  bottomBadge?: ReactNode
}

/** Shows the picture, or the start of the name when there is none or it fails to load. */
export function Avatar({ name, src, size = 36, badge, bottomBadge }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = !!src && src !== failedSrc
  return (
    <Holder>
      <Frame aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }}>
        {showImage ? <img src={src} alt="" onError={() => setFailedSrc(src)} /> : name.slice(0, 2).toUpperCase()}
      </Frame>
      {badge && <Corner>{badge}</Corner>}
      {bottomBadge && <Corner bottom>{bottomBadge}</Corner>}
    </Holder>
  )
}
