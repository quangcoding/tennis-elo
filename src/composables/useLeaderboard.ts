import { computed, ref, watch } from 'vue'
import { DEFAULT_PLAYERS, LOCAL_STORAGE_DRAFT_KEY, isGuestId } from '@/domain/constants'
import type {
  BatchPlayerEntry,
  BatchSession,
  BatchSessionChange,
  EloReset,
  MatchRecord,
  Player,
  PlayerEloChange,
  Season,
  Tournament,
} from '@/domain/types'
import {
  computeBatchSession,
  computeLatestSessionTrends,
  computeMatchResult,
  computeMonthlyEloGains,
  getLatestEloReset,
  previewBatchElo,
  reverseMatchResult,
} from '@/services/elo'
import {
  formatDate,
  getQuarter,
  localDateToIso,
  shiftMonth,
  toLocalDateString,
  toLocalMonthString,
} from '@/services/format'
import { useDataStore } from '@/data/provider'
import { t } from '@/i18n'

export type LeaderboardTab = 'leaderboard' | 'monthly_gain' | 'matches'
export type FilterGroup = 'all' | 'high' | 'mid' | 'low'
export type SortBy = 'rank_desc' | 'rank_asc' | 'name' | 'improvement'

/**
 * All leaderboard state + actions for HomeView. Persistence is delegated to the
 * injected DataStore, so the view (and this composable) stay storage-agnostic.
 */
