import { weeklyPoints } from './grading'
import type { StandingsPickRow } from './standings'

/** Picks each player makes in a week. */
const PICKS_PER_WEEK = 3
/** Places the pool pays out: 1st, 2nd and 3rd. */
export const PAID_PLACES = 3
/** Simulated seasons per page render: enough that the odds hold steady to about a tenth of a percent. */
export const DEFAULT_RUNS = 20_000

export interface SeasonSimInput {
  /** Every pick of the season, graded or not. */
  picks: StandingsPickRow[]
  /** The week players are picking now. */
  currentWeek: number
  /** The current week still has games that haven't kicked off, so a player short of 3 picks can still make them. */
  currentWeekOpen: boolean
  /** Last week of the regular season (the pool ends with it). */
  lastWeek: number
  runs?: number
  /** Fixed seed for repeatable runs; defaults to one derived from the picks, so a page refresh shows the same odds. */
  seed?: number
}

export interface SeasonSimRow {
  userId: number
  displayName: string
  /** Points and wins banked so far (pending picks count for nothing yet). */
  points: number
  wins: number
  /** Graded picks behind the win rate (wins, losses and pushes; voids don't count). */
  graded: number
  /** Share of graded picks that won: the chance each simulated pick covers. */
  winRate: number
  /** Picks still to be decided: pending ones plus every pick of the weeks left. */
  remainingPicks: number
  /** Points if every remaining pick wins, parlays included. */
  maxPoints: number
  /** Mean final points across the simulated seasons. */
  projectedPoints: number
  /** Chance of finishing 1st, 2nd and 3rd; players tied on points and wins split the places they span. */
  placeChances: number[]
  /** Chance of finishing 1st (`placeChances[0]`). */
  titleChance: number
  /** Best finish still mathematically possible: 1 + players whose banked total already beats this player winning out. */
  bestPlace: number
  /** Out of the money: can't reach a paid place even by winning every remaining pick. */
  eliminated: boolean
}

/** A week whose outcome isn't settled yet: some wins already banked, some picks still to draw. */
interface OpenWeek {
  knownWins: number
  draws: number
}

interface PlayerModel {
  row: SeasonSimRow
  settledPoints: number
  settledWins: number
  open: OpenWeek[]
}

/**
 * Monte Carlo of the rest of the season. Every undecided pick — pending ones this week and
 * three a week for every week left — covers with that player's own season win rate, the
 * parlay bonus applies to any week that reaches 3 wins, and each finish is ranked as the
 * standings rank: points, then wins. Tallies the chance of each paid place. Pure and seeded, so the same picks give the same odds.
 */
export function simulateSeason(input: SeasonSimInput): SeasonSimRow[] {
  const runs = input.runs ?? DEFAULT_RUNS
  const players = buildModels(input)
  if (players.length === 0) return []

  const random = mulberry32(input.seed ?? seedFrom(input.picks))
  const n = players.length
  const totals = new Float64Array(n)
  const places = Array.from({ length: PAID_PLACES }, () => new Float64Array(n))
  const points = new Int32Array(n)
  const wins = new Int32Array(n)
  const order = Array.from({ length: n }, (_, i) => i)
  const ahead = (a: number, b: number) => points[b] - points[a] || wins[b] - wins[a]

  for (let run = 0; run < runs; run++) {
    for (let i = 0; i < n; i++) {
      const m = players[i]
      let pts = m.settledPoints
      let w = m.settledWins
      for (const week of m.open) {
        let k = week.knownWins
        for (let d = 0; d < week.draws; d++) if (random() < m.row.winRate) k++
        pts += k + (k === PICKS_PER_WEEK ? 1 : 0)
        w += k
      }
      points[i] = pts
      wins[i] = w
      totals[i] += pts
    }
    // Hand out the paid places. A group tied on points and wins shares every place it
    // spans: two tied for 2nd each get half of 2nd and half of 3rd.
    order.sort(ahead)
    for (let start = 0; start < PAID_PLACES && start < n; ) {
      let end = start + 1
      while (end < n && ahead(order[start], order[end]) === 0) end++
      const share = 1 / (end - start)
      for (let place = start; place < Math.min(end, PAID_PLACES); place++) {
        for (let j = start; j < end; j++) places[place][order[j]] += share
      }
      start = end
    }
  }

  return players
    .map((m, i) => {
      const maxWins = m.row.wins + m.row.remainingPicks
      // Players whose banked total already beats this player's best possible finish.
      const surelyAhead = players.filter(
        (o) => o.row.points > m.row.maxPoints || (o.row.points === m.row.maxPoints && o.row.wins > maxWins)
      ).length
      const placeChances = places.map((p) => p[i] / runs)
      return {
        ...m.row,
        projectedPoints: totals[i] / runs,
        placeChances,
        titleChance: placeChances[0],
        bestPlace: surelyAhead + 1,
        eliminated: surelyAhead >= PAID_PLACES,
      }
    })
    .sort(
      (a, b) =>
        b.placeChances[0] - a.placeChances[0] ||
        b.placeChances[1] - a.placeChances[1] ||
        b.placeChances[2] - a.placeChances[2] ||
        b.projectedPoints - a.projectedPoints ||
        a.displayName.localeCompare(b.displayName)
    )
}

