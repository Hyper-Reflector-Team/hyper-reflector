import assert from 'node:assert'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const load = async path => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`../src/utils/${path}`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
  })
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
}
const { addDays, addMonths, daysBetween, monthGrid } = await load('calendar.ts')
const { nextHalfHour, readTime } = await load('clockTime.ts')
const { utcInstantToZonedInputs, zonedTimeToUtcIso } = await load('timezone.ts')

test('typed times are understood', () => {
  const cases = {
    '7': ['19:00', '07:00'], '730pm': ['19:30'], '7:30 p.m.': ['19:30'], '7.30': ['19:30', '07:30'], '7a': ['07:00'],
    '19:30': ['19:30'], '1930': ['19:30'], '0730': ['07:30'], '12': ['12:00', '00:00'], '12am': ['00:00'], '0': ['00:00'],
    '25': [], '7:75': [], '13pm': [], 'soon': [], '': [],
  }
  for (const [text, times] of Object.entries(cases)) assert.deepEqual(readTime(text, true), times, text)
  assert.deepEqual(readTime('7', false), ['07:00'])
})

test('half hours run out at the end of the day', () => {
  assert.equal(nextHalfHour('19:00'), '19:30')
  assert.equal(nextHalfHour('23:29'), '23:30')
  assert.equal(nextHalfHour('23:30'), null)
})

test('days and months add up', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28')
  assert.equal(addMonths('2027-01-15', -1), '2026-12-15')
  assert.equal(daysBetween('2027-03-13', '2027-03-15'), 2)
  const grid = monthGrid('2027-02', 0)
  assert.equal(grid.length, 42)
  assert.equal(grid[1], '2027-02-01')
  assert.equal(grid.filter(Boolean).length, 28)
})

test('times survive the trip through UTC on daylight saving days', () => {
  for (const day of ['2027-01-09', '2027-03-14', '2027-11-07']) {
    for (const time of ['00:30', '04:00', '09:00', '19:00']) {
      for (const zone of ['America/Los_Angeles', 'Europe/London', 'Asia/Tokyo', 'Australia/Sydney']) {
        assert.deepEqual(utcInstantToZonedInputs(zonedTimeToUtcIso(day, time, zone), zone), { date: day, time }, `${day} ${time} ${zone}`)
      }
    }
  }
})
