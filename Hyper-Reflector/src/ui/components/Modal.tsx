import { useEffect, useRef, type ReactNode } from 'react'
import { keyframes } from '@emotion/react'
import styled from '@emotion/styled'
import { X } from 'lucide-react'
import { IconButton } from './Button'
import { PanelBody, PanelFooter, PanelHeader } from './Panel'

const appear = keyframes`
  from { opacity: 0; transform: translateY(-8px); }
`

const Dialog = styled.dialog`
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px);
  max-height: calc(100dvh - 32px);
  margin: auto;
  padding: 0;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.panel};
  color: ${({ theme }) => theme.colors.text};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  animation: ${appear} 0.15s ease-out;

  &[open] { display: flex; flex-direction: column; }
  &::backdrop { background: ${({ theme }) => theme.colors.overlay}; }
`

type ModalProps = {
  title: string
  /** Leave out onClose for a question that has to be answered with its own buttons. */
  onClose?: () => void
  closeLabel?: string
  closeOnBackdrop?: boolean
  /** Blocks closing while something is being saved. */
  busy?: boolean
  width?: number
  height?: number
  accessory?: ReactNode
  footer?: ReactNode
  children: ReactNode
}

/** Render it only while it should be open. An element inside with data-autofocus gets focus first. */
export function Modal({
  title, onClose, closeLabel, closeOnBackdrop, busy, width = 440, height, accessory, footer, children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const canClose = !!onClose && !busy

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => dialog?.close()
  }, [])

  return (
    <Dialog
      ref={ref}
      aria-label={title}
      style={{ width, height }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !canClose) e.preventDefault()
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        if (canClose) onClose()
      }}
      onMouseDown={(e) => {
        if (closeOnBackdrop && canClose && e.target === e.currentTarget) onClose()
      }}
    >
      <PanelHeader>
        {title}
        {accessory}
        {onClose && (
          <IconButton type="button" size="sm" variant="ghost" aria-label={closeLabel} disabled={busy} onClick={onClose}>
            <X size={16} />
          </IconButton>
        )}
      </PanelHeader>
      <PanelBody>{children}</PanelBody>
      {footer && <PanelFooter>{footer}</PanelFooter>}
    </Dialog>
  )
}
