import { useState } from 'react'
import styled from '@emotion/styled'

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

type AvatarProps = { name: string; src?: string | null; size?: number }

/** Shows the picture, or the start of the name when there is none or it fails to load. */
export function Avatar({ name, src, size = 36 }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = !!src && src !== failedSrc
  return (
    <Frame aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {showImage ? <img src={src} alt="" onError={() => setFailedSrc(src)} /> : name.slice(0, 2).toUpperCase()}
    </Frame>
  )
}
