<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import type { Player } from '@/domain/types'
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import LanguageSwitcher from '@/components/LanguageSwitcher.vue'
import { usePlayersManager } from '@/composables/usePlayersManager'
import { useI18n } from '@/i18n'

const router = useRouter()
const { t } = useI18n()

// Player data + CRUD come from the composable (storage-agnostic via DI).
const {
  players,
  searchQuery,
  sortBy,
  isSaving,
  deletingPlayerId,
  filteredPlayers,
  load,
  createPlayer,
  updatePlayer,
  deletePlayer,
} = usePlayersManager()

// --- View-local modal / toast / form state ---
const showAddModal = ref(false)
const showEditModal = ref(false)
const toastMessage = ref('')
const toastType = ref<'success' | 'error'>('success')

const addForm = ref({ name: '', initial_score: 6.0 })
const editForm = ref({ _id: '', name: '', initial_score: 6.0, current_score: 6.0 })
const formError = ref('')

onMounted(load)

const showToast = (message: string, type: 'success' | 'error' = 'success') => {
  toastMessage.value = message
  toastType.value = type
  setTimeout(() => {
    toastMessage.value = ''
  }, 3000)
}

// --- CRUD handlers (validation + persistence live in the composable) ---
const handleCreatePlayer = async () => {
  if (isSaving.value) return
  formError.value = ''
  const { player, error } = await createPlayer(addForm.value)
  if (error) {
    formError.value = error
    return
  }
  if (!player) return
  showToast(t('playersView.addedToast', { name: player.name }))
  addForm.value.name = ''
  addForm.value.initial_score = 6.0
  showAddModal.value = false
}

const openEditModal = (player: Player) => {
  editForm.value = {
    _id: player._id,
    name: player.name,
    initial_score: player.initial_score,
    current_score: player.current_score,
  }
  formError.value = ''
  showEditModal.value = true
}

const handleUpdatePlayer = async () => {
  if (isSaving.value) return
  formError.value = ''
  const { player, error } = await updatePlayer(editForm.value)
  if (error) {
    formError.value = error
    return
  }
  if (!player) return
  showToast(t('playersView.updatedToast', { name: player.name }))
  showEditModal.value = false
}

const handleDeletePlayer = async (id: string, name: string) => {
  if (deletingPlayerId.value !== null || isSaving.value) return
  const player = players.value.find((p) => p._id === id)
  if (!player) return

  const message =
    player.matches_played > 0
      ? t('playersView.deleteConfirmWithMatches', { name, matches: player.matches_played })
      : t('playersView.deleteConfirmNoMatches', { name })

  if (confirm(message)) {
    const { deleted, error } = await deletePlayer(id)
    if (error) {
      showToast(error, 'error')
      return
    }
    if (deleted) showToast(t('playersView.deletedToast', { name }))
  }
}

const navigateToHome = (tab: 'leaderboard' | 'matches') => {
  router.push({ path: '/', query: { tab } })
}
</script>

