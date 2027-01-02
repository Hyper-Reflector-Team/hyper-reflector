import styled from '@emotion/styled'

const Track = styled.button`
  position: relative;
  flex-shrink: 0;
  width: 38px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.colors.raisedHover};
  cursor: pointer;

  &::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.text};
    transition: transform 0.15s;
  }

  &[aria-checked='true'] { background: ${({ theme }) => theme.colors.accent}; }
  &[aria-checked='true']::after { transform: translateX(16px); background: ${({ theme }) => theme.colors.onAccent}; }
  &:disabled { opacity: 0.5; cursor: default; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.text}; outline-offset: 1px; }
`

type SwitchProps = { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }

export function Switch({ label, checked, disabled, onChange }: SwitchProps) {
  return (
    <Track type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} />
  )
}
