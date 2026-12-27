import {
  DEFAULT_RESET_SCORE,
  ELO_PER_MATCH,
  GUEST_NAME,
  MAX_SCORE,
  MIN_SCORE,
  OFFLINE_PENALTY,
  isGuestId,
} from '@/domain/constants'
import { t } from '@/i18n'
import type {
  BatchPlayerEntry,
  BatchSession,
  BatchSessionChange,
  EloReset,
  MatchRecord,
  Player,
  PlayerEloChange,
} from '@/domain/types'
import {
  formatDate,
  getQuarter,
  localDateToIso,
  parseLocalDate,
  toLocalDateString,
  toLocalMonthString,
} from './format'

const round2 = (n: number) => Math.round(n * 100) / 100

const clampScore = (score: number): number => {
  let next = round2(score)
  if (MIN_SCORE !== null) next = Math.max(MIN_SCORE, next)
  if (MAX_SCORE !== null) next = Math.min(MAX_SCORE, next)
  return next
}

/** Return the most recent Elo reset checkpoint (largest `reset_date`, tie-break `created_at` desc). */
export const getLatestEloReset = (eloResets: EloReset[] = []): EloReset | null => {
  if (eloResets.length === 0) return null
  return [...eloResets].sort(
    (a, b) =>
      b.reset_date.localeCompare(a.reset_date) || b.created_at.localeCompare(a.created_at),
  )[0]!
}

/** Preview the Elo delta for a single batch entry (no side effects). */
export const previewBatchElo = (entry: BatchPlayerEntry): number => {
  if (entry.offline) return -OFFLINE_PENALTY
  const losses = entry.games_played - entry.wins
  return round2(entry.wins * ELO_PER_MATCH - losses * ELO_PER_MATCH)
}

export interface BatchComputation {
  session: BatchSession
  /** New player snapshots (clones) with updated score/history/stats applied. */
  updatedPlayers: Player[]
}

/**
 * Pure batch-session calculation. Given current players and the form entries,
 * returns the resulting session record plus updated (cloned) player states.
 *
 * Non-offline entries are a *snapshot only* — their Elo/stats were already
 * applied individually when each match was recorded (see `computeMatchResult`),
 * so this must not re-apply them here (that would double-count). Only the
 * `offline` flat penalty is actually applied by this function, since offline
 * players have no match records of their own.
 */
