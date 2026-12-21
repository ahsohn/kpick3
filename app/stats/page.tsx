import { requireUser } from '@/lib/auth/session'
import {
  getCurrentSeason,
  getCurrentWeek,
  getRevealedSeasonPicks,
  getStandingsRows,
  hasUnstartedGames,
} from '@/lib/picks/queries'
import { simulateSeason, DEFAULT_RUNS, type SeasonSimRow } from '@/lib/picks/season-sim'
import { REGULAR_SEASON_WEEKS } from '@/lib/survivor/logic'
import { settleFinalsOnVisit } from '@/lib/espn/settle'
import { commonPickPairs } from '@/lib/picks/pairs'
import { uniquePicks } from '@/lib/picks/unique-picks'
import { favoriteTeams, type FavoriteTeamRow } from '@/lib/picks/favorite-teams'
import { TeamLogo } from '@/components/TeamLogo'
import { coverMargins, favoritesAndDogs, spreadTotals } from '@/lib/picks/tendencies'
import { teamsByMoney, teamsByPicks, type TeamTallyRow } from '@/lib/picks/team-stats'
import { formatDollars, STAKE } from '@/lib/picks/week-summary'
import { Shell } from '@/components/Shell'

export const dynamic = 'force-dynamic'

const TOP_PAIRS = 15
const TOP_LOYAL = 15
const headerCell = 'text-[11px] font-bold tracking-[.1em] text-muted'
/** Beating the Number: rank · player · net on phones; best and worst get their own columns from `sm` up. */
const marginCols = 'grid-cols-[32px_1fr_64px] sm:grid-cols-[40px_1fr_72px_72px_84px]'
const marginPad = 'px-3.5 sm:px-[18px]'
/** Lone wolf picks: rank · player · record on those picks · unique count. */
const uniqueCols = 'grid-cols-[32px_1fr_64px_56px] sm:grid-cols-[40px_1fr_88px_72px]'
/** Payout odds: rank · player · 1st · 2nd · 3rd on phones; banked and projected points get columns from `sm` up. */
const oddsCols = 'grid-cols-[24px_1fr_50px_50px_50px] sm:grid-cols-[40px_1fr_56px_56px_76px_76px_76px]'
const PLACES = [
  { label: '1ST', text: 'text-gold', bg: 'bg-gold' },
  { label: '2ND', text: 'text-silver', bg: 'bg-silver' },
  { label: '3RD', text: 'text-bronze', bg: 'bg-bronze' },
]