<template>
  <!-- Responsive App Shell -->
  <div class="fixed inset-0 overflow-hidden overscroll-none md:static md:min-h-dvh bg-slate-950 text-slate-100 flex items-center justify-center p-0 md:p-6 font-sans">
    <!-- Phone Screen Container Mockup -->
    <div
      class="w-full md:max-w-md h-full md:h-[880px] bg-slate-900 shadow-2xl md:rounded-[40px] md:ring-8 md:ring-slate-800 overflow-hidden overscroll-none relative flex flex-col">
      <!-- Top Status Bar Mockup (Desktop only) -->
      <div
        class="hidden md:flex justify-between items-center px-8 pt-4 pb-2 bg-slate-900 text-xs font-medium text-slate-400 select-none z-10 shrink-0">
        <span>9:41</span>
        <div class="flex items-center space-x-2">
          <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
            <path
              d="M12 3c-4.97 0-9 4.03-9 9 0 2.12.74 4.07 1.97 5.61L4.35 19.4c3.9 3.89 10.21 3.89 14.1 0l1.38-1.79C21.06 16.07 21.8 14.12 21.8 12c0-4.97-4.03-9-9-9zm0 15c-3.31 0-6-2.69-6-6 0-1.42.49-2.72 1.32-3.75l8.43 10.95c-1.03.83-2.33 1.32-3.75 1.32zm5.1-2.55L8.67 4.5c1.03-.83 2.33-1.32 3.75-1.32 3.31 0 6 2.69 6 6 0 1.42-.49 2.72-1.32 3.75z" />
          </svg>
          <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M12 21l-12-12c5-5 14-5 19 0l-7 12zm-3-3l3 3 3-3c-1.5-1.5-4.5-1.5-6 0z" />
          </svg>
          <div class="w-5 h-2.5 border border-slate-400 rounded-xs p-0.5 flex items-center">
            <div class="h-full w-3.5 bg-slate-400 rounded-xs"></div>
          </div>
        </div>
      </div>

      <!-- App Header -->
      <header
        class="px-4 py-3.5 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 shrink-0 flex justify-between items-center z-10">
        <div class="flex items-center space-x-3 min-w-0">
          <div
            class="w-10 h-10 rounded-xl bg-gradient-to-tr from-lime-400 to-emerald-500 flex items-center justify-center shadow-lg shadow-lime-500/20 shrink-0">
            <!-- Users Icon -->
            <svg class="w-6 h-6 text-slate-950 stroke-current" fill="none" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.109A3.318 3.318 0 0112 22.5c-1.258 0-2.4-.698-3-1.847V19.13M8.25 12h7.5m-7.5 3H12" />
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M18 9a3 3 0 11-6 0 3 3 0 016 0zM6 15a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <div class="min-w-0">
            <h1
              class="text-base font-extrabold tracking-tight bg-gradient-to-r from-slate-50 to-slate-200 bg-clip-text text-transparent truncate">
              {{ t('playersView.title') }}
            </h1>
            <p class="text-xs text-slate-400 font-medium truncate">{{ t('playersView.subtitle') }}</p>
          </div>
        </div>

        <div class="flex items-center space-x-2 shrink-0">
          <LanguageSwitcher />
          <button @click="router.push('/seasons')"
            class="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-slate-100 transition-all border border-slate-700/70 flex items-center justify-center cursor-pointer"
            :title="t('playersView.manageSeasons')" :aria-label="t('playersView.manageSeasons')">
            <svg class="w-5 h-5 stroke-current" fill="none" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
            </svg>
          </button>
          <button @click="showAddModal = true"
            class="min-h-11 px-3.5 rounded-xl bg-lime-500/15 hover:bg-lime-500/25 active:scale-95 text-lime-400 hover:text-lime-300 transition-all border border-lime-500/30 text-sm font-bold flex items-center space-x-1.5 cursor-pointer">
            <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span>{{ t('common.add') }}</span>
          </button>
        </div>
      </header>

      <!-- Main Scrollable Content -->
      <div class="flex-1 overflow-y-auto overscroll-y-contain touch-pan-y pb-28 bg-slate-900/20">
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

        <!-- Search and Sort controls -->
        <div class="px-4 pt-4 pb-3 sticky top-0 bg-slate-900/95 backdrop-blur-md z-20 space-y-3">
          <div class="relative">
            <span class="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
              <svg class="w-5 h-5 fill-none stroke-current" stroke-width="2.2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input v-model="searchQuery" type="text" :placeholder="t('playersView.searchPlaceholder')"
              class="w-full bg-slate-950/95 text-base text-slate-100 pl-11 pr-11 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 transition-colors" />
            <button v-if="searchQuery" @click="searchQuery = ''"
              class="absolute inset-y-0 right-0 flex items-center justify-center w-11 text-slate-400 hover:text-slate-200 cursor-pointer"
              :aria-label="t('common.clearSearch')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="flex items-center justify-between gap-3">
            <label class="text-xs uppercase font-bold text-slate-400 tracking-wider shrink-0">{{ t('playersView.sortLabel') }}</label>
            <div class="relative flex-1">
              <select v-model="sortBy"
                class="w-full bg-slate-950 border border-slate-700/80 text-sm font-bold text-slate-200 px-3.5 py-2.5 min-h-11 rounded-xl appearance-none focus:outline-none focus:border-lime-500/70">
                <option value="name">{{ t('playersView.sortName') }}</option>
                <option value="elo_desc">{{ t('playersView.sortEloDesc') }}</option>
                <option value="elo_asc">{{ t('playersView.sortEloAsc') }}</option>
                <option value="matches_desc">{{ t('playersView.sortMatchesDesc') }}</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Players List -->
        <div class="px-4 pt-1 pb-6 space-y-3">
          <div v-if="filteredPlayers.length === 0" class="text-center py-12 text-slate-400 text-sm">
            {{ t('playersView.empty') }}
          </div>

          <div v-for="player in filteredPlayers" :key="player._id"
            class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 hover:border-slate-700 transition-all">
            <div class="flex items-center justify-between gap-3">
              <!-- Avatar & Details -->
              <div class="flex items-center space-x-3 min-w-0">
                <PlayerAvatar
                  :name="player.name"
                  :avatar-url="player.avatar_url"
                  class="w-12 h-12 rounded-full text-sm shadow-md" />

                <div class="min-w-0">
                  <h4 class="text-base font-bold text-slate-100 truncate">{{ player.name }}</h4>
                  <p class="text-xs text-slate-400 mt-0.5 font-medium">
                    {{
                      t('playersView.statsLine', {
                        matches: player.matches_played,
                        wins: player.wins,
                        losses: player.losses,
                      })
                    }}
                  </p>
                  <p class="text-xs text-lime-400 font-semibold mt-0.5">
                    {{
                      t('playersView.winRate', {
                        rate:
                          player.matches_played > 0
                            ? Math.round((player.wins / player.matches_played) * 100)
                            : 0,
                      })
                    }}
                  </p>
                </div>
              </div>

              <!-- Score -->
              <div class="text-right shrink-0">
                <span
                  class="inline-block px-3 py-1.5 rounded-xl bg-slate-950 font-mono text-base font-black text-lime-400 border border-lime-500/25">
                  {{ player.current_score.toFixed(2) }}
                </span>
                <p class="text-xs text-slate-400 font-medium mt-1">Elo</p>
              </div>
            </div>

            <!-- Action buttons (spacious side-by-side touch targets) -->
            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
              <button @click="openEditModal(player)"
                class="min-h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-blue-400 hover:text-blue-300 transition-colors border border-slate-700 flex items-center gap-1.5 text-sm font-bold cursor-pointer"
                :title="t('playersView.editInfo')">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.83 20.013a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                </svg>
                <span>{{ t('common.edit') }}</span>
              </button>
              <button type="button" @click="handleDeletePlayer(player._id, player.name)"
                :disabled="deletingPlayerId !== null || isSaving"
                class="min-h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-red-900/40 active:scale-95 text-slate-300 hover:text-red-400 transition-colors border border-slate-700 flex items-center gap-1.5 text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                :title="t('playersView.deletePlayer')">
                <svg v-if="deletingPlayerId === player._id" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                </svg>
                <span>{{ deletingPlayerId === player._id ? t('common.deleting') : t('common.delete') }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- App Bottom Tab Bar -->
      <nav
        class="absolute bottom-0 left-0 right-0 min-h-[72px] bg-slate-900/95 border-t border-slate-800 backdrop-blur-md flex justify-around items-center px-4 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] z-30 shrink-0">
        <!-- Leaderboard Tab trigger -->
        <button @click="navigateToHome('leaderboard')"
          class="flex flex-col items-center justify-center gap-1 min-w-[84px] min-h-[52px] rounded-xl transition-all focus:outline-none text-slate-400 hover:text-slate-200 cursor-pointer active:scale-95">
          <!-- Trophy Icon -->
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M12 15v5m-3 0h6M21 8a3 3 0 00-3-3H6a3 3 0 00-3 3v2a3 3 0 003 3h12a3 3 0 003-3V8z" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.rank') }}</span>
        </button>

        <!-- Plus Action Button (FAB) -> Opens Add Player Modal on this screen -->
        <button @click="showAddModal = true"
          class="w-14 h-14 rounded-full bg-gradient-to-tr from-lime-400 to-emerald-500 text-slate-950 flex items-center justify-center shadow-xl shadow-lime-500/25 -translate-y-4 hover:scale-105 active:scale-95 transition-all focus:outline-none cursor-pointer"
          :aria-label="t('playersView.addNewTitle')">
          <svg class="w-7 h-7 stroke-current" fill="none" stroke-width="3" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
        </button>

        <!-- Matches Tab trigger -->
        <button @click="navigateToHome('matches')"
          class="flex flex-col items-center justify-center gap-1 min-w-[84px] min-h-[52px] rounded-xl transition-all focus:outline-none text-slate-400 hover:text-slate-200 cursor-pointer active:scale-95">
          <!-- Tennis ball Activity Feed Icon -->
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.matches') }}</span>
        </button>
      </nav>

      <!-- MODAL A: ADD PLAYER SHEET -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="showAddModal"
          class="absolute inset-x-0 bottom-0 max-h-[88%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-y-auto flex flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <!-- Drag Handle -->
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>

          <!-- Sheet Header -->
          <div class="px-5 pb-3 flex justify-between items-center shrink-0">
            <h2 class="text-lg font-extrabold text-slate-100">{{ t('playersView.addNewTitle') }}</h2>
            <button type="button" @click="!isSaving && (showAddModal = false)" :disabled="isSaving"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Add Form Content -->
          <div class="px-5 space-y-4">
            <!-- Validation error message -->
            <div v-if="formError"
              class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
              {{ formError }}
            </div>

            <!-- Player Name -->
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('playersView.fullName') }}</label>
              <input v-model="addForm.name" type="text" :placeholder="t('playersView.fullNamePlaceholder')"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
            </div>

            <!-- Initial score / Elo -->
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('playersView.initialElo') }}</label>
              <input v-model.number="addForm.initial_score" type="number" step="0.1" placeholder="6.0"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
              <p class="text-xs text-slate-400">{{ t('playersView.initialEloHint') }}</p>
            </div>

            <button type="button" @click="handleCreatePlayer" :disabled="isSaving"
              class="w-full flex items-center justify-center gap-2 py-3.5 min-h-[52px] bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 rounded-xl font-extrabold text-base shadow-lg shadow-lime-500/15 active:scale-[0.98] transition-all mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100">
              <svg v-if="isSaving" class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              <span>{{ isSaving ? t('playersView.adding') : t('playersView.addButton') }}</span>
            </button>
          </div>
        </div>
      </transition>

      <div v-if="showAddModal" @click="!isSaving && (showAddModal = false)"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>

      <!-- MODAL B: EDIT PLAYER SHEET -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="showEditModal"
          class="absolute inset-x-0 bottom-0 max-h-[88%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-y-auto flex flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <!-- Drag Handle -->
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>

          <!-- Sheet Header -->
          <div class="px-5 pb-3 flex justify-between items-center shrink-0">
            <h2 class="text-lg font-extrabold text-slate-100">{{ t('playersView.editTitle') }}</h2>
            <button type="button" @click="!isSaving && (showEditModal = false)" :disabled="isSaving"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Edit Form Content -->
          <div class="px-5 space-y-4">
            <!-- Validation error message -->
            <div v-if="formError"
              class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
              {{ formError }}
            </div>

            <!-- Player Name -->
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('playersView.fullName') }}</label>
              <input v-model="editForm.name" type="text"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
            </div>

            <!-- Initial score / Elo -->
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('playersView.initialElo') }}</label>
              <input v-model.number="editForm.initial_score" type="number" step="0.1"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <!-- Current score / Elo -->
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('playersView.currentElo') }}</label>
              <input v-model.number="editForm.current_score" type="number" step="0.01"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
              <p class="text-xs text-slate-400">{{ t('playersView.currentEloWarning') }}</p>
            </div>

            <button type="button" @click="handleUpdatePlayer" :disabled="isSaving"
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

      <div v-if="showEditModal" @click="!isSaving && (showEditModal = false)"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>
    </div>
  </div>
</template>

<style scoped>
/* Hide scrollbar for Chrome, Safari and Opera */
.no-scrollbar::-webkit-scrollbar {
  display: none;
}

/* Hide scrollbar for IE, Edge and Firefox */
.no-scrollbar {
  -ms-overflow-style: none;
  /* IE and Edge */
  scrollbar-width: none;
  /* Firefox */
}
</style>
