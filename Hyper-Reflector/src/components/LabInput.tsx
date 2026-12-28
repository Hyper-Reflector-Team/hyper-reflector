type LabInputProps = {
  label: string
  value: string | number
  onChange: (value: string) => void
  type?: 'text' | 'number'
  placeholder?: string
  /** Set for narrow numeric fields like ports; omit to fill the available width. */
  width?: string
}

export function LabInput({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  width,
}: LabInputProps) {
  return (
    <label className="flex flex-col gap-1" style={{ width: width ?? '100%' }}>
      <span className="text-xs" style={{ color: 'var(--v2-muted)' }}>
        {label}
      </span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className="text-xs px-2 py-1.5 rounded border outline-none font-mono"
        style={{
          background: 'var(--v2-hover)',
          borderColor: 'var(--v2-border)',
          color: 'var(--v2-text)',
        }}
        onFocus={e => (e.currentTarget.style.borderColor = 'var(--v2-accent)')}
        onBlur={e => (e.currentTarget.style.borderColor = 'var(--v2-border)')}
      />
    </label>
  )
}