export default async function StatsPage() {
  const user = await requireUser()
  // Grade any newly-final games first, so the payout odds start from the latest results.
  await settleFinalsOnVisit()
  const season = await getCurrentSeason()
  const currentWeek = season ? await getCurrentWeek(season) : null
  const odds =
    season && currentWeek
      ? simulateSeason({
          picks: await getStandingsRows(season),
          currentWeek,
          currentWeekOpen: await hasUnstartedGames(season, currentWeek),
          lastWeek: REGULAR_SEASON_WEEKS,
        })
      : []
  const revealed = season ? await getRevealedSeasonPicks(season) : []
  const pairs = commonPickPairs(revealed).slice(0, TOP_PAIRS)
  const loners = uniquePicks(revealed)
  const loyal = favoriteTeams(revealed).slice(0, TOP_LOYAL)
  const against = revealed.map((p) => ({ ...p, teamAbbr: p.opponentAbbr, teamLogo: p.opponentLogo }))
  const faded = favoriteTeams(against).slice(0, TOP_LOYAL)
  const mostPicked = teamsByPicks(revealed)
  const mostFaded = teamsByPicks(against)
  const teamMoney = teamsByMoney(revealed)
  const favDog = favoritesAndDogs(revealed)
  const totals = spreadTotals(revealed)
  const maxTotal = totals[0]?.total ?? 0
  const margins = coverMargins(revealed)

  return (
    <Shell user={user} week={currentWeek}>
      <div className="mx-auto max-w-[900px] px-7 pb-10 pt-6 max-lg:px-3.5">
        <PayoutOdds rows={odds} viewerId={user.id} />

        <StatSection title="MOST PICKS IN COMMON" helper="Revealed picks only · same team, same game">
          {pairs.length === 0 ? (
            <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">
              No two players have a revealed pick in common yet.
            </p>
          ) : (
            <div className="overflow-hidden rounded-[14px] border border-card bg-surface">
              <div className="grid grid-cols-[40px_1fr_72px] border-b border-control bg-surface-2 px-[18px] py-3">
                <span className="text-[11px] font-bold tracking-[.1em] text-muted">#</span>
                <span className="text-[11px] font-bold tracking-[.1em] text-muted">PLAYERS</span>
                <span className="text-right text-[11px] font-bold tracking-[.1em] text-muted">SHARED</span>
              </div>
              {pairs.map((p, i) => {
                const you = p.a.userId === user.id || p.b.userId === user.id
                const name = (who: typeof p.a) => (
                  <span className={who.userId === user.id ? 'font-extrabold text-accent-text' : 'font-semibold text-ink'}>
                    {who.displayName}
                  </span>
                )
                return (
                  <div
                    key={`${p.a.userId}-${p.b.userId}`}
                    className={`grid grid-cols-[40px_1fr_72px] items-center border-b border-hairline px-[18px] py-3 last:border-b-0 ${
                      you ? 'bg-accent/5' : ''
                    }`}
                  >
                    <span className="text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[14px]">
                      {name(p.a)}
                      <span className="text-muted">&amp;</span>
                      {name(p.b)}
                      <span className="text-xs text-placeholder">
                        of {Math.min(p.a.picks, p.b.picks)} possible
                      </span>
                    </span>
                    <span className="text-right text-[17px] font-extrabold tabular-nums">{p.shared}</span>
                  </div>
                )
              })}
            </div>
          )}
        </StatSection>

        <StatSection title="LONE WOLF PICKS" helper="Sides of a game no one else took · revealed picks only">
          {loners.length === 0 ? (
            <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">No revealed picks yet.</p>
          ) : (
            <div className="overflow-hidden rounded-[14px] border border-card bg-surface">
              <div className={`grid border-b border-control bg-surface-2 py-3 ${uniqueCols} ${marginPad}`}>
                <span className={headerCell}>#</span>
                <span className={headerCell}>PLAYER</span>
                <span className={`${headerCell} text-right`}>WON</span>
                <span className={`${headerCell} text-right`}>SOLO</span>
              </div>
              {loners.map((r, i) => {
                const you = r.userId === user.id
                const pct = r.picks === 0 ? 0 : Math.round((100 * r.unique) / r.picks)
                return (
                  <div
                    key={r.userId}
                    className={`grid items-center border-b border-hairline py-3 last:border-b-0 ${uniqueCols} ${marginPad} ${
                      you ? 'bg-accent/5' : ''
                    } ${r.unique === 0 ? 'opacity-50' : ''}`}
                  >
                    <span className="text-sm font-bold tabular-nums text-muted">{r.unique > 0 ? i + 1 : '–'}</span>
                    <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                      <span
                        className={`truncate text-[14px] ${you ? 'font-extrabold text-accent-text' : 'font-semibold text-ink'}`}
                      >
                        {r.displayName}
                      </span>
                      <span className="whitespace-nowrap text-xs tabular-nums text-placeholder">
                        {pct}% of {r.picks} pick{r.picks === 1 ? '' : 's'}
                      </span>
                    </span>
                    <RecordCell picks={r.unique} wins={r.uniqueWins} />
                    <span className="text-right text-[17px] font-extrabold tabular-nums">{r.unique}</span>
                  </div>
                )
              })}
            </div>
          )}
        </StatSection>

        <LoyaltyTable
          title="TEAM LOYALTY"
          helper="Each player’s most-picked team · picked at least twice"
          rows={loyal}
          viewerId={user.id}
        />

        <LoyaltyTable
          title="NO FAITH"
          helper="The team each player keeps betting against · at least twice"
          rows={faded}
          viewerId={user.id}
        />

        <StatSection title="FAVORITES & DOGS" helper="Laying points vs. taking them · record as wins/picks">
          {favDog.length === 0 ? (
            <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">No revealed picks yet.</p>
          ) : (
            <div className="overflow-hidden rounded-[14px] border border-card bg-surface">
              <div className="grid grid-cols-[1fr_88px_88px_64px] border-b border-control bg-surface-2 px-[18px] py-3">
                <span className={headerCell}>PLAYER</span>
                <span className={`${headerCell} text-right`}>FAVS</span>
                <span className={`${headerCell} text-right`}>DOGS</span>
                <span className={`${headerCell} text-right`}>PK</span>
              </div>
              {favDog.map((r) => {
                const you = r.userId === user.id
                const sided = r.favorites.picks + r.dogs.picks
                const favPct = sided === 0 ? 0 : Math.round((100 * r.favorites.picks) / sided)
                return (
                  <div
                    key={r.userId}
                    className={`grid grid-cols-[1fr_88px_88px_64px] items-center border-b border-hairline px-[18px] py-3 last:border-b-0 ${
                      you ? 'bg-accent/5' : ''
                    }`}
                  >
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span
                        className={`truncate text-[14px] ${you ? 'font-extrabold text-accent-text' : 'font-semibold text-ink'}`}
                      >
                        {r.displayName}
                      </span>
                      <span className="whitespace-nowrap text-xs text-placeholder">{favPct}% chalk</span>
                    </span>
                    <RecordCell picks={r.favorites.picks} wins={r.favorites.wins} />
                    <RecordCell picks={r.dogs.picks} wins={r.dogs.wins} />
                    <span className="text-right text-[15px] font-bold tabular-nums text-muted">{r.pickems}</span>
                  </div>
                )
              })}
            </div>
          )}
        </StatSection>

        <StatSection title="POINTS ON THE LINE" helper="Sum of every locked line, ignoring sign · big numbers vs. small">
          {totals.length === 0 ? (
            <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">No revealed picks yet.</p>
          ) : (
            <div className="rounded-[14px] border border-card bg-surface px-[18px] py-4">
              <div className="flex flex-col gap-2.5">
                {totals.map((r) => {
                  const you = r.userId === user.id
                  const width = maxTotal === 0 ? 0 : (100 * r.total) / maxTotal
                  return (
                    <div
                      key={r.userId}
                      className="grid grid-cols-[minmax(90px,160px)_1fr_auto] items-center gap-3"
                      title={`${r.displayName}: ${trimNum(r.total)} points over ${r.picks} pick${r.picks === 1 ? '' : 's'}, ${trimNum(r.average)} per pick`}
                    >
                      <span
                        className={`truncate text-[13px] ${you ? 'font-extrabold text-accent-text' : 'font-semibold text-ink'}`}
                      >
                        {r.displayName}
                      </span>
                      <span className="h-3.5 w-full overflow-hidden rounded-r-[4px] bg-surface-2">
                        <span
                          className={`block h-full rounded-r-[4px] ${you ? 'bg-accent' : 'bg-accent/55'}`}
                          style={{ width: `${width}%` }}
                        />
                      </span>
                      <span className="whitespace-nowrap text-right text-[13px] tabular-nums">
                        <span className="font-extrabold">{trimNum(r.total)}</span>
                        <span className="ml-1.5 text-xs text-placeholder">{trimNum(r.average)} avg</span>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </StatSection>

        <StatSection title="BEATING THE NUMBER" helper="Points past the line, net · cover by 3 is +3, miss by 3 is −3">
          {margins.length === 0 ? (
            <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">No graded picks yet.</p>
          ) : (
            <div className="overflow-hidden rounded-[14px] border border-card bg-surface">
              <div
                className={`grid border-b border-control bg-surface-2 py-3 ${marginCols} ${marginPad}`}
              >
                <span className={headerCell}>#</span>
                <span className={headerCell}>PLAYER</span>
                <span className={`${headerCell} hidden text-right sm:block`}>BEST</span>
                <span className={`${headerCell} hidden text-right sm:block`}>WORST</span>
                <span className={`${headerCell} text-right`}>NET</span>
              </div>
              {margins.map((r, i) => {
                const you = r.userId === user.id
                const tone = r.total > 0 ? 'text-green' : r.total < 0 ? 'text-accent' : 'text-muted'
                return (
                  <div
                    key={r.userId}
                    className={`grid items-center border-b border-hairline py-3 last:border-b-0 ${marginCols} ${marginPad} ${
                      you ? 'bg-accent/5' : ''
                    }`}
                  >
                    <span className="text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                    <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                      <span
                        className={`truncate text-[14px] ${you ? 'font-extrabold text-accent-text' : 'font-semibold text-ink'}`}
                      >
                        {r.displayName}
                      </span>
                      <span className="text-xs tabular-nums text-placeholder sm:whitespace-nowrap">
                        {signed(r.average)} avg · {r.picks} pick{r.picks === 1 ? '' : 's'}
                        {/* Best / worst live here on phones, where their columns are hidden. */}
                        <span className="sm:hidden">
                          {' '}· {signed(r.best)} best · {signed(r.worst)} worst
                        </span>
                      </span>
                    </span>
                    <span className="hidden text-right text-[15px] font-bold tabular-nums text-muted sm:block">
                      {signed(r.best)}
                    </span>
                    <span className="hidden text-right text-[15px] font-bold tabular-nums text-muted sm:block">
                      {signed(r.worst)}
                    </span>
                    <span className={`text-right text-[17px] font-extrabold tabular-nums ${tone}`}>{signed(r.total)}</span>
                  </div>
                )
              })}
            </div>
          )}
        </StatSection>

        <TeamTable
          title="MOST PICKED TEAMS"
          helper="Every revealed pick on each team · record as W–L–P"
          rows={mostPicked}
          metric="picks"
        />

        <TeamTable
          title="MOST PICKED AGAINST"
          helper="Every revealed pick against each team · record is the pickers’"
          rows={mostFaded}
          metric="picks"
        />

        <TeamTable
          title="MONEY MAKERS"
          helper={`Net if every pick on a team were a $${STAKE} bet at -110`}
          rows={teamMoney}
          metric="dollars"
        />
      </div>
    </Shell>
  )
}

/** Monte Carlo odds of finishing in each paid place. */
function PayoutOdds({ rows, viewerId }: { rows: SeasonSimRow[]; viewerId: number }) {
  const remaining = Math.max(0, ...rows.map((r) => r.remainingPicks))
  return (
    <StatSection
      title="PAYOUT ODDS"
      helper={`${DEFAULT_RUNS.toLocaleString('en-US')} simulated finishes · each pick covers at the player’s win rate`}
    >
      {rows.length === 0 ? (
        <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">No picks yet.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-[14px] border border-card bg-surface">
            <div className={`grid border-b border-control bg-surface-2 py-3 ${oddsCols} ${marginPad}`}>
              <span className={headerCell}>#</span>
              <span className={headerCell}>PLAYER</span>
              <span className={`${headerCell} hidden text-right sm:block`}>NOW</span>
              <span className={`${headerCell} hidden text-right sm:block`}>PROJ</span>
              {PLACES.map((place) => (
                <span key={place.label} className={`${headerCell} text-right`}>
                  <span className={place.text}>{place.label}</span>
                </span>
              ))}
            </div>
            {rows.map((r, i) => {
              const you = r.userId === viewerId
              return (
                <div
                  key={r.userId}
                  className={`grid items-center border-b border-hairline py-3 last:border-b-0 ${oddsCols} ${marginPad} ${
                    you ? 'bg-accent/5' : ''
                  } ${r.eliminated ? 'opacity-50' : ''}`}
                >
                  <span className="text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                      <span
                        className={`truncate text-[14px] ${you ? 'font-extrabold text-accent-text' : 'font-semibold text-ink'}`}
                      >
                        {r.displayName}
                      </span>
                      <span className="text-xs tabular-nums text-placeholder sm:whitespace-nowrap">
                        {Math.round(100 * r.winRate)}% picks · max {r.maxPoints}
                        {/* Banked and projected points live here on phones, where their columns are hidden. */}
                        <span className="sm:hidden">
                          {' '}· {r.points} now · {r.projectedPoints.toFixed(1)} proj
                        </span>
                      </span>
                    </span>
                    {/* Stacked 1st / 2nd / 3rd: the whole bar is the chance of finishing in the money. */}
                    <span className="flex h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-surface-2">
                      {PLACES.map((place, k) => (
                        <span
                          key={place.label}
                          className={`block h-full ${place.bg}`}
                          style={{ width: `${100 * r.placeChances[k]}%` }}
                        />
                      ))}
                    </span>
                  </span>
                  <span className="hidden text-right text-[15px] font-bold tabular-nums text-muted sm:block">
                    {r.points}
                  </span>
                  <span className="hidden text-right text-[15px] font-bold tabular-nums text-muted sm:block">
                    {r.projectedPoints.toFixed(1)}
                  </span>
                  {PLACES.map((place, k) => (
                    <span
                      key={place.label}
                      className={`text-right tabular-nums ${
                        k === 0 ? 'text-[15px] font-extrabold sm:text-[16px]' : 'text-[13px] font-bold text-ink-2 sm:text-[14px]'
                      }`}
                    >
                      {r.bestPlace > k + 1 ? <span className="text-placeholder">—</span> : percent(r.placeChances[k])}
                    </span>
                  ))}
                </div>
              )
            })}
          </div>
          <p className="mt-3 text-center text-xs text-muted">
            {remaining === 0
              ? 'Season’s over · no picks left to play'
              : `Through week ${REGULAR_SEASON_WEEKS} · pushes count as misses · ties split the places they span · — is out of reach even by winning out`}
          </p>
        </>
      )}
    </StatSection>
  )
}

/** 0.4231 → "42.3%", tiny → "<0.1%", near-certain → ">99.9%". Only called for places still in reach, so never "0%". */
function percent(p: number): string {
  if (p >= 1) return '100%'
  if (p < 0.001) return '<0.1%'
  if (p > 0.999) return '>99.9%'
  return `${(100 * p).toFixed(1)}%`
}

function LoyaltyTable({
  title,
  helper,
  rows,
  viewerId,
}: {
  title: string
  helper: string
  rows: FavoriteTeamRow[]
  viewerId: number
}) {
  return (
    <StatSection title={title} helper={helper}>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">
          Nothing yet — a team has to be picked at least twice to count.
        </p>
      ) : (
        <div className="overflow-hidden rounded-[14px] border border-card bg-surface">
          <div className="grid grid-cols-[40px_1fr_1fr_72px_80px] border-b border-control bg-surface-2 px-[18px] py-3">
            <span className={headerCell}>#</span>
            <span className={headerCell}>PLAYER</span>
            <span className={headerCell}>TEAM</span>
            <span className={`${headerCell} text-right`}>TIMES</span>
            <span className={`${headerCell} text-right`}>CORRECT</span>
          </div>
          {rows.map((r, i) => {
            const you = r.userId === viewerId
            return (
              <div
                key={r.userId}
                className={`grid grid-cols-[40px_1fr_1fr_72px_80px] items-center border-b border-hairline px-[18px] py-3 last:border-b-0 ${
                  you ? 'bg-accent/5' : ''
                }`}
              >
                <span className="text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                <span
                  className={`truncate text-[14px] ${you ? 'font-extrabold text-accent-text' : 'font-semibold text-ink'}`}
                >
                  {r.displayName}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {r.teams.map((t) => (
                    <span key={t.abbr} className="flex items-center gap-1.5 text-[13px] font-bold">
                      <TeamLogo src={t.logo} abbr={t.abbr} size={22} />
                      {t.abbr}
                    </span>
                  ))}
                </span>
                <span className="text-right text-[17px] font-extrabold tabular-nums">{r.count}</span>
                <span className="flex flex-col items-end text-[15px] font-bold tabular-nums text-muted">
                  {r.teams.map((t) => (
                    <span key={t.abbr}>
                      {t.wins}
                      <span className="text-xs font-semibold text-placeholder">/{r.count}</span>
                    </span>
                  ))}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </StatSection>
  )
}

/** A stat block that starts collapsed — tap the header to open it. */
function StatSection({ title, helper, children }: { title: string; helper: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-hairline">
      <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 py-4 [&::-webkit-details-marker]:hidden">
        <span className="flex items-baseline gap-2">
          <svg
            viewBox="0 0 10 10"
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 fill-current text-muted transition-transform group-open:rotate-90"
          >
            <path d="M2 0.5 8.5 5 2 9.5z" />
          </svg>
          <h2 className="text-[15px] font-extrabold tracking-[.06em]">{title}</h2>
        </span>
        <span className="text-right text-xs text-muted">{helper}</span>
      </summary>
      <div className="pb-6">{children}</div>
    </details>
  )
}

/** Pool-wide per-team table, ranked by pick count or by theoretical dollars. */
function TeamTable({
  title,
  helper,
  rows,
  metric,
}: {
  title: string
  helper: string
  rows: TeamTallyRow[]
  metric: 'picks' | 'dollars'
}) {
  const cols = 'grid-cols-[40px_1fr_96px_88px]'
  return (
    <StatSection title={title} helper={helper}>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-card bg-surface p-8 text-center text-muted">No revealed picks yet.</p>
      ) : (
        <div className="overflow-hidden rounded-[14px] border border-card bg-surface">
          <div className={`grid ${cols} border-b border-control bg-surface-2 px-[18px] py-3`}>
            <span className={headerCell}>#</span>
            <span className={headerCell}>TEAM</span>
            <span className={`${headerCell} text-right`}>RECORD</span>
            <span className={`${headerCell} text-right`}>{metric === 'picks' ? 'PICKS' : 'NET'}</span>
          </div>
          {rows.map((r, i) => (
            <div
              key={r.abbr}
              className={`grid ${cols} items-center border-b border-hairline px-[18px] py-3 last:border-b-0`}
            >
              <span className="text-sm font-bold tabular-nums text-muted">{i + 1}</span>
              <span className="flex items-center gap-2 text-[14px] font-bold">
                <TeamLogo src={r.logo} abbr={r.abbr} size={22} />
                {r.abbr}
              </span>
              <span className="text-right text-[14px] font-semibold tabular-nums text-muted">
                {r.wins}–{r.losses}–{r.pushes}
              </span>
              {metric === 'picks' ? (
                <span className="text-right text-[17px] font-extrabold tabular-nums">{r.picks}</span>
              ) : (
                <span
                  className={`text-right text-[15px] font-extrabold tabular-nums ${
                    r.dollars > 0.5 ? 'text-green' : r.dollars < -0.5 ? 'text-accent' : 'text-ink'
                  }`}
                >
                  {formatDollars(r.dollars)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </StatSection>
  )
}

/** "3/5" — wins over picks, muted when there are no picks at all. */
function RecordCell({ picks, wins }: { picks: number; wins: number }) {
  if (picks === 0) return <span className="text-right text-sm text-placeholder">—</span>
  return (
    <span className="text-right text-[15px] font-bold tabular-nums">
      {wins}
      <span className="text-xs font-semibold text-placeholder">/{picks}</span>
    </span>
  )
}

/** 23.5 → "23.5", 24 → "24", 11.75 → "11.8" */
function trimNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '')
}

/** 3 → "+3", -2.5 → "−2.5", 0 → "0" */
function signed(n: number): string {
  const rounded = Number(trimNum(Math.abs(n)))
  if (rounded === 0) return '0'
  return (n > 0 ? '+' : '−') + trimNum(rounded)
}
