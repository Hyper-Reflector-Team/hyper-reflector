type SegmentedTabsProps<T extends string> = {
  tabs: { id: T; label: string }[]
  active: T
  onChange: (id: T) => void
}

export function SegmentedTabs<T extends string>({ tabs, active, onChange }: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      className="inline-flex gap-1 rounded border p-0.5"
      style={{ background: 'var(--v2-surface)', borderColor: 'var(--v2-border)' }}
    >
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          role="tab"
          aria-selected={id === active}
          onClick={() => onChange(id)}
          className="text-xs px-3 py-1 rounded transition-colors"
          style={
            id === active
              ? { background: 'var(--v2-accent)', color: 'var(--v2-accent-fg)' }
              : { color: 'var(--v2-muted)' }
          }
        >
          {label}
        </button>
      ))}
    </div>
  )
}
