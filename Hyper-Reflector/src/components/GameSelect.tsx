import { GAMES } from '../games'
import { Field, Select } from '../ui'

type GameSelectProps = {
  /** Leave out when something nearby already names it, and pass ariaLabel instead. */
  label?: string
  ariaLabel?: string
  value: string
  onChange: (rom: string) => void
}

export function GameSelect({ label, ariaLabel, value, onChange }: GameSelectProps) {
  const select = (
    <Select aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)}>
      {GAMES.map((g) => <option key={g.rom} value={g.rom}>{g.name}</option>)}
    </Select>
  )
  return label ? <Field label={label}>{select}</Field> : select
}
