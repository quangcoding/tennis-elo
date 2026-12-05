import { ELO_PER_MATCH, GUEST_NAME, MIN_SCORE, OFFLINE_PENALTY, isGuestId } from '@/domain/constants'
import { t } from '@/i18n'
import type {
  BatchPlayerEntry,
  BatchSession,
  BatchSessionChange,
  MatchRecord,
  Player,
  PlayerEloChange,
} from '@/domain/types'
import {
  formatDate,
  getQuarter,
  localDateToIso,
  toLocalDateString,
  toLocalMonthString,
} from './format'

const round2 = (n: number) => Math.round(n * 100) / 100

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
  },
): BatchComputation => {
  const sessionDate = localDateToIso(opts.date)
  const quarter = getQuarter(opts.date)
  const sessionId = opts.existingSession?._id ?? 'session_' + Date.now()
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

    if (entry.offline) {
      if (wasOffline && prevChange) {
        // Already penalized offline in the existing session for this day — avoid double penalty.
        eloGain = prevChange.elo_gain
        eloAfter = prevChange.elo_after
      } else {
        const newScore = round2(Math.max(MIN_SCORE, player.current_score - OFFLINE_PENALTY))
        eloGain = round2(newScore - player.current_score)
        player.current_score = newScore
        player.history.push(newScore)
        eloAfter = newScore
      }
    } else {
      if (wasOffline && prevChange) {
        // Previously marked offline for this day and now unchecked — refund prior offline penalty.
        player.current_score = round2(Math.max(MIN_SCORE, player.current_score - prevChange.elo_gain))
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
  prevChangesByPlayer.forEach((prevChange, memberId) => {
    if (!prevChange.offline || handledIds.has(memberId)) return
    const source = players.find((p) => p._id === memberId)
    if (!source) return

    const player: Player = { ...source, history: [...source.history] }
    player.current_score = round2(Math.max(MIN_SCORE, player.current_score - prevChange.elo_gain))
    const historyIdx = player.history.lastIndexOf(prevChange.elo_after)
    if (historyIdx !== -1 && player.history.length > 1) {
      player.history.splice(historyIdx, 1)
    }
    updatedPlayers.push(player)
  })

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
export const reverseBatchSession = (players: Player[], session: BatchSession): Player[] => {
  const updatedPlayers: Player[] = []

  session.changes.forEach((change) => {
    if (!change.offline) return

    const source = players.find((p) => p._id === change.member_id)
    if (!source) return

    const player: Player = { ...source, history: [...source.history] }
    player.current_score = round2(Math.max(MIN_SCORE, player.current_score - change.elo_gain))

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
 * ELO_PER_MATCH, losers lose the same (floored at MIN_SCORE). Returns the
 * match record plus updated (cloned) player states; callers commit them.
 *
 * `winnerIds`/`loserIds` may include guest ("vãng lai") ids — walk-in players
 * who aren't tracked members. Guests are kept in the match record (by name)
 * for display, but never resolve to a `Player`, so they get no Elo/stat change.
 */
export const computeMatchResult = (
  players: Player[],
  winnerIds: string[],
  loserIds: string[],
  opts: { score: string; playedAt: string; sessionId: string | null; eloChange?: number },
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

  const winners: PlayerEloChange[] = []
  const losers: PlayerEloChange[] = []

  // Apply Elo changes — each player gets the full change (not split)
  winnerPlayers.forEach((p) => {
    const oldElo = p.current_score
    p.current_score = round2(p.current_score + eloChange)
    p.matches_played += 1
    p.wins += 1
    p.history.push(p.current_score)
    winners.push({ name: p.name, oldElo, newElo: p.current_score })
  })
  loserPlayers.forEach((p) => {
    const oldElo = p.current_score
    p.current_score = round2(Math.max(MIN_SCORE, p.current_score - eloChange))
    p.matches_played += 1
    p.losses += 1
    p.history.push(p.current_score)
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
  orderKey: string
  day: string
  month: string
  kind: 'win' | 'loss' | 'offline'
  eloChange: number
}

const getPlayerTimelineEvents = (
  playerId: string,
  matches: MatchRecord[],
  sessions: BatchSession[],
): PlayerTimelineEvent[] => {
  const events: PlayerTimelineEvent[] = []

  matches.forEach((m) => {
    const timestamp = new Date(m.played_at).getTime()
    const day = toLocalDateString(m.played_at)
    const month = toLocalMonthString(m.played_at)
    if (m.winner_ids.includes(playerId)) {
      events.push({ timestamp, orderKey: m.id, day, month, kind: 'win', eloChange: m.elo_change })
    } else if (m.loser_ids.includes(playerId)) {
      events.push({ timestamp, orderKey: m.id, day, month, kind: 'loss', eloChange: m.elo_change })
    }
  })

  sessions.forEach((s) => {
    const change = s.changes.find((c) => c.member_id === playerId && c.offline)
    if (!change) return
    events.push({
      timestamp: new Date(s.date).getTime(),
      orderKey: s._id,
      day: toLocalDateString(s.date),
      month: toLocalMonthString(s.date),
      kind: 'offline',
      eloChange: OFFLINE_PENALTY,
    })
  })

  return events.sort((a, b) => a.timestamp - b.timestamp || a.orderKey.localeCompare(b.orderKey))
}

const replayEventsFrom = (startScore: number, events: PlayerTimelineEvent[]) => {
  let score = startScore
  const history = [startScore]
  let matchesPlayed = 0
  let wins = 0
  let losses = 0
  let offlineCount = 0

  events.forEach((ev) => {
    if (ev.kind === 'win') {
      score = round2(score + ev.eloChange)
      matchesPlayed += 1
      wins += 1
    } else if (ev.kind === 'loss') {
      score = round2(Math.max(MIN_SCORE, score - ev.eloChange))
      matchesPlayed += 1
      losses += 1
    } else {
      score = round2(Math.max(MIN_SCORE, score - ev.eloChange))
      offlineCount += 1
    }
    history.push(score)
  })

  return { score, history, matchesPlayed, wins, losses, offlineCount }
}

export interface ReverseMatchContext {
  /** All matches still remaining AFTER removing the cancelled match. */
  remainingMatches?: MatchRecord[]
  /** All sessions (used to include offline penalty events during timeline replay). */
  sessions?: BatchSession[]
}

/**
 * Reverses a previously-recorded single match: undoes the Elo/stat change for
 * each real player involved (guests never had one to begin with) and accurately
 * rebuilds/shifts `history` even when:
 *  - a loser hit the `MIN_SCORE` floor (no over-refund above true pre-match Elo), or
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
  const remainingMatches = context?.remainingMatches
  const sessions = context?.sessions ?? []

  const reverseForPlayer = (id: string, isWinner: boolean) => {
    const source = players.find((p) => p._id === id)
    if (!source) return
    const player = clone(source)

    // Regime 1: if the player's entire tracked timeline reproduces their current state,
    // replay remaining matches + offline sessions from initial_score for exact Elo & history.
    if (remainingMatches) {
      const fullEvents = getPlayerTimelineEvents(id, [...remainingMatches, match], sessions)
      const fullReplay = replayEventsFrom(player.initial_score, fullEvents)
      const timelineMatchesPlayer =
        fullReplay.score === player.current_score &&
        fullReplay.matchesPlayed === player.matches_played &&
        fullReplay.wins === player.wins &&
        fullReplay.losses === player.losses &&
        fullReplay.history.length === player.history.length

      if (timelineMatchesPlayer) {
        const nextEvents = getPlayerTimelineEvents(id, remainingMatches, sessions)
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

    // Regime 2: legacy / manually-edited player (or called without full context).
    // Locate the cancelled match's index in `history` using later events, then replay
    // from the score right before that match so floor clamping & shifted points stay exact.
    const laterEvents = remainingMatches
      ? getPlayerTimelineEvents(id, remainingMatches, sessions).filter(
          (ev) =>
            ev.timestamp > matchTs || (ev.timestamp === matchTs && ev.orderKey > match.id),
        )
      : []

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
        player.current_score = round2(Math.max(MIN_SCORE, player.current_score - match.elo_change))
      } else if (player.current_score === MIN_SCORE && prevScore === MIN_SCORE) {
        // Clamped loss at MIN_SCORE applied 0 delta — do not over-refund.
        player.current_score = MIN_SCORE
      } else {
        player.current_score = round2(player.current_score + match.elo_change)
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
 * Replays every player's full timeline (matches + offline session penalties)
 * starting from `player.initial_score`. Pure — callers persist via `saveAll`.
 */
export const recalculateAllPlayers = (
  players: Player[],
  matches: MatchRecord[],
  sessions: BatchSession[],
): Player[] =>
  players.map((player) => {
    const events = getPlayerTimelineEvents(player._id, matches, sessions)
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
 * then across all events inside that month, respecting the `MIN_SCORE` floor.
 */
export const computeMonthlyEloGains = (
  players: Player[],
  matches: MatchRecord[],
  sessions: BatchSession[],
  monthKey: string,
): MonthlyPlayerGain[] =>
  players
    .map((player) => {
      const events = getPlayerTimelineEvents(player._id, matches, sessions)
      const beforeEvents = events.filter((ev) => ev.month < monthKey)
      const monthEvents = events.filter((ev) => ev.month === monthKey)

      const beforeReplay = replayEventsFrom(player.initial_score, beforeEvents)
      const monthReplay = replayEventsFrom(beforeReplay.score, monthEvents)

      return {
        player,
        eloGain: round2(monthReplay.score - beforeReplay.score),
        startElo: beforeReplay.score,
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
): Map<string, number | null> => {
  const result = new Map<string, number | null>()

  let latestDay: string | null = null
  matches.forEach((m) => {
    const day = toLocalDateString(m.played_at)
    if (!latestDay || day > latestDay) latestDay = day
  })
  sessions.forEach((s) => {
    if (!s.changes.some((c) => c.offline)) return
    const day = toLocalDateString(s.date)
    if (!latestDay || day > latestDay) latestDay = day
  })

  if (!latestDay) {
    players.forEach((p) => result.set(p._id, null))
    return result
  }

  players.forEach((player) => {
    const events = getPlayerTimelineEvents(player._id, matches, sessions)
    const dayEvents = events.filter((ev) => ev.day === latestDay)
    if (dayEvents.length === 0) {
      result.set(player._id, null)
      return
    }
    const beforeEvents = events.filter((ev) => ev.day < latestDay!)
    const beforeReplay = replayEventsFrom(player.initial_score, beforeEvents)
    const dayReplay = replayEventsFrom(beforeReplay.score, dayEvents)
    result.set(player._id, round2(dayReplay.score - beforeReplay.score))
  })

  return result
}
