import type { TeamPick } from './favorite-teams'
import { STAKE, WIN_PAYOUT } from './week-summary'

export interface TeamTallyRow {
  abbr: string
  logo: string
  /** Every non-void pick on the team, pending included. */
  picks: number
  wins: number
  losses: number
  pushes: number
  /** Net result had every pick been a $100 bet at -110. Pending picks count as $0. */
  dollars: number
}

/** Pool-wide tally per team. Feed it opponent teams instead to tally "picked against". */
function tallyTeams(picks: TeamPick[]): TeamTallyRow[] {
  const byTeam = new Map<string, TeamTallyRow>()
  for (const p of picks) {
    if (p.result === 'void') continue
    const row =
      byTeam.get(p.teamAbbr) ??
      { abbr: p.teamAbbr, logo: p.teamLogo, picks: 0, wins: 0, losses: 0, pushes: 0, dollars: 0 }
    row.picks += 1
    if (p.result === 'win') {
      row.wins += 1
      row.dollars += WIN_PAYOUT
    } else if (p.result === 'loss') {
      row.losses += 1
      row.dollars -= STAKE
    } else if (p.result === 'push') {
      row.pushes += 1
    }
    byTeam.set(p.teamAbbr, row)
  }
  return [...byTeam.values()]
}

/** Most-picked teams first, then most wins, then alphabetical. */
export function teamsByPicks(picks: TeamPick[]): TeamTallyRow[] {
  return tallyTeams(picks).sort((a, b) => b.picks - a.picks || b.wins - a.wins || a.abbr.localeCompare(b.abbr))
}

/** Biggest theoretical money-makers first, biggest losers last. */
export function teamsByMoney(picks: TeamPick[]): TeamTallyRow[] {
  return tallyTeams(picks).sort(
    (a, b) => b.dollars - a.dollars || b.picks - a.picks || a.abbr.localeCompare(b.abbr)
  )
}
