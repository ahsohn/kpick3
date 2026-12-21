import { describe, expect, it } from 'vitest'
import { uniquePicks, type UniquePickInput } from '@/lib/picks/unique-picks'
import type { PickResult } from '@/lib/picks/grading'

const pick = (userId: number, gameId: number, side: 'home' | 'away', result: PickResult = 'pending'): UniquePickInput => ({
  userId,
  displayName: `P${userId}`,
  gameId,
  side,
  result,
})

describe('uniquePicks', () => {
  it('counts sides no one else took, including the other side of a shared game', () => {
    const rows = uniquePicks([
      pick(1, 10, 'home'), pick(2, 10, 'home'), pick(3, 10, 'away', 'win'),
      pick(1, 11, 'away', 'win'), pick(2, 12, 'home', 'loss'),
    ])
    const byName = Object.fromEntries(rows.map((r) => [r.displayName, r]))
    expect(byName.P1).toMatchObject({ picks: 2, unique: 1, uniqueWins: 1 })
    expect(byName.P2).toMatchObject({ picks: 2, unique: 1, uniqueWins: 0 })
    expect(byName.P3).toMatchObject({ picks: 1, unique: 1, uniqueWins: 1 })
  })

  it('sorts by unique count, then share of picks, then name', () => {
    const rows = uniquePicks([
      // P1: 2 unique of 2. P2: 1 unique of 2. P3: 1 unique of 1. P4: 0.
      pick(1, 10, 'home'), pick(1, 11, 'home'),
      pick(2, 12, 'home'), pick(2, 13, 'home'), pick(4, 13, 'home'),
      pick(3, 14, 'away'),
    ])
    expect(rows.map((r) => [r.displayName, r.unique])).toEqual([
      ['P1', 2],
      ['P3', 1],
      ['P2', 1],
      ['P4', 0],
    ])
  })
})
