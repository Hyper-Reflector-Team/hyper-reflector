import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Sticker as StickerIcon } from 'lucide-react'
import { useCloseOutside } from '../../hooks/useCloseOutside'
import { STICKERS } from '../../stickers'
import { Button, IconButton, Popover } from '../../ui'
import { stickerText } from '../../utils/stickerCode'

const Tiles = styled(Popover)`
  display: grid;
  grid-template-columns: repeat(${Math.min(STICKERS.length, 4)}, 64px);
  gap: ${({ theme }) => theme.space.xs};
  right: 0;
  bottom: calc(100% + 8px);
  max-height: 220px;
  padding: ${({ theme }) => theme.space.sm};
  overflow-y: auto;
`

const Tile = styled(Button)`
  width: 64px;
  height: 64px;
  padding: 0;

  img { width: 60px; height: 60px; }
`

type StickerPickerProps = {
  /** Seconds until the next sticker can be sent. */
  wait: number
  /** Returns false when the sticker couldn't be sent. */
  onSend: (text: string) => boolean
}

export function StickerPicker({ wait, onSend }: StickerPickerProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const anchorRef = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setIsOpen(false), [])
  useCloseOutside(anchorRef, isOpen, close)

  return (
    <div ref={anchorRef} style={{ position: 'relative', flexShrink: 0 }}>
      <IconButton
        type="button"
        title={wait ? t('chatPanel.wait', { count: wait }) : t('chatPanel.stickers')}
        aria-label={t('chatPanel.stickers')}
        aria-expanded={isOpen}
        disabled={wait > 0 && !isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {wait || <StickerIcon size={16} />}
      </IconButton>
      {isOpen && (
        <Tiles>
          {STICKERS.map(({ code, name, image }) => (
            <Tile
              key={code}
              type="button"
              variant="ghost"
              title={name}
              aria-label={name}
              disabled={wait > 0}
              onClick={() => {
                if (onSend(stickerText(code))) close()
              }}
            >
              <img src={image} alt="" />
            </Tile>
          ))}
        </Tiles>
      )}
    </div>
  )
}
