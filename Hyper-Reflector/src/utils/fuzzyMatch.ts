// The same rules as the backend's src/express-server/playerNames.js.

const simplify = (text: string) => text.toLowerCase().replace(/[\s_-]+/g, '')

/** How many letters must be added, removed, replaced or swapped with a neighbour to turn one word into the other. */
function editDistance(a: string, b: string) {
  let previous: number[] = []
  let current = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const beforePrevious = previous
    previous = current
    current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j], beforePrevious[j - 2] + 1)
      }
    }
  }
  return current[b.length]
}

/** Lower is better. Null means it does not match. */
function matchScore(query: string, name: string) {
  const simple = simplify(name)
  if (simple === query) return 0
  if (simple.startsWith(query)) return 1
  if (simple.includes(query)) return 2
  const allowed = query.length < 3 ? 0 : query.length < 6 ? 1 : 2
  if (!allowed) return null
  const parts = [simple, ...name.toLowerCase().split(/[\s_-]+/)]
  const starts = parts.flatMap((part) => [-1, 0, 1].map((extra) => part.slice(0, query.length + extra)))
  const distance = Math.min(...starts.map((start) => editDistance(query, start)))
  return distance <= allowed ? 2 + distance : null
}

/** Best match first. Forgives small typing mistakes. */
export function fuzzyFilter<T>(items: T[], text: string, nameOf: (item: T) => string): T[] {
  const query = simplify(text)
  if (!query) return []
  return items
    .flatMap((item) => {
      const score = matchScore(query, nameOf(item))
      return score === null ? [] : [{ item, score }]
    })
    .sort((a, b) => a.score - b.score || nameOf(a.item).length - nameOf(b.item).length || nameOf(a.item).localeCompare(nameOf(b.item)))
    .map(({ item }) => item)
}
