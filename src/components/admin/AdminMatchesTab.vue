<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useInfiniteList } from '@/composables/useInfiniteList'
import type { BatchSession, MatchRecord, Player, Season } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { formatDate, formatDateTime } from '@/services/format'
import { useI18n } from '@/i18n'

const { t, displayParticipantName } = useI18n()

const AdminMatchModal = defineAsyncComponent(() => import('@/components/admin/AdminMatchModal.vue'))

const props = defineProps<{
  matches: MatchRecord[]
  players: Player[]
  sessions: BatchSession[]
  seasons: Season[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: {
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange?: number
  }) => Promise<ActionResult<MatchRecord>>
  onUpdate: (input: {
    id: string
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange: number
  }) => Promise<ActionResult<MatchRecord>>
  onDelete: (id: string) => Promise<ActionResult>
  onNotify: (message: string, type?: 'success' | 'error') => void
}>()

const searchQuery = ref('')
const seasonFilter = ref<string>('all')
const sessionFilter = ref<string>('all')

const showModal = ref(false)
const editingMatch = ref<MatchRecord | null>(null)

const sessionMap = computed(() => new Map(props.sessions.map((s) => [s._id, s])))
const sortedSessions = computed(() =>
  [...props.sessions].sort((a, b) => b.date.localeCompare(a.date)),
)

const filteredMatches = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return [...props.matches]
    .filter((m) => {
      if (seasonFilter.value !== 'all') {
        const sess = m.session_id ? sessionMap.value.get(m.session_id) : undefined
        if (seasonFilter.value === 'none') {
          if (sess?.season_id) return false
        } else if (sess?.season_id !== seasonFilter.value) {
          return false
        }
      }
      if (sessionFilter.value === 'none' && m.session_id !== null) return false
      if (
        sessionFilter.value !== 'all' &&
        sessionFilter.value !== 'none' &&
        m.session_id !== sessionFilter.value
      ) {
        return false
      }
      if (!q) return true
      const winners = (m.winner_names?.join(' ') ?? m.winner_name ?? '').toLowerCase()
      const losers = (m.loser_names?.join(' ') ?? m.loser_name ?? '').toLowerCase()
      return (
        winners.includes(q) ||
        losers.includes(q) ||
        m.score.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
      )
    })
    .sort((a, b) => b.played_at.localeCompare(a.played_at))
})

const {
  visibleItems: visibleMatches,
  hasMore,
  remainingCount,
  sentinelRef,
  loadMore,
  reset: resetVisibleMatches,
} = useInfiniteList(filteredMatches, { initialSize: 30, step: 30 })

watch([searchQuery, seasonFilter, sessionFilter], () => {
  resetVisibleMatches()
})

const winnerLabel = (m: MatchRecord) =>
  m.winner_names?.map(displayParticipantName).join(' & ') ??
  (m.winner_name ? displayParticipantName(m.winner_name) : '')
const loserLabel = (m: MatchRecord) =>
  m.loser_names?.map(displayParticipantName).join(' & ') ??
  (m.loser_name ? displayParticipantName(m.loser_name) : '')
const isDoubles = (m: MatchRecord) =>
  (m.winner_ids?.length ?? 1) > 1 || (m.loser_ids?.length ?? 1) > 1

const sessionLabel = (sessionId: string | null) => {
  if (!sessionId) return '—'
  const s = sessionMap.value.get(sessionId)
  return s ? `${formatDate(s.date)} · ${s.note}` : sessionId
}

const openCreateModal = () => {
  editingMatch.value = null
  showModal.value = true
}

const openEditModal = (match: MatchRecord) => {
  editingMatch.value = match
  showModal.value = true
}

