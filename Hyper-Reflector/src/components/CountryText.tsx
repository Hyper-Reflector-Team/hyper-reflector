import { getCountryName } from '../utils/countries'
import { CountryFlag } from './CountryFlag'

/** A flag and the name of the country. */
export function CountryText({ code }: { code: string }) {
  return <><CountryFlag code={code} /> {getCountryName(code)}</>
}
