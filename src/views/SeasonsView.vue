<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import type { BatchSession, Season } from '@/domain/types'
import { formatDate, toLocalDateString } from '@/services/format'
import { useSeasonsManager } from '@/composables/useSeasonsManager'
import LanguageSwitcher from '@/components/LanguageSwitcher.vue'
import { useI18n } from '@/i18n'

const router = useRouter()
const { t } = useI18n()

const {
  seasons,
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
} = useSeasonsManager()

// --- View-local navigation / modal / toast / form state ---
const selectedSeason = ref<Season | null>(null)
const showAddSeasonModal = ref(false)
const showEditSeasonModal = ref(false)
const showEditSessionModal = ref(false)
const toastMessage = ref('')
const toastType = ref<'success' | 'error'>('success')
const formError = ref('')

const addSeasonForm = ref({ name: '', start_date: '', end_date: '', description: '' })
const editSeasonForm = ref({ _id: '', name: '', start_date: '', end_date: '', description: '' })
const editSessionForm = ref({ _id: '', date: '', note: '', season_id: null as string | null })

onMounted(load)

const showToast = (message: string, type: 'success' | 'error' = 'success') => {
  toastMessage.value = message
  toastType.value = type
  setTimeout(() => {
    toastMessage.value = ''
  }, 3000)
}

const sortedSeasons = computed(() =>
  [...seasons.value].sort((a, b) => b.start_date.localeCompare(a.start_date)),
)

const selectedSeasonSessions = computed<BatchSession[]>(() =>
  selectedSeason.value ? sessionsForSeason(selectedSeason.value._id) : [],
)

const sessionChangeSummary = (session: BatchSession) =>
  session.changes.map((c) => `${c.name} ${c.elo_gain >= 0 ? '+' : ''}${c.elo_gain.toFixed(2)}`).join(' • ')

// --- Season CRUD handlers ---
const handleCreateSeason = async () => {
  if (isSaving.value) return
  formError.value = ''
  const { season, error } = await createSeason(addSeasonForm.value)
  if (error) {
    formError.value = error
    return
  }
  if (!season) return
  showToast(t('seasonsView.addedSeasonToast', { name: season.name }))
  addSeasonForm.value = { name: '', start_date: '', end_date: '', description: '' }
  showAddSeasonModal.value = false
}

const openEditSeasonModal = (season: Season) => {
  editSeasonForm.value = {
    _id: season._id,
    name: season.name,
    start_date: season.start_date,
    end_date: season.end_date,
    description: season.description,
  }
  formError.value = ''
  showEditSeasonModal.value = true
}

const handleUpdateSeason = async () => {
  if (isSaving.value) return
  formError.value = ''
  const { season, error } = await updateSeason(editSeasonForm.value)
  if (error) {
    formError.value = error
    return
  }
  if (!season) return
  showToast(t('seasonsView.updatedSeasonToast', { name: season.name }))
  showEditSeasonModal.value = false
}

const handleDeleteSeason = async (season: Season) => {
  if (deletingSeasonId.value !== null || isSaving.value) return
  if (!confirm(t('seasonsView.deleteSeasonConfirm', { name: season.name }))) return
  const { deleted, error } = await deleteSeason(season._id)
  if (error) {
    showToast(error, 'error')
    return
  }
  if (deleted) showToast(t('seasonsView.deletedSeasonToast', { name: season.name }))
}

// --- Season detail navigation ---
const openSeasonDetail = (season: Season) => {
  selectedSeason.value = season
}

const backToSeasonList = () => {
  selectedSeason.value = null
}

// --- Session CRUD handlers ---
const openEditSessionModal = (session: BatchSession) => {
  editSessionForm.value = {
    _id: session._id,
    date: toLocalDateString(session.date),
    note: session.note,
    season_id: session.season_id,
  }
  formError.value = ''
  showEditSessionModal.value = true
}

