import { GAMES } from '../games'

type GameSelectProps = {
  label: string
  value: string
  onChange: (rom: string) => void
}

export function GameSelect({ label, value, onChange }: GameSelectProps) {
  return (
    <label className="block">
      <span className="block text-xs mb-1" style={{ color: 'var(--v2-muted)' }}>{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full text-xs px-2.5 py-1.5 rounded border outline-none"
        style={{
          background: 'var(--v2-hover)',
          borderColor: 'var(--v2-border)',
          color: 'var(--v2-text)',
        }}
        onFocus={e => (e.currentTarget.style.borderColor = 'var(--v2-accent)')}
        onBlur={e => (e.currentTarget.style.borderColor = 'var(--v2-border)')}
      >
        {GAMES.map(g => (
          <option key={g.rom} value={g.rom} style={{ background: 'var(--v2-surface)' }}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  )
}
