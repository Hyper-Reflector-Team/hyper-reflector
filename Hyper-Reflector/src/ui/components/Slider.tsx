import type { ComponentProps } from 'react'
import styled from '@emotion/styled'

const Range = styled.input`
    width: 96px;
    height: 16px;
    margin: 0;
    cursor: pointer;
    accent-color: ${({ theme }) => theme.colors.accent};
`

type SliderProps = Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange'> & {
    label: string
    value: number
    onChange: (value: number) => void
}

/** `min`, `max` and `step` work as on a plain range input. Set a width with `style`. */
export function Slider({ label, onChange, ...rest }: SliderProps) {
    return <Range type="range" aria-label={label} title={label} onChange={(event) => onChange(event.target.valueAsNumber)} {...rest} />
}