const handleUpdateSession = async () => {
  if (isSaving.value) return
  formError.value = ''
  const { session, error } = await updateSessionMeta(editSessionForm.value)
  if (error) {
    formError.value = error
    return
  }
  if (!session) return
  showToast(t('seasonsView.updatedSessionToast'))
  showEditSessionModal.value = false
}

const handleDeleteSession = async (session: BatchSession) => {
  if (deletingSessionId.value !== null || isSaving.value) return
  if (!confirm(t('seasonsView.deleteSessionConfirm', { date: formatDate(session.date) }))) return
  const { deleted, error } = await deleteSession(session._id)
  if (error) {
    showToast(error, 'error')
    return
  }
  if (deleted) showToast(t('seasonsView.deletedSessionToast'))
}

const navigateToAddSession = () => {
  if (!selectedSeason.value) return
  router.push({ path: '/batch-update', query: { season: selectedSeason.value._id } })
}

const navigateToHome = (tab: 'leaderboard' | 'matches') => {
  router.push({ path: '/', query: { tab } })
}
</script>

<template>
  <div class="fixed inset-0 overflow-hidden overscroll-none md:static md:min-h-dvh bg-slate-950 text-slate-100 flex items-center justify-center p-0 md:p-6 font-sans">
    <div
      class="w-full md:max-w-md h-full md:h-[880px] bg-slate-900 shadow-2xl md:rounded-[40px] md:ring-8 md:ring-slate-800 overflow-hidden overscroll-none relative flex flex-col">
      <!-- Top Status Bar Mockup (Desktop only) -->
      <div
        class="hidden md:flex justify-between items-center px-8 pt-4 pb-2 bg-slate-900 text-xs font-medium text-slate-400 select-none z-10 shrink-0">
        <span>9:41</span>
      </div>

      <!-- App Header -->
      <header
        class="px-4 py-3.5 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 shrink-0 flex justify-between items-center gap-2 z-10">
        <div class="flex items-center space-x-3 min-w-0">
          <button v-if="selectedSeason" @click="backToSeasonList"
            class="w-11 h-11 rounded-xl bg-slate-800 text-slate-300 hover:text-slate-100 active:scale-95 flex items-center justify-center shrink-0 cursor-pointer"
            :aria-label="t('common.back')">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div
            class="w-10 h-10 rounded-xl bg-gradient-to-tr from-lime-400 to-emerald-500 flex items-center justify-center shadow-lg shadow-lime-500/20 shrink-0">
            <svg class="w-6 h-6 text-slate-950 stroke-current" fill="none" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
            </svg>
          </div>
          <div class="min-w-0">
            <h1
              class="text-base font-extrabold tracking-tight bg-gradient-to-r from-slate-50 to-slate-200 bg-clip-text text-transparent truncate">
              {{ selectedSeason ? selectedSeason.name : t('seasonsView.title') }}
            </h1>
            <p class="text-xs text-slate-400 font-medium truncate">
              {{ selectedSeason
                ? `${formatDate(selectedSeason.start_date)} - ${formatDate(selectedSeason.end_date)}`
                : t('seasonsView.subtitle') }}
            </p>
          </div>
        </div>

        <div class="flex items-center space-x-2 shrink-0">
          <LanguageSwitcher />
          <button v-if="!selectedSeason" @click="showAddSeasonModal = true"
            class="min-h-11 px-3.5 rounded-xl bg-lime-500/15 hover:bg-lime-500/25 active:scale-95 text-lime-400 hover:text-lime-300 transition-all border border-lime-500/30 text-sm font-bold flex items-center space-x-1.5 shrink-0 cursor-pointer">
            <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span>{{ t('common.add') }}</span>
          </button>
          <button v-else @click="navigateToAddSession"
            class="min-h-11 px-3.5 rounded-xl bg-lime-500/15 hover:bg-lime-500/25 active:scale-95 text-lime-400 hover:text-lime-300 transition-all border border-lime-500/30 text-sm font-bold flex items-center space-x-1.5 shrink-0 cursor-pointer">
            <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span>{{ t('seasonsView.addSession') }}</span>
          </button>
        </div>
      </header>

      <!-- Main Scrollable Content -->
      <div class="flex-1 overflow-y-auto overscroll-y-contain touch-pan-y pb-8 bg-slate-900/20">
        <!-- Toast Notification -->
        <transition enter-active-class="transition duration-300 ease-out"
          enter-from-class="transform -translate-y-4 opacity-0" enter-to-class="transform translate-y-0 opacity-100"
          leave-active-class="transition duration-200 ease-in" leave-from-class="transform translate-y-0 opacity-100"
          leave-to-class="transform -translate-y-4 opacity-0">
          <div v-if="toastMessage"
            class="mx-4 mt-4 p-3.5 rounded-xl border flex items-center space-x-2 text-sm font-semibold z-50 relative"
            :class="toastType === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-400'
              : 'bg-red-950/80 border-red-500/30 text-red-400'
              ">
            <span>{{ toastMessage }}</span>
          </div>
        </transition>

        <!-- SEASON LIST SCREEN -->
        <div v-if="!selectedSeason" class="px-4 pt-4 pb-6 space-y-3">
          <div v-if="sortedSeasons.length === 0" class="text-center py-12 text-slate-400 text-sm">
            {{ t('seasonsView.emptySeasons') }}
          </div>

          <div v-for="season in sortedSeasons" :key="season._id" @click="openSeasonDetail(season)"
            class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 hover:border-lime-500/40 active:bg-slate-800/50 transition-all cursor-pointer">
            <div class="min-w-0">
              <h4 class="text-base font-bold text-slate-100 truncate">{{ season.name }}</h4>
              <p class="text-xs text-slate-400 mt-1 font-medium">
                {{ formatDate(season.start_date) }} – {{ formatDate(season.end_date) }}
              </p>
              <p v-if="season.description" class="text-sm text-slate-300 mt-1.5 line-clamp-2">
                {{ season.description }}
              </p>
              <p class="text-xs text-lime-400 font-bold mt-2">
                {{ t('common.sessionsFullCount', { count: sessionsForSeason(season._id).length }) }}
              </p>
            </div>
            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80" @click.stop>
              <button @click="openEditSeasonModal(season)"
                class="min-h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-blue-400 hover:text-blue-300 transition-colors border border-slate-700 flex items-center gap-1.5 text-sm font-bold cursor-pointer"
                :title="t('seasonsView.editSeason')">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.83 20.013a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                </svg>
                <span>{{ t('common.edit') }}</span>
              </button>
              <button type="button" @click="handleDeleteSeason(season)"
                :disabled="deletingSeasonId !== null || isSaving"
                class="min-h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-red-900/40 active:scale-95 text-slate-300 hover:text-red-400 transition-colors border border-slate-700 flex items-center gap-1.5 text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                :title="t('seasonsView.deleteSeason')">
                <svg v-if="deletingSeasonId === season._id" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                </svg>
                <span>{{ deletingSeasonId === season._id ? t('common.deleting') : t('common.delete') }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- SESSION LIST SCREEN (for selected season) -->
        <div v-else class="px-4 pt-4 pb-6 space-y-3">
          <div v-if="selectedSeason.description" class="text-sm text-slate-300 pb-1">
            {{ selectedSeason.description }}
          </div>

          <div v-if="selectedSeasonSessions.length === 0" class="text-center py-12 text-slate-400 text-sm">
            {{ t('seasonsView.emptySessions') }}
          </div>

          <div v-for="session in selectedSeasonSessions" :key="session._id"
            class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 hover:border-slate-700 transition-all">
            <div class="min-w-0">
              <h4 class="text-base font-bold text-slate-100">{{ formatDate(session.date) }}</h4>
              <p class="text-sm text-slate-300 mt-0.5">{{ session.note }}</p>
              <p class="text-xs text-slate-400 mt-1.5 leading-relaxed">{{ sessionChangeSummary(session) }}</p>
            </div>
            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
              <button @click="openEditSessionModal(session)"
                class="min-h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-blue-400 hover:text-blue-300 transition-colors border border-slate-700 flex items-center gap-1.5 text-sm font-bold cursor-pointer"
                :title="t('seasonsView.editSession')">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.83 20.013a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                </svg>
                <span>{{ t('common.edit') }}</span>
              </button>
              <button type="button" @click="handleDeleteSession(session)"
                :disabled="deletingSessionId !== null || isSaving"
                class="min-h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-red-900/40 active:scale-95 text-slate-300 hover:text-red-400 transition-colors border border-slate-700 flex items-center gap-1.5 text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                :title="t('seasonsView.deleteSession')">
                <svg v-if="deletingSessionId === session._id" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                </svg>
                <span>{{ deletingSessionId === session._id ? t('common.deleting') : t('common.delete') }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- App Bottom Tab Bar -->
      <nav
        class="min-h-[72px] bg-slate-900/95 border-t border-slate-800 backdrop-blur-md flex justify-around items-center px-4 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] z-30 shrink-0">
        <button @click="navigateToHome('leaderboard')"
          class="flex flex-col items-center justify-center gap-1 min-w-[84px] min-h-[52px] rounded-xl transition-all focus:outline-none text-slate-400 hover:text-slate-200 cursor-pointer active:scale-95">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M12 15v5m-3 0h6M21 8a3 3 0 00-3-3H6a3 3 0 00-3 3v2a3 3 0 003 3h12a3 3 0 003-3V8z" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.rank') }}</span>
        </button>

        <button @click="router.push('/players')"
          class="flex flex-col items-center justify-center gap-1 min-w-[84px] min-h-[52px] rounded-xl transition-all focus:outline-none text-slate-400 hover:text-slate-200 cursor-pointer active:scale-95">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.109A3.318 3.318 0 0112 22.5c-1.258 0-2.4-.698-3-1.847V19.13M8.25 12h7.5m-7.5 3H12" />
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M18 9a3 3 0 11-6 0 3 3 0 016 0zM6 15a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.players') }}</span>
        </button>

        <button class="flex flex-col items-center justify-center gap-1 min-w-[84px] min-h-[52px] rounded-xl transition-all focus:outline-none text-lime-400">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.seasons') }}</span>
        </button>
      </nav>

      <!-- MODAL: ADD SEASON -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="showAddSeasonModal"
          class="absolute inset-x-0 bottom-0 max-h-[88%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-y-auto flex flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>
          <div class="px-5 pb-3 flex justify-between items-center shrink-0">
            <h2 class="text-lg font-extrabold text-slate-100">{{ t('seasonsView.addSeasonTitle') }}</h2>
            <button type="button" @click="!isSaving && (showAddSeasonModal = false)" :disabled="isSaving"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="px-5 space-y-4">
            <div v-if="formError"
              class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
              {{ formError }}
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.seasonName') }}</label>
              <input v-model="addSeasonForm.name" type="text" :placeholder="t('seasonsView.seasonNamePlaceholder')"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-3">
              <div class="space-y-1.5">
                <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.startDate') }}</label>
                <input v-model="addSeasonForm.start_date" type="date"
                  class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
              </div>
              <div class="space-y-1.5">
                <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.endDate') }}</label>
                <input v-model="addSeasonForm.end_date" type="date"
                  class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.description') }}</label>
              <textarea v-model="addSeasonForm.description" rows="2" :placeholder="t('seasonsView.descriptionPlaceholder')"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 resize-none"></textarea>
            </div>

            <button type="button" @click="handleCreateSeason" :disabled="isSaving"
              class="w-full flex items-center justify-center gap-2 py-3.5 min-h-[52px] bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 rounded-xl font-extrabold text-base shadow-lg shadow-lime-500/15 active:scale-[0.98] transition-all mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100">
              <svg v-if="isSaving" class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              <span>{{ isSaving ? t('seasonsView.adding') : t('seasonsView.addSeasonButton') }}</span>
            </button>
          </div>
        </div>
      </transition>

      <div v-if="showAddSeasonModal" @click="!isSaving && (showAddSeasonModal = false)"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>

      <!-- MODAL: EDIT SEASON -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="showEditSeasonModal"
          class="absolute inset-x-0 bottom-0 max-h-[88%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-y-auto flex flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>
          <div class="px-5 pb-3 flex justify-between items-center shrink-0">
            <h2 class="text-lg font-extrabold text-slate-100">{{ t('seasonsView.editSeasonTitle') }}</h2>
            <button type="button" @click="!isSaving && (showEditSeasonModal = false)" :disabled="isSaving"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="px-5 space-y-4">
            <div v-if="formError"
              class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
              {{ formError }}
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.seasonName') }}</label>
              <input v-model="editSeasonForm.name" type="text"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-3">
              <div class="space-y-1.5">
                <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.startDate') }}</label>
                <input v-model="editSeasonForm.start_date" type="date"
                  class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
              </div>
              <div class="space-y-1.5">
                <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.endDate') }}</label>
                <input v-model="editSeasonForm.end_date" type="date"
                  class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.description') }}</label>
              <textarea v-model="editSeasonForm.description" rows="2"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70 resize-none"></textarea>
            </div>

            <button type="button" @click="handleUpdateSeason" :disabled="isSaving"
              class="w-full flex items-center justify-center gap-2 py-3.5 min-h-[52px] bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 rounded-xl font-extrabold text-base shadow-lg shadow-lime-500/15 active:scale-[0.98] transition-all mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100">
              <svg v-if="isSaving" class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              <span>{{ isSaving ? t('common.saving') : t('common.saveChanges') }}</span>
            </button>
          </div>
        </div>
      </transition>

      <div v-if="showEditSeasonModal" @click="!isSaving && (showEditSeasonModal = false)"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>

      <!-- MODAL: EDIT SESSION -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="showEditSessionModal"
          class="absolute inset-x-0 bottom-0 max-h-[88%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-y-auto flex flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>
          <div class="px-5 pb-3 flex justify-between items-center shrink-0">
            <h2 class="text-lg font-extrabold text-slate-100">{{ t('seasonsView.editSessionTitle') }}</h2>
            <button type="button" @click="!isSaving && (showEditSessionModal = false)" :disabled="isSaving"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="px-5 space-y-4">
            <div v-if="formError"
              class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
              {{ formError }}
            </div>

            <p class="text-xs text-slate-400 leading-relaxed">
              {{ t('seasonsView.editSessionNotice') }}
            </p>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.playDate') }}</label>
              <input v-model="editSessionForm.date" type="date"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.note') }}</label>
              <input v-model="editSessionForm.note" type="text"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('seasonsView.season') }}</label>
              <select v-model="editSessionForm.season_id"
                class="w-full bg-slate-950 border border-slate-700/80 text-base font-medium text-slate-100 px-3.5 py-3 rounded-xl appearance-none focus:outline-none focus:border-lime-500/70">
                <option :value="null">{{ t('seasonsView.noSeason') }}</option>
                <option v-for="season in sortedSeasons" :key="season._id" :value="season._id">
                  {{ season.name }}
                </option>
              </select>
            </div>

            <button type="button" @click="handleUpdateSession" :disabled="isSaving"
              class="w-full flex items-center justify-center gap-2 py-3.5 min-h-[52px] bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 rounded-xl font-extrabold text-base shadow-lg shadow-lime-500/15 active:scale-[0.98] transition-all mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100">
              <svg v-if="isSaving" class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              <span>{{ isSaving ? t('common.saving') : t('common.saveChanges') }}</span>
            </button>
          </div>
        </div>
      </transition>

      <div v-if="showEditSessionModal" @click="!isSaving && (showEditSessionModal = false)"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>
    </div>
  </div>
</template>
