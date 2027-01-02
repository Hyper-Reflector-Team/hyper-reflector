import rawCountries from 'flag-icons/country.json'
import { fuzzyFilter } from './fuzzyMatch'

export type Country = { code: string; name: string }

const displayNames = new Intl.DisplayNames(['en'], { type: 'region' })

/** Gives back the code when it is not a country. */
export function getCountryName(code: string): string {
  try {
    return displayNames.of(code.toUpperCase()) || code.toUpperCase()
  } catch {
    return code.toUpperCase()
  }
}

const SHORT_NAMES: Record<string, string> = { UK: 'GB', USA: 'US', UAE: 'AE' }

const withoutAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '')

const COUNTRIES = (rawCountries as Array<{ code: string; name: string; iso: boolean }>)
  .filter((c) => c.iso)
  .map((c) => ({ code: c.code.toUpperCase(), name: getCountryName(c.code), otherName: c.name }))
  .sort((a, b) => a.name.localeCompare(b.name))

/** By name or code, best match first. Everything when there is nothing to look for. */
export function searchCountries(text: string): Country[] {
  const query = withoutAccents(text.trim())
  if (!query) return COUNTRIES
  const code = SHORT_NAMES[query.toUpperCase()] ?? query.toUpperCase()
  return [...new Set([
    ...COUNTRIES.filter((c) => c.code === code),
    ...fuzzyFilter(COUNTRIES, query, (c) => withoutAccents(c.name)),
    ...fuzzyFilter(COUNTRIES, query, (c) => withoutAccents(c.otherName)),
  ])]
}
