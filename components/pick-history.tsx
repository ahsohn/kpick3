import type { Game } from '@/lib/db/schema'
import { formatKickoff } from '@/lib/format'

/** Season tile on My Picks and player history: label over a big number. */
export function StatTile({ label, value, amber }: { label: string; value: string; amber?: boolean }) {
  return (
    <div className="flex-1 rounded-xl border border-card bg-surface px-[18px] py-3.5">
      <div className="text-[11px] font-bold tracking-[.12em] text-muted">{label}</div>
      <div className={`text-[26px] font-extrabold tabular-nums ${amber ? 'text-amber' : ''}`}>{value}</div>
    </div>
  )
}

/** The matchup line under a pick: "BUF @ KC · Final 24–27", the live status, or the kickoff. */
export function pickDetail(game: Game): string {
  const started = game.statusState !== 'pre'
  const score =
    started && game.homeScore !== null && game.awayScore !== null ? `${game.awayScore}–${game.homeScore}` : null
  const matchup = `${game.awayTeamAbbr} @ ${game.homeTeamAbbr}`
  if (game.completed) return `${matchup} · Final ${score ?? ''}`
  if (game.statusState === 'in') return `${matchup} · ${game.statusDetail ?? 'Live'}${score ? ` · ${score}` : ''}`
  return `${matchup} · ${formatKickoff(game.kickoff)}`
}
