import { ref } from 'vue'
import { ELO_PER_MATCH, GUEST_NAME, isGuestId } from '@/domain/constants'
import type {
  BatchPlayerEntry,
  BatchSession,
  BatchSessionChange,
  EloReset,
  MatchRecord,
  Player,
  Season,
  Tournament,
  TournamentType,
} from '@/domain/types'
import {
  computeBatchSession,
  computeMatchResult,
  getLatestEloReset,
  previewBatchElo,
  recalculateAllPlayers,
  reverseBatchSession,
  reverseMatchResult,
} from '@/services/elo'
import { getQuarter, localDateToIso, toLocalDateString } from '@/services/format'
import { useDataStore } from '@/data/provider'
import { t } from '@/i18n'

export interface ActionResult<T = undefined> {
  data?: T
  deleted?: boolean
  error?: string
}

/**
 * Full-CRUD state and actions for the `/admin` dashboard across
 * Players, Seasons, Sessions, and Matches, plus global Elo recalculation.
 */
export function useAdminManager() {
  const store = useDataStore()

  const players = ref<Player[]>([])
  const seasons = ref<Season[]>([])
  const sessions = ref<BatchSession[]>([])
  const matches = ref<MatchRecord[]>([])
  const tournaments = ref<Tournament[]>([])
  const eloResets = ref<EloReset[]>([])

  const isLoading = ref(false)
  const isSaving = ref(false)
  const deletingId = ref<string | null>(null)
  const isRecalculating = ref(false)

  const isBusy = () => isSaving.value || deletingId.value !== null || isRecalculating.value

  const mergePlayers = (base: Player[], updated: Player[]): Player[] => {
    const byId = new Map(updated.map((p) => [p._id, p]))
    return base.map((p) => byId.get(p._id) ?? p)
  }

  const computeSessionDayStats = (
    playerId: string,
    sessionId: string | null,
    sessionDate: string,
    matchList: MatchRecord[],
  ) => {
    let gamesPlayed = 0
    let wins = 0
    matchList.forEach((m) => {
      const matchesSession =
        sessionId !== null
          ? m.session_id === sessionId ||
            (m.session_id === null && toLocalDateString(m.played_at) === sessionDate)
          : toLocalDateString(m.played_at) === sessionDate
      if (!matchesSession) return

      if (m.winner_ids.includes(playerId)) {
        gamesPlayed++
        wins++
      } else if (m.loser_ids.includes(playerId)) {
        gamesPlayed++
      }
    })
    return { gamesPlayed, wins }
  }

  const buildSessionEntries = (
    playerList: Player[],
    sessionId: string | null,
    date: string,
    offlinePlayerIds: string[],
    matchList: MatchRecord[],
  ): BatchPlayerEntry[] => {
    const offlineSet = new Set(offlinePlayerIds)
    return playerList.map((p) => {
      if (offlineSet.has(p._id)) {
        return { player_id: p._id, games_played: 0, wins: 0, offline: true }
      }
      const { gamesPlayed, wins } = computeSessionDayStats(p._id, sessionId, date, matchList)
      return { player_id: p._id, games_played: gamesPlayed, wins, offline: false }
    })
  }

  const syncSessionsWithData = (
    nextPlayers: Player[],
    nextMatches: MatchRecord[],
    baseSessions: BatchSession[],
  ): BatchSession[] => {
    const playerById = new Map(nextPlayers.map((p) => [p._id, p]))

    return baseSessions.map((session) => {
      const sessionDate = toLocalDateString(session.date)
      const prevByMember = new Map(session.changes.map((c) => [c.member_id, c]))
      const nextChanges: BatchSessionChange[] = []
      const seen = new Set<string>()

      nextPlayers.forEach((player) => {
        const prev = prevByMember.get(player._id)
        const { gamesPlayed, wins } = computeSessionDayStats(
          player._id,
          session._id,
          sessionDate,
          nextMatches,
        )

        if (prev?.offline) {
          seen.add(player._id)
          nextChanges.push({
            ...prev,
            name: player.name,
          })
          return
        }

        if (gamesPlayed > 0) {
          seen.add(player._id)
          const entry: BatchPlayerEntry = {
            player_id: player._id,
            games_played: gamesPlayed,
            wins,
            offline: false,
          }
          nextChanges.push({
            member_id: player._id,
            name: player.name,
            games_played: gamesPlayed,
            wins,
            offline: false,
            elo_gain: previewBatchElo(entry),
            elo_after: player.current_score,
          })
        }
      })

      // Keep historical snapshots for deleted players that were recorded in this session
      session.changes.forEach((c) => {
        if (!seen.has(c.member_id) && !playerById.has(c.member_id)) {
          nextChanges.push({ ...c })
        }
      })

      return {
        ...session,
        changes: nextChanges,
      }
    })
  }

  const loadAll = async (): Promise<{ error?: string }> => {
    if (isLoading.value) return {}
    isLoading.value = true
    try {
      const [playerList, seasonList, sessionList, matchList, tournamentList, eloResetList] =
        await Promise.all([
          store.players.getAll(),
          store.seasons.getAll(),
          store.sessions.getAll(),
          store.matches.getAll(),
          store.tournaments.getAll().catch((err) => {
            console.warn('Không tải được bảng tournaments (có thể chưa chạy migration).', err)
            return [] as Tournament[]
          }),
          store.eloResets.getAll().catch((err) => {
            console.warn('Không tải được bảng elo_resets (có thể chưa chạy migration).', err)
            return [] as EloReset[]
          }),
        ])
      players.value = playerList
      seasons.value = seasonList
      sessions.value = sessionList
      matches.value = matchList
      tournaments.value = tournamentList
      eloResets.value = eloResetList
      return {}
    } catch (err) {
      console.error('Không tải được dữ liệu quản trị.', err)
      return { error: t('errors.loadAdminFailed') }
    } finally {
      isLoading.value = false
    }
  }

  // --- Players CRUD ---
  const nameExists = (name: string, exceptId?: string) =>
    players.value.some(
      (p) => p._id !== exceptId && p.name.toLowerCase() === name.toLowerCase(),
    )

  const createPlayer = async (input: {
    name: string
    initial_score: number
  }): Promise<ActionResult<Player>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const name = input.name.trim()
      const initialScore = Number(input.initial_score)

      if (!name) return { error: t('errors.enterPlayerName') }
      if (nameExists(name)) return { error: t('errors.duplicatePlayerName') }
      if (Number.isNaN(initialScore) || initialScore < 0)
        return { error: t('errors.invalidInitialElo') }

      const player: Player = {
        _id: 'p_' + Date.now(),
        name,
        initial_score: initialScore,
        current_score: initialScore,
        created_at: new Date().toISOString(),
        matches_played: 0,
        wins: 0,
        losses: 0,
        history: [initialScore],
      }

      try {
        await store.players.create(player)
        players.value.push(player)
        return { data: player }
      } catch (err) {
        console.error('Admin: lưu tuyển thủ mới thất bại.', err)
        await loadAll()
        return { error: t('errors.createPlayerFailed') }
      }
    } finally {
      isSaving.value = false
    }
  }

  const updatePlayer = async (input: {
    _id: string
    name: string
    initial_score: number
    current_score: number
    matches_played: number
    wins: number
    losses: number
  }): Promise<ActionResult<Player>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const name = input.name.trim()
      const initialScore = Number(input.initial_score)
      const currentScore = Number(input.current_score)
      const matchesPlayed = Number(input.matches_played)
      const wins = Number(input.wins)
      const losses = Number(input.losses)

      if (!name) return { error: t('errors.enterPlayerName') }
      if (nameExists(name, input._id))
        return { error: t('errors.duplicatePlayerName') }
      if (
        Number.isNaN(initialScore) ||
        initialScore < 0 ||
        Number.isNaN(currentScore) ||
        currentScore < 0
      ) {
        return { error: t('errors.invalidElo') }
      }
      if (
        !Number.isInteger(matchesPlayed) ||
        matchesPlayed < 0 ||
        !Number.isInteger(wins) ||
        wins < 0 ||
        !Number.isInteger(losses) ||
        losses < 0
      ) {
        return { error: t('errors.invalidStatsIntegers') }
      }

      const existing = players.value.find((p) => p._id === input._id)
      if (!existing) return { error: t('errors.playerNotFoundEdit') }

      const updatedHistory = [...existing.history]
      if (existing.initial_score !== initialScore && updatedHistory.length > 0) {
        updatedHistory[0] = initialScore
      }

      const updatedPlayer: Player = {
        ...existing,
        name,
        initial_score: initialScore,
        current_score: currentScore,
        matches_played: matchesPlayed,
        wins,
        losses,
        history: updatedHistory,
      }

      try {
        await store.players.update(updatedPlayer)
        const idx = players.value.findIndex((p) => p._id === updatedPlayer._id)
        if (idx !== -1) players.value[idx] = updatedPlayer
        return { data: updatedPlayer }
      } catch (err) {
        console.error('Admin: cập nhật tuyển thủ thất bại.', err)
        await loadAll()
        return { error: t('errors.updatePlayerFailed') }
      }
    } finally {
      isSaving.value = false
    }
  }

  const deletePlayer = async (id: string): Promise<ActionResult> => {
    if (isBusy()) return {}
    deletingId.value = id
    try {
      await store.players.remove(id)
      players.value = players.value.filter((p) => p._id !== id)
      return { deleted: true }
    } catch (err) {
      console.error('Admin: xóa tuyển thủ thất bại.', err)
      await loadAll()
      return { error: t('errors.deletePlayerFailed') }
    } finally {
      deletingId.value = null
    }
  }

  // --- Seasons CRUD ---
  const createSeason = async (input: {
    name: string
    start_date: string
    end_date: string
    description: string
  }): Promise<ActionResult<Season>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const name = input.name.trim()
      if (!name) return { error: t('errors.enterSeasonName') }
      if (!input.start_date || !input.end_date)
        return { error: t('errors.enterSeasonDates') }
      if (input.end_date < input.start_date)
        return { error: t('errors.endDateBeforeStart') }

      const season: Season = {
        _id: 'season_' + Date.now(),
        name,
        start_date: input.start_date,
        end_date: input.end_date,
        description: input.description.trim(),
        created_at: new Date().toISOString(),
      }

      try {
        await store.seasons.create(season)
        seasons.value.push(season)
        return { data: season }
      } catch (err) {
        console.error('Admin: lưu mùa giải mới thất bại.', err)
        await loadAll()
        return { error: t('errors.createSeasonFailed') }
      }
    } finally {
      isSaving.value = false
    }
  }

  const updateSeason = async (input: {
    _id: string
    name: string
    start_date: string
    end_date: string
    description: string
  }): Promise<ActionResult<Season>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const name = input.name.trim()
      if (!name) return { error: t('errors.enterSeasonName') }
      if (!input.start_date || !input.end_date)
        return { error: t('errors.enterSeasonDates') }
      if (input.end_date < input.start_date)
        return { error: t('errors.endDateBeforeStart') }

      const existing = seasons.value.find((s) => s._id === input._id)
      if (!existing) return { error: t('errors.seasonNotFoundEdit') }

      const updatedSeason: Season = {
        ...existing,
        name,
        start_date: input.start_date,
        end_date: input.end_date,
        description: input.description.trim(),
      }

      try {
        await store.seasons.update(updatedSeason)
        const idx = seasons.value.findIndex((s) => s._id === updatedSeason._id)
        if (idx !== -1) seasons.value[idx] = updatedSeason
        return { data: updatedSeason }
      } catch (err) {
        console.error('Admin: cập nhật mùa giải thất bại.', err)
        await loadAll()
        return { error: t('errors.updateSeasonFailed') }
      }
    } finally {
      isSaving.value = false
    }
  }

  const deleteSeason = async (id: string): Promise<ActionResult> => {
    if (isBusy()) return {}
    const count = sessions.value.filter((s) => s.season_id === id).length
    if (count > 0) {
      return {
        error: t('errors.deleteSeasonHasSessions', { count }),
      }
    }

    deletingId.value = id
    try {
      await store.seasons.remove(id)
      seasons.value = seasons.value.filter((s) => s._id !== id)
      return { deleted: true }
    } catch (err) {
      console.error('Admin: xóa mùa giải thất bại.', err)
      await loadAll()
      return { error: t('errors.deleteSeasonFailed') }
    } finally {
      deletingId.value = null
    }
  }

  // --- Sessions CRUD ---
  const createSession = async (input: {
    date: string
    note: string
    season_id: string | null
    offlinePlayerIds: string[]
  }): Promise<ActionResult<BatchSession>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      if (!input.date) return { error: t('errors.selectSessionDate') }

      const duplicate = sessions.value.find((s) => toLocalDateString(s.date) === input.date)
      if (duplicate) {
        return {
          error: t('errors.duplicateSessionDate', { date: input.date, note: duplicate.note }),
        }
      }

      const entries = buildSessionEntries(
        players.value,
        null,
        input.date,
        input.offlinePlayerIds,
        matches.value,
      )
      const { session, updatedPlayers } = computeBatchSession(players.value, entries, {
        date: input.date,
        note: input.note.trim() || undefined,
        seasonId: input.season_id,
        latestReset: getLatestEloReset(eloResets.value),
      })
      const nextPlayers = mergePlayers(players.value, updatedPlayers)

      let sessionAdded = false
      try {
        await store.sessions.add(session)
        sessionAdded = true
        await store.players.saveAll(nextPlayers)
      } catch (err) {
        console.error('Admin: tạo buổi chơi thất bại.', err)
        if (sessionAdded) {
          try {
            await store.sessions.remove(session._id)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác tạo buổi chơi thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.createSessionFailed') }
      }

      sessions.value.unshift(session)
      players.value = nextPlayers
      return { data: session }
    } finally {
      isSaving.value = false
    }
  }

  const updateSession = async (input: {
    _id: string
    date: string
    note: string
    season_id: string | null
    offlinePlayerIds: string[]
  }): Promise<ActionResult<BatchSession>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      if (!input.date) return { error: t('errors.selectSessionDate') }
      const existing = sessions.value.find((s) => s._id === input._id)
      if (!existing) return { error: t('errors.sessionNotFoundEdit') }

      const entries = buildSessionEntries(
        players.value,
        existing._id,
        input.date,
        input.offlinePlayerIds,
        matches.value,
      )
      const { session, updatedPlayers } = computeBatchSession(players.value, entries, {
        date: input.date,
        note: input.note.trim() || undefined,
        seasonId: input.season_id,
        existingSession: existing,
        latestReset: getLatestEloReset(eloResets.value),
      })
      const nextPlayers = mergePlayers(players.value, updatedPlayers)

      let sessionUpdated = false
      try {
        await store.sessions.update(session)
        sessionUpdated = true
        await store.players.saveAll(nextPlayers)
      } catch (err) {
        console.error('Admin: cập nhật buổi chơi thất bại.', err)
        if (sessionUpdated) {
          try {
            await store.sessions.update(existing)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác cập nhật buổi chơi thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.updateSessionFailed') }
      }

      const idx = sessions.value.findIndex((s) => s._id === session._id)
      if (idx !== -1) sessions.value[idx] = session
      players.value = nextPlayers
      return { data: session }
    } finally {
      isSaving.value = false
    }
  }

  const deleteSession = async (id: string): Promise<ActionResult> => {
    if (isBusy()) return {}
    const session = sessions.value.find((s) => s._id === id)
    if (!session) return { error: t('errors.sessionNotFoundDelete') }

    deletingId.value = id
    try {
      const updatedById = new Map(
        reverseBatchSession(players.value, session, eloResets.value).map((p) => [p._id, p]),
      )
      const nextPlayers = players.value.map((p) => updatedById.get(p._id) ?? p)

      let sessionRemoved = false
      try {
        await store.matches.clearSession(id)
        await store.sessions.remove(id)
        sessionRemoved = true

        if (updatedById.size > 0) {
          await store.players.saveAll(nextPlayers)
        }
      } catch (err) {
        console.error('Admin: xóa buổi chơi thất bại.', err)
        if (sessionRemoved) {
          try {
            await store.sessions.add(session)
          } catch (rollbackErr) {
            console.error('Admin: khôi phục buổi chơi thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.deleteSessionFailed') }
      }

      players.value = nextPlayers
      sessions.value = sessions.value.filter((s) => s._id !== id)
      matches.value = matches.value.map((m) =>
        m.session_id === id ? { ...m, session_id: null } : m,
      )
      return { deleted: true }
    } finally {
      deletingId.value = null
    }
  }

  // --- Matches CRUD ---
  const validateMatchParticipants = (
    winnerIds: string[],
    loserIds: string[],
    score: string,
    eloChange: number,
  ): string | null => {
    if (winnerIds.length === 0 || loserIds.length === 0) {
      return t('errors.minOneWinnerLoser')
    }
    if (winnerIds.length !== loserIds.length) {
      return t('errors.equalTeamSize', { winners: winnerIds.length, losers: loserIds.length })
    }
    if (winnerIds.some((id) => loserIds.includes(id))) {
      return t('errors.samePlayerBothSides')
    }
    const allFound = [...winnerIds, ...loserIds].every(
      (id) => isGuestId(id) || players.value.some((p) => p._id === id),
    )
    if (!allFound) {
      return t('errors.playerNotFound')
    }
    if (!score.trim()) {
      return t('errors.enterMatchScore')
    }
    if (Number.isNaN(eloChange) || eloChange < 0) {
      return t('errors.invalidEloChange')
    }
    return null
  }

  const createMatch = async (input: {
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange?: number
  }): Promise<ActionResult<MatchRecord>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const eloChange = Number(input.eloChange ?? ELO_PER_MATCH)
      const validationError = validateMatchParticipants(
        input.winnerIds,
        input.loserIds,
        input.score,
        eloChange,
      )
      if (validationError) return { error: validationError }

      const playedAtIso = input.playedAt ? new Date(input.playedAt).toISOString() : new Date().toISOString()
      const { match, updatedPlayers } = computeMatchResult(
        players.value,
        input.winnerIds,
        input.loserIds,
        {
          score: input.score.trim(),
          playedAt: playedAtIso,
          sessionId: input.sessionId,
          eloChange,
          latestReset: getLatestEloReset(eloResets.value),
        },
      )

      const nextPlayers = mergePlayers(players.value, updatedPlayers)
      const nextMatches = [match, ...matches.value].sort((a, b) =>
        b.played_at.localeCompare(a.played_at),
      )

      const linkedSession = input.sessionId
        ? sessions.value.find((s) => s._id === input.sessionId)
        : undefined
      const syncedSession = linkedSession
        ? syncSessionsWithData(nextPlayers, nextMatches, [linkedSession])[0]
        : undefined

      let matchAdded = false
      let playersSaved = false
      try {
        await store.matches.add(match)
        matchAdded = true
        await store.players.saveAll(nextPlayers)
        playersSaved = true
        if (syncedSession) {
          await store.sessions.update(syncedSession)
        }
      } catch (err) {
        console.error('Admin: thêm trận đấu thất bại.', err)
        if (playersSaved) {
          try {
            await store.players.saveAll(players.value)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác điểm người chơi thất bại.', rollbackErr)
          }
        }
        if (matchAdded) {
          try {
            await store.matches.remove(match.id)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác thêm trận đấu thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.createMatchFailed') }
      }

      players.value = nextPlayers
      matches.value = nextMatches
      if (syncedSession) {
        const idx = sessions.value.findIndex((s) => s._id === syncedSession._id)
        if (idx !== -1) sessions.value[idx] = syncedSession
      }
      return { data: match }
    } finally {
      isSaving.value = false
    }
  }

  const updateMatch = async (input: {
    id: string
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange: number
  }): Promise<ActionResult<MatchRecord>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const existing = matches.value.find((m) => m.id === input.id)
      if (!existing) return { error: t('errors.matchNotFoundEdit') }

      const eloChange = Number(input.eloChange)
      const validationError = validateMatchParticipants(
        input.winnerIds,
        input.loserIds,
        input.score,
        eloChange,
      )
      if (validationError) return { error: validationError }

      const resolveName = (id: string) =>
        isGuestId(id) ? GUEST_NAME : (players.value.find((p) => p._id === id)?.name ?? '')

      const updatedMatch: MatchRecord = {
        ...existing,
        winner_ids: [...input.winnerIds],
        winner_names: input.winnerIds.map(resolveName),
        loser_ids: [...input.loserIds],
        loser_names: input.loserIds.map(resolveName),
        score: input.score.trim(),
        elo_change: eloChange,
        played_at: input.playedAt ? new Date(input.playedAt).toISOString() : existing.played_at,
        session_id: input.sessionId,
      }

      const nextMatches = matches.value
        .map((m) => (m.id === updatedMatch.id ? updatedMatch : m))
        .sort((a, b) => b.played_at.localeCompare(a.played_at))
      const nextPlayers = recalculateAllPlayers(
        players.value,
        nextMatches,
        sessions.value,
        eloResets.value,
      )

      const affectedSessionIds = new Set<string>()
      if (existing.session_id) affectedSessionIds.add(existing.session_id)
      if (updatedMatch.session_id) affectedSessionIds.add(updatedMatch.session_id)
      const affectedSessions = syncSessionsWithData(
        nextPlayers,
        nextMatches,
        sessions.value.filter((s) => affectedSessionIds.has(s._id)),
      )

      let matchUpdated = false
      let playersSaved = false
      try {
        await store.matches.update(updatedMatch)
        matchUpdated = true
        await store.players.saveAll(nextPlayers)
        playersSaved = true
        if (affectedSessions.length > 0) {
          await Promise.all(affectedSessions.map((s) => store.sessions.update(s)))
        }
      } catch (err) {
        console.error('Admin: cập nhật trận đấu thất bại.', err)
        if (playersSaved) {
          try {
            await store.players.saveAll(players.value)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác điểm người chơi thất bại.', rollbackErr)
          }
        }
        if (matchUpdated) {
          try {
            await store.matches.update(existing)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác cập nhật trận đấu thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.updateMatchFailed') }
      }

      players.value = nextPlayers
      matches.value = nextMatches
      affectedSessions.forEach((s) => {
        const idx = sessions.value.findIndex((item) => item._id === s._id)
        if (idx !== -1) sessions.value[idx] = s
      })
      return { data: updatedMatch }
    } finally {
      isSaving.value = false
    }
  }

  const deleteMatch = async (id: string): Promise<ActionResult> => {
    if (isBusy()) return {}
    const match = matches.value.find((m) => m.id === id)
    if (!match) return { error: t('errors.matchNotFoundDelete') }

    deletingId.value = id
    try {
      const nextMatches = matches.value.filter((m) => m.id !== id)
      const reversedPlayers = reverseMatchResult(players.value, match, {
        remainingMatches: nextMatches,
        sessions: sessions.value,
        eloResets: eloResets.value,
      })
      const nextPlayers = mergePlayers(players.value, reversedPlayers)

      const linkedSession = match.session_id
        ? sessions.value.find((s) => s._id === match.session_id)
        : undefined
      const syncedSession = linkedSession
        ? syncSessionsWithData(nextPlayers, nextMatches, [linkedSession])[0]
        : undefined

      let matchRemoved = false
      let playersSaved = false
      try {
        await store.matches.remove(id)
        matchRemoved = true
        await store.players.saveAll(nextPlayers)
        playersSaved = true

        if (syncedSession) {
          if (syncedSession.changes.length === 0) {
            await store.sessions.remove(syncedSession._id)
          } else {
            await store.sessions.update(syncedSession)
          }
        }
      } catch (err) {
        console.error('Admin: xóa trận đấu thất bại.', err)
        if (playersSaved) {
          try {
            await store.players.saveAll(players.value)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác điểm người chơi thất bại.', rollbackErr)
          }
        }
        if (matchRemoved) {
          try {
            await store.matches.add(match)
          } catch (rollbackErr) {
            console.error('Admin: khôi phục trận đấu thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.deleteMatchFailed') }
      }

      players.value = nextPlayers
      matches.value = nextMatches
      if (syncedSession) {
        if (syncedSession.changes.length === 0) {
          sessions.value = sessions.value.filter((s) => s._id !== syncedSession._id)
        } else {
          const idx = sessions.value.findIndex((s) => s._id === syncedSession._id)
          if (idx !== -1) sessions.value[idx] = syncedSession
        }
      }
      return { deleted: true }
    } finally {
      deletingId.value = null
    }
  }

  // --- Global Recalculate Elo ---
  const recalculateAllElo = async (): Promise<ActionResult> => {
    if (isBusy()) return {}
    isRecalculating.value = true
    try {
      const nextPlayers = recalculateAllPlayers(
        players.value,
        matches.value,
        sessions.value,
        eloResets.value,
      )
      const nextSessions = syncSessionsWithData(nextPlayers, matches.value, sessions.value)

      try {
        await store.players.saveAll(nextPlayers)
        if (nextSessions.length > 0) {
          await Promise.all(nextSessions.map((s) => store.sessions.update(s)))
        }
      } catch (err) {
        console.error('Admin: tính lại Elo toàn hệ thống thất bại.', err)
        await loadAll()
        return { error: t('errors.recalculateFailed') }
      }

      players.value = nextPlayers
      sessions.value = nextSessions
      return {}
    } finally {
      isRecalculating.value = false
    }
  }

  // --- Tournaments CRUD ---
  const sortTournaments = (list: Tournament[]) =>
    [...list].sort(
      (a, b) =>
        (b.held_date ?? '').localeCompare(a.held_date ?? '') ||
        (b.created_at ?? '').localeCompare(a.created_at ?? ''),
    )

  const validateTournamentInput = (input: {
    name?: string | null
    held_date?: string | null
    location?: string | null
    type?: TournamentType | null
    first_place_ids?: string[] | null
    second_place_ids?: string[] | null
    third_place_ids?: string[] | null
    mvp_id?: string | null
  }): string | null => {
    const firstIds = input.first_place_ids ?? []
    const secondIds = input.second_place_ids ?? []
    const thirdIds = input.third_place_ids ?? []
    const mvpId = input.mvp_id || null

    const maxCount = input.type === 'singles' ? 1 : 2
    const label =
      input.type === 'singles'
        ? t('errors.tournamentSinglesLimitLabel')
        : t('errors.tournamentDoublesLimitLabel')

    if (firstIds.length > maxCount) return t('errors.tournamentFirstLimit', { label })
    if (secondIds.length > maxCount) return t('errors.tournamentSecondLimit', { label })
    if (thirdIds.length > maxCount) return t('errors.tournamentThirdLimit', { label })

    const playerIds = new Set(players.value.map((p) => p._id))
    const allPodium = [...firstIds, ...secondIds, ...thirdIds]
    if (!allPodium.every((id) => playerIds.has(id)) || (mvpId && !playerIds.has(mvpId))) {
      return t('errors.tournamentPlayersInvalid')
    }
    if (new Set(allPodium).size !== allPodium.length) {
      return t('errors.tournamentDuplicatePodium')
    }

    return null
  }

  const resolvePlayerName = (id: string) =>
    players.value.find((p) => p._id === id)?.name ?? ''

  const createTournament = async (input: {
    name?: string | null
    held_date?: string | null
    location?: string | null
    type?: TournamentType | null
    first_place_ids?: string[] | null
    second_place_ids?: string[] | null
    third_place_ids?: string[] | null
    mvp_id?: string | null
  }): Promise<ActionResult<Tournament>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const validationError = validateTournamentInput(input)
      if (validationError) return { error: validationError }

      const firstIds = input.first_place_ids ?? []
      const secondIds = input.second_place_ids ?? []
      const thirdIds = input.third_place_ids ?? []
      const mvpId = input.mvp_id || null

      const tournament: Tournament = {
        _id: 'tour_' + Date.now(),
        name: input.name?.trim() || null,
        held_date: input.held_date?.trim() || null,
        location: input.location?.trim() || null,
        type: input.type ?? null,
        first_place_ids: firstIds.length > 0 ? [...firstIds] : null,
        first_place_names: firstIds.length > 0 ? firstIds.map(resolvePlayerName) : null,
        second_place_ids: secondIds.length > 0 ? [...secondIds] : null,
        second_place_names: secondIds.length > 0 ? secondIds.map(resolvePlayerName) : null,
        third_place_ids: thirdIds.length > 0 ? [...thirdIds] : null,
        third_place_names: thirdIds.length > 0 ? thirdIds.map(resolvePlayerName) : null,
        mvp_id: mvpId,
        mvp_name: mvpId ? resolvePlayerName(mvpId) : null,
        created_at: new Date().toISOString(),
      }

      try {
        await store.tournaments.create(tournament)
        tournaments.value = sortTournaments([tournament, ...tournaments.value])
        return { data: tournament }
      } catch (err) {
        console.error('Admin: lưu giải đấu thất bại.', err)
        await loadAll()
        return { error: t('errors.createTournamentFailed') }
      }
    } finally {
      isSaving.value = false
    }
  }

  const updateTournament = async (input: {
    _id: string
    name?: string | null
    held_date?: string | null
    location?: string | null
    type?: TournamentType | null
    first_place_ids?: string[] | null
    second_place_ids?: string[] | null
    third_place_ids?: string[] | null
    mvp_id?: string | null
  }): Promise<ActionResult<Tournament>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const existing = tournaments.value.find((t) => t._id === input._id)
      if (!existing) return { error: t('errors.tournamentNotFoundEdit') }

      const validationError = validateTournamentInput(input)
      if (validationError) return { error: validationError }

      const firstIds = input.first_place_ids ?? []
      const secondIds = input.second_place_ids ?? []
      const thirdIds = input.third_place_ids ?? []
      const mvpId = input.mvp_id || null

      const updated: Tournament = {
        ...existing,
        name: input.name?.trim() || null,
        held_date: input.held_date?.trim() || null,
        location: input.location?.trim() || null,
        type: input.type ?? null,
        first_place_ids: firstIds.length > 0 ? [...firstIds] : null,
        first_place_names: firstIds.length > 0 ? firstIds.map(resolvePlayerName) : null,
        second_place_ids: secondIds.length > 0 ? [...secondIds] : null,
        second_place_names: secondIds.length > 0 ? secondIds.map(resolvePlayerName) : null,
        third_place_ids: thirdIds.length > 0 ? [...thirdIds] : null,
        third_place_names: thirdIds.length > 0 ? thirdIds.map(resolvePlayerName) : null,
        mvp_id: mvpId,
        mvp_name: mvpId ? resolvePlayerName(mvpId) : null,
      }

      try {
        await store.tournaments.update(updated)
        tournaments.value = sortTournaments(
          tournaments.value.map((t) => (t._id === updated._id ? updated : t)),
        )
        return { data: updated }
      } catch (err) {
        console.error('Admin: cập nhật giải đấu thất bại.', err)
        await loadAll()
        return { error: t('errors.updateTournamentFailed') }
      }
    } finally {
      isSaving.value = false
    }
  }

  const deleteTournament = async (id: string): Promise<ActionResult> => {
    if (isBusy()) return {}
    deletingId.value = id
    try {
      await store.tournaments.remove(id)
      tournaments.value = tournaments.value.filter((t) => t._id !== id)
      return { deleted: true }
    } catch (err) {
      console.error('Admin: xóa giải đấu thất bại.', err)
      await loadAll()
      return { error: t('errors.deleteTournamentFailed') }
    } finally {
      deletingId.value = null
    }
  }

  // --- Elo Resets CRUD ---
  const sortEloResets = (list: EloReset[]) =>
    [...list].sort(
      (a, b) =>
        b.reset_date.localeCompare(a.reset_date) || b.created_at.localeCompare(a.created_at),
    )

  const createEloReset = async (input: {
    reset_date: string
    reset_score: number
    note: string
  }): Promise<ActionResult<EloReset>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const resetDate = input.reset_date.trim()
      const resetScore = Number(input.reset_score)
      if (!resetDate) return { error: t('errors.selectResetDate') }
      if (eloResets.value.some((r) => r.reset_date === resetDate)) {
        return { error: t('errors.duplicateResetDate', { date: resetDate }) }
      }
      if (!Number.isFinite(resetScore) || resetScore < 0) {
        return { error: t('errors.invalidResetScore') }
      }

      const reset: EloReset = {
        _id: 'reset_' + Date.now(),
        reset_date: resetDate,
        reset_score: resetScore,
        note: input.note.trim(),
        created_at: new Date().toISOString(),
      }

      const nextResets = sortEloResets([reset, ...eloResets.value])
      const nextPlayers = recalculateAllPlayers(
        players.value,
        matches.value,
        sessions.value,
        nextResets,
      )

      let resetCreated = false
      try {
        await store.eloResets.create(reset)
        resetCreated = true
        await store.players.saveAll(nextPlayers)
      } catch (err) {
        console.error('Admin: lưu ngày reset Elo thất bại.', err)
        if (resetCreated) {
          try {
            await store.eloResets.remove(reset._id)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác tạo ngày reset Elo thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.createEloResetFailed') }
      }

      eloResets.value = nextResets
      players.value = nextPlayers
      return { data: reset }
    } finally {
      isSaving.value = false
    }
  }

  const updateEloReset = async (input: {
    _id: string
    reset_date: string
    reset_score: number
    note: string
  }): Promise<ActionResult<EloReset>> => {
    if (isBusy()) return {}
    isSaving.value = true
    try {
      const existing = eloResets.value.find((r) => r._id === input._id)
      if (!existing) return { error: t('errors.eloResetNotFoundEdit') }

      const resetDate = input.reset_date.trim()
      const resetScore = Number(input.reset_score)
      if (!resetDate) return { error: t('errors.selectResetDate') }
      if (eloResets.value.some((r) => r._id !== input._id && r.reset_date === resetDate)) {
        return { error: t('errors.duplicateResetDate', { date: resetDate }) }
      }
      if (!Number.isFinite(resetScore) || resetScore < 0) {
        return { error: t('errors.invalidResetScore') }
      }

      const updated: EloReset = {
        ...existing,
        reset_date: resetDate,
        reset_score: resetScore,
        note: input.note.trim(),
      }

      const nextResets = sortEloResets(
        eloResets.value.map((r) => (r._id === updated._id ? updated : r)),
      )
      const nextPlayers = recalculateAllPlayers(
        players.value,
        matches.value,
        sessions.value,
        nextResets,
      )

      let resetUpdated = false
      try {
        await store.eloResets.update(updated)
        resetUpdated = true
        await store.players.saveAll(nextPlayers)
      } catch (err) {
        console.error('Admin: cập nhật ngày reset Elo thất bại.', err)
        if (resetUpdated) {
          try {
            await store.eloResets.update(existing)
          } catch (rollbackErr) {
            console.error('Admin: hoàn tác cập nhật ngày reset Elo thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.updateEloResetFailed') }
      }

      eloResets.value = nextResets
      players.value = nextPlayers
      return { data: updated }
    } finally {
      isSaving.value = false
    }
  }

  const deleteEloReset = async (id: string): Promise<ActionResult> => {
    if (isBusy()) return {}
    const existing = eloResets.value.find((r) => r._id === id)
    if (!existing) return { error: t('errors.eloResetNotFoundDelete') }

    deletingId.value = id
    try {
      const nextResets = eloResets.value.filter((r) => r._id !== id)
      const nextPlayers = recalculateAllPlayers(
        players.value,
        matches.value,
        sessions.value,
        nextResets,
      )

      let resetRemoved = false
      try {
        await store.eloResets.remove(id)
        resetRemoved = true
        await store.players.saveAll(nextPlayers)
      } catch (err) {
        console.error('Admin: xóa ngày reset Elo thất bại.', err)
        if (resetRemoved) {
          try {
            await store.eloResets.create(existing)
          } catch (rollbackErr) {
            console.error('Admin: khôi phục ngày reset Elo thất bại.', rollbackErr)
          }
        }
        await loadAll()
        return { error: t('errors.deleteEloResetFailed') }
      }

      eloResets.value = nextResets
      players.value = nextPlayers
      return { deleted: true }
    } finally {
      deletingId.value = null
    }
  }

  return {
    players,
    seasons,
    sessions,
    matches,
    tournaments,
    eloResets,
    isLoading,
    isSaving,
    deletingId,
    isRecalculating,
    loadAll,
    createPlayer,
    updatePlayer,
    deletePlayer,
    createSeason,
    updateSeason,
    deleteSeason,
    createSession,
    updateSession,
    deleteSession,
    createMatch,
    updateMatch,
    deleteMatch,
    createTournament,
    updateTournament,
    deleteTournament,
    createEloReset,
    updateEloReset,
    deleteEloReset,
    recalculateAllElo,
    getQuarter,
    localDateToIso,
  }
}
