<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import type { BatchSession, MatchRecord, Player, Season } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { formatDate } from '@/services/format'
import { useI18n } from '@/i18n'

const { t, displayParticipantName } = useI18n()

const AdminMatchModal = defineAsyncComponent(() => import('@/components/admin/AdminMatchModal.vue'))
const AdminSessionMatchesList = defineAsyncComponent(
  () => import('@/components/admin/AdminSessionMatchesList.vue'),
)

const props = defineProps<{
  seasons: Season[]
  sessions: BatchSession[]
  players: Player[]
  matches: MatchRecord[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: {
    name: string
    start_date: string
    end_date: string
    description: string
  }) => Promise<ActionResult<Season>>
  onUpdate: (input: {
    _id: string
    name: string
    start_date: string
    end_date: string
    description: string
  }) => Promise<ActionResult<Season>>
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
const expandedSeasonIds = ref<Set<string>>(new Set())
const expandedSessionIds = ref<Set<string>>(new Set())

const showModal = ref(false)
const isEditing = ref(false)
const formError = ref('')
const form = ref({
  _id: '',
  name: '',
  start_date: '',
  end_date: '',
  description: '',
})

const showMatchModal = ref(false)
const editingMatch = ref<MatchRecord | null>(null)
const matchDefaultSessionId = ref<string | null>(null)

const filteredSeasons = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = q
    ? props.seasons.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.description ?? '').toLowerCase().includes(q),
      )
    : [...props.seasons]
  return list.sort((a, b) => b.start_date.localeCompare(a.start_date))
})

