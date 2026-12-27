<script setup lang="ts">
import { ref, computed, defineAsyncComponent, nextTick, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { MatchRecord, Player } from '@/domain/types'
import { isGuestId, makeGuestId } from '@/domain/constants'
import {
  formatDate,
  formatMonthYear,
  formatRelativeDate,
  toLocalMonthString,
} from '@/services/format'
import { compressAvatarToBase64 } from '@/services/image'
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import LanguageSwitcher from '@/components/LanguageSwitcher.vue'
import { useAdminAuth } from '@/composables/useAdminAuth'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { useLeaderboard, type MatchSuccess } from '@/composables/useLeaderboard'
import { useI18n } from '@/i18n'

const AdminPinPad = defineAsyncComponent(() => import('@/components/AdminPinPad.vue'))

const route = useRoute()
const router = useRouter()
const { t, displayParticipantName } = useI18n()
const isDev = import.meta.env.DEV
const {
  isAuthenticated: isAdmin,
  isDefaultPin,
  checkAuth,
  login: loginAdmin,
  logout: logoutAdmin,
} = useAdminAuth()

// All data-driven state & actions come from the composable (storage-agnostic via DI).
const {
  players,
  matches,
  seasons,
  tournaments,
  latestEloReset,
  currentTab,
  searchQuery,
  sortBy,
  selectedMonth,
  matchDate,
  matchSeasonId,
  matchUpdateLoading,
  matchUpdateError,
  matchSubmitLoading,
  cancellingMatchId,
  resetLoading,
  avatarUpdating,
  profileUpdating,
  playersLoading,
  secondaryLoading,
  secondaryLoaded,
  initLeaderboard,
  ensureSecondaryLoaded,
  openAddMatch,
  resetToDefault: resetStore,
  updatePlayerAvatar,
  updatePlayerProfile,
  submitMatch: recordMatch,
  submitMatchDayUpdate,
  cancelMatch,
  shiftSelectedMonth,
  resetToCurrentMonth,
  filteredPlayers,
  matchesByDay,
  matchDayEntries,
  matchDayHistory,
  getPlayerRank,
  getLatestSessionTrend,
  availableMonths,
  monthlyGainList,
  monthlyStats,
} = useLeaderboard()

// --- View-local modal state ---
const showAddMatchModal = ref(false)
const showDetailModal = ref(false)
const showAllAchievements = ref(false)
const showFabMenu = ref(false)
const activePlayer = ref<Player | null>(null)

// --- Admin avatar upload / camera & profile edit state ---
const showAvatarActionSheet = ref(false)
const showEditProfileModal = ref(false)
const editProfileError = ref('')
const editProfileForm = ref({
  name: '',
  strengths: '',
  play_style: '',
})
const avatarFeedback = ref<{ message: string; type: 'success' | 'error' } | null>(null)
const uploadInputRef = ref<HTMLInputElement | null>(null)
const cameraInputRef = ref<HTMLInputElement | null>(null)
let avatarFeedbackTimer: ReturnType<typeof setTimeout> | null = null

const setAvatarFeedback = (message: string, type: 'success' | 'error' = 'success') => {
  avatarFeedback.value = { message, type }
  if (avatarFeedbackTimer) clearTimeout(avatarFeedbackTimer)
  avatarFeedbackTimer = setTimeout(() => {
    avatarFeedback.value = null
  }, 3500)
}

// --- Admin PIN login modal state ---
const showAdminLoginModal = ref(false)
const adminPinError = ref('')
const adminPinErrorKey = ref(0)

// Toast feedback for quick actions (e.g. confirming the day's Elo update)
const toastMessage = ref('')
const toastType = ref<'success' | 'error'>('success')
const showToast = (message: string, type: 'success' | 'error' = 'success') => {
  toastMessage.value = message
  toastType.value = type
  setTimeout(() => {
    toastMessage.value = ''
  }, 3000)
}

// Add Match Form — supports singles & doubles (Elo calc still WIP)
const winnerIds = ref<string[]>([])
const loserIds = ref<string[]>([])
const setScore = ref('6-4')
const formError = ref('')
const matchSuccessData = ref<MatchSuccess>(null)

// Hovered chart point in details modal
const hoveredChartPoint = ref<{ x: number; y: number; val: number; idx: number } | null>(null)
const monthPillsContainer = ref<HTMLElement | null>(null)

const scrollActiveMonthIntoView = async () => {
  await nextTick()
  const activePill = monthPillsContainer.value?.querySelector<HTMLElement>(
    `[data-month="${selectedMonth.value}"]`,
  )
  activePill?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
}

watch([selectedMonth, currentTab], ([, tab]) => {
  if (tab === 'monthly_gain') {
    void ensureSecondaryLoaded()
    void scrollActiveMonthIntoView()
  } else if (tab === 'matches') {
    void ensureSecondaryLoaded()
  }
})

const {
  visibleItems: visibleMatchDays,
  hasMore: hasMoreMatchDays,
  remainingCount: remainingMatchDays,
  sentinelRef: matchesSentinelRef,
  loadMore: loadMoreMatchDays,
} = useInfiniteList(matchesByDay, { initialSize: 5, step: 5 })

// --- Initialization ---
onMounted(async () => {
  checkAuth()
  if (route.query.tab === 'matches') {
    currentTab.value = 'matches'
  } else if (route.query.tab === 'monthly_gain') {
    currentTab.value = 'monthly_gain'
  } else if (route.query.tab === 'leaderboard') {
    currentTab.value = 'leaderboard'
  }

  // Fast first paint: fetch players immediately; load matches/seasons/sessions in background for trends & other tabs.
  await initLeaderboard()
  void ensureSecondaryLoaded()
})

watch(
  () => route.query.adminLogin,
  (val) => {
    if (val === '1' && !checkAuth()) {
      adminPinError.value = ''
      showAdminLoginModal.value = true
    }
  },
  { immediate: true },
)

const openAdminLoginModal = () => {
  adminPinError.value = ''
  showAdminLoginModal.value = true
}

const closeAdminLoginModal = () => {
  showAdminLoginModal.value = false
  adminPinError.value = ''
  if (route.query.adminLogin || route.query.redirect) {
    const query = route.query.tab ? { tab: route.query.tab } : {}
    void router.replace({ path: '/', query })
  }
}

const submitAdminPin = (pin: string) => {
  adminPinError.value = ''
  if (!loginAdmin(pin)) {
    adminPinError.value = t('home.adminPinWrong')
    adminPinErrorKey.value += 1
    return
  }
  showAdminLoginModal.value = false
  showToast(t('home.adminLoginSuccess'))

  const redirectTarget = route.query.redirect
  if (typeof redirectTarget === 'string' && redirectTarget.startsWith('/')) {
    void router.replace(redirectTarget)
    return
  }
  if (route.query.adminLogin || route.query.redirect) {
    const query = route.query.tab ? { tab: route.query.tab } : {}
    void router.replace({ path: '/', query })
  }
}

const handleAdminLogout = () => {
  logoutAdmin()
  showFabMenu.value = false
  showAddMatchModal.value = false
  showAvatarActionSheet.value = false
  showEditProfileModal.value = false
  showToast(t('home.adminLogoutSuccess'))
}

// Toggle a player in the winner/loser selection (max 2 per side)
const toggleWinner = (id: string) => {
  const idx = winnerIds.value.indexOf(id)
  if (idx === -1) {
    if (winnerIds.value.length < 2) winnerIds.value.push(id)
  } else {
    winnerIds.value.splice(idx, 1)
  }
}
const toggleLoser = (id: string) => {
  const idx = loserIds.value.indexOf(id)
  if (idx === -1) {
    if (loserIds.value.length < 2) loserIds.value.push(id)
  } else {
    loserIds.value.splice(idx, 1)
  }
}

// Guest ("vãng lai") participants — walk-ins not tracked as members, no Elo effect
const addGuestWinner = () => {
  if (winnerIds.value.length < 2) winnerIds.value.push(makeGuestId())
}
const addGuestLoser = () => {
  if (loserIds.value.length < 2) loserIds.value.push(makeGuestId())
}
const removeWinner = (id: string) => {
  winnerIds.value = winnerIds.value.filter((x) => x !== id)
}
const removeLoser = (id: string) => {
  loserIds.value = loserIds.value.filter((x) => x !== id)
}
const getParticipantName = (id: string) =>
  isGuestId(id)
    ? t('common.guest')
    : (players.value.find((p) => p._id === id)?.name.split(' ').pop() ?? '')

const submitMatch = async () => {
  if (matchSubmitLoading.value) return
  formError.value = ''
  const { success, error } = await recordMatch(winnerIds.value, loserIds.value, setScore.value)
  if (error) {
    formError.value = error
    return
  }
  if (!success) return
  matchSuccessData.value = success
  winnerIds.value = []
  loserIds.value = []
}

const closeAddMatchModal = () => {
  if (matchSubmitLoading.value) return
  showAddMatchModal.value = false
  matchSuccessData.value = null
  formError.value = ''
  winnerIds.value = []
  loserIds.value = []
}

const resetToDefault = async () => {
  if (resetLoading.value) return
  if (!confirm(t('home.resetConfirm'))) return
  await resetStore()
  showDetailModal.value = false
  showAddMatchModal.value = false
}

// Player details modal actions
const openPlayerDetails = (player: Player) => {
  activePlayer.value = player
  hoveredChartPoint.value = null
  showAllAchievements.value = false
  showAvatarActionSheet.value = false
  showEditProfileModal.value = false
  editProfileError.value = ''
  avatarFeedback.value = null
  showDetailModal.value = true
  void ensureSecondaryLoaded()
}

const openEditProfileModal = () => {
  if (!isAdmin.value || !checkAuth() || !activePlayer.value || profileUpdating.value) return
  editProfileForm.value = {
    name: activePlayer.value.name,
    strengths: activePlayer.value.strengths ?? '',
    play_style: activePlayer.value.play_style ?? '',
  }
  editProfileError.value = ''
  showEditProfileModal.value = true
}

const closeEditProfileModal = () => {
  if (profileUpdating.value) return
  showEditProfileModal.value = false
  editProfileError.value = ''
}

const handleSaveProfile = async () => {
  if (!activePlayer.value || !isAdmin.value || !checkAuth() || profileUpdating.value) return
  editProfileError.value = ''
  const { player, error } = await updatePlayerProfile(activePlayer.value._id, editProfileForm.value)
  if (error) {
    editProfileError.value = error
    return
  }
  if (player) {
    activePlayer.value = player
    showEditProfileModal.value = false
    setAvatarFeedback(t('home.profileUpdated'))
  }
}

const openAvatarActionSheet = () => {
  if (!isAdmin.value || !checkAuth() || avatarUpdating.value || !activePlayer.value) return
  showAvatarActionSheet.value = true
}

const triggerAvatarUpload = () => {
  showAvatarActionSheet.value = false
  uploadInputRef.value?.click()
}

const triggerAvatarCamera = () => {
  showAvatarActionSheet.value = false
  cameraInputRef.value?.click()
}

const handleAvatarFileSelected = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !activePlayer.value || !isAdmin.value || !checkAuth()) return

  try {
    const base64 = await compressAvatarToBase64(file)
    const { player, error } = await updatePlayerAvatar(activePlayer.value._id, base64)
    if (error) {
      setAvatarFeedback(error, 'error')
      return
    }
    if (player) {
      activePlayer.value = player
      setAvatarFeedback(t('home.avatarUpdated'))
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : t('home.avatarProcessError')
    setAvatarFeedback(msg, 'error')
  }
}

