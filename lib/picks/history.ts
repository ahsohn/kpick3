import type { PickResult } from './grading'
import { totalsFromResults, type Totals } from './standings'

/** The bits of a pick + game row the history needs; the page passes full rows through. */
export interface HistoryRow {
  pick: { week: number; result: string }
  game: { kickoff: Date }
}

export interface HistoryWeek<T extends HistoryRow> {
  week: number
  /** Picks whose game has kicked off, in the order given. */
  picks: T[]
  /** Picks still hidden from other players because their game hasn't kicked off. */
  hidden: number
}

/**
 * Groups one player's picks into weeks, newest first, for someone else to look at: a pick
 * is shown only once its game has kicked off (the same rule as All Picks); before that it
 * only counts toward the week's hidden total.
 */
export function historyWeeks<T extends HistoryRow>(rows: T[], now: Date): HistoryWeek<T>[] {
  const byWeek = new Map<number, HistoryWeek<T>>()
  for (const row of rows) {
    const week = byWeek.get(row.pick.week) ?? { week: row.pick.week, picks: [], hidden: 0 }
    byWeek.set(row.pick.week, week)
    if (row.game.kickoff <= now) week.picks.push(row)
    else week.hidden++
  }
  return [...byWeek.values()].sort((a, b) => b.week - a.week)
}

/** Season totals over the shown picks (hidden ones are all pending, so they'd score nothing anyway). */
export function historyTotals(weeks: HistoryWeek<HistoryRow>[]): Totals {
  const totals: Totals = { points: 0, wins: 0, losses: 0, pushes: 0, parlays: 0 }
  for (const w of weeks) {
    const t = totalsFromResults(w.picks.map((r) => r.pick.result as PickResult))
    totals.points += t.points
    totals.wins += t.wins
    totals.losses += t.losses
    totals.pushes += t.pushes
    totals.parlays += t.parlays
  }
  return totals
}
