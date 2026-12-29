import { useState, type ComponentProps } from 'react'
import styled from '@emotion/styled'
import { Button } from './Button'
import { Input } from './fields'

const Wrap = styled.span`
  position: relative;
  display: block;

  input { padding-right: 64px; }
  button { position: absolute; top: 0; right: 4px; bottom: 0; margin: auto; }
`

type PasswordInputProps = Omit<ComponentProps<typeof Input>, 'type'> & {
  showLabel: string
  hideLabel: string
  /** Set both when another field has to follow the same choice. */
  visible?: boolean
  onVisibleChange?: (visible: boolean) => void
}

export function PasswordInput({ showLabel, hideLabel, visible, onVisibleChange, ...input }: PasswordInputProps) {
  const [ownVisible, setOwnVisible] = useState(false)
  const shown = visible ?? ownVisible
  const toggle = () => (onVisibleChange ?? setOwnVisible)(!shown)
  return (
    <Wrap>
      <Input {...input} type={shown ? 'text' : 'password'} />
      <Button type="button" size="sm" variant="ghost" tabIndex={-1} onClick={toggle}>
        {shown ? hideLabel : showLabel}
      </Button>
    </Wrap>
  )
}