export function useLeaderboard() {
  const store = useDataStore()

  // --- State ---
  const players = ref<Player[]>([])
  const matches = ref<MatchRecord[]>([])
  const seasons = ref<Season[]>([])
  const sessions = ref<BatchSession[]>([])
  const tournaments = ref<Tournament[]>([])
  const eloResets = ref<EloReset[]>([])
  const currentTab = ref<LeaderboardTab>('leaderboard')

  // Filters & sorting
  const searchQuery = ref('')
  const filterGroup = ref<FilterGroup>('all')
  const sortBy = ref<SortBy>('rank_desc')
  const selectedMonth = ref(toLocalMonthString())

  // Single match recording state — ngày của buổi mà trận thuộc về (theo giờ local)
  const matchDate = ref(toLocalDateString())
  const matchSeasonId = ref<string | null>(null)
  const matchUpdateLoading = ref(false)
  const matchUpdateError = ref('')
  const matchSubmitLoading = ref(false)
  const cancellingMatchId = ref<string | null>(null)

  // Batch update state
  const batchNote = ref('')
  const batchDate = ref(toLocalDateString())
  const batchOfflineIds = ref<Set<string>>(new Set())
  const batchSeasonId = ref<string | null>(null)
  const batchSuccessData = ref<BatchSession | null>(null)
  const batchError = ref('')
  const batchSubmitLoading = ref(false)
  const resetLoading = ref(false)
  const avatarUpdating = ref(false)
  const profileUpdating = ref(false)

  // --- Data loading ---
  const playersLoading = ref(false)
  const secondaryLoading = ref(false)
  const secondaryLoaded = ref(false)
  let secondaryInFlight: Promise<void> | null = null

  const loadPlayers = async () => {
    playersLoading.value = true
    try {
      const data = await store.players.getAll()
      players.value = data.length > 0 ? data : structuredClone(DEFAULT_PLAYERS)
    } catch (err) {
      console.error('Không tải được người chơi, dùng dữ liệu mặc định.', err)
      players.value = structuredClone(DEFAULT_PLAYERS)
    } finally {
      playersLoading.value = false
    }
  }

  const loadMatches = async () => {
    try {
      matches.value = await store.matches.getAll()
    } catch (err) {
      console.error('Không tải được lịch sử trận đấu.', err)
      matches.value = []
    }
  }

  const loadSeasons = async () => {
    try {
      seasons.value = await store.seasons.getAll()
    } catch (err) {
      console.error('Không tải được danh sách mùa giải.', err)
      seasons.value = []
    }
  }

  const loadSessions = async () => {
    try {
      sessions.value = await store.sessions.getAll()
    } catch (err) {
      console.error('Không tải được danh sách buổi chơi.', err)
      sessions.value = []
    }
  }

  const loadTournaments = async () => {
    try {
      tournaments.value = await store.tournaments.getAll()
    } catch (err) {
      console.error('Không tải được danh sách giải đấu.', err)
      tournaments.value = []
    }
  }

  const loadEloResets = async () => {
    try {
      eloResets.value = await store.eloResets.getAll()
    } catch (err) {
      console.warn('Không tải được bảng elo_resets (có thể chưa chạy migration).', err)
      eloResets.value = []
    }
  }

  const latestEloReset = computed(() => getLatestEloReset(eloResets.value))

  /** Fast first paint for the Leaderboard tab: fetches players only. */
  const initLeaderboard = async () => {
    await loadPlayers()
  }

  /** Lazy-loads matches, seasons, sessions, tournaments, and elo resets on demand (deduplicated). */
  const ensureSecondaryLoaded = async (force = false) => {
    if (secondaryLoaded.value && !force) return
    if (secondaryInFlight && !force) {
      await secondaryInFlight
      return
    }
    secondaryLoading.value = true
    secondaryInFlight = Promise.all([
      loadMatches(),
      loadSeasons(),
      loadSessions(),
      loadTournaments(),
      loadEloResets(),
    ])
      .then(() => {
        secondaryLoaded.value = true
      })
      .finally(() => {
        secondaryLoading.value = false
        secondaryInFlight = null
      })
    await secondaryInFlight
  }

  const init = async () => {
    await Promise.all([loadPlayers(), ensureSecondaryLoaded(true)])
  }

  const findActiveSeason = (date: string) =>
    seasons.value.find((s) => s.start_date <= date && date <= s.end_date) ?? null

  const mergePlayers = (base: Player[], updated: Player[]): Player[] => {
    const byId = new Map(updated.map((p) => [p._id, p]))
    return base.map((p) => byId.get(p._id) ?? p)
  }

  /**
   * Builds/updates the official session record for a day from a full set of
   * per-player entries, upserting whichever session already exists for that
   * date (e.g. auto-created while recording individual matches) instead of
   * creating a duplicate. Persists both the session and any player changes
   * (only offline entries actually change a player — see `computeBatchSession`).
   */
  const commitDaySession = async (
    date: string,
    note: string | undefined,
    seasonId: string | null,
    entries: BatchPlayerEntry[],
  ): Promise<{ session?: BatchSession; error?: string }> => {
    const existing = sessions.value.find((s) => toLocalDateString(s.date) === date)

    const { session, updatedPlayers } = computeBatchSession(players.value, entries, {
      date,
      note: note ?? existing?.note,
      seasonId,
      existingSession: existing,
      latestReset: latestEloReset.value,
    })
    const nextPlayers = mergePlayers(players.value, updatedPlayers)

    let sessionPersisted = false
    try {
      if (existing) await store.sessions.update(session)
      else await store.sessions.add(session)
      sessionPersisted = true

      await store.players.saveAll(nextPlayers)
    } catch (err) {
      console.error('Lưu buổi chơi thất bại.', err)
      if (sessionPersisted) {
        try {
          if (existing) await store.sessions.update(existing)
          else await store.sessions.remove(session._id)
        } catch (rollbackErr) {
          console.error('Hoàn tác buổi chơi thất bại.', rollbackErr)
        }
      }
      await init()
      return { error: t('errors.saveFailed') }
    }

    players.value = nextPlayers
    const idx = sessions.value.findIndex((s) => s._id === session._id)
    if (idx !== -1) sessions.value[idx] = session
    else sessions.value.push(session)

    return { session }
  }

  // --- Single match recording ---
  const openAddMatch = () => {
    matchDate.value = toLocalDateString()
    matchSeasonId.value = findActiveSeason(matchDate.value)?._id ?? null
    matchUpdateError.value = ''
  }

  watch(matchDate, (date) => {
    matchSeasonId.value = findActiveSeason(date)?._id ?? null
  })

  // Per-player tallies + full match list for the currently-selected day (quick-add popover).
  const matchDayEntries = computed(() =>
    players.value.map((p) => {
      const { gamesPlayed, wins } = computeDayStats(p._id, matchDate.value)
      return { player_id: p._id, name: p.name, games_played: gamesPlayed, wins, losses: gamesPlayed - wins }
    }),
  )

  const matchDayHistory = computed(() =>
    matches.value.filter((m) => toLocalDateString(m.played_at) === matchDate.value),
  )

  /** "Xác nhận cập nhật Elo" on the quick-add sheet: commits the day's session. */
  const submitMatchDayUpdate = async (): Promise<{ success?: boolean; error?: string }> => {
    if (matchUpdateLoading.value || cancellingMatchId.value !== null) return {}
    matchUpdateError.value = ''

    const existing = sessions.value.find((s) => toLocalDateString(s.date) === matchDate.value)
    const entries: BatchPlayerEntry[] = matchDayEntries.value.map((e) => {
      const wasOffline =
        e.games_played === 0 &&
        Boolean(existing?.changes.find((c) => c.member_id === e.player_id)?.offline)
      return {
        player_id: e.player_id,
        games_played: e.games_played,
        wins: e.wins,
        offline: wasOffline,
      }
    })

    if (!entries.some((e) => e.games_played > 0)) {
      matchUpdateError.value = t('errors.noMatchesOnDay')
      return { error: matchUpdateError.value }
    }

    if (!confirm(t('errors.confirmUpdateDayElo', { date: matchDate.value }))) {
      return {}
    }

    matchUpdateLoading.value = true
    try {
      const { error } = await commitDaySession(matchDate.value, undefined, matchSeasonId.value, entries)
      if (error) {
        matchUpdateError.value = error
        return { error }
      }
      return { success: true }
    } finally {
      matchUpdateLoading.value = false
    }
  }

  const submitMatch = async (
    winnerIds: string[],
    loserIds: string[],
    setScore: string,
  ): Promise<{ success?: MatchSuccess; error?: string }> => {
    if (matchSubmitLoading.value) return {}
    if (winnerIds.length === 0 || loserIds.length === 0) {
      return { error: t('errors.minOneWinnerLoser') }
    }
    if (winnerIds.length !== loserIds.length) {
      return {
        error: t('errors.equalTeamSize', { winners: winnerIds.length, losers: loserIds.length }),
      }
    }
    if (winnerIds.some((id) => loserIds.includes(id))) {
      return { error: t('errors.samePlayerBothSides') }
    }
    const allFound = [...winnerIds, ...loserIds].every(
      (id) => isGuestId(id) || players.value.some((p) => p._id === id),
    )
    if (!allFound) {
      return { error: t('errors.playerNotFound') }
    }

    matchSubmitLoading.value = true
    try {
      // Nếu chọn ngày hôm nay (theo giờ local): giữ giờ thực; ngày khác: dùng 00:00 giờ local ngày đó
      const date = matchDate.value
      const today = toLocalDateString()
      const playedAt = date === today ? new Date().toISOString() : localDateToIso(date)

      // Find (or start) that day's session so the match can link to it.
      // Work on a deep clone so reactive state stays untouched until DB writes succeed.
      const existingSession = sessions.value.find((s) => toLocalDateString(s.date) === date)
      const isNewSession = !existingSession
      const nextSession: BatchSession = existingSession
        ? {
            ...existingSession,
            changes: existingSession.changes.map((c) => ({ ...c })),
          }
        : {
            _id: 'session_' + Date.now(),
            date: localDateToIso(date),
            quarter: getQuarter(date),
            note: t('errors.defaultSessionNote', { date: formatDate(date) }),
            changes: [],
            season_id: matchSeasonId.value,
          }

      const { match, updatedPlayers, winners, losers, change } = computeMatchResult(
        players.value,
        winnerIds,
        loserIds,
        {
          score: setScore,
          playedAt,
          sessionId: nextSession._id,
          latestReset: latestEloReset.value,
        },
      )

      const nextPlayers = mergePlayers(players.value, updatedPlayers)
      const nextMatches = [match, ...matches.value]

      // Keep the session's changes summary in sync for the players just involved.
      ;[...winnerIds, ...loserIds].forEach((playerId) => {
        const player = nextPlayers.find((p) => p._id === playerId)
        if (!player) return
        const { gamesPlayed, wins } = computeDayStats(playerId, date, nextMatches)
        const entry: BatchPlayerEntry = {
          player_id: playerId,
          games_played: gamesPlayed,
          wins,
          offline: false,
        }
        const sessionChange: BatchSessionChange = {
          member_id: playerId,
          name: player.name,
          games_played: gamesPlayed,
          wins,
          offline: false,
          elo_gain: previewBatchElo(entry),
          elo_after: player.current_score,
        }
        const idx = nextSession.changes.findIndex((c) => c.member_id === playerId)
        if (idx !== -1) nextSession.changes[idx] = sessionChange
        else nextSession.changes.push(sessionChange)
      })

      // Persist in FK-safe order: session MUST exist before inserting match referencing session_id.
      let sessionPersisted = false
      let matchPersisted = false
      try {
        if (isNewSession) await store.sessions.add(nextSession)
        else await store.sessions.update(nextSession)
        sessionPersisted = true

        await store.matches.add(match)
        matchPersisted = true

        await store.players.saveAll(nextPlayers)
      } catch (err) {
        console.error('Lưu trận đấu thất bại.', err)
        if (matchPersisted) {
          try {
            await store.matches.remove(match.id)
          } catch (rollbackErr) {
            console.error('Hoàn tác trận đấu thất bại.', rollbackErr)
          }
        }
        if (sessionPersisted) {
          try {
            if (isNewSession) await store.sessions.remove(nextSession._id)
            else if (existingSession) await store.sessions.update(existingSession)
          } catch (rollbackErr) {
            console.error('Hoàn tác buổi chơi thất bại.', rollbackErr)
          }
        }
        await init()
        return { error: t('errors.saveFailed') }
      }

      players.value = nextPlayers
      matches.value = nextMatches
      if (isNewSession) sessions.value.push(nextSession)
      else {
        const idx = sessions.value.findIndex((s) => s._id === nextSession._id)
        if (idx !== -1) sessions.value[idx] = nextSession
      }

      return { success: { winners, losers, change } }
    } finally {
      matchSubmitLoading.value = false
    }
  }

  /**
   * Cancels a previously-recorded match: reverses its Elo/stat effect on the
   * real players involved, removes the match, and keeps its linked session's
   * `changes` in sync (removing the session entirely if it's now empty).
   */
  const cancelMatch = async (matchId: string): Promise<{ success?: boolean; error?: string }> => {
    if (cancellingMatchId.value !== null || matchUpdateLoading.value) return {}

    const match = matches.value.find((m) => m.id === matchId)
    if (!match) return { error: t('errors.matchNotFound') }

    if (!confirm(t('errors.confirmCancelMatch'))) {
      return {}
    }

    cancellingMatchId.value = matchId
    try {
      const prevPlayers = players.value
      const nextMatches = matches.value.filter((m) => m.id !== matchId)
      const reversedPlayers = reverseMatchResult(players.value, match, {
        remainingMatches: nextMatches,
        sessions: sessions.value,
        eloResets: eloResets.value,
      })
      const nextPlayers = mergePlayers(players.value, reversedPlayers)

      const date = toLocalDateString(match.played_at)
      const existingSession = match.session_id
        ? sessions.value.find((s) => s._id === match.session_id)
        : undefined
      const nextSession: BatchSession | undefined = existingSession
        ? {
            ...existingSession,
            changes: existingSession.changes.map((c) => ({ ...c })),
          }
        : undefined

      if (nextSession) {
        ;[...match.winner_ids, ...match.loser_ids].forEach((playerId) => {
          if (isGuestId(playerId)) return
          const player = nextPlayers.find((p) => p._id === playerId)
          if (!player) return
          const { gamesPlayed, wins } = computeDayStats(playerId, date, nextMatches)
          const idx = nextSession.changes.findIndex((c) => c.member_id === playerId)
          if (gamesPlayed === 0) {
            if (idx !== -1) nextSession.changes.splice(idx, 1)
          } else {
            const entry: BatchPlayerEntry = {
              player_id: playerId,
              games_played: gamesPlayed,
              wins,
              offline: false,
            }
            const sessionChange: BatchSessionChange = {
              member_id: playerId,
              name: player.name,
              games_played: gamesPlayed,
              wins,
              offline: false,
              elo_gain: previewBatchElo(entry),
              elo_after: player.current_score,
            }
            if (idx !== -1) nextSession.changes[idx] = sessionChange
            else nextSession.changes.push(sessionChange)
          }
        })
      }

      const sessionNowEmpty = nextSession ? nextSession.changes.length === 0 : false

      let matchRemoved = false
      let playersPersisted = false
      try {
        await store.matches.remove(matchId)
        matchRemoved = true

        await store.players.saveAll(nextPlayers)
        playersPersisted = true

        if (nextSession) {
          if (sessionNowEmpty) await store.sessions.remove(nextSession._id)
          else await store.sessions.update(nextSession)
        }
      } catch (err) {
        console.error('Hủy trận đấu thất bại.', err)
        if (playersPersisted) {
          try {
            await store.players.saveAll(prevPlayers)
          } catch (rollbackErr) {
            console.error('Hoàn tác điểm người chơi thất bại.', rollbackErr)
          }
        }
        if (matchRemoved) {
          try {
            await store.matches.add(match)
          } catch (rollbackErr) {
            console.error('Khôi phục trận đấu thất bại.', rollbackErr)
          }
        }
        await init()
        return { error: t('errors.cancelMatchFailed') }
      }

      players.value = nextPlayers
      matches.value = nextMatches
      if (nextSession) {
        if (sessionNowEmpty) sessions.value = sessions.value.filter((s) => s._id !== nextSession._id)
        else {
          const idx = sessions.value.findIndex((s) => s._id === nextSession._id)
          if (idx !== -1) sessions.value[idx] = nextSession
        }
      }

      return { success: true }
    } finally {
      cancellingMatchId.value = null
    }
  }

  // --- Batch update ---
  /** Tallies a player's actual matches for a given day from recorded MatchRecords. */
  const computeDayStats = (playerId: string, date: string, matchList: MatchRecord[] = matches.value) => {
    let gamesPlayed = 0
    let wins = 0
    matchList.forEach((m) => {
      if (toLocalDateString(m.played_at) !== date) return
      if (m.winner_ids.includes(playerId)) {
        gamesPlayed++
        wins++
      } else if (m.loser_ids.includes(playerId)) {
        gamesPlayed++
      }
    })
    return { gamesPlayed, wins }
  }

  // Derived from real matches for the day, plus the manually-toggled offline set.
  const batchEntries = computed<BatchPlayerEntry[]>(() =>
    players.value.map((p) => {
      if (batchOfflineIds.value.has(p._id)) {
        return { player_id: p._id, games_played: 0, wins: 0, offline: true }
      }
      const { gamesPlayed, wins } = computeDayStats(p._id, batchDate.value)
      return { player_id: p._id, games_played: gamesPlayed, wins, offline: false }
    }),
  )

  const getDraftKeyForDate = (date: string) => `${LOCAL_STORAGE_DRAFT_KEY}_${date}`
  const getDraftKey = () => getDraftKeyForDate(batchDate.value)

  const persistDraft = () => {
    localStorage.setItem(
      getDraftKey(),
      JSON.stringify({
        date: batchDate.value,
        note: batchNote.value,
        offlineIds: [...batchOfflineIds.value],
        savedAt: Date.now(),
      }),
    )
  }

  const loadDraft = () => {
    const existing = sessions.value.find((s) => toLocalDateString(s.date) === batchDate.value)
    batchNote.value = existing?.note ?? ''
    batchOfflineIds.value = new Set(
      (existing?.changes ?? []).filter((c) => c.offline).map((c) => c.member_id),
    )

    const saved = localStorage.getItem(getDraftKey())
    if (!saved) return
    try {
      const draft = JSON.parse(saved)
      const oneDayMs = 24 * 60 * 60 * 1000
      if (Date.now() - draft.savedAt < oneDayMs) {
        batchNote.value = draft.note || ''
        batchOfflineIds.value = new Set(draft.offlineIds || [])
      } else {
        localStorage.removeItem(getDraftKey())
      }
    } catch {
      localStorage.removeItem(getDraftKey())
    }
  }

  const openBatch = () => {
    batchNote.value = ''
    batchDate.value = toLocalDateString()
    batchSeasonId.value = findActiveSeason(batchDate.value)?._id ?? null
    batchError.value = ''
    batchSuccessData.value = null
    loadDraft()
  }

  const resetBatchResult = () => {
    batchSuccessData.value = null
    batchError.value = ''
  }

  watch(batchDate, (date) => {
    batchSeasonId.value = findActiveSeason(date)?._id ?? null
    loadDraft()
  })

  watch(batchNote, persistDraft)

  const toggleBatchOffline = (playerId: string) => {
    if (batchOfflineIds.value.has(playerId)) batchOfflineIds.value.delete(playerId)
    else batchOfflineIds.value.add(playerId)
    // Force reactivity on the Set mutation and persist.
    batchOfflineIds.value = new Set(batchOfflineIds.value)
    persistDraft()
  }

  const submitBatchUpdate = async () => {
    if (batchSubmitLoading.value) return
    if (!confirm(t('errors.confirmSaveBatch', { date: batchDate.value }))) return
    batchError.value = ''

    const hasAnyEntry = batchEntries.value.some((e) => e.offline || e.games_played > 0)
    if (!hasAnyEntry) {
      batchError.value = t('errors.minOneBatchEntry')
      return
    }

    batchSubmitLoading.value = true
    try {
      const { session, error } = await commitDaySession(
        batchDate.value,
        batchNote.value,
        batchSeasonId.value,
        batchEntries.value,
      )
      if (error) {
        batchError.value = error
        return
      }

      batchSuccessData.value = session!
    } finally {
      batchSubmitLoading.value = false
    }
  }

  const getBatchEloPreview = previewBatchElo

  /** Update a single player's base64 avatar (or clear it with `null`). */
  const updatePlayerAvatar = async (
    playerId: string,
    avatarUrl: string | null,
  ): Promise<{ player?: Player; error?: string }> => {
    if (avatarUpdating.value) return {}
    const existing = players.value.find((p) => p._id === playerId)
    if (!existing) return { error: t('errors.playerNotFoundShort') }

    avatarUpdating.value = true
    try {
      await store.players.updateAvatar(playerId, avatarUrl)
      const updated: Player = { ...existing, avatar_url: avatarUrl }
      const idx = players.value.findIndex((p) => p._id === playerId)
      if (idx !== -1) players.value[idx] = updated
      return { player: updated }
    } catch (err) {
      console.error('Cập nhật ảnh đại diện thất bại.', err)
      return { error: t('errors.avatarSaveFailed') }
    } finally {
      avatarUpdating.value = false
    }
  }

  /** Admin action: update a player's name and bio fields (strengths, play_style). */
  const updatePlayerProfile = async (
    playerId: string,
    input: { name: string; strengths?: string | null; play_style?: string | null },
  ): Promise<{ player?: Player; error?: string }> => {
    if (profileUpdating.value) return {}
    const existing = players.value.find((p) => p._id === playerId)
    if (!existing) return { error: t('errors.playerNotFoundShort') }

    const trimmedName = input.name.trim()
    if (!trimmedName) return { error: t('errors.enterPlayerName') }

    const duplicate = players.value.some(
      (p) => p._id !== playerId && p.name.toLowerCase() === trimmedName.toLowerCase(),
    )
    if (duplicate) return { error: t('errors.duplicatePlayerName') }

    const strengths = input.strengths?.trim() || null
    const play_style = input.play_style?.trim() || null

    profileUpdating.value = true
    try {
      await store.players.updateProfile(playerId, { name: trimmedName, strengths, play_style })
      const updated: Player = {
        ...existing,
        name: trimmedName,
        strengths,
        play_style,
      }
      const idx = players.value.findIndex((p) => p._id === playerId)
      if (idx !== -1) players.value[idx] = updated
      return { player: updated }
    } catch (err) {
      console.error('Cập nhật hồ sơ tay vợt thất bại.', err)
      return {
        error: t('errors.profileSaveFailed'),
      }
    } finally {
      profileUpdating.value = false
    }
  }

  /** Reset players & matches back to the seed data and persist (DEV only). */
  const resetToDefault = async () => {
    if (!import.meta.env.DEV || resetLoading.value) return
    resetLoading.value = true
    const seedPlayers = structuredClone(DEFAULT_PLAYERS)
    try {
      await store.players.saveAll(seedPlayers)
      players.value = seedPlayers
      matches.value = []
    } catch (err) {
      console.error('Không thể lưu dữ liệu mặc định.', err)
      await init()
    } finally {
      resetLoading.value = false
    }
  }

  // --- Computed views ---
  const statsHero = computed(() => {
    if (players.value.length === 0) return { total: 0, avgElo: '0.00', totalMatches: 0 }
    const total = players.value.length
    const sumElo = players.value.reduce((sum, p) => sum + p.current_score, 0)
    return { total, avgElo: (sumElo / total).toFixed(2), totalMatches: matches.value.length }
  })

  const filteredPlayers = computed(() => {
    let result = [...players.value]

    if (searchQuery.value.trim() !== '') {
      const q = searchQuery.value.toLowerCase().trim()
      result = result.filter((p) => p.name.toLowerCase().includes(q))
    }

    if (filterGroup.value === 'high') result = result.filter((p) => p.current_score >= 7.0)
    else if (filterGroup.value === 'mid')
      result = result.filter((p) => p.current_score >= 6.0 && p.current_score < 7.0)
    else if (filterGroup.value === 'low') result = result.filter((p) => p.current_score < 6.0)

    if (sortBy.value === 'rank_desc') result.sort((a, b) => b.current_score - a.current_score)
    else if (sortBy.value === 'rank_asc') result.sort((a, b) => a.current_score - b.current_score)
    else if (sortBy.value === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    else if (sortBy.value === 'improvement')
      result.sort(
        (a, b) =>
          b.current_score -
          (b.history[0] ?? b.initial_score) -
          (a.current_score - (a.history[0] ?? a.initial_score)),
      )

    return result
  })

  // Matches grouped by play day (mỗi ngày = 1 buổi theo giờ local), newest day first
  const matchesByDay = computed(() => {
    const groups = new Map<string, MatchRecord[]>()
    matches.value.forEach((m) => {
      const day = toLocalDateString(m.played_at)
      const list = groups.get(day)
      if (list) list.push(m)
      else groups.set(day, [m])
    })
    return [...groups.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, dayMatches]) => ({
        date,
        label: formatDate(date),
        matches: dayMatches,
      }))
  })

  const rankedPlayersList = computed(() =>
    [...players.value].sort((a, b) => b.current_score - a.current_score),
  )

  const getPlayerRank = (playerId: string) => {
    const index = rankedPlayersList.value.findIndex((p) => p._id === playerId)
    return index !== -1 ? index + 1 : 0
  }

  const latestSessionTrends = computed(() =>
    computeLatestSessionTrends(players.value, matches.value, sessions.value, eloResets.value),
  )

  const getLatestSessionTrend = (playerId: string): number | null =>
    latestSessionTrends.value.get(playerId) ?? null

  // --- Monthly Top Gain Elo ---
  const shiftSelectedMonth = (delta: number) => {
    selectedMonth.value = shiftMonth(selectedMonth.value, delta)
  }

  const resetToCurrentMonth = () => {
    selectedMonth.value = toLocalMonthString()
  }

  const availableMonths = computed(() => {
    const set = new Set<string>([toLocalMonthString()])
    matches.value.forEach((m) => set.add(toLocalMonthString(m.played_at)))
    sessions.value.forEach((s) => set.add(toLocalMonthString(s.date)))
    // Chronological order (oldest -> newest) so left/right matches ‹ (prev) and › (next)
    return [...set].sort((a, b) => a.localeCompare(b))
  })

  const monthlyGainList = computed(() =>
    computeMonthlyEloGains(
      players.value,
      matches.value,
      sessions.value,
      selectedMonth.value,
      eloResets.value,
    ),
  )

  const monthlyStats = computed(() => {
    const totalMatches = matches.value.filter(
      (m) => toLocalMonthString(m.played_at) === selectedMonth.value,
    ).length
    const activePlayers = monthlyGainList.value.filter(
      (entry) => entry.matchesPlayed > 0 || entry.offlineCount > 0,
    ).length
    const hasActivity = totalMatches > 0 || activePlayers > 0
    const topGainer = hasActivity ? (monthlyGainList.value[0] ?? null) : null
    return { totalMatches, activePlayers, hasActivity, topGainer }
  })

  return {
    // state
    players,
    matches,
    seasons,
    sessions,
    tournaments,
    eloResets,
    latestEloReset,
    currentTab,
    searchQuery,
    filterGroup,
    sortBy,
    selectedMonth,
    matchDate,
    matchSeasonId,
    matchUpdateLoading,
    matchUpdateError,
    matchSubmitLoading,
    cancellingMatchId,
    batchNote,
    batchDate,
    batchEntries,
    batchSeasonId,
    batchSuccessData,
    batchError,
    batchSubmitLoading,
    resetLoading,
    avatarUpdating,
    profileUpdating,
    playersLoading,
    secondaryLoading,
    secondaryLoaded,
    // lifecycle / actions
    init,
    initLeaderboard,
    ensureSecondaryLoaded,
    openAddMatch,
    openBatch,
    resetBatchResult,
    resetToDefault,
    updatePlayerAvatar,
    updatePlayerProfile,
    toggleBatchOffline,
    submitBatchUpdate,
    submitMatch,
    cancelMatch,
    submitMatchDayUpdate,
    shiftSelectedMonth,
    resetToCurrentMonth,
    // helpers
    getBatchEloPreview,
    getQuarter,
    // computed
    statsHero,
    filteredPlayers,
    matchesByDay,
    matchDayEntries,
    matchDayHistory,
    getPlayerRank,
    getLatestSessionTrend,
    availableMonths,
    monthlyGainList,
    monthlyStats,
  }
}

/** Local UI-only match-simulation state, kept out of the composable core. */
export type MatchSuccess = {
  winners: PlayerEloChange[]
  losers: PlayerEloChange[]
  change: number
} | null
