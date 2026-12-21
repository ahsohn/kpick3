import { describe, expect, it } from 'vitest'
import { groupByPlayer } from '@/lib/picks/player-week'
import type { WeekPicksEntry } from '@/lib/picks/queries'
import type { PickResult } from '@/lib/picks/grading'

const pick = (userId: number, displayName: string, gameId: number, result: PickResult): WeekPicksEntry => ({
  userId,
  displayName,
  gameId,
  side: 'home',
  lockedSpread: -3,
  result,
})

describe('groupByPlayer', () => {
  it('puts the viewer first, then sorts by points, then name', () => {
    const visible = [
      pick(1, 'Ann', 10, 'loss'),
      pick(2, 'Bob', 10, 'win'),
      pick(3, 'Cal', 10, 'win'),
      pick(3, 'Cal', 11, 'win'),
      pick(4, 'Abe', 10, 'win'),
    ]
    const rows = groupByPlayer(visible, new Map(), [10, 11], 1)
    expect(rows.map((r) => r.displayName)).toEqual(['Ann', 'Cal', 'Abe', 'Bob'])
    expect(rows.map((r) => r.points)).toEqual([0, 2, 1, 1])
  })

  it('orders each player’s picks by game order and counts a parlay', () => {
    const visible = [pick(1, 'Ann', 12, 'win'), pick(1, 'Ann', 10, 'win'), pick(1, 'Ann', 11, 'win')]
    const [ann] = groupByPlayer(visible, new Map(), [10, 11, 12], 99)
    expect(ann.picks.map((p) => p.gameId)).toEqual([10, 11, 12])
    expect(ann.points).toBe(4)
  })

  it('includes players whose picks are all still hidden', () => {
    const hidden = new Map([
      [1, { displayName: 'Ann', count: 1 }],
      [5, { displayName: 'Eve', count: 3 }],
    ])
    const rows = groupByPlayer([pick(1, 'Ann', 10, 'pending')], hidden, [10], 99)
    expect(rows).toEqual([
      expect.objectContaining({ displayName: 'Ann', hidden: 1, picks: [expect.anything()] }),
      expect.objectContaining({ displayName: 'Eve', hidden: 3, picks: [] }),
    ])
  })
})
