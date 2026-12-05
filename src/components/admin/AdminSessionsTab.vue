<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useInfiniteList } from '@/composables/useInfiniteList'
import type { BatchSession, MatchRecord, Player, Season } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { formatDate, toLocalDateString } from '@/services/format'
import { useI18n } from '@/i18n'

const { t, displayParticipantName } = useI18n()

const AdminMatchModal = defineAsyncComponent(() => import('@/components/admin/AdminMatchModal.vue'))
const AdminSessionMatchesList = defineAsyncComponent(
  () => import('@/components/admin/AdminSessionMatchesList.vue'),
)

const props = defineProps<{
  sessions: BatchSession[]
  seasons: Season[]
  players: Player[]
  matches: MatchRecord[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: {
    date: string
    note: string
    season_id: string | null
    offlinePlayerIds: string[]
  }) => Promise<ActionResult<BatchSession>>
  onUpdate: (input: {
    _id: string
    date: string
    note: string
    season_id: string | null
    offlinePlayerIds: string[]
  }) => Promise<ActionResult<BatchSession>>
  onDelete: (id: string) => Promise<ActionResult>
  onCreateMatch: (input: {
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange?: number
  }) => Promise<ActionResult<MatchRecord>>
  onUpdateMatch: (input: {
    id: string
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange: number
  }) => Promise<ActionResult<MatchRecord>>
  onDeleteMatch: (id: string) => Promise<ActionResult>
  onNotify: (message: string, type?: 'success' | 'error') => void
}>()

const searchQuery = ref('')
const seasonFilter = ref<string>('all')
const expandedSessionIds = ref<Set<string>>(new Set())

const showModal = ref(false)
const isEditing = ref(false)
const formError = ref('')
const form = ref({
  _id: '',
  date: toLocalDateString(),
  note: '',
  season_id: null as string | null,
  offlinePlayerIds: [] as string[],
})

const showMatchModal = ref(false)
const editingMatch = ref<MatchRecord | null>(null)
const matchDefaultSessionId = ref<string | null>(null)

const seasonNameMap = computed(() => new Map(props.seasons.map((s) => [s._id, s.name])))

const filteredSessions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return [...props.sessions]
    .filter((s) => {
      if (seasonFilter.value === 'none' && s.season_id !== null) return false
      if (
        seasonFilter.value !== 'all' &&
        seasonFilter.value !== 'none' &&
        s.season_id !== seasonFilter.value
      )
        return false
      if (!q) return true
      const seasonName = s.season_id ? (seasonNameMap.value.get(s.season_id) ?? '') : ''
      return (
        s.note.toLowerCase().includes(q) ||
        s.quarter.toLowerCase().includes(q) ||
        seasonName.toLowerCase().includes(q) ||
        formatDate(s.date).includes(q)
      )
    })
    .sort((a, b) => b.date.localeCompare(a.date))
})

const {
  visibleItems: visibleSessions,
  hasMore,
  remainingCount,
  sentinelRef,
  loadMore,
  reset: resetVisibleSessions,
} = useInfiniteList(filteredSessions, { initialSize: 20, step: 20 })

watch([searchQuery, seasonFilter], () => {
  resetVisibleSessions()
})

