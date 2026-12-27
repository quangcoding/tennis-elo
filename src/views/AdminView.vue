<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAdminAuth } from '@/composables/useAdminAuth'
import { useAdminManager } from '@/composables/useAdminManager'
import LanguageSwitcher from '@/components/LanguageSwitcher.vue'
import { useI18n } from '@/i18n'

const AdminPinPad = defineAsyncComponent(() => import('@/components/AdminPinPad.vue'))
const AdminPlayersTab = defineAsyncComponent(() => import('@/components/admin/AdminPlayersTab.vue'))
const AdminSeasonsTab = defineAsyncComponent(() => import('@/components/admin/AdminSeasonsTab.vue'))
const AdminSessionsTab = defineAsyncComponent(
  () => import('@/components/admin/AdminSessionsTab.vue'),
)
const AdminMatchesTab = defineAsyncComponent(() => import('@/components/admin/AdminMatchesTab.vue'))
const AdminTournamentsTab = defineAsyncComponent(
  () => import('@/components/admin/AdminTournamentsTab.vue'),
)
const AdminEloResetsTab = defineAsyncComponent(
  () => import('@/components/admin/AdminEloResetsTab.vue'),
)

type AdminTab = 'players' | 'seasons' | 'sessions' | 'matches' | 'tournaments' | 'resets'

const VALID_TABS: AdminTab[] = [
  'players',
  'seasons',
  'sessions',
  'matches',
  'tournaments',
  'resets',
]

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const { isAuthenticated, isDefaultPin, login, logout } = useAdminAuth()
const {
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
} = useAdminManager()

const loginError = ref('')
const loginErrorKey = ref(0)

const toastMessage = ref('')
const toastType = ref<'success' | 'error'>('success')
let toastTimer: ReturnType<typeof setTimeout> | null = null

const showToast = (message: string, type: 'success' | 'error' = 'success') => {
  toastMessage.value = message
  toastType.value = type
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastMessage.value = ''
  }, 3500)
}

const activeTab = ref<AdminTab>('players')

const syncTabFromRoute = () => {
  const q = route.query.tab
  if (typeof q === 'string' && VALID_TABS.includes(q as AdminTab)) {
    activeTab.value = q as AdminTab
  }
}

const selectTab = (tab: AdminTab) => {
  activeTab.value = tab
  router.replace({ path: '/admin', query: { tab } })
}

watch(
  () => route.query.tab,
  () => {
    syncTabFromRoute()
  },
  { immediate: true },
)

const fetchInitialData = async () => {
  const { error } = await loadAll()
  if (error) showToast(error, 'error')
}

onMounted(() => {
  if (isAuthenticated.value) {
    void fetchInitialData()
  }
})

const handleLogin = (pin: string) => {
  loginError.value = ''
  if (!login(pin)) {
    loginError.value = t('home.adminPinWrong')
    loginErrorKey.value += 1
    return
  }
  void fetchInitialData()
}

const handleLogout = () => {
  logout()
  loginError.value = ''
  void router.replace('/')
}

const handleRefresh = async () => {
  if (isLoading.value) return
  const { error } = await loadAll()
  if (error) showToast(error, 'error')
  else showToast(t('admin.refreshedToast'))
}

const handleRecalculate = async () => {
  if (isRecalculating.value || isSaving.value || deletingId.value !== null) return
  if (!confirm(t('admin.recalculateConfirm'))) {
    return
  }
  const { error } = await recalculateAllElo()
  if (error) showToast(error, 'error')
  else showToast(t('admin.recalculateSuccess'))
}

const navItems = computed(() => [
  { id: 'players' as AdminTab, label: t('admin.tabs.players'), count: players.value.length },
  { id: 'seasons' as AdminTab, label: t('admin.tabs.seasons'), count: seasons.value.length },
  { id: 'sessions' as AdminTab, label: t('admin.tabs.sessions'), count: sessions.value.length },
  { id: 'matches' as AdminTab, label: t('admin.tabs.matches'), count: matches.value.length },
  { id: 'tournaments' as AdminTab, label: t('admin.tabs.tournaments'), count: tournaments.value.length },
  { id: 'resets' as AdminTab, label: t('admin.tabs.resets'), count: eloResets.value.length },
])
</script>