export const computeBatchSession = (
  players: Player[],
  entries: BatchPlayerEntry[],
  opts: {
    date: string
    note?: string
    seasonId?: string | null
    existingSession?: BatchSession | null
    latestReset?: EloReset | null
  },
): BatchComputation => {
  const sessionDate = localDateToIso(opts.date)
  const quarter = getQuarter(opts.date)
  const sessionId = opts.existingSession?._id ?? 'session_' + Date.now()
  const isBeforeReset = Boolean(opts.latestReset && opts.date < opts.latestReset.reset_date)
  const prevChangesByPlayer = new Map<string, BatchSessionChange>(
    (opts.existingSession?.changes ?? []).map((c) => [c.member_id, c]),
  )

  const changes: BatchSessionChange[] = []
  const updatedPlayers: Player[] = []
  const handledIds = new Set<string>()

  entries.forEach((entry) => {
    const source = players.find((p) => p._id === entry.player_id)
    if (!source) return
    handledIds.add(source._id)

    // Work on a clone so the input array stays untouched until committed.
    const player: Player = { ...source, history: [...source.history] }
    const prevChange = prevChangesByPlayer.get(player._id)
    const wasOffline = Boolean(prevChange?.offline)

    let eloGain: number
    let eloAfter = player.current_score

    if (isBeforeReset) {
      // Pre-reset sessions only record snapshot metadata; they must not mutate post-reset Elo.
      if (entry.offline) {
        eloGain = wasOffline && prevChange ? prevChange.elo_gain : -OFFLINE_PENALTY
        eloAfter = wasOffline && prevChange ? prevChange.elo_after : player.current_score
      } else {
        const losses = entry.games_played - entry.wins
        eloGain = round2(entry.wins * ELO_PER_MATCH - losses * ELO_PER_MATCH)
      }
    } else if (entry.offline) {
      if (wasOffline && prevChange) {
        // Already penalized offline in the existing session for this day — avoid double penalty.
        eloGain = prevChange.elo_gain
        eloAfter = prevChange.elo_after
      } else {
        const newScore = clampScore(player.current_score - OFFLINE_PENALTY)
        eloGain = round2(newScore - player.current_score)
        player.current_score = newScore
        player.history.push(newScore)
        eloAfter = newScore
      }
    } else {
      if (wasOffline && prevChange) {
        // Previously marked offline for this day and now unchecked — refund prior offline penalty.
        player.current_score = clampScore(player.current_score - prevChange.elo_gain)
        const historyIdx = player.history.lastIndexOf(prevChange.elo_after)
        if (historyIdx !== -1 && player.history.length > 1) {
          player.history.splice(historyIdx, 1)
        }
        eloAfter = player.current_score
      }
      // Already applied per-match; just snapshot the resulting figures.
      const losses = entry.games_played - entry.wins
      eloGain = round2(entry.wins * ELO_PER_MATCH - losses * ELO_PER_MATCH)
    }

    updatedPlayers.push(player)
    changes.push({
      member_id: player._id,
      name: player.name,
      games_played: entry.games_played,
      wins: entry.wins,
      offline: entry.offline,
      elo_gain: eloGain,
      elo_after: eloAfter,
    })
  })

  // If a previously-offline player was omitted from `entries`, reverse their offline penalty cleanly.
  if (!isBeforeReset) {
    prevChangesByPlayer.forEach((prevChange, memberId) => {
      if (!prevChange.offline || handledIds.has(memberId)) return
      const source = players.find((p) => p._id === memberId)
      if (!source) return

      const player: Player = { ...source, history: [...source.history] }
      player.current_score = clampScore(player.current_score - prevChange.elo_gain)
      const historyIdx = player.history.lastIndexOf(prevChange.elo_after)
      if (historyIdx !== -1 && player.history.length > 1) {
        player.history.splice(historyIdx, 1)
      }
      updatedPlayers.push(player)
    })
  }

  const session: BatchSession = {
    _id: sessionId,
    date: sessionDate,
    quarter,
    note: opts.note || t('errors.defaultSessionNote', { date: formatDate(opts.date) }),
    changes,
    season_id: opts.seasonId ?? null,
  }

  return { session, updatedPlayers }
}

/**
 * Reverses a previously-committed batch session. Only `offline` changes
 * actually mutated a player (a flat penalty with no match record behind it) —
 * non-offline changes are snapshots of matches that apply/reverse themselves
 * independently, so they're left untouched here.
 * Pure — callers commit the returned player snapshots via `players.saveAll`.
 */
export const reverseBatchSession = (
  players: Player[],
  session: BatchSession,
  eloResets: EloReset[] = [],
): Player[] => {
  const latestReset = getLatestEloReset(eloResets)
  if (latestReset && toLocalDateString(session.date) < latestReset.reset_date) {
    return []
  }

  const updatedPlayers: Player[] = []

  session.changes.forEach((change) => {
    if (!change.offline) return

    const source = players.find((p) => p._id === change.member_id)
    if (!source) return

    const player: Player = { ...source, history: [...source.history] }
    player.current_score = clampScore(player.current_score - change.elo_gain)

    const historyIdx = player.history.lastIndexOf(change.elo_after)
    if (historyIdx !== -1 && player.history.length > 1) player.history.splice(historyIdx, 1)

    updatedPlayers.push(player)
  })

  return updatedPlayers
}

export interface MatchComputation {
  match: MatchRecord
  /** New player snapshots (clones) with updated score/history/stats applied. */
  updatedPlayers: Player[]
  winners: PlayerEloChange[]
  losers: PlayerEloChange[]
  change: number
}

/**
 * Pure single-match calculation (singles or doubles). Winners gain
 * ELO_PER_MATCH, losers lose the same (optionally clamped by `MIN_SCORE`/`MAX_SCORE`,
 * currently disabled). Returns the match record plus updated (cloned) player states;
 * callers commit them.
 *
 * `winnerIds`/`loserIds` may include guest ("vãng lai") ids — walk-in players
 * who aren't tracked members. Guests are kept in the match record (by name)
 * for display, but never resolve to a `Player`, so they get no Elo/stat change.
 */
