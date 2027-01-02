import type { ReactNode } from 'react'
import { css, type Theme } from '@emotion/react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'
import { TOUCH } from '../theme/screens'

const control = ({ theme }: { theme: Theme }) => css`
  width: 100%;
  min-width: 0;
  padding: 0 ${theme.space.md};
  background: ${theme.colors.raised};
  color: ${theme.colors.text};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  font: inherit;

  &::placeholder { color: ${theme.colors.muted}; opacity: 1; }
  &:focus-visible { outline: 2px solid ${theme.colors.accent}; outline-offset: -1px; }
  &:disabled { opacity: 0.45; cursor: not-allowed; }
  &[aria-invalid='true'] { border-color: ${theme.colors.bad}; }

  /* iPhones zoom in on anything smaller. */
  ${TOUCH} { font-size: 16px; }
`

export const Input = styled.input`
  ${control}
  height: ${({ theme }) => theme.control.md};
`

export const TextArea = styled.textarea`
  ${control}
  min-height: 80px;
  padding-block: ${({ theme }) => theme.space.sm};
  resize: vertical;
`

export const Select = styled.select`
  ${control}
  height: ${({ theme }) => theme.control.md};
  padding: 0 ${({ theme }) => theme.space.sm};
  cursor: pointer;

  option {
    background: ${({ theme }) => theme.colors.panel};
    color: ${({ theme }) => theme.colors.text};
  }
`

const FieldLabel = styled.label`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xs};
  min-width: 0;
  color: ${({ theme }) => theme.colors.muted};
  font-size: ${({ theme }) => theme.font.size.sm};

  input, select, textarea { font-size: ${({ theme }) => theme.font.size.md}; }
`

const FieldNote = styled('span', ownProps('bad'))<{ bad: boolean }>`
  color: ${({ theme, bad }) => (bad ? theme.colors.bad : theme.colors.muted)};
  font-size: ${({ theme }) => theme.font.size.xs};
`

type FieldProps = { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode }

/** Label, control and note together. Put one Input, Select or TextArea inside. */
export function Field({ label, hint, error, children }: FieldProps) {
  const note = error || hint
  return (
    <FieldLabel>
      {label}
      {children}
      {note && <FieldNote bad={!!error}>{note}</FieldNote>}
    </FieldLabel>
  )
}

const Group = FieldLabel.withComponent('div')

/** Like Field, for something made of several controls. */
export function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Group role="group" aria-label={label}>
      {label}
      {children}
    </Group>
  )
}

const CheckboxLabel = styled.label`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  cursor: pointer;

  input {
    width: 16px;
    height: 16px;
    accent-color: ${({ theme }) => theme.colors.accent};
    cursor: inherit;
  }
`

type CheckboxProps = {
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

export function Checkbox({ label, checked, onChange, disabled }: CheckboxProps) {
  return (
    <CheckboxLabel>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </CheckboxLabel>
  )
}
