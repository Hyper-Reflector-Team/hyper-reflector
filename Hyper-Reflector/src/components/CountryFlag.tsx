import 'flag-icons/css/flag-icons.min.css'
import { getCountryName } from '../utils/countries'

type CountryFlagProps = {
  code?: string | null
  /** Extra class names forwarded to the <span> */
  className?: string
}

/**
 * Renders a CSS-based country flag from the `flag-icons` package.
 * Renders nothing when the code is absent or not exactly 2 characters.
 */
export function CountryFlag({ code, className = '' }: CountryFlagProps) {
  if (!code || code.length !== 2) return null
  const lower = code.toLowerCase()
  const name = getCountryName(code)
  return (
    <span
      className={`fi fi-${lower} ${className}`}
      title={name}
      aria-label={name}
      style={{ flexShrink: 0, fontSize: '1em', lineHeight: 1 }}
    />
  )
}