export const computeMatchResult = (
  players: Player[],
  winnerIds: string[],
  loserIds: string[],
  opts: {
    score: string
    playedAt: string
    sessionId: string | null
    eloChange?: number
    latestReset?: EloReset | null
  },
): MatchComputation => {
  const clone = (p: Player): Player => ({ ...p, history: [...p.history] })
  const resolveName = (id: string) => (isGuestId(id) ? GUEST_NAME : (players.find((p) => p._id === id)?.name ?? ''))
  const winnerPlayers = winnerIds
    .map((id) => players.find((p) => p._id === id))
    .filter((p): p is Player => Boolean(p))
    .map(clone)
  const loserPlayers = loserIds
    .map((id) => players.find((p) => p._id === id))
    .filter((p): p is Player => Boolean(p))
    .map(clone)

  const eloChange = opts.eloChange ?? ELO_PER_MATCH
  const isBeforeReset = Boolean(
    opts.latestReset && toLocalDateString(opts.playedAt) < opts.latestReset.reset_date,
  )

  const winners: PlayerEloChange[] = []
  const losers: PlayerEloChange[] = []

  // Apply Elo changes — each player gets the full change (not split)
  winnerPlayers.forEach((p) => {
    const oldElo = p.current_score
    if (!isBeforeReset) {
      p.current_score = clampScore(p.current_score + eloChange)
      p.history.push(p.current_score)
    }
    p.matches_played += 1
    p.wins += 1
    winners.push({ name: p.name, oldElo, newElo: p.current_score })
  })
  loserPlayers.forEach((p) => {
    const oldElo = p.current_score
    if (!isBeforeReset) {
      p.current_score = clampScore(p.current_score - eloChange)
      p.history.push(p.current_score)
    }
    p.matches_played += 1
    p.losses += 1
    losers.push({ name: p.name, oldElo, newElo: p.current_score })
  })

  const match: MatchRecord = {
    id: 'm_' + Date.now(),
    winner_ids: winnerIds,
    winner_names: winnerIds.map(resolveName),
    loser_ids: loserIds,
    loser_names: loserIds.map(resolveName),
    score: opts.score,
    elo_change: eloChange,
    played_at: opts.playedAt,
    session_id: opts.sessionId,
  }

  return {
    match,
    updatedPlayers: [...winnerPlayers, ...loserPlayers],
    winners,
    losers,
    change: eloChange,
  }
}

interface PlayerTimelineEvent {
  timestamp: number
  priority: number // 0 for 'reset' (always runs before matches/offline on the same day), 1 for match/offline
  orderKey: string
  day: string
  month: string
  kind: 'win' | 'loss' | 'offline' | 'reset'
  eloChange: number
  resetScore?: number
}

const getPlayerTimelineEvents = (
  playerId: string,
  matches: MatchRecord[],
  sessions: BatchSession[],
  eloResets: EloReset[] = [],
  playerCreatedAt?: string,
): PlayerTimelineEvent[] => {
  const events: PlayerTimelineEvent[] = []

  matches.forEach((m) => {
    const timestamp = new Date(m.played_at).getTime()
    const day = toLocalDateString(m.played_at)
    const month = toLocalMonthString(m.played_at)
    if (m.winner_ids.includes(playerId)) {
      events.push({
        timestamp,
        priority: 1,
        orderKey: m.id,
        day,
        month,
        kind: 'win',
        eloChange: m.elo_change,
      })
    } else if (m.loser_ids.includes(playerId)) {
      events.push({
        timestamp,
        priority: 1,
        orderKey: m.id,
        day,
        month,
        kind: 'loss',
        eloChange: m.elo_change,
      })
    }
  })

  sessions.forEach((s) => {
    const change = s.changes.find((c) => c.member_id === playerId && c.offline)
    if (!change) return
    events.push({
      timestamp: new Date(s.date).getTime(),
      priority: 1,
      orderKey: s._id,
      day: toLocalDateString(s.date),
      month: toLocalMonthString(s.date),
      kind: 'offline',
      eloChange: OFFLINE_PENALTY,
    })
  })

  const createdDay = playerCreatedAt ? toLocalDateString(playerCreatedAt) : null
  const earliestEventDay =
    events.length > 0
      ? events.reduce((min, ev) => (ev.day < min ? ev.day : min), events[0]!.day)
      : null

  eloResets.forEach((r) => {
    // Existing players (created on/before reset_date, or with matches/offline before it)
    // reset to `reset_score`; brand-new players added strictly after an old reset keep their custom `initial_score`.
    const appliesToPlayer =
      !createdDay ||
      createdDay <= r.reset_date ||
      (earliestEventDay !== null && earliestEventDay < r.reset_date)
    if (!appliesToPlayer) return

    events.push({
      timestamp: parseLocalDate(r.reset_date).getTime(),
      priority: 0,
      orderKey: r._id,
      day: r.reset_date,
      month: r.reset_date.slice(0, 7),
      kind: 'reset',
      eloChange: 0,
      resetScore: r.reset_score,
    })
  })

  return events.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.priority - b.priority ||
      a.timestamp - b.timestamp ||
      a.orderKey.localeCompare(b.orderKey),
  )
}