const handleRemoveAvatar = async () => {
  if (!activePlayer.value || !isAdmin.value || !checkAuth() || avatarUpdating.value) return
  showAvatarActionSheet.value = false
  if (!confirm(t('home.avatarRemoveConfirm', { name: activePlayer.value.name }))) return
  const { player, error } = await updatePlayerAvatar(activePlayer.value._id, null)
  if (error) {
    setAvatarFeedback(error, 'error')
    return
  }
  if (player) {
    activePlayer.value = player
    setAvatarFeedback(t('home.avatarRemoved'))
  }
}

// --- FAB quick-action popover ---
const openFabMenu = () => {
  if (!checkAuth()) return
  openAddMatch()
  showFabMenu.value = true
  void ensureSecondaryLoaded().then(() => {
    openAddMatch()
  })
}
const openAddMatchModal = () => {
  if (!checkAuth()) return
  showFabMenu.value = false
  showAddMatchModal.value = true
}

const handleConfirmDayUpdate = async () => {
  const { success, error } = await submitMatchDayUpdate()
  if (error) {
    showToast(error, 'error')
    return
  }
  if (success) showToast(t('home.eloUpdateSuccess'))
}

const handleCancelMatch = async (matchId: string) => {
  if (cancellingMatchId.value !== null || matchUpdateLoading.value) return
  const { success, error } = await cancelMatch(matchId)
  if (error) {
    showToast(error, 'error')
    return
  }
  if (success) showToast(t('home.matchCancelled'))
}

// --- Player detail view helpers (pure, based on activePlayer/matches) ---
const playerMatchHistory = computed(() => {
  if (!activePlayer.value) return []
  const id = activePlayer.value._id
  return matches.value
    .filter((m) => {
      if (m.winner_ids) return m.winner_ids.includes(id) || m.loser_ids.includes(id)
      return m.winner_id === id || m.loser_id === id
    })
    .sort((a, b) => new Date(b.played_at).getTime() - new Date(a.played_at).getTime())
})

const getMatchWinnerNames = (m: MatchRecord) =>
  m.winner_names?.map(displayParticipantName).join(' & ') ??
  (m.winner_name ? displayParticipantName(m.winner_name) : '')
const getMatchLoserNames = (m: MatchRecord) =>
  m.loser_names?.map(displayParticipantName).join(' & ') ??
  (m.loser_name ? displayParticipantName(m.loser_name) : '')
const isPlayerWinner = (m: MatchRecord, playerId: string) =>
  m.winner_ids ? m.winner_ids.includes(playerId) : m.winner_id === playerId

const getPlayerTeammateNames = (m: MatchRecord, playerId: string): string => {
  const won = isPlayerWinner(m, playerId)
  const teamIds = won ? m.winner_ids : m.loser_ids
  const teamNames = won ? m.winner_names : m.loser_names
  if (!teamIds || teamIds.length <= 1) return ''

  const partners: string[] = []
  teamIds.forEach((id, idx) => {
    if (id === playerId) return
    const rawName =
      teamNames?.[idx]?.trim() ||
      (isGuestId(id) ? t('common.guest') : (players.value.find((p) => p._id === id)?.name ?? ''))
    const name = rawName ? displayParticipantName(rawName) : ''
    if (name) partners.push(name)
  })
  return partners.join(' & ')
}

const getPlayerOpponentNames = (m: MatchRecord, playerId: string): string =>
  isPlayerWinner(m, playerId) ? getMatchLoserNames(m) : getMatchWinnerNames(m)

type TournamentAwardKind = 'first' | 'second' | 'third' | 'mvp'
interface PlayerTournamentAchievement {
  tournamentId: string
  name: string
  heldDate: string | null
  location: string
  type: 'singles' | 'doubles' | null
  awards: TournamentAwardKind[]
  partnerName: string | null
}

const getPartnerName = (ids: string[], names: string[], playerId: string): string | null => {
  const partnerIdx = ids.findIndex((id) => id !== playerId)
  if (partnerIdx === -1) return null
  const nameFromRecord = names[partnerIdx]?.trim()
  if (nameFromRecord) return nameFromRecord
  const partnerId = ids[partnerIdx]
  return players.value.find((p) => p._id === partnerId)?.name ?? null
}

const playerAchievements = computed<PlayerTournamentAchievement[]>(() => {
  if (!activePlayer.value) return []
  const playerId = activePlayer.value._id
  const result: PlayerTournamentAchievement[] = []

  const sorted = [...tournaments.value].sort(
    (a, b) =>
      (b.held_date ?? '').localeCompare(a.held_date ?? '') ||
      (b.created_at ?? '').localeCompare(a.created_at ?? ''),
  )
  for (const tour of sorted) {
    const awards: TournamentAwardKind[] = []
    let partnerName: string | null = null

    if (tour.first_place_ids?.includes(playerId)) {
      awards.push('first')
      if (tour.type === 'doubles') {
        partnerName = getPartnerName(tour.first_place_ids, tour.first_place_names ?? [], playerId)
      }
    }
    if (tour.second_place_ids?.includes(playerId)) {
      awards.push('second')
      if (tour.type === 'doubles' && !partnerName) {
        partnerName = getPartnerName(tour.second_place_ids, tour.second_place_names ?? [], playerId)
      }
    }
    if (tour.third_place_ids?.includes(playerId)) {
      awards.push('third')
      if (tour.type === 'doubles' && !partnerName) {
        partnerName = getPartnerName(tour.third_place_ids, tour.third_place_names ?? [], playerId)
      }
    }
    if (tour.mvp_id === playerId) {
      awards.push('mvp')
    }

    if (awards.length > 0) {
      result.push({
        tournamentId: tour._id,
        name: tour.name?.trim() || t('playerDetail.defaultTournamentName'),
        heldDate: tour.held_date ?? null,
        location: tour.location?.trim() || '',
        type: tour.type ?? null,
        awards,
        partnerName,
      })
    }
  }

  return result
})

const MAX_VISIBLE_ACHIEVEMENTS = 3

const visiblePlayerAchievements = computed(() =>
  showAllAchievements.value
    ? playerAchievements.value
    : playerAchievements.value.slice(0, MAX_VISIBLE_ACHIEVEMENTS),
)

const playerAchievementSummary = computed(() => {
  const counts = { first: 0, second: 0, third: 0, mvp: 0 }
  for (const item of playerAchievements.value) {
    for (const award of item.awards) {
      counts[award] += 1
    }
  }
  return counts
})

const AWARD_META = computed<Record<TournamentAwardKind, { icon: string; label: string }>>(() => ({
  first: { icon: '🥇', label: t('playerDetail.awardFirst') },
  second: { icon: '🥈', label: t('playerDetail.awardSecond') },
  third: { icon: '🥉', label: t('playerDetail.awardThird') },
  mvp: { icon: '⭐', label: t('playerDetail.awardMvp') },
}))

// Active base score matches the latest reset cycle (`history[0]`) when one exists.
const activePlayerBaseScore = computed(
  () => activePlayer.value?.history?.[0] ?? activePlayer.value?.initial_score ?? 6.0,
)

// SVG Chart Path Calculations
const chartPoints = computed(() => {
  if (!activePlayer.value || !activePlayer.value.history || activePlayer.value.history.length === 0)
    return []

  const history = activePlayer.value.history
  const N = history.length

  if (N === 1) {
    const val = history[0] ?? activePlayer.value.current_score
    return [{ x: 200, y: 75, val }]
  }

  const minVal = Math.min(...history) - 0.05
  const maxVal = Math.max(...history) + 0.05
  const range = maxVal - minVal || 1

  return history.map((val, idx) => {
    // Chart dimensions are width: 400, height: 150. Add horizontal padding of 20px
    const x = (idx / (N - 1)) * 360 + 20
    // vertical range is 120px, with padding-top 15px
    const y = 145 - ((val - minVal) / range) * 115 - 10
    return { x, y, val }
  })
})

const svgLinePath = computed(() => {
  const points = chartPoints.value
  if (points.length === 0) return ''
  const first = points[0]
  if (!first) return ''
  if (points.length === 1) return `M ${first.x - 10} ${first.y} L ${first.x + 10} ${first.y}`
  return points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
})

const svgAreaPath = computed(() => {
  const points = chartPoints.value
  if (points.length <= 1) return ''
  const first = points[0]
  const last = points[points.length - 1]
  if (!first || !last) return ''
  const linePart = svgLinePath.value
  // Close the shape by extending line path to bottom edges
  return `${linePart} L ${last.x} 145 L ${first.x} 145 Z`
})
</script>

