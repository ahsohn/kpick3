import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { and, asc, desc, eq } from 'drizzle-orm'
import { requireUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { games, picks, users } from '@/lib/db/schema'
import { Shell } from '@/components/Shell'
import { ResultBadge } from '@/components/ResultBadge'
import { StatTile, pickDetail } from '@/components/pick-history'
import { getCurrentSeason, getCurrentWeek } from '@/lib/picks/queries'
import { weeklyPoints, type PickResult } from '@/lib/picks/grading'
import { historyTotals, historyWeeks } from '@/lib/picks/history'
import { formatSpread } from '@/lib/format'
import { liveCover, LIVE_COVER_COLOR, LIVE_COVER_LABEL } from '@/lib/picks/live-cover'
import { settleFinalsOnVisit } from '@/lib/espn/settle'

export const dynamic = 'force-dynamic'

/** One player's Pick 3 season, as the rest of the pool may see it: picks appear at kickoff. */
export default async function PlayerHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const id = Number((await params).id)
  if (!Number.isInteger(id)) notFound()
  // Your own history, with pending picks and remove buttons, lives on My Picks.
  if (id === user.id) redirect('/my-picks')

  const [player] = await db
    .select({ id: users.id, displayName: users.displayName })
    .from(users)
    .where(eq(users.id, id))
  if (!player) notFound()

  // Grade any newly-final games before reading picks.
  await settleFinalsOnVisit()
  const season = await getCurrentSeason()
  const currentWeek = season ? await getCurrentWeek(season) : null

  // Every pick is read here, but historyWeeks keeps only those whose game has kicked off;
  // the rest are counted, never rendered.
  const rows = season
    ? await db
        .select({ pick: picks, game: games })
        .from(picks)
        .innerJoin(games, eq(games.id, picks.gameId))
        .where(and(eq(picks.userId, id), eq(picks.season, season)))
        .orderBy(desc(picks.week), asc(games.kickoff), asc(games.id))
    : []
  const weeks = historyWeeks(rows, new Date())
  const totals = historyTotals(weeks)

  return (
    <Shell user={user} week={currentWeek}>
      <div className="mx-auto flex max-w-[840px] flex-col gap-3.5 px-7 pb-10 pt-6 max-lg:px-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="truncate text-[22px] font-extrabold">{player.displayName}</h1>
          <Link href="/standings" className="shrink-0 text-xs font-bold text-muted hover:text-ink">
            ← Standings
          </Link>
        </div>

        {weeks.length === 0 ? (
          <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">
            No picks this season yet.
          </p>
        ) : (
          <>
            <div className="mb-1.5 flex gap-3.5 max-sm:flex-col">
              <StatTile label="SEASON POINTS" value={String(totals.points)} />
              <StatTile label="RECORD (ATS)" value={`${totals.wins}–${totals.losses}–${totals.pushes}`} />
              <StatTile
                label="PARLAYS"
                value={totals.parlays > 0 ? `${totals.parlays} ★` : '0'}
                amber={totals.parlays > 0}
              />
            </div>

            {weeks.map(({ week, picks: weekRows, hidden }) => {
              const results = weekRows.map((r) => r.pick.result as PickResult)
              const { points, parlay } = weeklyPoints(results)
              const pending = results.filter((r) => r === 'pending').length + hidden
              return (
                <section key={week} className="rounded-xl border border-card bg-surface px-5 py-[18px]">
                  <div className="mb-3 flex items-baseline justify-between">
                    <span className="text-base font-extrabold tracking-[.06em] text-accent">WEEK {week}</span>
                    {pending === 0 ? (
                      <span className={`text-xs font-extrabold ${parlay ? 'text-amber' : 'text-muted'}`}>
                        {points} PT{points === 1 ? '' : 'S'}
                        {parlay && ' · PARLAY ★ +1'}
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-muted">{pending} pending</span>
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    {weekRows.map(({ pick, game }) => {
                      const teamName = pick.side === 'home' ? game.homeTeamName : game.awayTeamName
                      const cover =
                        pick.result === 'pending' && game.statusState === 'in'
                          ? liveCover(pick.side as 'home' | 'away', pick.lockedSpread, game.homeScore, game.awayScore)
                          : null
                      return (
                        <div
                          key={pick.id}
                          className="flex items-center justify-between gap-3 rounded-[10px] bg-surface-3 px-3.5 py-3"
                        >
                          <div>
                            <span className="text-sm font-bold">
                              {teamName} {formatSpread(pick.lockedSpread)}
                            </span>
                            <div className="mt-0.5 text-xs text-muted">{pickDetail(game)}</div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <ResultBadge result={pick.result as PickResult} />
                            {cover && (
                              <span className={`text-[10px] font-extrabold tracking-[.08em] ${LIVE_COVER_COLOR[cover]}`}>
                                {LIVE_COVER_LABEL[cover]}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                    {hidden > 0 && (
                      <div className="rounded-[10px] border border-dashed border-strong p-3.5 text-center text-xs text-muted">
                        {hidden} pick{hidden === 1 ? '' : 's'} hidden until kickoff
                      </div>
                    )}
                  </div>
                </section>
              )
            })}
          </>
        )}
      </div>
    </Shell>
  )
}