const toggleSession = (id: string) => {
  const next = new Set(expandedSessionIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedSessionIds.value = next
}

const matchCountFor = (sessionId: string) =>
  props.matches.filter((m) => m.session_id === sessionId).length

const offlineChangesFor = (session: BatchSession) =>
  session.changes.filter((c) => c.offline)

const activeChangesFor = (session: BatchSession) =>
  session.changes.filter((c) => !c.offline && c.games_played > 0)

const findActiveSeasonForDate = (date: string) =>
  props.seasons.find((s) => s.start_date <= date && date <= s.end_date)?._id ?? null

const openCreateModal = () => {
  const today = toLocalDateString()
  isEditing.value = false
  formError.value = ''
  form.value = {
    _id: '',
    date: today,
    note: '',
    season_id: findActiveSeasonForDate(today),
    offlinePlayerIds: [],
  }
  showModal.value = true
}

const openEditModal = (session: BatchSession) => {
  isEditing.value = true
  formError.value = ''
  form.value = {
    _id: session._id,
    date: toLocalDateString(session.date),
    note: session.note,
    season_id: session.season_id,
    offlinePlayerIds: session.changes.filter((c) => c.offline).map((c) => c.member_id),
  }
  showModal.value = true
}

const closeModal = () => {
  if (props.isSaving) return
  showModal.value = false
}

const toggleOfflinePlayer = (playerId: string) => {
  const idx = form.value.offlinePlayerIds.indexOf(playerId)
  if (idx === -1) form.value.offlinePlayerIds.push(playerId)
  else form.value.offlinePlayerIds.splice(idx, 1)
}

const handleSubmit = async () => {
  if (props.isSaving) return
  formError.value = ''

  if (isEditing.value) {
    const { data, error } = await props.onUpdate({ ...form.value })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify(t('adminSessions.updatedToast', { date: formatDate(data.date) }))
    showModal.value = false
  } else {
    const { data, error } = await props.onCreate({
      date: form.value.date,
      note: form.value.note,
      season_id: form.value.season_id,
      offlinePlayerIds: form.value.offlinePlayerIds,
    })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify(t('adminSessions.addedToast', { date: formatDate(data.date) }))
    showModal.value = false
  }
}

const handleDelete = async (session: BatchSession) => {
  if (props.deletingId !== null || props.isSaving) return
  if (!confirm(t('adminSessions.deleteConfirm', { date: formatDate(session.date) }))) return

  const { deleted, error } = await props.onDelete(session._id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify(t('adminSessions.deletedToast', { date: formatDate(session.date) }))
}

const openAddMatchForSession = (sessionId: string) => {
  editingMatch.value = null
  matchDefaultSessionId.value = sessionId
  showMatchModal.value = true
}

const openEditMatch = (match: MatchRecord) => {
  editingMatch.value = match
  matchDefaultSessionId.value = match.session_id
  showMatchModal.value = true
}

const handleDeleteMatch = async (match: MatchRecord) => {
  if (props.deletingId !== null || props.isSaving) return
  const winners =
    match.winner_names?.map(displayParticipantName).join(' & ') ??
    (match.winner_name ? displayParticipantName(match.winner_name) : '')
  const losers =
    match.loser_names?.map(displayParticipantName).join(' & ') ??
    (match.loser_name ? displayParticipantName(match.loser_name) : '')
  if (!confirm(t('adminSeasons.deleteMatchConfirm', { winners, losers, score: match.score }))) return

  const { deleted, error } = await props.onDeleteMatch(match.id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify(t('adminSeasons.deletedMatchToast'))
}
</script>

<template>
  <div class="space-y-4">
    <!-- Toolbar -->
    <div
      class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
        <div class="relative flex-1 max-w-sm">
          <span
            class="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
            <svg class="w-4 h-4 fill-none stroke-current" stroke-width="2.2" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="t('adminSessions.searchPlaceholder')"
            class="w-full bg-slate-950 text-sm text-slate-100 pl-10 pr-9 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            class="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-200 cursor-pointer"
            :aria-label="t('common.clearSearch')">
            ✕
          </button>
        </div>

        <select
          v-model="seasonFilter"
          class="bg-slate-950 border border-slate-700/80 text-sm font-semibold text-slate-200 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
          <option value="all">{{ t('adminSessions.allSeasons') }}</option>
          <option value="none">{{ t('adminSessions.noSeason') }}</option>
          <option v-for="season in seasons" :key="season._id" :value="season._id">
            {{ season.name }}
          </option>
        </select>
      </div>

      <button
        type="button"
        @click="openCreateModal"
        :disabled="isSaving || deletingId !== null"
        class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0">
        <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.6" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        <span>{{ t('adminSessions.addButton') }}</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredSessions.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-400">
      {{ t('adminSessions.empty') }}
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">{{ t('adminSessions.colDateQuarter') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminSessions.colNote') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminSessions.colSeason') }}</th>
              <th class="py-3.5 px-4 font-bold text-center">{{ t('adminSessions.colMatches') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminSessions.colEloChanges') }}</th>
              <th class="py-3.5 px-4 font-bold text-right">{{ t('adminSessions.colActions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <template v-for="session in visibleSessions" :key="session._id">
              <tr
                @click="toggleSession(session._id)"
                class="hover:bg-slate-800/35 transition-colors align-top cursor-pointer select-none">
                <td class="py-3.5 px-4 whitespace-nowrap">
                  <div class="flex items-center gap-2">
                    <svg
                      class="w-4 h-4 text-slate-400 transition-transform duration-150 shrink-0"
                      :class="{ 'rotate-90 text-lime-400': expandedSessionIds.has(session._id) }"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.4"
                      viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                    <div>
                      <p class="font-bold text-slate-100">{{ formatDate(session.date) }}</p>
                      <p class="text-xs text-lime-400 font-semibold">{{ session.quarter }}</p>
                    </div>
                  </div>
                </td>
                <td class="py-3.5 px-4 text-slate-200 max-w-xs">{{ session.note }}</td>
                <td class="py-3.5 px-4 text-xs">
                  <span
                    v-if="session.season_id && seasonNameMap.get(session.season_id)"
                    class="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 font-semibold border border-slate-700">
                    {{ seasonNameMap.get(session.season_id) }}
                  </span>
                  <span v-else class="text-slate-500">—</span>
                </td>
                <td class="py-3.5 px-4 text-center font-mono font-bold text-slate-200">
                  <span
                    class="inline-block px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700/80 text-xs">
                    {{ t('common.matchesCount', { count: matchCountFor(session._id) }) }}
                  </span>
                </td>
                <td class="py-3.5 px-4">
                  <div class="flex flex-wrap gap-1.5 max-w-md">
                    <span
                      v-for="c in activeChangesFor(session)"
                      :key="`act-${c.member_id}`"
                      class="text-[11px] font-mono px-2 py-0.5 rounded-md border"
                      :class="
                        c.elo_gain >= 0
                          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                          : 'bg-red-500/10 border-red-500/25 text-red-300'
                      ">
                      {{ c.name.split(' ').pop() }} {{ c.elo_gain >= 0 ? '+' : ''
                      }}{{ c.elo_gain.toFixed(2) }}
                    </span>
                    <span
                      v-for="c in offlineChangesFor(session)"
                      :key="`off-${c.member_id}`"
                      class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300">
                      {{ c.name.split(' ').pop() }} Off ({{ c.elo_gain.toFixed(2) }})
                    </span>
                    <span
                      v-if="
                        activeChangesFor(session).length === 0 &&
                        offlineChangesFor(session).length === 0
                      "
                      class="text-xs text-slate-500">
                      {{ t('adminSessions.noChanges') }}
                    </span>
                  </div>
                </td>
                <td class="py-3.5 px-4" @click.stop>
                  <div class="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      @click="openEditModal(session)"
                      :disabled="isSaving || deletingId !== null"
                      class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                      {{ t('common.edit') }}
                    </button>
                    <button
                      type="button"
                      @click="handleDelete(session)"
                      :disabled="deletingId !== null || isSaving"
                      class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                      <svg
                        v-if="deletingId === session._id"
                        class="w-3.5 h-3.5 animate-spin"
                        fill="none"
                        viewBox="0 0 24 24">
                        <circle
                          class="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          stroke-width="4" />
                        <path
                          class="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      <span>{{ deletingId === session._id ? t('common.deleting') : t('common.delete') }}</span>
                    </button>
                  </div>
                </td>
              </tr>

              <tr v-if="expandedSessionIds.has(session._id)" class="bg-slate-950/60">
                <td colspan="6" class="p-4">
                  <AdminSessionMatchesList
                    :session="session"
                    :matches="matches"
                    :is-saving="isSaving"
                    :deleting-id="deletingId"
                    @add-match="openAddMatchForSession"
                    @edit-match="openEditMatch"
                    @delete-match="handleDeleteMatch" />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredSessions.length > 0" class="md:hidden space-y-3">
      <div
        v-for="session in visibleSessions"
        :key="session._id"
        @click="toggleSession(session._id)"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5 cursor-pointer">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-2 min-w-0">
            <svg
              class="w-4 h-4 text-slate-400 transition-transform duration-150 shrink-0 mt-1"
              :class="{ 'rotate-90 text-lime-400': expandedSessionIds.has(session._id) }"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            <div class="min-w-0">
              <p class="font-bold text-slate-100">{{ formatDate(session.date) }}</p>
              <p class="text-xs text-slate-400 truncate">{{ session.note }}</p>
            </div>
          </div>
          <span class="text-xs font-bold text-lime-400 shrink-0">{{ session.quarter }}</span>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs pl-6">
          <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {{ t('common.matchesCount', { count: matchCountFor(session._id) }) }}
          </span>
          <span
            v-if="session.season_id && seasonNameMap.get(session.season_id)"
            class="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {{ seasonNameMap.get(session.season_id) }}
          </span>
          <span
            v-if="offlineChangesFor(session).length > 0"
            class="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
            {{ offlineChangesFor(session).length }} offline
          </span>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800/80" @click.stop>
          <button
            type="button"
            @click="openEditModal(session)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            {{ t('common.edit') }}
          </button>
          <button
            type="button"
            @click="handleDelete(session)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === session._id"
              class="w-3.5 h-3.5 animate-spin"
              fill="none"
              viewBox="0 0 24 24">
              <circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4" />
              <path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span>{{ deletingId === session._id ? t('common.deleting') : t('common.delete') }}</span>
          </button>
        </div>

        <div v-if="expandedSessionIds.has(session._id)" class="pt-1" @click.stop>
          <AdminSessionMatchesList
            :session="session"
            :matches="matches"
            :is-saving="isSaving"
            :deleting-id="deletingId"
            @add-match="openAddMatchForSession"
            @edit-match="openEditMatch"
            @delete-match="handleDeleteMatch" />
        </div>
      </div>
    </div>

    <!-- Infinite Scroll Sentinel + Manual Load More -->
    <div v-if="hasMore" ref="sentinelRef" class="pt-1 text-center">
      <button
        type="button"
        @click="loadMore"
        class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700 cursor-pointer active:scale-95 transition-all">
        {{ t('adminSessions.loadMore', { count: remainingCount }) }}
      </button>
    </div>

    <!-- Modal Create / Edit Session -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      @click.self="closeModal">
      <div
        class="w-full max-w-lg max-h-[90vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h3 class="text-base font-extrabold text-slate-100">
            {{ isEditing ? t('adminSessions.editTitle') : t('adminSessions.addTitle') }}
          </h3>
          <button
            type="button"
            @click="closeModal"
            :disabled="isSaving"
            class="w-8 h-8 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-50"
            :aria-label="t('common.close')">
            ✕
          </button>
        </div>

        <form class="p-5 space-y-4 overflow-y-auto" @submit.prevent="handleSubmit">
          <div
            v-if="formError"
            class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
            {{ formError }}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
                t('adminSessions.dateLabel')
              }}</label>
              <input
                v-model="form.date"
                type="date"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
                t('adminSessions.seasonLabel')
              }}</label>
              <select
                v-model="form.season_id"
                class="w-full bg-slate-950 border border-slate-700/80 text-sm font-medium text-slate-100 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
                <option :value="null">{{ t('adminSessions.noSeasonOption') }}</option>
                <option v-for="season in seasons" :key="season._id" :value="season._id">
                  {{ season.name }}
                </option>
              </select>
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              t('adminSessions.noteLabel')
            }}</label>
            <input
              v-model="form.note"
              type="text"
              :placeholder="t('adminSessions.notePlaceholder')"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
                {{ t('adminSessions.offlinePlayersLabel') }}
              </label>
              <span class="text-xs text-slate-500">{{
                t('adminSessions.selectedCount', { count: form.offlinePlayerIds.length })
              }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="p in players"
                :key="p._id"
                type="button"
                @click="toggleOfflinePlayer(p._id)"
                class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer"
                :class="
                  form.offlinePlayerIds.includes(p._id)
                    ? 'bg-red-500/20 border-red-500/50 text-red-200'
                    : 'bg-slate-950 border-slate-700/80 text-slate-300 hover:border-slate-500'
                ">
                {{ p.name }}
              </button>
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              @click="closeModal"
              :disabled="isSaving"
              class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-bold cursor-pointer disabled:opacity-50">
              {{ t('common.cancel') }}
            </button>
            <button
              type="submit"
              :disabled="isSaving"
              class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">
              <svg v-if="isSaving" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4" />
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>{{
                isSaving
                  ? t('common.saving')
                  : isEditing
                    ? t('common.saveChanges')
                    : t('adminSessions.addButton')
              }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Create / Edit Match (lazy-loaded on first open) -->
    <AdminMatchModal
      v-if="showMatchModal"
      :open="showMatchModal"
      :match="editingMatch"
      :default-session-id="matchDefaultSessionId"
      :players="players"
      :sessions="sessions"
      :is-saving="isSaving"
      :on-create="onCreateMatch"
      :on-update="onUpdateMatch"
      :on-notify="onNotify"
      @close="showMatchModal = false" />
  </div>
</template>