const replayEventsFrom = (startScore: number, events: PlayerTimelineEvent[]) => {
  let score = startScore
  let history = [startScore]
  let matchesPlayed = 0
  let wins = 0
  let losses = 0
  let offlineCount = 0
  let earnedDelta = 0

  events.forEach((ev) => {
    if (ev.kind === 'reset') {
      score = clampScore(ev.resetScore ?? DEFAULT_RESET_SCORE)
      history = [score]
      return
    }
    const prevScore = score
    if (ev.kind === 'win') {
      score = clampScore(score + ev.eloChange)
      matchesPlayed += 1
      wins += 1
    } else if (ev.kind === 'loss') {
      score = clampScore(score - ev.eloChange)
      matchesPlayed += 1
      losses += 1
    } else {
      score = clampScore(score - ev.eloChange)
      offlineCount += 1
    }
    earnedDelta = round2(earnedDelta + (score - prevScore))
    history.push(score)
  })

  return { score, history, matchesPlayed, wins, losses, offlineCount, earnedDelta }
}

export interface ReverseMatchContext {
  /** All matches still remaining AFTER removing the cancelled match. */
  remainingMatches?: MatchRecord[]
  /** All sessions (used to include offline penalty events during timeline replay). */
  sessions?: BatchSession[]
  /** All Elo reset checkpoints (so pre-reset cancellations do not shift post-reset Elo). */
  eloResets?: EloReset[]
}

/**
 * Reverses a previously-recorded single match: undoes the Elo/stat change for
 * each real player involved (guests never had one to begin with) and accurately
 * rebuilds/shifts `history` even when:
 *  - a player hit an optional `MIN_SCORE`/`MAX_SCORE` bound (currently disabled; no over-refund), or
 *  - the cancelled match is NOT the most recent match in the player's timeline.
 *
 * Pure — callers commit the returned player snapshots via `players.saveAll`
 * and remove the match record themselves.
 */
