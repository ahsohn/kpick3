import { weeklyPoints } from './grading'
import type { HiddenPlayerPicks, WeekPicksEntry } from './queries'

export interface PlayerWeek<P extends WeekPicksEntry = WeekPicksEntry> {
  userId: number
  displayName: string
  /** Revealed picks, in kickoff order. */
  picks: P[]
  /** Picks still hidden until kickoff. */
  hidden: number
  points: number
}

/**
 * The week's picks regrouped by player for the All Picks "Players" view.
 * The viewer comes first, then everyone else by points so far, then by name.
 * Picks follow `gameOrder` (the week's games in kickoff order).
 */
export function groupByPlayer<P extends WeekPicksEntry>(
  visible: P[],
  hiddenByUser: Map<number, HiddenPlayerPicks>,
  gameOrder: number[],
  viewerId: number
): PlayerWeek<P>[] {
  const players = new Map<number, PlayerWeek<P>>()
  const entry = (userId: number, displayName: string) => {
    let p = players.get(userId)
    if (!p) {
      p = { userId, displayName, picks: [], hidden: 0, points: 0 }
      players.set(userId, p)
    }
    return p
  }
  for (const pick of visible) entry(pick.userId, pick.displayName).picks.push(pick)
  for (const [userId, h] of hiddenByUser) entry(userId, h.displayName).hidden = h.count

  const rank = new Map(gameOrder.map((id, i) => [id, i]))
  const at = (gameId: number) => rank.get(gameId) ?? Number.MAX_SAFE_INTEGER
  for (const p of players.values()) {
    p.picks.sort((a, b) => at(a.gameId) - at(b.gameId))
    p.points = weeklyPoints(p.picks.map((x) => x.result)).points
  }

  return [...players.values()].sort(
    (a, b) =>
      Number(b.userId === viewerId) - Number(a.userId === viewerId) ||
      b.points - a.points ||
      a.displayName.localeCompare(b.displayName)
  )
}