const toggleSeason = (id: string) => {
  const next = new Set(expandedSeasonIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedSeasonIds.value = next
}

const toggleSession = (id: string) => {
  const next = new Set(expandedSessionIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedSessionIds.value = next
}

const sessionsForSeason = (seasonId: string) =>
  props.sessions
    .filter((s) => s.season_id === seasonId)
    .sort((a, b) => b.date.localeCompare(a.date))

const matchCountForSession = (sessionId: string) =>
  props.matches.filter((m) => m.session_id === sessionId).length

const offlineCountForSession = (session: BatchSession) =>
  session.changes.filter((c) => c.offline).length

const openCreateModal = () => {
  isEditing.value = false
  formError.value = ''
  form.value = { _id: '', name: '', start_date: '', end_date: '', description: '' }
  showModal.value = true
}

const openEditModal = (season: Season) => {
  isEditing.value = true
  formError.value = ''
  form.value = {
    _id: season._id,
    name: season.name,
    start_date: season.start_date,
    end_date: season.end_date,
    description: season.description ?? '',
  }
  showModal.value = true
}

const closeModal = () => {
  if (props.isSaving) return
  showModal.value = false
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
    props.onNotify(t('adminSeasons.updatedToast', { name: data.name }))
    showModal.value = false
  } else {
    const { data, error } = await props.onCreate({
      name: form.value.name,
      start_date: form.value.start_date,
      end_date: form.value.end_date,
      description: form.value.description,
    })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify(t('adminSeasons.addedToast', { name: data.name }))
    showModal.value = false
  }
}

const handleDelete = async (season: Season) => {
  if (props.deletingId !== null || props.isSaving) return
  if (!confirm(t('adminSeasons.deleteConfirm', { name: season.name }))) return

  const { deleted, error } = await props.onDelete(season._id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify(t('adminSeasons.deletedToast', { name: season.name }))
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
          :placeholder="t('adminSeasons.searchPlaceholder')"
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

      <button
        type="button"
        @click="openCreateModal"
        :disabled="isSaving || deletingId !== null"
        class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0">
        <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.6" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        <span>{{ t('adminSeasons.addButton') }}</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredSeasons.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-400">
      {{ t('adminSeasons.empty') }}
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">{{ t('adminSeasons.colName') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminSeasons.colPeriod') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminSeasons.colDescription') }}</th>
              <th class="py-3.5 px-4 font-bold text-center">{{ t('adminSeasons.colSessions') }}</th>
              <th class="py-3.5 px-4 font-bold text-right">{{ t('adminSeasons.colActions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <template v-for="season in filteredSeasons" :key="season._id">
              <tr
                @click="toggleSeason(season._id)"
                class="hover:bg-slate-800/35 transition-colors cursor-pointer select-none">
                <td class="py-3.5 px-4">
                  <div class="flex items-center gap-2.5">
                    <svg
                      class="w-4 h-4 text-slate-400 transition-transform duration-150 shrink-0"
                      :class="{ 'rotate-90 text-lime-400': expandedSeasonIds.has(season._id) }"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.4"
                      viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                    <div>
                      <p class="font-bold text-slate-100">{{ season.name }}</p>
                      <p class="text-xs font-mono text-slate-500">{{ season._id }}</p>
                    </div>
                  </div>
                </td>
                <td class="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                  {{ formatDate(season.start_date) }} – {{ formatDate(season.end_date) }}
                </td>
                <td class="py-3.5 px-4 text-slate-400 max-w-xs truncate">
                  {{ season.description || '—' }}
                </td>
                <td class="py-3.5 px-4 text-center">
                  <span
                    class="inline-block px-2.5 py-1 rounded-lg bg-lime-500/15 text-lime-400 font-bold text-xs border border-lime-500/25">
                    {{ t('common.sessionsCount', { count: sessionsForSeason(season._id).length }) }}
                  </span>
                </td>
                <td class="py-3.5 px-4" @click.stop>
                  <div class="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      @click="openEditModal(season)"
                      :disabled="isSaving || deletingId !== null"
                      class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                      {{ t('common.edit') }}
                    </button>
                    <button
                      type="button"
                      @click="handleDelete(season)"
                      :disabled="deletingId !== null || isSaving"
                      class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                      <svg
                        v-if="deletingId === season._id"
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
                      <span>{{ deletingId === season._id ? t('common.deleting') : t('common.delete') }}</span>
                    </button>
                  </div>
                </td>
              </tr>

              <!-- Expanded Sessions for this Season -->
              <tr v-if="expandedSeasonIds.has(season._id)" class="bg-slate-950/60">
                <td colspan="5" class="p-4">
                  <div class="space-y-2.5">
                    <p class="text-xs uppercase font-bold text-slate-400 tracking-wider">
                      {{
                        t('adminSeasons.sessionsInSeason', {
                          name: season.name,
                          count: sessionsForSeason(season._id).length,
                        })
                      }}
                    </p>

                    <div
                      v-if="sessionsForSeason(season._id).length === 0"
                      class="py-5 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                      {{ t('adminSeasons.noSessionsInSeason') }}
                    </div>

                    <div v-else class="space-y-2">
                      <div
                        v-for="session in sessionsForSeason(season._id)"
                        :key="session._id"
                        class="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
                        <div
                          @click.stop="toggleSession(session._id)"
                          class="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-800/40 transition-colors cursor-pointer select-none">
                          <div class="flex items-center gap-2.5 min-w-0">
                            <svg
                              class="w-4 h-4 text-slate-400 transition-transform duration-150 shrink-0"
                              :class="{
                                'rotate-90 text-lime-400': expandedSessionIds.has(session._id),
                              }"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="2.4"
                              viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                            </svg>
                            <div class="min-w-0">
                              <div class="flex items-center gap-2 flex-wrap">
                                <span class="text-sm font-bold text-slate-100">{{
                                  formatDate(session.date)
                                }}</span>
                                <span class="text-xs font-semibold text-lime-400">{{
                                  session.quarter
                                }}</span>
                              </div>
                              <p class="text-xs text-slate-400 truncate">{{ session.note }}</p>
                            </div>
                          </div>

                          <div class="flex items-center gap-2 shrink-0 text-xs">
                            <span
                              v-if="offlineCountForSession(session) > 0"
                              class="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/30 font-semibold">
                              {{ offlineCountForSession(session) }} offline
                            </span>
                            <span
                              class="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 font-mono font-bold border border-slate-700">
                              {{ t('common.matchesCount', { count: matchCountForSession(session._id) }) }}
                            </span>
                          </div>
                        </div>

                        <div
                          v-if="expandedSessionIds.has(session._id)"
                          class="px-3.5 pb-3.5 pt-1 border-t border-slate-800/80">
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
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredSeasons.length > 0" class="md:hidden space-y-3">
      <div
        v-for="season in filteredSeasons"
        :key="season._id"
        @click="toggleSeason(season._id)"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5 cursor-pointer">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-2 min-w-0">
            <svg
              class="w-4 h-4 text-slate-400 transition-transform duration-150 shrink-0 mt-1"
              :class="{ 'rotate-90 text-lime-400': expandedSeasonIds.has(season._id) }"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            <div class="min-w-0">
              <p class="font-bold text-slate-100">{{ season.name }}</p>
              <p class="text-xs text-slate-400 mt-0.5">
                {{ formatDate(season.start_date) }} – {{ formatDate(season.end_date) }}
              </p>
            </div>
          </div>
          <span
            class="px-2.5 py-1 rounded-lg bg-lime-500/15 text-lime-400 font-bold text-xs border border-lime-500/25 shrink-0">
            {{ t('common.sessionsCount', { count: sessionsForSeason(season._id).length }) }}
          </span>
        </div>
        <p v-if="season.description" class="text-xs text-slate-300 pl-6">
          {{ season.description }}
        </p>

        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800/80" @click.stop>
          <button
            type="button"
            @click="openEditModal(season)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            {{ t('common.edit') }}
          </button>
          <button
            type="button"
            @click="handleDelete(season)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === season._id"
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
            <span>{{ deletingId === season._id ? t('common.deleting') : t('common.delete') }}</span>
          </button>
        </div>

        <!-- Expanded Sessions on Mobile -->
        <div
          v-if="expandedSeasonIds.has(season._id)"
          class="pt-2 border-t border-slate-800/80 space-y-2"
          @click.stop>
          <p class="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
            {{ t('adminSeasons.sessionsInSeasonMobile', { count: sessionsForSeason(season._id).length }) }}
          </p>

          <div
            v-if="sessionsForSeason(season._id).length === 0"
            class="py-4 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            {{ t('adminSeasons.noSessionsInSeason') }}
          </div>

          <div v-else class="space-y-2">
            <div
              v-for="session in sessionsForSeason(season._id)"
              :key="`mob-${session._id}`"
              class="bg-slate-950/80 border border-slate-800 rounded-xl overflow-hidden">
              <div
                @click="toggleSession(session._id)"
                class="p-3 flex items-center justify-between gap-2 cursor-pointer">
                <div class="flex items-start gap-2 min-w-0">
                  <svg
                    class="w-4 h-4 text-slate-400 transition-transform duration-150 shrink-0 mt-0.5"
                    :class="{ 'rotate-90 text-lime-400': expandedSessionIds.has(session._id) }"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.4"
                    viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-slate-100">
                      {{ formatDate(session.date) }} ·
                      <span class="text-lime-400">{{ session.quarter }}</span>
                    </p>
                    <p class="text-xs text-slate-400 truncate">{{ session.note }}</p>
                  </div>
                </div>
                <span
                  class="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 font-mono text-[11px] font-bold shrink-0">
                  {{ t('common.matchesCount', { count: matchCountForSession(session._id) }) }}
                </span>
              </div>

              <div
                v-if="expandedSessionIds.has(session._id)"
                class="px-2.5 pb-2.5 pt-1 border-t border-slate-800/80">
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
        </div>
      </div>
    </div>

    <!-- Modal Create / Edit Season -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      @click.self="closeModal">
      <div
        class="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 class="text-base font-extrabold text-slate-100">
            {{ isEditing ? t('adminSeasons.editTitle') : t('adminSeasons.addTitle') }}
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

        <form class="p-5 space-y-4" @submit.prevent="handleSubmit">
          <div
            v-if="formError"
            class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
            {{ formError }}
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              t('adminSeasons.nameLabel')
            }}</label>
            <input
              v-model="form.name"
              type="text"
              :placeholder="t('adminSeasons.namePlaceholder')"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
                t('adminSeasons.startDate')
              }}</label>
              <input
                v-model="form.start_date"
                type="date"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
                t('adminSeasons.endDate')
              }}</label>
              <input
                v-model="form.end_date"
                type="date"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              t('adminSeasons.description')
            }}</label>
            <textarea
              v-model="form.description"
              rows="2"
              :placeholder="t('adminSeasons.descriptionPlaceholder')"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 resize-none"></textarea>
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
                    : t('adminSeasons.addButton')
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