<template>
  <div class="min-h-dvh bg-slate-950 text-slate-100 font-sans">
    <!-- LOGIN GATE -->
    <div
      v-if="!isAuthenticated"
      class="min-h-dvh flex items-center justify-center p-4">
      <div
        class="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-lime-400 to-emerald-500 flex items-center justify-center text-slate-950 font-black text-lg shadow-lg shadow-lime-500/20 shrink-0">
              BL
            </div>
            <div class="min-w-0">
              <h1 class="text-lg font-extrabold text-slate-100 truncate">{{ t('admin.loginTitle') }}</h1>
              <p class="text-xs text-slate-400 truncate">{{ t('admin.loginSubtitle') }}</p>
            </div>
          </div>
          <LanguageSwitcher size="sm" />
        </div>

        <AdminPinPad
          :error="loginError"
          :error-key="loginErrorKey"
          :show-default-hint="isDefaultPin"
          @submit="handleLogin"
          @clear-error="loginError = ''" />

        <div class="pt-2 border-t border-slate-800 text-center">
          <button
            type="button"
            @click="router.push('/')"
            class="text-xs font-semibold text-slate-400 hover:text-lime-400 transition-colors cursor-pointer">
            {{ t('admin.backToApp') }}
          </button>
        </div>
      </div>
    </div>

    <!-- DASHBOARD -->
    <div v-else class="min-h-dvh flex flex-col lg:flex-row">
      <!-- Desktop Sidebar -->
      <aside
        class="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 bg-slate-900/90 border-r border-slate-800 p-5 justify-between">
        <div class="space-y-6">
          <div class="flex items-center gap-3 px-1">
            <div
              class="w-10 h-10 rounded-xl bg-gradient-to-tr from-lime-400 to-emerald-500 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-lime-500/20">
              BL
            </div>
            <div>
              <h1 class="text-base font-extrabold text-slate-100">{{ t('admin.panelTitle') }}</h1>
              <p class="text-xs text-slate-400">{{ t('admin.brandSubtitle') }}</p>
            </div>
          </div>

          <nav class="space-y-1.5">
            <button
              v-for="item in navItems"
              :key="item.id"
              type="button"
              @click="selectTab(item.id)"
              class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer"
              :class="
                activeTab === item.id
                  ? 'bg-lime-500/15 text-lime-400 border border-lime-500/30'
                  : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
              ">
              <span>{{ item.label }}</span>
              <span
                class="text-xs font-mono px-2 py-0.5 rounded-md"
                :class="
                  activeTab === item.id
                    ? 'bg-lime-500/20 text-lime-300'
                    : 'bg-slate-800 text-slate-400'
                ">
                {{ item.count }}
              </span>
            </button>
          </nav>

          <div class="pt-4 border-t border-slate-800 space-y-1.5">
            <p class="px-3 text-[11px] uppercase font-bold text-slate-500 tracking-wider">
              {{ t('admin.quickLinks') }}
            </p>
            <button
              type="button"
              @click="router.push('/')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              {{ t('admin.linkLeaderboard') }}
            </button>
            <button
              type="button"
              @click="router.push('/players')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              {{ t('admin.linkPlayers') }}
            </button>
            <button
              type="button"
              @click="router.push('/seasons')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              {{ t('admin.linkSeasons') }}
            </button>
            <button
              type="button"
              @click="router.push('/batch-update')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              {{ t('admin.linkBatchUpdate') }}
            </button>
          </div>
        </div>

        <div class="space-y-3 pt-4 border-t border-slate-800">
          <LanguageSwitcher variant="segmented" />
          <button
            type="button"
            @click="handleLogout"
            class="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-300 text-sm font-bold border border-slate-700 cursor-pointer">
            {{ t('nav.logout') }}
          </button>
        </div>
      </aside>

      <!-- Main Workspace -->
      <div class="flex-1 flex flex-col min-w-0">
        <!-- Mobile Header & Tabs -->
        <header
          class="lg:hidden bg-slate-900/95 border-b border-slate-800 px-4 py-3 space-y-3 sticky top-0 z-30 backdrop-blur-md">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <div
                class="w-9 h-9 rounded-xl bg-gradient-to-tr from-lime-400 to-emerald-500 flex items-center justify-center text-slate-950 font-black text-sm">
                BL
              </div>
              <div>
                <h1 class="text-sm font-extrabold text-slate-100">{{ t('admin.loginTitle') }}</h1>
                <p class="text-[11px] text-slate-400">{{ t('admin.mobileSubtitle') }}</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <LanguageSwitcher size="sm" />
              <button
                type="button"
                @click="router.push('/')"
                class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold border border-slate-700 cursor-pointer">
                {{ t('nav.app') }}
              </button>
              <button
                type="button"
                @click="handleLogout"
                class="px-3 py-1.5 rounded-lg bg-slate-800 text-red-300 text-xs font-bold border border-slate-700 cursor-pointer">
                {{ t('nav.exit') }}
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              v-for="item in navItems"
              :key="`mob-${item.id}`"
              type="button"
              @click="selectTab(item.id)"
              class="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer"
              :class="
                activeTab === item.id
                  ? 'bg-lime-500 text-slate-950 border-lime-500'
                  : 'bg-slate-950 text-slate-300 border-slate-700/80'
              ">
              {{ item.label }} ({{ item.count }})
            </button>
          </div>
        </header>

        <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <!-- Top KPI & Action Bar -->
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 class="text-xl sm:text-2xl font-black text-slate-100">
                {{ t('admin.manageHeading', { tab: navItems.find((i) => i.id === activeTab)?.label ?? '' }) }}
              </h2>
              <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
                {{ t('admin.manageSubtitle') }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                @click="handleRefresh"
                :disabled="isLoading"
                class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs sm:text-sm font-bold border border-slate-700 flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                <svg
                  class="w-4 h-4"
                  :class="{ 'animate-spin': isLoading }"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>{{ isLoading ? t('common.loading') : t('common.refresh') }}</span>
              </button>

              <button
                type="button"
                @click="handleRecalculate"
                :disabled="isRecalculating || isSaving || deletingId !== null"
                class="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs sm:text-sm font-bold border border-amber-500/30 flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                <svg
                  v-if="isRecalculating"
                  class="w-4 h-4 animate-spin"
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
                <span>{{ isRecalculating ? t('admin.recalculating') : t('admin.recalculateElo') }}</span>
              </button>
            </div>
          </div>

          <!-- KPI Strip -->
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <button
              v-for="item in navItems"
              :key="`kpi-${item.id}`"
              type="button"
              @click="selectTab(item.id)"
              class="text-left p-4 rounded-2xl border transition-all cursor-pointer"
              :class="
                activeTab === item.id
                  ? 'bg-slate-900 border-lime-500/40 shadow-lg shadow-lime-500/5'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
              ">
              <p class="text-xs uppercase font-bold text-slate-400 tracking-wider">
                {{ item.label }}
              </p>
              <p
                class="text-2xl font-black mt-1"
                :class="activeTab === item.id ? 'text-lime-400' : 'text-slate-100'">
                {{ item.count }}
              </p>
            </button>
          </div>

          <!-- Toast Banner -->
          <div
            v-if="toastMessage"
            class="p-3.5 rounded-xl border text-sm font-semibold"
            :class="
              toastType === 'success'
                ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-300'
                : 'bg-red-950/80 border-red-500/30 text-red-300'
            ">
            {{ toastMessage }}
          </div>

          <!-- Active Tab Content -->
          <AdminPlayersTab
            v-if="activeTab === 'players'"
            :players="players"
            :is-saving="isSaving"
            :deleting-id="deletingId"
            :on-create="createPlayer"
            :on-update="updatePlayer"
            :on-delete="deletePlayer"
            :on-notify="showToast" />

          <AdminSeasonsTab
            v-else-if="activeTab === 'seasons'"
            :seasons="seasons"
            :sessions="sessions"
            :players="players"
            :matches="matches"
            :is-saving="isSaving"
            :deleting-id="deletingId"
            :on-create="createSeason"
            :on-update="updateSeason"
            :on-delete="deleteSeason"
            :on-create-match="createMatch"
            :on-update-match="updateMatch"
            :on-delete-match="deleteMatch"
            :on-notify="showToast" />

          <AdminSessionsTab
            v-else-if="activeTab === 'sessions'"
            :sessions="sessions"
            :seasons="seasons"
            :players="players"
            :matches="matches"
            :is-saving="isSaving"
            :deleting-id="deletingId"
            :on-create="createSession"
            :on-update="updateSession"
            :on-delete="deleteSession"
            :on-create-match="createMatch"
            :on-update-match="updateMatch"
            :on-delete-match="deleteMatch"
            :on-notify="showToast" />

          <AdminMatchesTab
            v-else-if="activeTab === 'matches'"
            :matches="matches"
            :players="players"
            :sessions="sessions"
            :seasons="seasons"
            :is-saving="isSaving"
            :deleting-id="deletingId"
            :on-create="createMatch"
            :on-update="updateMatch"
            :on-delete="deleteMatch"
            :on-notify="showToast" />

          <AdminTournamentsTab
            v-else-if="activeTab === 'tournaments'"
            :tournaments="tournaments"
            :players="players"
            :is-saving="isSaving"
            :deleting-id="deletingId"
            :on-create="createTournament"
            :on-update="updateTournament"
            :on-delete="deleteTournament"
            :on-notify="showToast" />

          <AdminEloResetsTab
            v-else
            :elo-resets="eloResets"
            :is-saving="isSaving"
            :deleting-id="deletingId"
            :on-create="createEloReset"
            :on-update="updateEloReset"
            :on-delete="deleteEloReset"
            :on-notify="showToast" />
        </main>
      </div>
    </div>
  </div>
</template>