export const reverseMatchResult = (
  players: Player[],
  match: MatchRecord,
  context?: ReverseMatchContext,
): Player[] => {
  const clone = (p: Player): Player => ({ ...p, history: [...p.history] })
  const updatedPlayers: Player[] = []
  const matchTs = new Date(match.played_at).getTime()
  const matchDay = toLocalDateString(match.played_at)
  const remainingMatches = context?.remainingMatches
  const sessions = context?.sessions ?? []
  const eloResets = context?.eloResets ?? []
  const latestReset = getLatestEloReset(eloResets)

  const reverseForPlayer = (id: string, isWinner: boolean) => {
    const source = players.find((p) => p._id === id)
    if (!source) return
    const player = clone(source)

    // Regime 1: if the player's entire tracked timeline reproduces their current state,
    // replay remaining matches + offline sessions + resets from initial_score for exact Elo & history.
    if (remainingMatches) {
      const fullEvents = getPlayerTimelineEvents(
        id,
        [...remainingMatches, match],
        sessions,
        eloResets,
        player.created_at,
      )
      const fullReplay = replayEventsFrom(player.initial_score, fullEvents)
      const timelineMatchesPlayer =
        fullReplay.score === player.current_score &&
        fullReplay.matchesPlayed === player.matches_played &&
        fullReplay.wins === player.wins &&
        fullReplay.losses === player.losses &&
        fullReplay.history.length === player.history.length

      if (timelineMatchesPlayer) {
        const nextEvents = getPlayerTimelineEvents(
          id,
          remainingMatches,
          sessions,
          eloResets,
          player.created_at,
        )
        const nextReplay = replayEventsFrom(player.initial_score, nextEvents)
        player.current_score = nextReplay.score
        player.history = nextReplay.history
        player.matches_played = nextReplay.matchesPlayed
        player.wins = nextReplay.wins
        player.losses = nextReplay.losses
        updatedPlayers.push(player)
        return
      }
    }

    // If the cancelled match occurred before the latest reset, its Elo impact was already wiped.
    if (latestReset && matchDay < latestReset.reset_date) {
      player.matches_played = Math.max(0, player.matches_played - 1)
      if (isWinner) player.wins = Math.max(0, player.wins - 1)
      else player.losses = Math.max(0, player.losses - 1)
      updatedPlayers.push(player)
      return
    }

    // Regime 2: legacy / manually-edited player (or called without full context).
    // Locate the cancelled match's index in `history` using later events, then replay
    // from the score right before that match so floor clamping & shifted points stay exact.
    const laterEvents = remainingMatches
      ? getPlayerTimelineEvents(
          id,
          remainingMatches,
          sessions,
          eloResets,
          player.created_at,
        ).filter(
          (ev) =>
            ev.day > matchDay ||
            (ev.day === matchDay &&
              (ev.priority > 1 ||
                ev.timestamp > matchTs ||
                (ev.timestamp === matchTs && ev.orderKey > match.id))),
        )
      : []

    if (laterEvents.some((ev) => ev.kind === 'reset')) {
      player.matches_played = Math.max(0, player.matches_played - 1)
      if (isWinner) player.wins = Math.max(0, player.wins - 1)
      else player.losses = Math.max(0, player.losses - 1)
      updatedPlayers.push(player)
      return
    }

    const targetIdx = player.history.length - 1 - laterEvents.length
    if (targetIdx >= 1 && targetIdx < player.history.length) {
      const scoreBefore = player.history[targetIdx - 1]!
      const suffixReplay = replayEventsFrom(scoreBefore, laterEvents)
      player.history = [...player.history.slice(0, targetIdx), ...suffixReplay.history.slice(1)]
      player.current_score = suffixReplay.score
    } else {
      // Minimal fallback when history has fewer entries than expected.
      const prevScore =
        player.history.length >= 2 ? player.history[player.history.length - 2] : undefined
      if (isWinner) {
        if (MAX_SCORE !== null && player.current_score === MAX_SCORE && prevScore === MAX_SCORE) {
          player.current_score = MAX_SCORE
        } else {
          player.current_score = clampScore(player.current_score - match.elo_change)
        }
      } else if (MIN_SCORE !== null && player.current_score === MIN_SCORE && prevScore === MIN_SCORE) {
        // Clamped loss at MIN_SCORE applied 0 delta — do not over-refund.
        player.current_score = MIN_SCORE
      } else {
        player.current_score = clampScore(player.current_score + match.elo_change)
      }
      if (player.history.length > 1) {
        player.history.pop()
      }
    }

    player.matches_played = Math.max(0, player.matches_played - 1)
    if (isWinner) player.wins = Math.max(0, player.wins - 1)
    else player.losses = Math.max(0, player.losses - 1)

    updatedPlayers.push(player)
  }

  match.winner_ids.forEach((id) => reverseForPlayer(id, true))
  match.loser_ids.forEach((id) => reverseForPlayer(id, false))

  return updatedPlayers
}

/**
 * Replays every player's full timeline (matches + offline session penalties + Elo resets)
 * starting from `player.initial_score`. Pure — callers persist via `saveAll`.
 */
