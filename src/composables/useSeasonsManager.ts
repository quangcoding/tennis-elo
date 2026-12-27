import { ref } from 'vue'
import type { BatchSession, EloReset, Player, Season } from '@/domain/types'
import { reverseBatchSession } from '@/services/elo'
import { localDateToIso } from '@/services/format'
import { useDataStore } from '@/data/provider'
import { t } from '@/i18n'

/** Season CRUD + season-scoped session CRUD, backed by the injected DataStore. */
export function useSeasonsManager() {
  const store = useDataStore()

  const seasons = ref<Season[]>([])
  const sessions = ref<BatchSession[]>([])
  const players = ref<Player[]>([])
  const eloResets = ref<EloReset[]>([])
  const isSaving = ref(false)
  const deletingSeasonId = ref<string | null>(null)
  const deletingSessionId = ref<string | null>(null)

  const load = async () => {
    try {
      const [seasonList, sessionList, playerList, eloResetList] = await Promise.all([
        store.seasons.getAll(),
        store.sessions.getAll(),
        store.players.getAll(),
        store.eloResets.getAll().catch(() => [] as EloReset[]),
      ])
      seasons.value = seasonList
      sessions.value = sessionList
      players.value = playerList
      eloResets.value = eloResetList
    } catch (err) {
      console.error('Không tải được dữ liệu mùa giải.', err)
    }
  }

  const sessionsForSeason = (seasonId: string) =>
    sessions.value
      .filter((s) => s.season_id === seasonId)
      .sort((a, b) => b.date.localeCompare(a.date))

  /** Create a season; returns the created season or an error message. */
  const createSeason = async (input: {
    name: string
    start_date: string
    end_date: string
    description: string
  }): Promise<{ season?: Season; error?: string }> => {
    if (isSaving.value || deletingSeasonId.value !== null || deletingSessionId.value !== null)
      return {}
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
      } catch (err) {
        console.error('Lưu mùa giải mới thất bại.', err)
        await load()
        return { error: t('errors.createSeasonFailed') }
      }
      return { season }
    } finally {
      isSaving.value = false
    }
  }

  /** Update a season; returns an error message on validation failure. */
  const updateSeason = async (input: {
    _id: string
    name: string
    start_date: string
    end_date: string
    description: string
  }): Promise<{ season?: Season; error?: string }> => {
    if (isSaving.value || deletingSeasonId.value !== null || deletingSessionId.value !== null)
      return {}
    isSaving.value = true
    try {
      const name = input.name.trim()
      if (!name) return { error: t('errors.enterSeasonName') }
      if (!input.start_date || !input.end_date)
        return { error: t('errors.enterSeasonDates') }
      if (input.end_date < input.start_date)
        return { error: t('errors.endDateBeforeStart') }

      const season = seasons.value.find((s) => s._id === input._id)
      if (!season) return { error: t('errors.seasonNotFoundEdit') }

      const updatedSeason: Season = {
        ...season,
        name,
        start_date: input.start_date,
        end_date: input.end_date,
        description: input.description.trim(),
      }

      try {
        await store.seasons.update(updatedSeason)
        const idx = seasons.value.findIndex((s) => s._id === updatedSeason._id)
        if (idx !== -1) seasons.value[idx] = updatedSeason
      } catch (err) {
        console.error('Cập nhật mùa giải thất bại.', err)
        await load()
        return { error: t('errors.updateSeasonFailed') }
      }
      return { season: updatedSeason }
    } finally {
      isSaving.value = false
    }
  }

  const deleteSeason = async (id: string): Promise<{ deleted?: boolean; error?: string }> => {
    if (deletingSeasonId.value !== null || isSaving.value) return {}
    const count = sessionsForSeason(id).length
    if (count > 0) {
      return {
        error: t('errors.deleteSeasonHasSessions', { count }),
      }
    }
    deletingSeasonId.value = id
    try {
      await store.seasons.remove(id)
      seasons.value = seasons.value.filter((s) => s._id !== id)
      return { deleted: true }
    } catch (err) {
      console.error('Xóa mùa giải thất bại.', err)
      await load()
      return { error: t('errors.deleteSeasonFailed') }
    } finally {
      deletingSeasonId.value = null
    }
  }

  /** Metadata-only session edit: date, note, season assignment. */
  const updateSessionMeta = async (input: {
    _id: string
    date: string
    note: string
    season_id: string | null
  }): Promise<{ session?: BatchSession; error?: string }> => {
    if (isSaving.value || deletingSeasonId.value !== null || deletingSessionId.value !== null)
      return {}
    isSaving.value = true
    try {
      const session = sessions.value.find((s) => s._id === input._id)
      if (!session) return { error: t('errors.sessionNotFoundEdit') }

      const updatedSession: BatchSession = {
        ...session,
        date: localDateToIso(input.date),
        note: input.note.trim(),
        season_id: input.season_id,
      }

      try {
        await store.sessions.update(updatedSession)
        const idx = sessions.value.findIndex((s) => s._id === updatedSession._id)
        if (idx !== -1) sessions.value[idx] = updatedSession
      } catch (err) {
        console.error('Cập nhật buổi chơi thất bại.', err)
        await load()
        return { error: t('errors.updateSessionFailed') }
      }
      return { session: updatedSession }
    } finally {
      isSaving.value = false
    }
  }

  /**
   * Delete a session and roll back its offline Elo effect on involved players.
   * Detaches linked matches (`session_id = null`) before deleting the session so
   * `matches.session_id` FK never blocks deletion, and restores state on error.
   */
  const deleteSession = async (id: string): Promise<{ deleted?: boolean; error?: string }> => {
    if (deletingSessionId.value !== null || isSaving.value) return {}
    const session = sessions.value.find((s) => s._id === id)
    if (!session) return { error: t('errors.sessionNotFoundDelete') }

    deletingSessionId.value = id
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
        console.error('Xóa buổi chơi thất bại.', err)
        if (sessionRemoved) {
          try {
            await store.sessions.add(session)
          } catch (rollbackErr) {
            console.error('Khôi phục buổi chơi thất bại.', rollbackErr)
          }
        }
        await load()
        return { error: t('errors.deleteSessionFailed') }
      }

      players.value = nextPlayers
      sessions.value = sessions.value.filter((s) => s._id !== id)
      return { deleted: true }
    } finally {
      deletingSessionId.value = null
    }
  }

  return {
    seasons,
    sessions,
    players,
    isSaving,
    deletingSeasonId,
    deletingSessionId,
    load,
    sessionsForSeason,
    createSeason,
    updateSeason,
    deleteSeason,
    updateSessionMeta,
    deleteSession,
  }
}
