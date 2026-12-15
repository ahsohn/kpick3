import { describe, expect, it } from 'vitest'
import { simulateSeason, type SeasonSimInput } from '@/lib/picks/season-sim'
import type { StandingsPickRow } from '@/lib/picks/standings'

const row = (userId: number, week: number, result: StandingsPickRow['result']): StandingsPickRow => ({
  userId,
  displayName: `P${userId}`,
  week,
  result,
})

/** Three picks in a week with the given results. */
const week = (userId: number, w: number, ...results: StandingsPickRow['result'][]) =>
  results.map((r) => row(userId, w, r))

const base: Omit<SeasonSimInput, 'picks'> = { currentWeek: 2, currentWeekOpen: false, lastWeek: 2, runs: 4000, seed: 7 }

describe('simulateSeason', () => {
  it('crowns the leader outright when nothing is left to play', () => {
    const rows = simulateSeason({
      ...base,
      picks: [...week(1, 1, 'win', 'win', 'win'), ...week(2, 1, 'win', 'loss', 'loss')],
      currentWeek: 1,
      lastWeek: 1,
    })
    expect(rows.map((r) => [r.userId, r.placeChances, r.points, r.bestPlace])).toEqual([
      [1, [1, 0, 0], 4, 1],
      [2, [0, 1, 0], 1, 2],
    ])
  })

  it('splits an exact tie on points and wins', () => {
    const rows = simulateSeason({
      ...base,
      picks: [...week(1, 1, 'win', 'loss', 'loss'), ...week(2, 1, 'loss', 'win', 'loss')],
      currentWeek: 1,
      lastWeek: 1,
    })
    expect(rows.map((r) => r.placeChances)).toEqual([[0.5, 0.5, 0], [0.5, 0.5, 0]])
  })

  it('splits every paid place a tied group spans', () => {
    // P1 alone in 1st; P2, P3 and P4 tied behind, sharing 2nd and 3rd three ways.
    const rows = simulateSeason({
      ...base,
      picks: [
        ...week(1, 1, 'win', 'win', 'loss'),
        ...[2, 3, 4].flatMap((u) => week(u, 1, 'win', 'loss', 'loss')),
      ],
      currentWeek: 1,
      lastWeek: 1,
    })
    expect(rows[0].placeChances).toEqual([1, 0, 0])
    for (const r of rows.slice(1)) {
      expect(r.placeChances[0]).toBe(0)
      expect(r.placeChances[1]).toBeCloseTo(1 / 3)
      expect(r.placeChances[2]).toBeCloseTo(1 / 3)
    }
  })

  it('breaks a points tie on wins, like the standings', () => {
    // Same 4 points: P1 by a 3-for-3 parlay, P2 with 4 straight wins over two weeks.
    const rows = simulateSeason({
      ...base,
      picks: [
        ...week(1, 1, 'win', 'win', 'win'), ...week(1, 2, 'loss', 'loss', 'loss'),
        ...week(2, 1, 'win', 'win', 'loss'), ...week(2, 2, 'win', 'win', 'loss'),
      ],
    })
    expect(rows[0]).toMatchObject({ userId: 2, titleChance: 1 })
  })

  it('draws each remaining pick at the player’s own win rate', () => {
    // P1 has won 2 of 3; three more weeks of picks should average 2 wins a week.
    const [p] = simulateSeason({ ...base, picks: week(1, 1, 'win', 'win', 'loss'), currentWeek: 1, lastWeek: 4, runs: 20000 })
    expect(p.winRate).toBeCloseTo(2 / 3)
    expect(p.remainingPicks).toBe(9)
    // Expected weekly points: 3·(2/3) wins + P(3-for-3) = 2 + 8/27.
    expect(p.projectedPoints).toBeCloseTo(2 + 3 * (2 + 8 / 27), 0)
  })

  it('counts pushes as non-wins in the win rate', () => {
    const [p] = simulateSeason({ ...base, picks: week(1, 1, 'win', 'push', 'loss'), currentWeek: 1, lastWeek: 1 })
    expect(p.winRate).toBeCloseTo(1 / 3)
  })

  it('simulates pending picks and fills the open current week up to three', () => {
    const [p] = simulateSeason({
      ...base,
      picks: [row(1, 1, 'win'), row(1, 1, 'loss'), row(1, 2, 'win'), row(1, 2, 'pending')],
      currentWeekOpen: true,
    })
    // Week 2: one pending + one not yet made.
    expect(p.remainingPicks).toBe(2)
    expect(p.points).toBe(2)
    // Max: week 1's 1 point + a 3-for-3 week 2.
    expect(p.maxPoints).toBe(5)
  })

  it('lets a player who has not picked yet this week still pick while games remain', () => {
    const rows = simulateSeason({
      ...base,
      picks: [...week(1, 1, 'win', 'loss', 'loss'), ...week(2, 1, 'win', 'loss', 'loss'), ...week(2, 2, 'win')],
      currentWeekOpen: true,
    })
    const p1 = rows.find((r) => r.userId === 1)!
    expect(p1.remainingPicks).toBe(3)
  })

  it('works out the best finish still possible and flags players out of the money', () => {
    // Week 3 to play. P1–P3 have banked 5; P4 (0) can reach only 4, so is out of the
    // money; P5 (4) can reach 8 and so can still win.
    const rows = simulateSeason({
      ...base,
      currentWeek: 3,
      lastWeek: 3,
      currentWeekOpen: true,
      picks: [
        ...[1, 2, 3].flatMap((u) => [...week(u, 1, 'win', 'win', 'win'), ...week(u, 2, 'win', 'loss', 'loss')]),
        ...week(4, 1, 'loss', 'loss', 'loss'), ...week(4, 2, 'loss', 'loss', 'loss'),
        ...week(5, 1, 'win', 'win', 'win'), ...week(5, 2, 'loss', 'loss', 'loss'),
      ],
    })
    const p4 = rows.find((r) => r.userId === 4)!
    const p5 = rows.find((r) => r.userId === 5)!
    expect([p4.maxPoints, p4.bestPlace, p4.eliminated]).toEqual([4, 4, true])
    expect(p4.placeChances).toEqual([0, 0, 0])
    expect([p5.maxPoints, p5.bestPlace, p5.eliminated]).toEqual([8, 1, false])
  })

  it('gives the same odds for the same picks', () => {
    const picks = [...week(1, 1, 'win', 'loss', 'win'), ...week(2, 1, 'win', 'win', 'loss')]
    const input = { picks, currentWeek: 1, currentWeekOpen: false, lastWeek: 5, runs: 2000 }
    expect(simulateSeason(input)).toEqual(simulateSeason({ ...input, picks: [...picks].reverse() }))
  })

  it('sums each place’s chances to 1', () => {
    const picks = [1, 2, 3, 4].flatMap((u) => week(u, 1, 'win', u % 2 ? 'win' : 'loss', 'loss'))
    const rows = simulateSeason({ ...base, picks, currentWeek: 1, lastWeek: 4 })
    for (const place of [0, 1, 2]) {
      expect(rows.reduce((n, r) => n + r.placeChances[place], 0)).toBeCloseTo(1)
    }
  })
})
