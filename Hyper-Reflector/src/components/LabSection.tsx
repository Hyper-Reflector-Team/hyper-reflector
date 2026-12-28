import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

type LabSectionProps = {
  title: string
  icon?: LucideIcon
  children: ReactNode
  /** Extra classes for the body, for sections that want their own spacing rhythm. */
  bodyClassName?: string
  /** Right-aligned content in the header, for status text or a small toggle. */
  headerAccessory?: ReactNode
}

export function LabSection({
  title,
  icon: Icon,
  children,
  bodyClassName = 'px-4 py-4',
  headerAccessory,
}: LabSectionProps) {
  return (
    <div className="rounded-lg overflow-hidden border" style={{ borderColor: 'var(--v2-border)' }}>
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-3"
        style={{ borderColor: 'var(--v2-border)', background: 'var(--v2-surface)' }}
      >
        <div className="flex items-center gap-2">
          {Icon && <Icon size={13} style={{ color: 'var(--v2-muted)' }} />}
          <span
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ color: 'var(--v2-muted)' }}
          >
            {title}
          </span>
        </div>
        {headerAccessory}
      </div>
      <div className={bodyClassName} style={{ background: 'var(--v2-surface)' }}>
        {children}
      </div>
    </div>
  )
}