function buildModels({ picks, currentWeek, currentWeekOpen, lastWeek }: SeasonSimInput): PlayerModel[] {
  const byPlayer = new Map<number, { displayName: string; weeks: Map<number, StandingsPickRow['result'][]> }>()
  for (const p of picks) {
    const entry = byPlayer.get(p.userId) ?? { displayName: p.displayName, weeks: new Map() }
    byPlayer.set(p.userId, entry)
    const results = entry.weeks.get(p.week) ?? []
    entry.weeks.set(p.week, results)
    results.push(p.result)
  }

  const futureWeeks = Math.max(0, lastWeek - currentWeek)
  const models: PlayerModel[] = []
  for (const [userId, { displayName, weeks }] of byPlayer) {
    let points = 0
    let wins = 0
    let graded = 0
    let settledPoints = 0
    let settledWins = 0
    const open: OpenWeek[] = []

    if (currentWeekOpen && !weeks.has(currentWeek)) weeks.set(currentWeek, [])
    for (const [week, results] of weeks) {
      const weekWins = results.filter((r) => r === 'win').length
      graded += results.filter((r) => r === 'win' || r === 'loss' || r === 'push').length
      points += weeklyPoints(results).points
      wins += weekWins

      let draws = results.filter((r) => r === 'pending').length
      if (week === currentWeek && currentWeekOpen) {
        const made = results.filter((r) => r !== 'void').length
        draws += Math.max(0, PICKS_PER_WEEK - made)
      }
      if (draws > 0) {
        open.push({ knownWins: weekWins, draws })
      } else {
        settledPoints += weeklyPoints(results).points
        settledWins += weekWins
      }
    }
    for (let i = 0; i < futureWeeks; i++) open.push({ knownWins: 0, draws: PICKS_PER_WEEK })

    // No graded picks yet: a coin flip against the spread.
    const winRate = graded === 0 ? 0.5 : wins / graded
    const remainingPicks = open.reduce((n, w) => n + w.draws, 0)
    const maxPoints =
      settledPoints +
      open.reduce((n, w) => {
        const k = w.knownWins + w.draws
        return n + k + (k === PICKS_PER_WEEK ? 1 : 0)
      }, 0)

    models.push({
      settledPoints,
      settledWins,
      open,
      row: {
        userId,
        displayName,
        points,
        wins,
        graded,
        winRate,
        remainingPicks,
        maxPoints,
        projectedPoints: points,
        placeChances: [],
        titleChance: 0,
        bestPlace: 1,
        eliminated: false,
      },
    })
  }
  // Fixed order, so each player draws the same random stream however the picks arrived.
  return models.sort((a, b) => a.row.userId - b.row.userId)
}

/** Small, fast, seedable PRNG — plenty for a pick'em simulation. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** FNV-1a over the picks, order-independent so query order can't change the odds. */
function seedFrom(picks: StandingsPickRow[]): number {
  const keys = picks.map((p) => `${p.userId}:${p.week}:${p.result}`).sort()
  let h = 0x811c9dc5
  for (const key of keys) {
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i)
      h = Math.imul(h, 0x01000193)
    }
  }
  return h >>> 0
}
