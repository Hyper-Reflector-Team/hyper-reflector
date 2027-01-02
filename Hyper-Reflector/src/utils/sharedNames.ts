/** Names that are easily mistaken for each other become the same, such as "Dustin" and "dust1n". */
const lookOf = (name: string) => name.toLowerCase().replace(/[\s_-]/g, '').replace(/[i1]/g, 'l').replace(/0/g, 'o')

/** The players whose name looks like someone else's here. */
export function findSharedNames(players: { uid?: string; userName?: string }[]): Set<string> {
  const byLook = new Map<string, Set<string>>()
  for (const { uid, userName } of players) {
    if (!uid || !userName) continue
    const look = lookOf(userName)
    byLook.set(look, (byLook.get(look) ?? new Set()).add(uid))
  }
  return new Set([...byLook.values()].filter((uids) => uids.size > 1).flatMap((uids) => [...uids]))
}