const handleDelete = async (match: MatchRecord) => {
  if (props.deletingId !== null || props.isSaving) return
  if (
    !confirm(
      t('adminSeasons.deleteMatchConfirm', {
        winners: winnerLabel(match),
        losers: loserLabel(match),
        score: match.score,
      }),
    )
  )
    return

  const { deleted, error } = await props.onDelete(match.id)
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
      class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
        <div class="relative">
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
            :placeholder="t('adminMatches.searchPlaceholder')"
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
          <option value="all">{{ t('adminMatches.allSeasons') }}</option>
          <option value="none">{{ t('adminMatches.noSeason') }}</option>
          <option v-for="season in seasons" :key="season._id" :value="season._id">
            {{ season.name }}
          </option>
        </select>

        <select
          v-model="sessionFilter"
          class="bg-slate-950 border border-slate-700/80 text-sm font-semibold text-slate-200 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
          <option value="all">{{ t('adminMatches.allSessions') }}</option>
          <option value="none">{{ t('adminMatches.noSession') }}</option>
          <option v-for="s in sortedSessions" :key="s._id" :value="s._id">
            {{ formatDate(s.date) }} · {{ s.note }}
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
        <span>{{ t('adminMatches.addButton') }}</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredMatches.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-400">
      {{ t('adminMatches.empty') }}
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">{{ t('adminMatches.colTime') }}</th>
              <th class="py-3.5 px-4 font-bold text-center">{{ t('adminMatches.colType') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminMatches.colWinners') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminMatches.colLosers') }}</th>
              <th class="py-3.5 px-4 font-bold text-center">{{ t('adminMatches.colScore') }}</th>
              <th class="py-3.5 px-4 font-bold text-center">{{ t('adminMatches.colElo') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminMatches.colSession') }}</th>
              <th class="py-3.5 px-4 font-bold text-right">{{ t('adminMatches.colActions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <tr
              v-for="match in visibleMatches"
              :key="match.id"
              class="hover:bg-slate-800/35 transition-colors">
              <td class="py-3 px-4 text-xs text-slate-300 whitespace-nowrap font-mono">
                {{ formatDateTime(match.played_at) }}
              </td>
              <td class="py-3 px-4 text-center">
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                  :class="
                    isDoubles(match)
                      ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                      : 'bg-lime-500/15 border-lime-500/30 text-lime-300'
                  ">
                  {{ isDoubles(match) ? t('common.doublesShort') : t('common.singlesShort') }}
                </span>
              </td>
              <td class="py-3 px-4 font-bold text-emerald-400">{{ winnerLabel(match) }}</td>
              <td class="py-3 px-4 font-semibold text-red-400">{{ loserLabel(match) }}</td>
              <td class="py-3 px-4 text-center">
                <span
                  class="inline-block px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-xs font-black text-lime-400 border border-lime-500/20">
                  {{ match.score }}
                </span>
              </td>
              <td class="py-3 px-4 text-center font-mono text-xs text-slate-300">
                ±{{ match.elo_change.toFixed(2) }}
              </td>
              <td class="py-3 px-4 text-xs text-slate-400 max-w-[180px] truncate">
                {{ sessionLabel(match.session_id) }}
              </td>
              <td class="py-3 px-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    @click="openEditModal(match)"
                    :disabled="isSaving || deletingId !== null"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    {{ t('common.edit') }}
                  </button>
                  <button
                    type="button"
                    @click="handleDelete(match)"
                    :disabled="deletingId !== null || isSaving"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg
                      v-if="deletingId === match.id"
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
                    <span>{{ deletingId === match.id ? t('common.deleting') : t('common.delete') }}</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredMatches.length > 0" class="md:hidden space-y-3">
      <div
        v-for="match in visibleMatches"
        :key="match.id"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="space-y-1 min-w-0">
            <p class="text-sm font-bold text-emerald-400 truncate">W: {{ winnerLabel(match) }}</p>
            <p class="text-sm font-semibold text-red-400 truncate">L: {{ loserLabel(match) }}</p>
          </div>
          <div class="text-right shrink-0">
            <span
              class="inline-block px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-xs font-black text-lime-400 border border-lime-500/20">
              {{ match.score }}
            </span>
            <p class="text-[11px] font-mono text-slate-400 mt-1">
              ±{{ match.elo_change.toFixed(2) }}
            </p>
          </div>
        </div>
        <div class="flex items-center justify-between text-xs text-slate-400">
          <span>{{ formatDateTime(match.played_at) }}</span>
          <span>{{ isDoubles(match) ? t('common.doubles') : t('common.singles') }}</span>
        </div>
        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            @click="openEditModal(match)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            {{ t('common.edit') }}
          </button>
          <button
            type="button"
            @click="handleDelete(match)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === match.id"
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
            <span>{{ deletingId === match.id ? t('common.deleting') : t('common.delete') }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Infinite Scroll Sentinel + Manual Load More -->
    <div v-if="hasMore" ref="sentinelRef" class="pt-1 text-center">
      <button
        type="button"
        @click="loadMore"
        class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700 cursor-pointer active:scale-95 transition-all">
        {{ t('adminMatches.loadMore', { count: remainingCount }) }}
      </button>
    </div>

    <!-- Modal Create / Edit Match (lazy-loaded on first open) -->
    <AdminMatchModal
      v-if="showModal"
      :open="showModal"
      :match="editingMatch"
      :players="players"
      :sessions="sessions"
      :is-saving="isSaving"
      :on-create="onCreate"
      :on-update="onUpdate"
      :on-notify="onNotify"
      @close="showModal = false" />
  </div>
</template>
