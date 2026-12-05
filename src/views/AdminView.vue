<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AdminMatchesTab from '@/components/admin/AdminMatchesTab.vue'
import AdminPlayersTab from '@/components/admin/AdminPlayersTab.vue'
import AdminSeasonsTab from '@/components/admin/AdminSeasonsTab.vue'
import AdminSessionsTab from '@/components/admin/AdminSessionsTab.vue'
import { useAdminAuth } from '@/composables/useAdminAuth'
import { useAdminManager } from '@/composables/useAdminManager'

type AdminTab = 'players' | 'seasons' | 'sessions' | 'matches'

const VALID_TABS: AdminTab[] = ['players', 'seasons', 'sessions', 'matches']

const route = useRoute()
const router = useRouter()

const { isAuthenticated, isDefaultPin, login, logout } = useAdminAuth()
const {
  players,
  seasons,
  sessions,
  matches,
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
  recalculateAllElo,
} = useAdminManager()

const passwordInput = ref('')
const showPassword = ref(false)
const loginError = ref('')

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

const handlePinInput = (e: Event) => {
  const target = e.target as HTMLInputElement
  const cleaned = target.value.replace(/\D/g, '').slice(0, 6)
  passwordInput.value = cleaned
  target.value = cleaned
  if (loginError.value) loginError.value = ''
}

const handleLogin = () => {
  loginError.value = ''
  if (passwordInput.value.length !== 6) {
    loginError.value = 'Vui lòng nhập đủ 6 chữ số.'
    return
  }
  const ok = login(passwordInput.value)
  if (!ok) {
    loginError.value = 'Mã PIN không đúng.'
    return
  }
  passwordInput.value = ''
  void fetchInitialData()
}

const handleLogout = () => {
  logout()
  passwordInput.value = ''
  loginError.value = ''
  void router.replace('/')
}

const handleRefresh = async () => {
  if (isLoading.value) return
  const { error } = await loadAll()
  if (error) showToast(error, 'error')
  else showToast('Đã tải lại dữ liệu mới nhất!')
}

const handleRecalculate = async () => {
  if (isRecalculating.value || isSaving.value || deletingId.value !== null) return
  if (
    !confirm(
      'Tính lại toàn bộ Elo và lịch sử cho tất cả tuyển thủ từ điểm gốc dựa trên toàn bộ trận đấu và buổi chơi offline hiện có?',
    )
  ) {
    return
  }
  const { error } = await recalculateAllElo()
  if (error) showToast(error, 'error')
  else showToast('Đã tính lại toàn bộ Elo hệ thống!')
}

const navItems = computed(() => [
  { id: 'players' as AdminTab, label: 'Tuyển thủ', count: players.value.length },
  { id: 'seasons' as AdminTab, label: 'Mùa giải', count: seasons.value.length },
  { id: 'sessions' as AdminTab, label: 'Buổi chơi', count: sessions.value.length },
  { id: 'matches' as AdminTab, label: 'Trận đấu', count: matches.value.length },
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
        <div class="flex items-center gap-3">
          <div
            class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-lime-400 to-emerald-500 flex items-center justify-center text-slate-950 font-black text-lg shadow-lg shadow-lime-500/20">
            BL
          </div>
          <div>
            <h1 class="text-lg font-extrabold text-slate-100">BangLang Admin</h1>
            <p class="text-xs text-slate-400">Đăng nhập để quản lý dữ liệu CLB</p>
          </div>
        </div>

        <form class="space-y-4" @submit.prevent="handleLogin">
          <div
            v-if="loginError"
            class="p-3 rounded-xl bg-red-950/80 border border-red-500/30 text-red-300 text-sm font-semibold">
            {{ loginError }}
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
              Mã PIN Admin (6 chữ số)
            </label>
            <div class="relative">
              <input
                :value="passwordInput"
                @input="handlePinInput"
                :type="showPassword ? 'text' : 'password'"
                inputmode="numeric"
                maxlength="6"
                placeholder="••••••"
                autocomplete="one-time-code"
                class="w-full bg-slate-950 text-center font-mono text-xl tracking-[0.4em] text-slate-100 pl-3.5 pr-16 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
              <button
                type="button"
                @click="showPassword = !showPassword"
                class="absolute inset-y-0 right-0 px-3 text-xs font-bold text-slate-400 hover:text-slate-200 cursor-pointer">
                {{ showPassword ? 'Ẩn' : 'Hiện' }}
              </button>
            </div>
            <p v-if="isDefaultPin" class="text-[11px] text-amber-400/90">
              Đang dùng mã PIN mặc định (chưa cấu hình VITE_ADMIN_PIN).
            </p>
          </div>

          <button
            type="submit"
            :disabled="passwordInput.length !== 6"
            class="w-full py-3 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-sm hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            Đăng nhập Admin
          </button>
        </form>

        <div class="pt-2 border-t border-slate-800 text-center">
          <button
            type="button"
            @click="router.push('/')"
            class="text-xs font-semibold text-slate-400 hover:text-lime-400 transition-colors cursor-pointer">
            ← Quay về ứng dụng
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
              <h1 class="text-base font-extrabold text-slate-100">Admin Panel</h1>
              <p class="text-xs text-slate-400">BangLang Tennis</p>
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
              Liên kết nhanh
            </p>
            <button
              type="button"
              @click="router.push('/')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              Bảng xếp hạng (/)
            </button>
            <button
              type="button"
              @click="router.push('/players')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              Trang tuyển thủ (/players)
            </button>
            <button
              type="button"
              @click="router.push('/seasons')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              Trang mùa giải (/seasons)
            </button>
            <button
              type="button"
              @click="router.push('/batch-update')"
              class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer">
              Cập nhật buổi (/batch-update)
            </button>
          </div>
        </div>

        <button
          type="button"
          @click="handleLogout"
          class="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-300 text-sm font-bold border border-slate-700 cursor-pointer">
          Đăng xuất
        </button>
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
                <h1 class="text-sm font-extrabold text-slate-100">BangLang Admin</h1>
                <p class="text-[11px] text-slate-400">Quản trị dữ liệu</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="router.push('/')"
                class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold border border-slate-700 cursor-pointer">
                App
              </button>
              <button
                type="button"
                @click="handleLogout"
                class="px-3 py-1.5 rounded-lg bg-slate-800 text-red-300 text-xs font-bold border border-slate-700 cursor-pointer">
                Thoát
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
                Quản lý {{ navItems.find((i) => i.id === activeTab)?.label }}
              </h2>
              <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
                Thao tác trực tiếp trên Players, Seasons, Sessions và Matches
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
                <span>{{ isLoading ? 'Đang tải...' : 'Làm mới' }}</span>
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
                <span>{{ isRecalculating ? 'Đang tính lại...' : 'Tính lại Elo' }}</span>
              </button>
            </div>
          </div>

          <!-- KPI Strip -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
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
            :is-saving="isSaving"
            :deleting-id="deletingId"
            :on-create="createSeason"
            :on-update="updateSeason"
            :on-delete="deleteSeason"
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
            :on-notify="showToast" />

          <AdminMatchesTab
            v-else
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
        </main>
      </div>
    </div>
  </div>
</template>
