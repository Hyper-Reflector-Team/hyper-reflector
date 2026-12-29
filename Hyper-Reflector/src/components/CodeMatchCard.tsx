import { useTranslation } from 'react-i18next'

export function CodeMatchCard({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="h-full overflow-y-auto flex p-6">
      <div
        className="m-auto rounded-xl p-8 w-80 shadow-xl border flex flex-col gap-5"
        style={{ background: 'var(--v2-surface)', borderColor: 'var(--v2-border)' }}
      >
        <div>
          <h1 className="text-xl font-bold mb-1" style={{ color: 'var(--v2-accent)' }}>{t('codeMatch.title')}</h1>
          <p className="text-sm" style={{ color: 'var(--v2-muted)' }}>{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  )
}
