import type { PickResult } from './grading'

export interface UniquePickInput {
  userId: number
  displayName: string
  gameId: number
  side: 'home' | 'away'
  result: PickResult
}

export interface UniquePicksRow {
  userId: number
  displayName: string
  /** Revealed picks this player has made. */
  picks: number
  /** Picks on a side of a game that no other player took. */
  unique: number
  /** Wins among those unique picks. */
  uniqueWins: number
}

/**
 * Lone-wolf picks per player: sides of a game nobody else in the pool took. Only
 * revealed picks are passed in, but a game's picks all reveal at its kickoff, so the
 * count is exact. Most unique first, then the higher share of their picks, then by name.
 */
export function uniquePicks(picks: UniquePickInput[]): UniquePicksRow[] {
  const takers = new Map<string, Set<number>>()
  for (const p of picks) {
    const key = `${p.gameId}:${p.side}`
    if (!takers.has(key)) takers.set(key, new Set())
    takers.get(key)!.add(p.userId)
  }

  const rows = new Map<number, UniquePicksRow>()
  for (const p of picks) {
    let row = rows.get(p.userId)
    if (!row) {
      row = { userId: p.userId, displayName: p.displayName, picks: 0, unique: 0, uniqueWins: 0 }
      rows.set(p.userId, row)
    }
    row.picks += 1
    if (takers.get(`${p.gameId}:${p.side}`)!.size === 1) {
      row.unique += 1
      if (p.result === 'win') row.uniqueWins += 1
    }
  }

  const share = (r: UniquePicksRow) => (r.picks === 0 ? 0 : r.unique / r.picks)
  return [...rows.values()].sort(
    (a, b) => b.unique - a.unique || share(b) - share(a) || a.displayName.localeCompare(b.displayName)
  )
}