export const recalculateAllPlayers = (
  players: Player[],
  matches: MatchRecord[],
  sessions: BatchSession[],
  eloResets: EloReset[] = [],
): Player[] =>
  players.map((player) => {
    const events = getPlayerTimelineEvents(
      player._id,
      matches,
      sessions,
      eloResets,
      player.created_at,
    )
    const replayed = replayEventsFrom(player.initial_score, events)
    return {
      ...player,
      current_score: replayed.score,
      history: replayed.history,
      matches_played: replayed.matchesPlayed,
      wins: replayed.wins,
      losses: replayed.losses,
    }
  })

export interface MonthlyPlayerGain {
  player: Player
  eloGain: number
  startElo: number
  endElo: number
  matchesPlayed: number
  wins: number
  losses: number
  offlineCount: number
}

/**
 * Computes each player's net Elo gain during `monthKey` (`YYYY-MM`) by
 * replaying their chronological timeline up to the start of the month and
 * then across all events inside that month, respecting optional `MIN_SCORE`/`MAX_SCORE` bounds (currently disabled).
 */
export const computeMonthlyEloGains = (
  players: Player[],
  matches: MatchRecord[],
  sessions: BatchSession[],
  monthKey: string,
  eloResets: EloReset[] = [],
): MonthlyPlayerGain[] =>
  players
    .map((player) => {
      const events = getPlayerTimelineEvents(
        player._id,
        matches,
        sessions,
        eloResets,
        player.created_at,
      )
      const beforeEvents = events.filter((ev) => ev.month < monthKey)
      const monthEvents = events.filter((ev) => ev.month === monthKey)

      const beforeReplay = replayEventsFrom(player.initial_score, beforeEvents)
      const monthReplay = replayEventsFrom(beforeReplay.score, monthEvents)
      const startElo =
        monthEvents[0]?.kind === 'reset'
          ? clampScore(monthEvents[0].resetScore ?? DEFAULT_RESET_SCORE)
          : beforeReplay.score

      return {
        player,
        eloGain: monthReplay.earnedDelta,
        startElo,
        endElo: monthReplay.score,
        matchesPlayed: monthReplay.matchesPlayed,
        wins: monthReplay.wins,
        losses: monthReplay.losses,
        offlineCount: monthReplay.offlineCount,
      }
    })
    .sort(
      (a, b) =>
        b.eloGain - a.eloGain ||
        b.wins - a.wins ||
        a.losses - b.losses ||
        b.player.current_score - a.player.current_score ||
        a.player.name.localeCompare(b.player.name, 'vi'),
    )

/**
 * Computes each player's net Elo delta in the most recent play day (session).
 * Returns `null` for players who did not participate (no matches & no offline penalty)
 * in that latest session, or when no sessions/matches exist yet.
 */
export const computeLatestSessionTrends = (
  players: Player[],
  matches: MatchRecord[],
  sessions: BatchSession[],
  eloResets: EloReset[] = [],
): Map<string, number | null> => {
  const result = new Map<string, number | null>()

  let latestDay: string | null = null
  for (const m of matches) {
    const day = toLocalDateString(m.played_at)
    if (!latestDay || day > latestDay) latestDay = day
  }
  for (const s of sessions) {
    if (!s.changes.some((c) => c.offline)) continue
    const day = toLocalDateString(s.date)
    if (!latestDay || day > latestDay) latestDay = day
  }

  const latestReset = getLatestEloReset(eloResets)
  if (!latestDay || (latestReset && latestDay < latestReset.reset_date)) {
    players.forEach((p) => result.set(p._id, null))
    return result
  }

  const activeDay = latestDay
  players.forEach((player) => {
    const events = getPlayerTimelineEvents(
      player._id,
      matches,
      sessions,
      eloResets,
      player.created_at,
    )
    const dayEvents = events.filter((ev) => ev.day === activeDay)
    if (!dayEvents.some((ev) => ev.kind !== 'reset')) {
      result.set(player._id, null)
      return
    }
    const beforeEvents = events.filter((ev) => ev.day < activeDay)
    const beforeReplay = replayEventsFrom(player.initial_score, beforeEvents)
    const dayReplay = replayEventsFrom(beforeReplay.score, dayEvents)
    result.set(player._id, dayReplay.earnedDelta)
  })

  return result
}
