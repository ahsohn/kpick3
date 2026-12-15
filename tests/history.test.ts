import { describe, expect, it } from 'vitest'
import { historyTotals, historyWeeks, type HistoryRow } from '@/lib/picks/history'

const now = new Date('2026-12-14T20:00:00Z')
const before = new Date('2026-12-14T18:00:00Z')
const after = new Date('2026-12-15T01:15:00Z')

const row = (week: number, result: string, kickoff = before): HistoryRow => ({
  pick: { week, result },
  game: { kickoff },
})

describe('historyWeeks', () => {
  it('groups picks by week, newest week first, keeping pick order', () => {
    const a = row(1, 'win')
    const b = row(2, 'loss')
    const c = row(1, 'push')
    const weeks = historyWeeks([a, b, c], now)
    expect(weeks.map((w) => w.week)).toEqual([2, 1])
    expect(weeks[1].picks).toEqual([a, c])
  })

  it('hides picks whose game has not kicked off, counting them instead', () => {
    const shown = row(14, 'win', before)
    const weeks = historyWeeks([shown, row(14, 'pending', after), row(14, 'pending', after)], now)
    expect(weeks).toEqual([{ week: 14, picks: [shown], hidden: 2 }])
  })

  it('shows a pick from the moment of kickoff', () => {
    const [w] = historyWeeks([row(3, 'pending', now)], now)
    expect([w.picks.length, w.hidden]).toEqual([1, 0])
  })

  it('keeps a week whose picks are all still hidden', () => {
    expect(historyWeeks([row(15, 'pending', after)], now)).toEqual([{ week: 15, picks: [], hidden: 1 }])
  })
})

describe('historyTotals', () => {
  it('sums points, record and parlays across the shown picks', () => {
    const weeks = historyWeeks(
      [
        row(1, 'win'), row(1, 'win'), row(1, 'win'),
        row(2, 'win'), row(2, 'loss'), row(2, 'push'),
        row(3, 'pending', after),
      ],
      now
    )
    expect(historyTotals(weeks)).toEqual({ points: 5, wins: 4, losses: 1, pushes: 1, parlays: 1 })
  })
})
