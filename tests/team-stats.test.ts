import { describe, expect, it } from 'vitest'
import { teamsByMoney, teamsByPicks } from '@/lib/picks/team-stats'
import type { TeamPick } from '@/lib/picks/favorite-teams'
import { WIN_PAYOUT } from '@/lib/picks/week-summary'

const pick = (teamAbbr: string, result: TeamPick['result'] = 'win', userId = 1): TeamPick => ({
  userId,
  displayName: `P${userId}`,
  teamAbbr,
  teamLogo: `${teamAbbr}.png`,
  result,
})

describe('teamsByPicks', () => {
  it('tallies every pick on each team with its record, most-picked first', () => {
    const rows = teamsByPicks([
      pick('KC', 'win'), pick('KC', 'loss', 2), pick('KC', 'push', 3),
      pick('BUF', 'win'), pick('BUF', 'pending', 2),
      pick('NYJ', 'loss'),
    ])
    expect(rows.map((r) => [r.abbr, r.picks, r.wins, r.losses, r.pushes])).toEqual([
      ['KC', 3, 1, 1, 1],
      ['BUF', 2, 1, 0, 0],
      ['NYJ', 1, 0, 1, 0],
    ])
    expect(rows[0].logo).toBe('KC.png')
  })
  it('breaks a count tie by wins, then by team', () => {
    const rows = teamsByPicks([pick('SF', 'loss'), pick('DAL', 'loss'), pick('SEA', 'win')])
    expect(rows.map((r) => r.abbr)).toEqual(['SEA', 'DAL', 'SF'])
  })
  it('leaves voided picks out entirely and handles no picks', () => {
    expect(teamsByPicks([pick('GB', 'void')])).toEqual([])
    expect(teamsByPicks([])).toEqual([])
  })
})

describe('teamsByMoney', () => {
  it('nets $100 bets at -110 per team, biggest winner first; pushes and pending are money back', () => {
    const rows = teamsByMoney([
      pick('KC', 'win'), pick('KC', 'win'), pick('KC', 'loss'),
      pick('BUF', 'loss'), pick('BUF', 'push'), pick('BUF', 'pending'),
      pick('DET', 'win'),
    ])
    expect(rows.map((r) => r.abbr)).toEqual(['DET', 'KC', 'BUF'])
    expect(rows[0].dollars).toBeCloseTo(WIN_PAYOUT)
    expect(rows[1].dollars).toBeCloseTo(2 * WIN_PAYOUT - 100)
    expect(rows[2].dollars).toBe(-100)
  })
  it('breaks a dollar tie by more picks, then by team', () => {
    const rows = teamsByMoney([pick('SF', 'pending'), pick('DAL', 'push'), pick('DAL', 'pending')])
    expect(rows.map((r) => r.abbr)).toEqual(['DAL', 'SF'])
  })
})