<template>
  <!-- Responsive App Shell: Centered Phone Frame on Desktop, Full Bleed Fixed on Mobile (prevents pull-to-refresh) -->
  <div class="fixed inset-0 overflow-hidden overscroll-none md:static md:min-h-dvh bg-slate-950 text-slate-100 flex items-center justify-center p-0 md:p-6 font-sans">
    <!-- Phone Screen Container Mockup -->
    <div
      class="w-full md:max-w-md h-full md:h-[880px] bg-slate-900 shadow-2xl md:rounded-[40px] md:ring-8 md:ring-slate-800 overflow-hidden overscroll-none relative flex flex-col">
      <!-- Top Status Bar Mockup (Only visible on desktop/rounded container to look super native) -->
      <div
        class="hidden md:flex justify-between items-center px-8 pt-4 pb-2 bg-slate-900 text-xs font-medium text-slate-400 select-none z-10 shrink-0">
        <span>9:41</span>
        <div class="flex items-center space-x-2">
          <!-- Signal Icon -->
          <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
            <path
              d="M12 3c-4.97 0-9 4.03-9 9 0 2.12.74 4.07 1.97 5.61L4.35 19.4c3.9 3.89 10.21 3.89 14.1 0l1.38-1.79C21.06 16.07 21.8 14.12 21.8 12c0-4.97-4.03-9-9-9zm0 15c-3.31 0-6-2.69-6-6 0-1.42.49-2.72 1.32-3.75l8.43 10.95c-1.03.83-2.33 1.32-3.75 1.32zm5.1-2.55L8.67 4.5c1.03-.83 2.33-1.32 3.75-1.32 3.31 0 6 2.69 6 6 0 1.42-.49 2.72-1.32 3.75z" />
          </svg>
          <!-- Wifi Icon -->
          <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M12 21l-12-12c5-5 14-5 19 0l-7 12zm-3-3l3 3 3-3c-1.5-1.5-4.5-1.5-6 0z" />
          </svg>
          <!-- Battery Icon -->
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
            <!-- Tennis Ball SVG -->
            <svg class="w-6 h-6 text-slate-950 fill-current" viewBox="0 0 24 24">
              <path
                d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H9v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 1.84-.62 3.53-1.65 4.93z" />
            </svg>
          </div>
          <div class="min-w-0">
            <h1
              class="text-base font-extrabold tracking-tight bg-gradient-to-r from-slate-50 to-slate-200 bg-clip-text text-transparent truncate">
              BangLang Tennis Club
            </h1>
            <p class="text-xs text-slate-400 font-semibold tracking-wide">Since 2024</p>
          </div>
        </div>
        <!-- Header Action Buttons -->
        <div class="flex items-center space-x-2 shrink-0">
          <!-- Language Switcher (VI / EN) -->
          <LanguageSwitcher />

          <!-- Admin Login / Admin Panel Button -->
          <button v-if="!isAdmin" type="button" @click="openAdminLoginModal"
            class="min-w-11 min-h-11 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-lime-400 transition-all border border-slate-700/70 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
            :title="t('home.adminLogin')">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
            </svg>
            <span>Admin</span>
          </button>
          <template v-else>
            <button type="button" @click="router.push('/admin')"
              class="min-w-11 min-h-11 px-3 rounded-xl bg-lime-500/15 hover:bg-lime-500/25 active:scale-95 text-lime-400 hover:text-lime-300 transition-all border border-lime-500/30 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
              :title="t('home.openAdmin')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
              <span>Admin</span>
            </button>
            <button type="button" @click="handleAdminLogout"
              class="w-11 h-11 rounded-xl bg-slate-800/90 hover:bg-red-900/40 active:scale-95 text-slate-300 hover:text-red-400 transition-all border border-slate-700/60 flex items-center justify-center cursor-pointer"
              :title="t('home.adminLogout')" :aria-label="t('home.adminLogout')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
              </svg>
            </button>
          </template>

          <!-- Reset DB Action Button (dev only to protect production data) -->
          <button v-if="isDev" type="button" @click="resetToDefault" :disabled="resetLoading"
            class="w-11 h-11 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-red-400 transition-all border border-slate-700/60 flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
            :title="t('home.resetDevTitle')">
            <!-- Refresh Icon -->
            <svg class="w-5 h-5" :class="{ 'animate-spin': resetLoading }" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89M9 11l3-3 3 3m-3-3v12" />
            </svg>
          </button>
        </div>
      </header>

      <!-- Main Scrollable Content Box -->
      <div class="flex-1 overflow-y-auto overscroll-y-contain touch-pan-y pb-28 bg-slate-900/20">
        <!-- Global Toast Notification (when Quick Add Sheet is closed) -->
        <transition enter-active-class="transition duration-300 ease-out"
          enter-from-class="transform -translate-y-4 opacity-0" enter-to-class="transform translate-y-0 opacity-100"
          leave-active-class="transition duration-200 ease-in" leave-from-class="transform translate-y-0 opacity-100"
          leave-to-class="transform -translate-y-4 opacity-0">
          <div v-if="toastMessage && !showFabMenu"
            class="mx-4 mt-3 p-3.5 rounded-xl border flex items-center space-x-2 text-sm font-semibold"
            :class="toastType === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-400'
              : 'bg-red-950/80 border-red-500/30 text-red-400'
              ">
            <span>{{ toastMessage }}</span>
          </div>
        </transition>

        <!-- View Controls: Compact Sticky Search, Sort & Filters -->
        <div
          v-show="currentTab === 'leaderboard' || currentTab === 'monthly_gain'"
          class="px-4 py-2 sticky top-0 bg-slate-900/95 backdrop-blur-md border-b border-slate-800/60 z-20">
          <!-- Leaderboard Controls: single compact row -->
          <div v-show="currentTab === 'leaderboard'">
            <!-- Search + Compact Sort -->
            <div class="flex items-center gap-2">
              <div class="relative flex-1 min-w-0">
                <span class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                  <svg class="w-4 h-4 fill-none stroke-current" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round"
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </span>
                <input v-model="searchQuery" type="text" :placeholder="t('home.searchPlaceholder')"
                  class="w-full h-10 bg-slate-950/95 text-sm text-slate-100 pl-9 pr-8 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 transition-colors" />
                <button v-if="searchQuery" type="button" @click="searchQuery = ''"
                  class="absolute inset-y-0 right-0 flex items-center justify-center w-8 text-slate-400 hover:text-slate-200 cursor-pointer"
                  :aria-label="t('common.clearSearch')">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div class="relative shrink-0">
                <span class="absolute inset-y-0 left-2.5 flex items-center pointer-events-none text-slate-400">
                  <svg class="w-3.5 h-3.5 fill-none stroke-current" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round"
                      d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
                  </svg>
                </span>
                <select v-model="sortBy" :aria-label="t('home.sortLabel')"
                  class="h-10 bg-slate-950 border border-slate-700/80 text-xs font-bold text-slate-200 pl-7 pr-6 rounded-xl appearance-none focus:outline-none focus:border-lime-500/70 cursor-pointer">
                  <option value="rank_desc">{{ t('home.sortEloDesc') }}</option>
                  <option value="rank_asc">{{ t('home.sortEloAsc') }}</option>
                  <option value="name">{{ t('home.sortName') }}</option>
                  <option value="improvement">{{ t('home.sortImprovement') }}</option>
                </select>
                <span class="absolute inset-y-0 right-2 flex items-center pointer-events-none text-slate-500">
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </span>
              </div>
            </div>
          </div>

          <!-- Monthly Top Gain Controls: Compact Bar + Conditional Quick Pills -->
          <div v-show="currentTab === 'monthly_gain'" class="space-y-1.5">
            <div
              class="bg-slate-950/95 border border-slate-700/80 rounded-xl p-1 flex items-center justify-between gap-2">
              <button type="button" @click="shiftSelectedMonth(-1)"
                class="w-9 h-9 rounded-lg bg-slate-900 hover:bg-slate-800 active:scale-95 text-slate-300 hover:text-lime-400 flex items-center justify-center transition-all cursor-pointer shrink-0"
                :aria-label="t('home.prevMonth')">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div class="flex items-center justify-center gap-2 min-w-0">
                <span class="text-sm font-extrabold text-slate-100 truncate">
                  {{ formatMonthYear(selectedMonth) }}
                </span>
                <span v-if="selectedMonth === toLocalMonthString()"
                  class="px-2 py-0.5 rounded-full bg-lime-500/15 border border-lime-500/30 text-[10px] font-bold text-lime-400 shrink-0">
                  {{ t('home.currentMonth') }}
                </span>
                <button v-else type="button" @click="resetToCurrentMonth"
                  class="px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-lime-400 cursor-pointer shrink-0">
                  {{ t('home.thisMonth') }}
                </button>
              </div>

              <button type="button" @click="shiftSelectedMonth(1)"
                class="w-9 h-9 rounded-lg bg-slate-900 hover:bg-slate-800 active:scale-95 text-slate-300 hover:text-lime-400 flex items-center justify-center transition-all cursor-pointer shrink-0"
                :aria-label="t('home.nextMonth')">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <!-- Quick Month Pills (only shown when > 1 month has data) -->
            <div v-if="availableMonths.length > 1" ref="monthPillsContainer"
              class="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth">
              <button v-for="m in availableMonths" :key="m" :data-month="m" type="button"
                @click="selectedMonth = m" :class="[
                'text-[11px] font-bold px-2.5 h-7 rounded-lg border transition-all shrink-0 cursor-pointer active:scale-95',
                selectedMonth === m
                  ? 'bg-lime-500 border-lime-500 text-slate-950'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200',
              ]">
                {{ formatMonthYear(m) }}
              </button>
            </div>
          </div>
        </div>

        <!-- Leaderboard List Tab -->
        <div v-show="currentTab === 'leaderboard'" class="px-4 pt-1 pb-6 space-y-3">
          <div
            v-if="latestEloReset"
            class="px-3 py-2 rounded-xl bg-lime-500/10 border border-lime-500/25 flex items-center justify-between gap-2 text-xs">
            <span class="font-bold text-lime-300 truncate">
              {{
                t('home.resetBanner', {
                  date: formatDate(latestEloReset.reset_date),
                  score: latestEloReset.reset_score.toFixed(2),
                })
              }}
            </span>
            <span v-if="latestEloReset.note" class="text-slate-300 truncate shrink-0 max-w-[45%]">
              {{ latestEloReset.note }}
            </span>
          </div>

          <div v-if="playersLoading && players.length === 0" class="space-y-3">
            <div v-for="n in 6" :key="n"
              class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3 animate-pulse min-h-[72px]">
              <div class="flex items-center space-x-3">
                <div class="w-7 h-5 rounded bg-slate-800"></div>
                <div class="w-11 h-11 rounded-full bg-slate-800"></div>
                <div class="space-y-2">
                  <div class="w-28 h-4 rounded bg-slate-800"></div>
                  <div class="w-20 h-3 rounded bg-slate-800/80"></div>
                </div>
              </div>
              <div class="w-14 h-7 rounded-xl bg-slate-800"></div>
            </div>
          </div>

          <div v-else-if="filteredPlayers.length === 0" class="text-center py-12 text-slate-400 text-sm">
            {{ t('home.noPlayersFound') }}
          </div>

          <div v-for="player in filteredPlayers" :key="player._id" @click="openPlayerDetails(player)"
            class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-slate-700 active:bg-slate-800/60 transition-all min-h-[72px]">
            <!-- Rank & Avatar & Info -->
            <div class="flex items-center space-x-3 min-w-0">
              <!-- Rank badge/number -->
              <div class="w-8 text-center font-extrabold text-sm shrink-0">
                <span v-if="getPlayerRank(player._id) === 1" class="text-2xl">🥇</span>
                <span v-else-if="getPlayerRank(player._id) === 2" class="text-2xl">🥈</span>
                <span v-else-if="getPlayerRank(player._id) === 3" class="text-2xl">🥉</span>
                <span v-else class="text-slate-400 font-bold">#{{ getPlayerRank(player._id) }}</span>
              </div>

              <!-- Avatar -->
              <PlayerAvatar
                :name="player.name"
                :avatar-url="player.avatar_url"
                class="w-11 h-11 rounded-full text-sm shadow-md" />

              <!-- Name & Matches -->
              <div class="min-w-0">
                <h4 class="text-base font-bold text-slate-100 truncate">{{ player.name }}</h4>
                <p class="text-xs text-slate-400 mt-0.5 font-medium">
                  {{
                    t('home.matchesWinRate', {
                      matches: player.matches_played,
                      rate:
                        player.matches_played > 0
                          ? Math.round((player.wins / player.matches_played) * 100)
                          : 0,
                    })
                  }}
                </p>
              </div>
            </div>

            <!-- Elo Score and Trend -->
            <div class="text-right shrink-0">
              <span
                class="inline-block px-2.5 py-1 rounded-xl bg-slate-950 font-mono text-base font-black text-lime-400 border border-lime-500/25">
                {{ player.current_score.toFixed(2) }}
              </span>

              <div class="flex items-center justify-end text-xs mt-1 font-bold">
                <span v-if="getLatestSessionTrend(player._id) === null" class="text-slate-500">-</span>
                <span v-else-if="getLatestSessionTrend(player._id)! > 0" class="text-emerald-400 flex items-center">
                  <svg class="w-3.5 h-3.5 mr-0.5 fill-current" viewBox="0 0 24 24">
                    <path d="M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z" />
                  </svg>
                  +{{ getLatestSessionTrend(player._id)!.toFixed(2) }}
                </span>
                <span v-else-if="getLatestSessionTrend(player._id)! < 0" class="text-red-400 flex items-center">
                  <svg class="w-3.5 h-3.5 mr-0.5 fill-current" viewBox="0 0 24 24">
                    <path d="M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z" />
                  </svg>
                  {{ getLatestSessionTrend(player._id)!.toFixed(2) }}
                </span>
                <span v-else class="text-slate-400">0.00</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Monthly Top Gain Elo Tab (lazy-mounted) -->
        <div v-if="currentTab === 'monthly_gain'" class="px-4 pt-1 pb-6 space-y-3">
          <div v-if="secondaryLoading && !secondaryLoaded" class="space-y-3">
            <div v-for="n in 5" :key="n"
              class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3 animate-pulse min-h-[72px]">
              <div class="flex items-center space-x-3">
                <div class="w-7 h-5 rounded bg-slate-800"></div>
                <div class="w-11 h-11 rounded-full bg-slate-800"></div>
                <div class="space-y-2">
                  <div class="w-28 h-4 rounded bg-slate-800"></div>
                  <div class="w-24 h-3 rounded bg-slate-800/80"></div>
                </div>
              </div>
              <div class="w-14 h-7 rounded-xl bg-slate-800"></div>
            </div>
          </div>

          <div v-else-if="!monthlyStats.hasActivity"
            class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 px-4 text-center space-y-1.5">
            <p class="text-slate-300 text-sm font-bold">
              {{ t('home.noMonthlyActivity', { month: formatMonthYear(selectedMonth) }) }}
            </p>
            <p class="text-xs text-slate-500">{{ t('home.selectAnotherMonth') }}</p>
          </div>

          <template v-else>
            <!-- Month Summary Strip -->
            <div
              class="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div class="text-xs text-slate-300 space-y-0.5">
                <p class="font-bold text-slate-100">
                  {{
                    t('home.monthlySummary', {
                      matches: monthlyStats.totalMatches,
                      players: monthlyStats.activePlayers,
                    })
                  }}
                </p>
                <p v-if="monthlyStats.topGainer && monthlyStats.topGainer.eloGain > 0"
                  class="text-lime-400 font-semibold">
                  {{
                    t('home.monthlyLeader', {
                      name: monthlyStats.topGainer.player.name,
                      gain: monthlyStats.topGainer.eloGain.toFixed(2),
                    })
                  }}
                </p>
                <p v-else class="text-slate-400">{{ t('home.monthlyRankingHint') }}</p>
              </div>
              <span
                class="px-2.5 py-1 rounded-xl bg-lime-500/15 border border-lime-500/30 text-lime-400 text-xs font-extrabold shrink-0">
                {{ t('home.topGainBadge') }}
              </span>
            </div>

            <!-- Ranked Monthly Gain List -->
            <div v-for="(item, idx) in monthlyGainList" :key="item.player._id"
              @click="openPlayerDetails(item.player)"
              :class="[
                'bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-slate-700 active:bg-slate-800/60 transition-all min-h-[72px]',
                item.matchesPlayed === 0 && item.offlineCount === 0 ? 'opacity-55' : '',
              ]">
              <div class="flex items-center space-x-3 min-w-0">
                <div class="w-8 text-center font-extrabold text-sm shrink-0">
                  <span v-if="idx === 0 && item.eloGain > 0" class="text-2xl">🥇</span>
                  <span v-else-if="idx === 1 && item.eloGain > 0" class="text-2xl">🥈</span>
                  <span v-else-if="idx === 2 && item.eloGain > 0" class="text-2xl">🥉</span>
                  <span v-else class="text-slate-400 font-bold">#{{ idx + 1 }}</span>
                </div>

                <PlayerAvatar
                  :name="item.player.name"
                  :avatar-url="item.player.avatar_url"
                  class="w-11 h-11 rounded-full text-sm shadow-md" />

                <div class="min-w-0">
                  <h4 class="text-base font-bold text-slate-100 truncate">{{ item.player.name }}</h4>
                  <p class="text-xs text-slate-400 mt-0.5 font-medium">
                    {{
                      t('home.monthlyPlayerStats', {
                        matches: item.matchesPlayed,
                        wins: item.wins,
                        losses: item.losses,
                      })
                    }}<span v-if="item.offlineCount > 0" class="text-amber-400">
                      {{ t('home.monthlyPlayerOffline', { count: item.offlineCount }) }}</span>
                  </p>
                </div>
              </div>

              <div class="text-right shrink-0">
                <span :class="[
                  'inline-block px-2.5 py-1 rounded-xl font-mono text-base font-black border',
                  item.eloGain > 0
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                    : item.eloGain < 0
                      ? 'bg-red-500/15 border-red-500/30 text-red-400'
                      : 'bg-slate-950 border-slate-800 text-slate-400',
                ]">
                  {{ item.eloGain > 0 ? '+' : '' }}{{ item.eloGain.toFixed(2) }}
                </span>

                <p class="text-[11px] font-mono text-slate-400 mt-1 font-semibold">
                  {{ item.startElo.toFixed(2) }} → {{ item.endElo.toFixed(2) }}
                </p>
              </div>
            </div>
          </template>
        </div>

        <!-- Match History List Tab (lazy-mounted + infinite scroll) -->
        <div v-if="currentTab === 'matches'" class="px-4 pt-3 pb-6 space-y-4">
          <div class="flex justify-between items-center">
            <h3 class="text-xs uppercase font-bold text-slate-400 tracking-wider">
              {{ t('home.resultHistory') }}
            </h3>
            <span class="text-xs text-slate-400 font-semibold">{{ t('home.newestFirst') }}</span>
          </div>

          <div v-if="secondaryLoading && !secondaryLoaded" class="space-y-3">
            <div v-for="n in 4" :key="n"
              class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5 animate-pulse">
              <div class="w-40 h-4 rounded bg-slate-800"></div>
              <div class="w-32 h-4 rounded bg-slate-800/80"></div>
            </div>
          </div>

          <div v-else-if="matches.length === 0" class="text-center py-12 text-slate-400 text-sm">
            {{ t('home.noMatchesYet') }}
          </div>

          <!-- Grouped by play day (mỗi ngày = 1 buổi), progressively loaded -->
          <template v-else>
            <div v-for="day in visibleMatchDays" :key="day.date" class="space-y-2.5">
              <!-- Day header -->
              <div class="flex items-center space-x-3 pt-2">
                <div class="flex-1 h-px bg-slate-800"></div>
                <span class="text-xs font-extrabold text-lime-400 uppercase tracking-wider">
                  {{ t('home.sessionDayLabel', { date: day.label }) }}
                </span>
                <span class="text-xs text-slate-400 font-bold">{{ t('common.matchesCount', { count: day.matches.length }) }}</span>
                <div class="flex-1 h-px bg-slate-800"></div>
              </div>

              <div v-for="match in day.matches" :key="match.id"
                class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 flex flex-col space-y-2 relative overflow-hidden">
                <!-- Background indicator gradient -->
                <div class="absolute top-0 bottom-0 left-0 w-1.5 bg-lime-500"></div>

                <div class="flex justify-between items-start gap-2 pl-1.5">
                  <div class="space-y-1.5 min-w-0">
                    <!-- Winner Line -->
                    <div class="flex items-center gap-2 flex-wrap">
                      <span
                        class="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-black flex items-center justify-center shrink-0">W</span>
                      <span class="text-sm font-bold text-slate-100">{{
                        getMatchWinnerNames(match)
                      }}</span>
                      <span class="text-xs font-mono text-emerald-400 font-bold">
                        (+{{ match.elo_change.toFixed(2) }})
                      </span>
                    </div>
                    <!-- Loser Line -->
                    <div class="flex items-center gap-2 flex-wrap">
                      <span
                        class="w-5 h-5 rounded-full bg-red-500/20 text-red-400 text-xs font-black flex items-center justify-center shrink-0">L</span>
                      <span class="text-sm font-semibold text-slate-300">{{
                        getMatchLoserNames(match)
                      }}</span>
                      <span class="text-xs font-mono text-red-400 font-bold">
                        (-{{ match.elo_change.toFixed(2) }})
                      </span>
                    </div>
                  </div>

                  <!-- Score Indicator -->
                  <div class="text-right flex flex-col items-end justify-between gap-1.5 shrink-0">
                    <span
                      class="inline-block px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-sm font-black text-lime-400 border border-lime-500/20">
                      {{ match.score }}
                    </span>
                    <span class="text-xs text-slate-400 font-medium">{{
                      formatRelativeDate(match.played_at)
                    }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Infinite scroll sentinel + manual Load More fallback -->
            <div v-if="hasMoreMatchDays" ref="matchesSentinelRef" class="pt-2 text-center">
              <button type="button" @click="loadMoreMatchDays"
                class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700 cursor-pointer active:scale-95 transition-all">
                {{ t('home.loadMoreDays', { count: remainingMatchDays }) }}
              </button>
            </div>
          </template>
        </div>
      </div>

      <!-- App Bottom Tab Bar & FAB -->
      <nav
        class="absolute bottom-0 left-0 right-0 min-h-[72px] bg-slate-900/95 border-t border-slate-800 backdrop-blur-md flex justify-around items-center px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] z-30 shrink-0">
        <!-- Leaderboard Tab trigger -->
        <button type="button" @click="currentTab = 'leaderboard'" :class="[
          'flex flex-col items-center justify-center gap-1 min-w-[68px] px-2 min-h-[52px] rounded-xl transition-all focus:outline-none cursor-pointer active:scale-95',
          currentTab === 'leaderboard'
            ? 'text-lime-400'
            : 'text-slate-400 hover:text-slate-200',
        ]">
          <!-- Trophy Icon -->
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M12 15v5m-3 0h6M21 8a3 3 0 00-3-3H6a3 3 0 00-3 3v2a3 3 0 003 3h12a3 3 0 003-3V8z" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.rank') }}</span>
        </button>

        <!-- Monthly Top Gain Elo Tab trigger -->
        <button type="button" @click="currentTab = 'monthly_gain'" :class="[
          'flex flex-col items-center justify-center gap-1 min-w-[68px] px-2 min-h-[52px] rounded-xl transition-all focus:outline-none cursor-pointer active:scale-95',
          currentTab === 'monthly_gain'
            ? 'text-lime-400'
            : 'text-slate-400 hover:text-slate-200',
        ]">
          <!-- Trending Up Icon -->
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.topMonth') }}</span>
        </button>

        <!-- Dynamic Action Plus Button (FAB) — Admin only -->
        <button v-if="isAdmin" type="button" @click="showFabMenu ? (showFabMenu = false) : openFabMenu()"
          class="w-14 h-14 rounded-full bg-gradient-to-tr from-lime-400 to-emerald-500 text-slate-950 flex items-center justify-center shadow-xl shadow-lime-500/25 -translate-y-4 hover:scale-105 active:scale-95 transition-all focus:outline-none cursor-pointer relative z-40 shrink-0"
          :aria-label="t('nav.quickAdd')">
          <!-- Plus Icon -->
          <svg class="w-7 h-7 stroke-current transition-transform"
            :class="showFabMenu ? 'rotate-45' : ''" fill="none" stroke-width="3" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
        </button>

        <!-- Match History Tab trigger -->
        <button type="button" @click="currentTab = 'matches'" :class="[
          'flex flex-col items-center justify-center gap-1 min-w-[68px] px-2 min-h-[52px] rounded-xl transition-all focus:outline-none cursor-pointer active:scale-95',
          currentTab === 'matches'
            ? 'text-lime-400'
            : 'text-slate-400 hover:text-slate-200',
        ]">
          <!-- Tennis ball Activity Feed Icon -->
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.matches') }}</span>
        </button>
      </nav>

      <!-- MODAL: QUICK ADD SHEET (near full-screen, opened from the FAB) -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="isAdmin && showFabMenu"
          class="absolute inset-x-0 bottom-0 max-h-[92%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-y-auto overscroll-y-contain touch-pan-y flex flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <!-- Drag Handle -->
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>

          <!-- Sheet Header -->
          <div class="px-5 pb-3 flex justify-between items-center shrink-0">
            <h2 class="text-lg font-extrabold text-slate-100">{{ t('home.quickAddTitle') }}</h2>
            <button @click="showFabMenu = false"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Toast Notification -->
          <transition enter-active-class="transition duration-300 ease-out"
            enter-from-class="transform -translate-y-4 opacity-0" enter-to-class="transform translate-y-0 opacity-100"
            leave-active-class="transition duration-200 ease-in" leave-from-class="transform translate-y-0 opacity-100"
            leave-to-class="transform -translate-y-4 opacity-0">
            <div v-if="toastMessage" class="mx-5 mb-3 p-3.5 rounded-xl border flex items-center space-x-2 text-sm font-semibold shrink-0"
              :class="toastType === 'success'
                ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-400'
                : 'bg-red-950/80 border-red-500/30 text-red-400'
                ">
              <span>{{ toastMessage }}</span>
            </div>
          </transition>

          <!-- Content -->
          <div class="flex-1 px-5 space-y-5">
            <div class="space-y-3">
              <div>
                <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider mb-1.5">{{ t('home.matchDate') }}</label>
                <input v-model="matchDate" type="date"
                  class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
              </div>
              <div>
                <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider mb-1.5">{{ t('home.season') }}</label>
                <select v-model="matchSeasonId"
                  class="w-full bg-slate-950 border border-slate-700/80 text-base font-medium text-slate-100 px-3.5 py-3 rounded-xl appearance-none focus:outline-none focus:border-lime-500/70">
                  <option :value="null">{{ t('home.noSeason') }}</option>
                  <option v-for="season in seasons" :key="season._id" :value="season._id">
                    {{ season.name }}
                  </option>
                </select>
              </div>
            </div>

            <button @click="openAddMatchModal"
              class="w-full flex items-center justify-center space-x-2 px-4 py-3.5 min-h-[52px] rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 text-base font-extrabold transition-all shadow-lg shadow-lime-500/15 active:scale-[0.98] cursor-pointer">
              <svg class="w-5 h-5 stroke-current" fill="none" stroke-width="3" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span>{{ t('home.recordMatch') }}</span>
            </button>

            <!-- List 1: per-player stats for the selected day -->
            <div class="pt-4 border-t border-slate-800">
              <p class="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2.5">
                {{ t('home.sessionStatsTitle', { date: formatDate(matchDate) }) }}
              </p>
              <div class="space-y-2">
                <div v-for="entry in matchDayEntries" :key="entry.player_id"
                  class="flex items-center justify-between text-sm px-3.5 py-2.5 rounded-xl"
                  :class="entry.games_played > 0 ? 'bg-slate-950' : 'opacity-55 bg-slate-950/50'">
                  <span class="font-bold text-slate-100 truncate pr-2">{{ entry.name }}</span>
                  <span class="font-mono text-sm text-slate-300 shrink-0">
                    {{ t('common.matchesCount', { count: entry.games_played }) }} ·
                    <span class="text-emerald-400 font-bold">{{ entry.wins }}{{ t('common.winShort') }}</span> ·
                    <span class="text-red-400 font-bold">{{ entry.losses }}{{ t('common.lossShort') }}</span>
                  </span>
                </div>
              </div>
            </div>

            <!-- List 2: match history for the selected day -->
            <div class="pt-4 border-t border-slate-800">
              <p class="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2.5">{{ t('home.todayMatchHistory') }}</p>
              <div v-if="matchDayHistory.length === 0" class="text-sm text-slate-400 px-1">
                {{ t('home.noMatchesRecorded') }}
              </div>
              <div v-else class="space-y-2">
                <div v-for="m in matchDayHistory" :key="m.id"
                  class="text-sm px-3.5 py-3 rounded-xl bg-slate-950 flex items-center justify-between gap-2">
                  <div class="min-w-0 leading-snug">
                    <span class="text-emerald-400 font-bold">{{ getMatchWinnerNames(m) }}</span>
                    <span class="text-slate-400"> {{ t('common.beats') }} </span>
                    <span class="text-red-400 font-bold">{{ getMatchLoserNames(m) }}</span>
                  </div>
                  <div class="flex items-center space-x-2 shrink-0">
                    <span class="font-mono text-sm font-bold text-lime-400">{{ m.score }}</span>
                    <button type="button" @click="handleCancelMatch(m.id)"
                      :disabled="cancellingMatchId !== null || matchUpdateLoading"
                      class="w-10 h-10 rounded-xl bg-slate-900 hover:bg-red-900/40 active:scale-95 text-slate-400 hover:text-red-400 transition-colors border border-slate-700/80 flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                      :title="t('home.cancelMatch')" :aria-label="t('home.cancelMatch')">
                      <svg v-if="cancellingMatchId === m.id" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                      </svg>
                      <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Error Box -->
            <div v-if="matchUpdateError"
              class="bg-red-950/50 border border-red-500/30 text-red-300 text-sm font-semibold px-4 py-3 rounded-xl flex items-center space-x-2.5">
              <svg class="w-5 h-5 shrink-0 fill-current text-red-400" viewBox="0 0 24 24">
                <path
                  d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
              </svg>
              <span>{{ matchUpdateError }}</span>
            </div>

            <!-- Confirm Elo update -->
            <button type="button" @click="handleConfirmDayUpdate"
              :disabled="matchUpdateLoading || cancellingMatchId !== null" :class="[
              'w-full flex items-center justify-center space-x-2 px-4 py-3.5 min-h-[52px] rounded-xl font-extrabold text-base transition-all shadow-lg',
              matchUpdateLoading || cancellingMatchId !== null
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                : 'bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-600/70 active:scale-[0.98] cursor-pointer',
            ]">
              <svg v-if="matchUpdateLoading" class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              <svg v-else class="w-5 h-5 stroke-current" fill="none" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
              <span>{{ matchUpdateLoading ? t('home.updating') : t('home.confirmEloUpdate') }}</span>
            </button>
          </div>
        </div>
      </transition>

      <!-- Backdrop for Quick Add Sheet -->
      <div v-if="isAdmin && showFabMenu" @click="showFabMenu = false"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>

      <!-- MODAL 1: ADD MATCH SHEET (Slide up bottom sheet panel) -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="isAdmin && showAddMatchModal"
          class="absolute inset-x-0 bottom-0 max-h-[90%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-y-auto overscroll-y-contain touch-pan-y flex flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <!-- Drag Handle -->
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>

          <!-- Sheet Header -->
          <div class="px-5 pb-3 flex justify-between items-center shrink-0">
            <h2 class="text-lg font-extrabold text-slate-100">{{ t('home.recordMatch') }}</h2>
            <button @click="closeAddMatchModal"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Main simulator fields -->
          <div class="flex-1 px-5 space-y-5">
            <!-- Standard Mode vs Match simulator details -->
            <div v-if="!matchSuccessData" class="space-y-5">
              <!-- Match Day (buổi chơi) -->
              <div class="space-y-1.5">
                <label class="block text-xs font-bold uppercase text-slate-400 tracking-wider">{{ t('home.matchDate') }}</label>
                <input v-model="matchDate" type="date"
                  class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70 transition-colors" />
              </div>

              <!-- Match Type Indicator (auto-detected) -->
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase text-slate-400 tracking-wider">{{ t('home.matchType') }}</span>
                <span :class="[
                  'text-xs font-bold px-3 py-1 rounded-full border transition-all',
                  winnerIds.length === 2 || loserIds.length === 2
                    ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                    : 'bg-lime-500/15 border-lime-500/30 text-lime-300',
                ]">
                  {{ winnerIds.length === 2 || loserIds.length === 2 ? t('common.doubles') : t('common.singles') }}
                </span>
              </div>

              <!-- Select Winners -->
              <div>
                <label class="block text-xs font-bold uppercase text-slate-400 tracking-wider mb-2.5">
                  {{ t('home.winnersTeam') }}
                  <span class="ml-1 text-slate-500 normal-case font-semibold">{{ t('home.pickOneToTwo') }}</span>
                </label>
                <div class="flex flex-wrap gap-2">
                  <button v-for="p in players" :key="p._id" @click="toggleWinner(p._id)"
                    :disabled="loserIds.includes(p._id)" :class="[
                      'flex items-center space-x-2 px-3 py-2 min-h-[44px] rounded-xl border text-sm font-bold transition-all cursor-pointer active:scale-95',
                      winnerIds.includes(p._id)
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                        : loserIds.includes(p._id)
                          ? 'opacity-30 cursor-not-allowed bg-slate-950 border-slate-800 text-slate-500'
                          : 'bg-slate-950 border-slate-700/80 text-slate-200 hover:border-slate-500',
                    ]">
                    <PlayerAvatar
                      :name="p.name"
                      :avatar-url="p.avatar_url"
                      single-char
                      class="w-6 h-6 rounded-full text-xs text-white" />
                    <span class="truncate max-w-[110px]">{{ p.name.split(' ').pop() }}</span>
                    <span class="font-mono text-xs text-slate-400 shrink-0">{{
                      p.current_score.toFixed(1)
                    }}</span>
                    <svg v-if="winnerIds.includes(p._id)" class="w-4 h-4 fill-current text-emerald-400 shrink-0"
                      viewBox="0 0 24 24">
                      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </svg>
                  </button>

                  <!-- Guest chips already added -->
                  <span v-for="gid in winnerIds.filter((id) => isGuestId(id))" :key="gid"
                    class="flex items-center space-x-2 pl-3 pr-1.5 py-1.5 min-h-[44px] rounded-xl border text-sm font-bold bg-emerald-500/20 border-emerald-500/50 text-emerald-200">
                    <span
                      class="w-6 h-6 rounded-full bg-slate-600 shrink-0 flex items-center justify-center text-xs font-black text-white">{{ t('common.guestShort') }}</span>
                    <span>{{ t('common.guest') }}</span>
                    <button @click="removeWinner(gid)"
                      class="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      :aria-label="t('home.removeGuest')">✕</button>
                  </span>

                  <!-- Add guest button -->
                  <button v-if="winnerIds.length < 2" @click="addGuestWinner"
                    class="flex items-center space-x-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-dashed border-slate-600 text-sm font-bold text-slate-300 hover:border-lime-500/60 hover:text-lime-400 transition-all cursor-pointer active:scale-95">
                    <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.5" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    <span>{{ t('common.guest') }}</span>
                  </button>
                </div>
                <p v-if="winnerIds.length > 0" class="mt-2 text-xs text-emerald-400 font-semibold">
                  {{ t('home.selectedPrefix', { names: winnerIds.map((id) => getParticipantName(id)).join(' & ') }) }}
                </p>
              </div>

              <!-- VS Divider -->
              <div class="flex items-center space-x-3">
                <div class="flex-1 h-px bg-slate-800"></div>
                <span class="text-xs font-extrabold text-slate-400 tracking-widest">{{ t('common.vs') }}</span>
                <div class="flex-1 h-px bg-slate-800"></div>
              </div>

              <!-- Select Losers -->
              <div>
                <label class="block text-xs font-bold uppercase text-slate-400 tracking-wider mb-2.5">
                  {{ t('home.losersTeam') }}
                  <span class="ml-1 text-slate-500 normal-case font-semibold">{{ t('home.pickOneToTwo') }}</span>
                </label>
                <div class="flex flex-wrap gap-2">
                  <button v-for="p in players" :key="p._id" @click="toggleLoser(p._id)"
                    :disabled="winnerIds.includes(p._id)" :class="[
                      'flex items-center space-x-2 px-3 py-2 min-h-[44px] rounded-xl border text-sm font-bold transition-all cursor-pointer active:scale-95',
                      loserIds.includes(p._id)
                        ? 'bg-red-500/20 border-red-500/50 text-red-200'
                        : winnerIds.includes(p._id)
                          ? 'opacity-30 cursor-not-allowed bg-slate-950 border-slate-800 text-slate-500'
                          : 'bg-slate-950 border-slate-700/80 text-slate-200 hover:border-slate-500',
                    ]">
                    <PlayerAvatar
                      :name="p.name"
                      :avatar-url="p.avatar_url"
                      single-char
                      class="w-6 h-6 rounded-full text-xs text-white" />
                    <span class="truncate max-w-[110px]">{{ p.name.split(' ').pop() }}</span>
                    <span class="font-mono text-xs text-slate-400 shrink-0">{{
                      p.current_score.toFixed(1)
                    }}</span>
                    <svg v-if="loserIds.includes(p._id)" class="w-4 h-4 fill-current text-red-400 shrink-0"
                      viewBox="0 0 24 24">
                      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </svg>
                  </button>

                  <!-- Guest chips already added -->
                  <span v-for="gid in loserIds.filter((id) => isGuestId(id))" :key="gid"
                    class="flex items-center space-x-2 pl-3 pr-1.5 py-1.5 min-h-[44px] rounded-xl border text-sm font-bold bg-red-500/20 border-red-500/50 text-red-200">
                    <span
                      class="w-6 h-6 rounded-full bg-slate-600 shrink-0 flex items-center justify-center text-xs font-black text-white">{{ t('common.guestShort') }}</span>
                    <span>{{ t('common.guest') }}</span>
                    <button @click="removeLoser(gid)"
                      class="w-8 h-8 rounded-lg flex items-center justify-center text-red-300 hover:bg-red-500/20 cursor-pointer"
                      :aria-label="t('home.removeGuest')">✕</button>
                  </span>

                  <!-- Add guest button -->
                  <button v-if="loserIds.length < 2" @click="addGuestLoser"
                    class="flex items-center space-x-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-dashed border-slate-600 text-sm font-bold text-slate-300 hover:border-red-500/60 hover:text-red-400 transition-all cursor-pointer active:scale-95">
                    <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.5" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    <span>{{ t('common.guest') }}</span>
                  </button>
                </div>
                <p v-if="loserIds.length > 0" class="mt-2 text-xs text-red-400 font-semibold">
                  {{ t('home.selectedPrefix', { names: loserIds.map((id) => getParticipantName(id)).join(' & ') }) }}
                </p>
              </div>

              <!-- Select score ratio -->
              <div>
                <label class="block text-xs font-bold uppercase text-slate-400 tracking-wider mb-2.5">{{ t('home.matchScore') }}</label>
                <div class="grid grid-cols-4 gap-2.5">
                  <button v-for="sc in ['6-4', '6-3', '6-2', '6-1', '6-0', '7-5', '7-6']" :key="sc"
                    @click="setScore = sc" :class="[
                      'py-3 min-h-[44px] text-sm font-extrabold rounded-xl border transition-all text-center cursor-pointer active:scale-95',
                      setScore === sc
                        ? 'bg-lime-500 border-lime-500 text-slate-950'
                        : 'bg-slate-950 border-slate-700/80 text-slate-300 hover:text-slate-100',
                    ]">
                    {{ sc }}
                  </button>
                </div>
              </div>

              <!-- Error Box -->
              <div v-if="formError"
                class="bg-red-950/50 border border-red-500/30 text-red-300 text-sm font-semibold px-4 py-3 rounded-xl flex items-center space-x-2.5">
                <svg class="w-5 h-5 shrink-0 fill-current text-red-400" viewBox="0 0 24 24">
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
                </svg>
                <span>{{ formError }}</span>
              </div>

              <!-- Submit button -->
              <button type="button" @click="submitMatch" :disabled="matchSubmitLoading"
                class="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-base py-3.5 min-h-[52px] rounded-xl hover:opacity-95 active:scale-[0.98] transition-all shadow-lg shadow-lime-500/15 focus:outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100">
                <svg v-if="matchSubmitLoading" class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                <span>{{ matchSubmitLoading ? t('home.submitting') : t('home.submitAndCalcElo') }}</span>
              </button>
            </div>

            <!-- SUCCESS SIMULATION SUMMARY VIEW -->
            <div v-else class="space-y-6 py-4 text-center">
              <div
                class="w-16 h-16 bg-emerald-500/15 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto text-emerald-400">
                <svg class="w-8 h-8 stroke-current" fill="none" stroke-width="3" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>

              <div>
                <h3 class="text-xl font-black text-slate-100">{{ t('home.eloUpdatedTitle') }}</h3>
                <p class="text-sm text-slate-400 mt-1">
                  {{ t('home.matchResultScore', { score: setScore }) }}
                </p>
              </div>

              <!-- Elo updates showcard -->
              <div class="bg-slate-950 rounded-2xl p-4 border border-slate-800 space-y-2">
                <!-- Winners -->
                <div v-for="w in matchSuccessData.winners" :key="w.name"
                  class="flex justify-between items-center py-2.5 border-b border-slate-900 last:border-0">
                  <div class="flex items-center space-x-2">
                    <span
                      class="inline-block px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-xs font-extrabold uppercase">W</span>
                    <span class="text-sm font-bold text-slate-100">{{
                      w.name.split(' ').pop()
                    }}</span>
                  </div>
                  <div class="font-mono text-sm flex items-center space-x-1.5">
                    <span class="text-slate-400 text-xs">{{ w.oldElo.toFixed(2) }}</span>
                    <span class="text-slate-500">→</span>
                    <span class="text-lime-400 font-bold">{{ w.newElo.toFixed(2) }}</span>
                    <span class="text-emerald-400 text-xs font-bold">(+{{ matchSuccessData.change.toFixed(2)
                    }})</span>
                  </div>
                </div>

                <!-- Divider between teams -->
                <div class="flex items-center space-x-2 py-1">
                  <div class="flex-1 h-px bg-slate-800"></div>
                  <span class="text-xs text-slate-500 font-bold tracking-widest">VS</span>
                  <div class="flex-1 h-px bg-slate-800"></div>
                </div>

                <!-- Losers -->
                <div v-for="l in matchSuccessData.losers" :key="l.name"
                  class="flex justify-between items-center py-2.5 border-b border-slate-900 last:border-0">
                  <div class="flex items-center space-x-2">
                    <span
                      class="inline-block px-2 py-0.5 rounded bg-red-500/15 text-red-400 text-xs font-extrabold uppercase">L</span>
                    <span class="text-sm font-semibold text-slate-300">{{
                      l.name.split(' ').pop()
                    }}</span>
                  </div>
                  <div class="font-mono text-sm flex items-center space-x-1.5">
                    <span class="text-slate-400 text-xs">{{ l.oldElo.toFixed(2) }}</span>
                    <span class="text-slate-500">→</span>
                    <span class="text-red-400 font-bold">{{ l.newElo.toFixed(2) }}</span>
                    <span class="text-red-400 text-xs font-bold">(-{{ matchSuccessData.change.toFixed(2) }})</span>
                  </div>
                </div>
              </div>

              <button @click="closeAddMatchModal"
                class="w-full bg-slate-800 text-slate-100 font-bold text-base py-3.5 min-h-[52px] rounded-xl hover:bg-slate-700 active:scale-[0.98] transition-all border border-slate-700 cursor-pointer">
                {{ t('common.done') }}
              </button>
            </div>
          </div>
        </div>
      </transition>

      <!-- Backdrop for Modal 1 (Simulate Match Sheet) -->
      <div v-if="isAdmin && showAddMatchModal" @click="closeAddMatchModal"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>

      <!-- MODAL: ADMIN 6-DIGIT BANKING-STYLE PIN LOGIN -->
      <div v-if="showAdminLoginModal"
        class="absolute inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm"
        @click.self="closeAdminLoginModal">
        <div
          class="w-full max-w-sm max-h-[92%] overflow-y-auto bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl">
          <div class="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div
                class="w-10 h-10 rounded-2xl bg-gradient-to-tr from-lime-400 to-emerald-500 text-slate-950 flex items-center justify-center shadow-lg shadow-lime-500/20 shrink-0">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                </svg>
              </div>
              <div>
                <h2 class="text-base font-extrabold text-slate-100">{{ t('home.adminPinTitle') }}</h2>
                <p class="text-xs text-slate-400 mt-0.5">{{ t('home.adminPinSubtitle') }}</p>
              </div>
            </div>
            <button type="button" @click="closeAdminLoginModal"
              class="w-9 h-9 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer shrink-0"
              :aria-label="t('common.close')">
              ✕
            </button>
          </div>

          <div class="px-5 pb-5 pt-2">
            <AdminPinPad
              :error="adminPinError"
              :error-key="adminPinErrorKey"
              :show-default-hint="isDefaultPin"
              @submit="submitAdminPin"
              @clear-error="adminPinError = ''" />
          </div>
        </div>
      </div>

      <!-- MODAL 2: PLAYER PROFILE DETAILS (Full detail view & Elo graph) -->
      <transition enter-active-class="transition duration-300 ease-out" enter-from-class="transform translate-y-full"
        enter-to-class="transform translate-y-0" leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0" leave-to-class="transform translate-y-full">
        <div v-if="showDetailModal && activePlayer"
          class="absolute inset-x-0 bottom-0 h-[90%] bg-slate-900 border-t border-slate-700 rounded-t-3xl shadow-2xl z-40 overflow-hidden flex flex-col pb-[calc(2rem+env(safe-area-inset-bottom))]">
          <!-- Drag Handle -->
          <div class="w-12 h-1.5 bg-slate-600 rounded-full mx-auto my-3 shrink-0"></div>

          <!-- Header -->
          <div class="px-5 pb-2 flex justify-between items-center shrink-0">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">
              {{ t('playerDetail.title') }}
            </h2>
            <button @click="showDetailModal = false"
              class="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer active:scale-95"
              :aria-label="t('common.close')">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body details -->
          <div class="flex-1 px-5 space-y-5 overflow-y-auto overscroll-y-contain touch-pan-y">
            <!-- Player Avatar Header -->
            <div class="flex items-center space-x-4">
              <button v-if="isAdmin" type="button" @click="openAvatarActionSheet" :disabled="avatarUpdating"
                class="relative group shrink-0 cursor-pointer active:scale-95 transition-transform focus:outline-none disabled:opacity-70 disabled:cursor-not-allowed"
                :title="t('playerDetail.changeAvatar')" :aria-label="t('playerDetail.changeAvatar')">
                <PlayerAvatar
                  :name="activePlayer.name"
                  :avatar-url="activePlayer.avatar_url"
                  class="w-16 h-16 rounded-2xl text-xl shadow-lg ring-2 ring-lime-500/40 group-hover:ring-lime-400 transition-all" />
                <span
                  class="absolute -right-1.5 -bottom-1.5 w-7 h-7 rounded-full bg-lime-400 text-slate-950 border-2 border-slate-900 flex items-center justify-center shadow-md">
                  <svg v-if="avatarUpdating" class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <svg v-else class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round"
                      d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                    <path stroke-linecap="round" stroke-linejoin="round"
                      d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                  </svg>
                </span>
              </button>
              <PlayerAvatar v-else
                :name="activePlayer.name"
                :avatar-url="activePlayer.avatar_url"
                class="w-16 h-16 rounded-2xl text-xl shadow-lg" />

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 min-w-0">
                  <h2 class="text-xl font-extrabold text-slate-100 truncate">{{ activePlayer.name }}</h2>
                  <button v-if="isAdmin" type="button" @click="openEditProfileModal" :disabled="profileUpdating"
                    class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-lime-400 border border-slate-700/80 flex items-center justify-center shrink-0 cursor-pointer transition-all disabled:opacity-50"
                    :title="t('playerDetail.editNameAndBio')" :aria-label="t('playerDetail.editNameAndBio')">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round"
                        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.83 20.013a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                    </svg>
                  </button>
                </div>
                <div class="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-1">
                  <span class="inline-block text-xs text-slate-300 font-bold">{{
                    t('playerDetail.rank', { rank: getPlayerRank(activePlayer._id) })
                  }}</span>
                  <span class="w-1 h-1 rounded-full bg-slate-600"></span>
                  <span class="inline-block text-xs text-slate-400 font-semibold">{{
                    t('playerDetail.joined', { date: formatDate(activePlayer.created_at) })
                  }}</span>
                </div>
                <p v-if="isAdmin" class="text-[11px] text-lime-400/90 font-semibold mt-1">
                  {{ t('playerDetail.adminEditHint') }}
                </p>
              </div>
            </div>

            <!-- Inline Avatar Upload Feedback -->
            <div v-if="avatarFeedback"
              class="p-3 rounded-xl border text-xs font-semibold"
              :class="avatarFeedback.type === 'success'
                ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-300'
                : 'bg-red-950/80 border-red-500/30 text-red-300'">
              {{ avatarFeedback.message }}
            </div>

            <!-- Hidden file inputs for Admin avatar upload / camera capture -->
            <input ref="uploadInputRef" type="file" accept="image/*" class="hidden"
              @change="handleAvatarFileSelected" />
            <input ref="cameraInputRef" type="file" accept="image/*" capture="user" class="hidden"
              @change="handleAvatarFileSelected" />

            <!-- Stats Panel Grid -->
            <div class="grid grid-cols-3 gap-2.5">
              <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 text-center">
                <span class="text-xs font-bold text-slate-400">{{ t('playerDetail.elo') }}</span>
                <p class="text-lg font-extrabold text-lime-400 mt-0.5">
                  {{ activePlayer.current_score.toFixed(2) }}
                </p>
                <span class="text-xs text-slate-400">{{ t('playerDetail.initialElo', { score: activePlayerBaseScore.toFixed(2) }) }}</span>
              </div>
              <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 text-center">
                <span class="text-xs font-bold text-slate-400">{{ t('playerDetail.winLoss') }}</span>
                <p class="text-lg font-extrabold text-slate-100 mt-0.5">
                  {{ activePlayer.wins }} - {{ activePlayer.losses }}
                </p>
                <span class="text-xs text-slate-400">{{ t('common.matchesCount', { count: activePlayer.matches_played }) }}</span>
              </div>
              <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 text-center">
                <span class="text-xs font-bold text-slate-400">{{ t('playerDetail.winRate') }}</span>
                <p class="text-lg font-extrabold text-slate-100 mt-0.5">
                  {{
                    activePlayer.matches_played > 0
                      ? Math.round((activePlayer.wins / activePlayer.matches_played) * 100)
                      : 0
                  }}%
                </p>
                <span class="text-xs text-slate-400">{{ t('playerDetail.diff', { diff: activePlayer.wins - activePlayer.losses }) }}</span>
              </div>
            </div>

            <!-- Player Bio (Strengths & Play Style) -->
            <div v-if="activePlayer.strengths || activePlayer.play_style || isAdmin"
              class="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
              <div class="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-slate-800/80">
                <h3 class="text-xs uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                  <span>📋</span>
                  <span>{{ t('playerDetail.bioTitle') }}</span>
                </h3>
                <button v-if="isAdmin" type="button" @click="openEditProfileModal"
                  class="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-lime-400 border border-slate-700/80 cursor-pointer transition-colors">
                  {{ activePlayer.strengths || activePlayer.play_style ? t('common.edit') : t('playerDetail.bioAdd') }}
                </button>
              </div>

              <div v-if="activePlayer.strengths || activePlayer.play_style" class="p-3.5 space-y-2.5 text-xs">
                <div v-if="activePlayer.strengths" class="space-y-0.5">
                  <p class="text-[11px] font-bold uppercase tracking-wider text-lime-400/90">⚡ {{ t('playerDetail.strengths') }}</p>
                  <p class="text-slate-200 leading-relaxed whitespace-pre-line">{{ activePlayer.strengths }}</p>
                </div>
                <div v-if="activePlayer.play_style"
                  :class="activePlayer.strengths ? 'pt-2 border-t border-slate-800/70 space-y-0.5' : 'space-y-0.5'">
                  <p class="text-[11px] font-bold uppercase tracking-wider text-cyan-400/90">🎾 {{ t('playerDetail.playStyle') }}</p>
                  <p class="text-slate-200 leading-relaxed whitespace-pre-line">{{ activePlayer.play_style }}</p>
                </div>
              </div>
              <button v-else-if="isAdmin" type="button" @click="openEditProfileModal"
                class="w-full py-3 px-3.5 text-center text-xs font-semibold text-slate-400 hover:text-lime-400 hover:bg-slate-900/60 transition-colors cursor-pointer">
                {{ t('playerDetail.bioEmptyAdmin') }}
              </button>
            </div>

            <!-- Tournament Achievements (compact card, only rendered if the player has awards) -->
            <div v-if="playerAchievements.length > 0"
              class="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
              <!-- Compact Header + Medal Tally -->
              <div class="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-slate-800/80">
                <h3 class="text-xs uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5 shrink-0">
                  <span>🏆</span>
                  <span>{{ t('playerDetail.achievementsTitle') }}</span>
                </h3>
                <div class="flex items-center flex-wrap justify-end gap-1 text-[11px] font-bold">
                  <span v-if="playerAchievementSummary.first > 0"
                    class="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300">
                    🥇 {{ playerAchievementSummary.first }}
                  </span>
                  <span v-if="playerAchievementSummary.second > 0"
                    class="px-1.5 py-0.5 rounded-md bg-slate-400/15 border border-slate-400/30 text-slate-200">
                    🥈 {{ playerAchievementSummary.second }}
                  </span>
                  <span v-if="playerAchievementSummary.third > 0"
                    class="px-1.5 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/30 text-orange-300">
                    🥉 {{ playerAchievementSummary.third }}
                  </span>
                  <span v-if="playerAchievementSummary.mvp > 0"
                    class="px-1.5 py-0.5 rounded-md bg-yellow-500/15 border border-yellow-400/35 text-yellow-300">
                    ⭐ {{ playerAchievementSummary.mvp }}
                  </span>
                </div>
              </div>

              <!-- Compact 1-Row-Per-Tournament List -->
              <div class="divide-y divide-slate-800/70">
                <div v-for="item in visiblePlayerAchievements" :key="item.tournamentId"
                  class="px-3.5 py-2 flex items-center justify-between gap-2.5">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-sm leading-none shrink-0"
                      :title="item.awards.map((a) => AWARD_META[a].label).join(' · ')">
                      {{ item.awards.map((a) => AWARD_META[a].icon).join('') }}
                    </span>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <p class="text-xs font-bold text-slate-100 truncate">{{ item.name }}</p>
                        <span
                          v-if="item.type"
                          class="px-1.5 py-px rounded text-[10px] font-bold shrink-0"
                          :class="
                            item.type === 'doubles'
                              ? 'bg-cyan-500/15 text-cyan-300'
                              : 'bg-lime-500/15 text-lime-300'
                          ">
                          {{ item.type === 'doubles' ? t('common.doublesShort') : t('common.singlesShort') }}
                        </span>
                        <span v-if="item.awards.includes('mvp')"
                          class="px-1.5 py-px rounded bg-yellow-500/15 text-yellow-300 text-[10px] font-bold shrink-0">
                          MVP
                        </span>
                      </div>
                      <p v-if="item.partnerName || item.location"
                        class="text-[11px] text-slate-400 truncate mt-0.5">
                        <template v-if="item.partnerName">{{ t('playerDetail.withPartner', { name: item.partnerName }) }}</template>
                        <template v-if="item.partnerName && item.location"> · </template>
                        <template v-if="item.location">{{ item.location }}</template>
                      </p>
                    </div>
                  </div>
                  <span v-if="item.heldDate" class="font-mono text-[11px] text-slate-400 shrink-0">
                    {{ formatDate(item.heldDate) }}
                  </span>
                </div>
              </div>

              <!-- Expand / Collapse Toggle when > 3 tournaments -->
              <button v-if="playerAchievements.length > MAX_VISIBLE_ACHIEVEMENTS" type="button"
                @click="showAllAchievements = !showAllAchievements"
                class="w-full py-2 text-xs font-bold text-lime-400 hover:bg-slate-900/80 border-t border-slate-800/80 transition-colors cursor-pointer">
                {{
                  showAllAchievements
                    ? t('playerDetail.collapse')
                    : t('playerDetail.showMoreTournaments', { count: playerAchievements.length - MAX_VISIBLE_ACHIEVEMENTS })
                }}
              </button>
            </div>

            <!-- SVG history Rating trend curve graph (Pure CSS custom graph) -->
            <div class="bg-slate-950 p-4 rounded-xl border border-slate-800">
              <div class="flex justify-between items-center gap-2 mb-3">
                <span class="text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('playerDetail.eloChart') }}</span>
                <!-- Hover/tap status tooltip detail -->
                <span v-if="hoveredChartPoint"
                  class="text-xs bg-lime-500/15 border border-lime-500/30 text-lime-300 font-bold px-2.5 py-1 rounded-lg">
                  {{
                    t('playerDetail.milestone', {
                      index: hoveredChartPoint.idx + 1,
                      value: hoveredChartPoint.val.toFixed(2),
                    })
                  }}
                </span>
                <span v-else class="text-xs text-slate-400 font-medium">{{ t('playerDetail.tapPointHint') }}</span>
              </div>

              <div v-if="activePlayer.history && activePlayer.history.length > 0" class="relative">
                <svg viewBox="0 0 400 150" class="w-full h-36 overflow-visible">
                  <!-- Gradients -->
                  <defs>
                    <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#a3e635" stop-opacity="0.25" />
                      <stop offset="100%" stop-color="#a3e635" stop-opacity="0" />
                    </linearGradient>
                  </defs>

                  <!-- Grid Dashed lines -->
                  <line x1="0" y1="20" x2="400" y2="20" stroke="#1e293b" stroke-dasharray="4 4" />
                  <line x1="0" y1="75" x2="400" y2="75" stroke="#1e293b" stroke-dasharray="4 4" />
                  <line x1="0" y1="130" x2="400" y2="130" stroke="#1e293b" stroke-dasharray="4 4" />

                  <!-- Gradient Area under curve -->
                  <path v-if="chartPoints.length > 1" :d="svgAreaPath" fill="url(#chartGrad)" />

                  <!-- Actual Line -->
                  <path :d="svgLinePath" fill="none" stroke="#a3e635" stroke-width="3" stroke-linecap="round"
                    stroke-linejoin="round" />

                  <!-- Circles on coordinates (tappable on mobile) -->
                  <circle v-for="(point, idx) in chartPoints" :key="idx" :cx="point.x" :cy="point.y"
                    :r="hoveredChartPoint?.idx === idx ? 7 : 4.5"
                    :fill="hoveredChartPoint?.idx === idx ? '#a3e635' : '#090d16'" stroke="#a3e635" stroke-width="2.5"
                    class="transition-all duration-150 cursor-pointer"
                    @click="hoveredChartPoint = { ...point, idx }"
                    @mouseover="hoveredChartPoint = { ...point, idx }" @mouseleave="hoveredChartPoint = null" />
                </svg>

                <div class="flex justify-between mt-3 text-xs text-slate-400 font-semibold">
                  <span>{{ t('playerDetail.baseScore', { score: activePlayerBaseScore.toFixed(2) }) }}</span>
                  <span>{{ t('playerDetail.milestonesCount', { count: activePlayer.history.length }) }}</span>
                  <span>{{ t('playerDetail.currentScore', { score: activePlayer.current_score.toFixed(2) }) }}</span>
                </div>
              </div>
              <div v-else class="text-center py-6 text-sm text-slate-400">
                {{ t('playerDetail.noScoreHistory') }}
              </div>
            </div>

            <!-- Player Match Records List (Last 5 matches with teammate & opponents) -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-xs uppercase font-bold text-slate-400 tracking-wider">
                  {{ t('playerDetail.recentMatches') }}
                </h3>
                <span class="text-[11px] text-slate-500 font-semibold">{{ t('playerDetail.lastFiveMatches') }}</span>
              </div>

              <div v-if="secondaryLoading && !secondaryLoaded" class="text-center py-6 text-sm text-slate-400">
                {{ t('playerDetail.loadingMatchHistory') }}
              </div>

              <div v-else-if="playerMatchHistory.length === 0" class="text-center py-6 text-sm text-slate-400">
                {{ t('playerDetail.noPlayerMatches') }}
              </div>

              <div v-for="m in playerMatchHistory.slice(0, 5)" :key="m.id"
                class="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-2">
                <!-- Row 1: Result badge + Date | Score + Elo delta -->
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span :class="[
                      'px-2 py-0.5 rounded-md text-[11px] font-extrabold uppercase shrink-0 border',
                      isPlayerWinner(m, activePlayer._id)
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-red-500/15 text-red-400 border-red-500/30',
                    ]">
                      {{ isPlayerWinner(m, activePlayer._id) ? t('common.win') : t('common.loss') }}
                    </span>
                    <span class="font-mono text-[11px] text-slate-400 shrink-0">
                      {{ formatDate(m.played_at) }}
                    </span>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <span class="font-mono text-xs font-bold text-slate-200 bg-slate-900 px-2 py-0.5 rounded-md">
                      {{ m.score }}
                    </span>
                    <span :class="[
                      'font-mono text-xs font-bold',
                      isPlayerWinner(m, activePlayer._id) ? 'text-emerald-400' : 'text-red-400',
                    ]">
                      {{
                        isPlayerWinner(m, activePlayer._id)
                          ? `+${m.elo_change.toFixed(2)}`
                          : `-${m.elo_change.toFixed(2)}`
                      }}
                    </span>
                  </div>
                </div>

                <!-- Row 2: Teammate (if doubles) & Opponents -->
                <div class="space-y-1 text-xs">
                  <p v-if="getPlayerTeammateNames(m, activePlayer._id)" class="flex items-baseline gap-1.5 min-w-0">
                    <span class="text-slate-400 shrink-0">{{ t('playerDetail.teammate') }}</span>
                    <span class="text-cyan-300 font-semibold truncate">
                      {{ getPlayerTeammateNames(m, activePlayer._id) }}
                    </span>
                  </p>
                  <p class="flex items-baseline gap-1.5 min-w-0">
                    <span class="text-slate-400 shrink-0">{{ t('playerDetail.opponents') }}</span>
                    <span class="text-slate-100 font-semibold truncate">
                      {{ getPlayerOpponentNames(m, activePlayer._id) }}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </transition>

      <!-- Backdrop for Modal 2 (Player Profile Details Sheet) -->
      <div v-if="showDetailModal" @click="showDetailModal = false"
        class="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-30"></div>

      <!-- MODAL 3: ADMIN AVATAR ACTION SHEET (Upload / Camera / Remove) -->
      <div v-if="isAdmin && showAvatarActionSheet && activePlayer"
        class="absolute inset-0 z-50 flex items-end justify-center p-3 bg-slate-950/80 backdrop-blur-sm pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        @click.self="showAvatarActionSheet = false">
        <div class="w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-3xl p-4 shadow-2xl space-y-2.5">
          <div class="text-center pb-1">
            <h3 class="text-sm font-extrabold text-slate-100">{{ t('playerDetail.avatarSheetTitle', { name: activePlayer.name }) }}</h3>
            <p class="text-[11px] text-slate-400 mt-0.5">{{ t('playerDetail.avatarSheetHint') }}</p>
          </div>

          <button type="button" @click="triggerAvatarCamera"
            class="w-full py-3.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] text-slate-100 font-bold text-sm flex items-center justify-center gap-2.5 border border-slate-700/80 cursor-pointer transition-all">
            <svg class="w-5 h-5 text-lime-400" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
            </svg>
            <span>{{ t('playerDetail.takePhoto') }}</span>
          </button>

          <button type="button" @click="triggerAvatarUpload"
            class="w-full py-3.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] text-slate-100 font-bold text-sm flex items-center justify-center gap-2.5 border border-slate-700/80 cursor-pointer transition-all">
            <svg class="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
            </svg>
            <span>{{ t('playerDetail.uploadFromLibrary') }}</span>
          </button>

          <button v-if="activePlayer.avatar_url" type="button" @click="handleRemoveAvatar"
            class="w-full py-3 px-4 rounded-2xl bg-red-950/60 hover:bg-red-950 active:scale-[0.98] text-red-300 font-bold text-sm border border-red-500/30 cursor-pointer transition-all">
            {{ t('playerDetail.removeAvatar') }}
          </button>

          <button type="button" @click="showAvatarActionSheet = false"
            class="w-full py-3 px-4 rounded-2xl bg-slate-950 hover:bg-slate-800 text-slate-400 font-bold text-sm border border-slate-800 cursor-pointer transition-all">
            {{ t('common.cancel') }}
          </button>
        </div>
      </div>

      <!-- MODAL 4: ADMIN EDIT PLAYER NAME & BIO -->
      <div v-if="isAdmin && showEditProfileModal && activePlayer"
        class="absolute inset-0 z-50 flex items-end sm:items-center justify-center p-3 bg-slate-950/80 backdrop-blur-sm pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        @click.self="closeEditProfileModal">
        <div class="w-full max-w-sm max-h-[88%] overflow-y-auto bg-slate-900 border border-slate-700/80 rounded-3xl p-4 shadow-2xl space-y-3.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-extrabold text-slate-100">{{ t('playerDetail.editProfileTitle') }}</h3>
            <button type="button" @click="closeEditProfileModal" :disabled="profileUpdating"
              class="w-8 h-8 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-50"
              :aria-label="t('common.close')">
              ✕
            </button>
          </div>

          <form class="space-y-3" @submit.prevent="handleSaveProfile">
            <div v-if="editProfileError"
              class="p-2.5 rounded-xl bg-red-950/80 border border-red-500/30 text-red-300 text-xs font-semibold">
              {{ editProfileError }}
            </div>

            <div class="space-y-1">
              <label class="block text-[11px] uppercase font-bold text-slate-400 tracking-wider">
                {{ t('playerDetail.playerName') }}
              </label>
              <input v-model="editProfileForm.name" type="text" :placeholder="t('playerDetail.playerNamePlaceholder')"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-1">
              <label class="block text-[11px] uppercase font-bold text-lime-400/90 tracking-wider">
                ⚡ {{ t('playerDetail.strengths') }}
              </label>
              <textarea v-model="editProfileForm.strengths" rows="2"
                :placeholder="t('playerDetail.strengthsPlaceholder')"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3 py-2 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 resize-none" />
            </div>

            <div class="space-y-1">
              <label class="block text-[11px] uppercase font-bold text-cyan-400/90 tracking-wider">
                🎾 {{ t('playerDetail.playStyle') }}
              </label>
              <textarea v-model="editProfileForm.play_style" rows="2"
                :placeholder="t('playerDetail.playStylePlaceholder')"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3 py-2 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 resize-none" />
            </div>

            <div class="flex items-center justify-end gap-2 pt-1">
              <button type="button" @click="closeEditProfileModal" :disabled="profileUpdating"
                class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer disabled:opacity-50">
                {{ t('common.cancel') }}
              </button>
              <button type="submit" :disabled="profileUpdating"
                class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">
                <svg v-if="profileUpdating" class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span>{{ profileUpdating ? t('common.saving') : t('common.saveChanges') }}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

    </div>
  </div>
</template>

<style scoped>
/* Styling utility for clean scrollbars */
.no-scrollbar::-webkit-scrollbar {
  display: none;
}

.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
