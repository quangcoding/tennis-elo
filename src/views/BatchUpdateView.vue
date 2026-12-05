<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import LanguageSwitcher from '@/components/LanguageSwitcher.vue'
import { useLeaderboard } from '@/composables/useLeaderboard'
import { useI18n } from '@/i18n'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const {
  players,
  seasons,
  batchNote,
  batchDate,
  batchEntries,
  batchSeasonId,
  batchSuccessData,
  batchError,
  batchSubmitLoading,
  init,
  openBatch,
  toggleBatchOffline,
  submitBatchUpdate,
  getBatchEloPreview,
  getQuarter,
} = useLeaderboard()

onMounted(async () => {
  await init()
  openBatch()

  const seasonParam = route.query.season
  if (typeof seasonParam === 'string') {
    batchSeasonId.value = seasonParam
  }
})

const goHome = () => {
  router.push('/')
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
        class="px-4 py-3.5 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 shrink-0 flex justify-between items-center z-10">
        <div class="flex items-center space-x-3 min-w-0">
          <button @click="goHome"
            class="w-11 h-11 rounded-xl bg-slate-800 text-slate-300 hover:text-slate-100 active:scale-95 flex items-center justify-center shrink-0 cursor-pointer"
            :aria-label="t('common.back')">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div class="min-w-0">
            <h1 class="text-base font-extrabold text-slate-100 truncate">{{ t('batchUpdate.title') }}</h1>
            <p class="text-xs text-slate-400 mt-0.5 truncate">
              {{ t('batchUpdate.subtitle') }}
            </p>
          </div>
        </div>
        <LanguageSwitcher />
      </header>

      <!-- Main Scrollable Content -->
      <div class="flex-1 overflow-y-auto overscroll-y-contain touch-pan-y pb-8 bg-slate-900/20 px-4 pt-4 space-y-4">
        <!-- SUCCESS VIEW -->
        <div v-if="batchSuccessData" class="space-y-5 py-2 text-center">
          <div
            class="w-16 h-16 bg-lime-500/15 border border-lime-500/30 rounded-full flex items-center justify-center mx-auto text-lime-400">
            <svg class="w-8 h-8 stroke-current" fill="none" stroke-width="3" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>

          <div>
            <h3 class="text-xl font-black text-slate-100">{{ t('batchUpdate.updatedTitle') }}</h3>
            <p class="text-sm text-slate-300 mt-1">{{ batchSuccessData.note }}</p>
            <p class="text-xs text-slate-400 mt-0.5">{{ batchSuccessData.quarter }}</p>
          </div>

          <!-- Changes Summary -->
          <div class="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden text-left">
            <div class="px-4 py-2.5 border-b border-slate-800 flex justify-between">
              <span class="text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('batchUpdate.playerCol') }}</span>
              <span class="text-xs uppercase font-bold text-slate-400 tracking-wider">{{ t('batchUpdate.eloChangeCol') }}</span>
            </div>
            <div v-for="c in batchSuccessData.changes" :key="c.member_id"
              class="px-4 py-3 border-b border-slate-900/80 last:border-0 flex justify-between items-center gap-2">
              <div class="flex items-center space-x-2.5 min-w-0">
                <PlayerAvatar
                  :name="c.name"
                  :avatar-url="players.find((p) => p._id === c.member_id)?.avatar_url"
                  single-char
                  class="w-8 h-8 rounded-full text-xs text-white" />
                <span class="text-sm font-bold text-slate-100 truncate">{{ c.name.split(' ').pop() }}</span>
              </div>
              <div class="font-mono text-sm flex items-center space-x-2 shrink-0">
                <span class="text-slate-400 text-xs">→ {{ c.elo_after.toFixed(2) }}</span>
                <span :class="[
                  'text-xs font-bold px-2 py-1 rounded-lg',
                  c.elo_gain > 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : c.elo_gain < 0
                      ? 'bg-red-500/15 text-red-400'
                      : 'bg-slate-800 text-slate-400',
                ]">
                  {{ c.elo_gain > 0 ? '+' : '' }}{{ c.elo_gain.toFixed(2) }}
                </span>
              </div>
            </div>
          </div>

          <button @click="goHome"
            class="w-full bg-slate-800 text-slate-100 font-bold text-base py-3.5 min-h-[52px] rounded-xl hover:bg-slate-700 active:scale-[0.98] transition-all border border-slate-700 cursor-pointer">
            {{ t('common.done') }}
          </button>
        </div>

        <!-- INPUT FORM VIEW -->
        <div v-else class="space-y-4">
          <!-- Date & Note fields (stacked for comfortable mobile input) -->
          <div class="space-y-3">
            <div>
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider mb-1.5">{{ t('batchUpdate.dateLabel') }}</label>
              <input v-model="batchDate" type="date"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70 transition-colors" />
            </div>
            <div>
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider mb-1.5">{{ t('batchUpdate.noteLabel') }}</label>
              <input v-model="batchNote" type="text" :placeholder="t('batchUpdate.notePlaceholder')"
                class="w-full bg-slate-950 text-base text-slate-100 px-3.5 py-3 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 transition-colors" />
            </div>
          </div>

          <!-- Quarter Preview -->
          <div class="flex items-center space-x-2 px-3.5 py-2.5 bg-lime-500/10 border border-lime-500/20 rounded-xl">
            <svg class="w-4 h-4 text-lime-400 shrink-0" fill="currentColor" viewBox="0 0 24 24">
              <path
                d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z" />
            </svg>
            <span class="text-xs text-lime-300 font-bold">{{ t('batchUpdate.quarterLabel', { quarter: getQuarter(batchDate) }) }}</span>
          </div>

          <!-- Season selector -->
          <div>
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider mb-1.5">{{ t('batchUpdate.seasonLabel') }}</label>
            <select v-model="batchSeasonId"
              class="w-full bg-slate-950 border border-slate-700/80 text-base font-medium text-slate-100 px-3.5 py-3 rounded-xl appearance-none focus:outline-none focus:border-lime-500/70">
              <option :value="null">{{ t('batchUpdate.noSeason') }}</option>
              <option v-for="season in seasons" :key="season._id" :value="season._id">
                {{ season.name }}
              </option>
            </select>
          </div>

          <!-- Divider -->
          <div class="flex items-center space-x-3 pt-1">
            <div class="flex-1 h-px bg-slate-800"></div>
            <span class="text-xs font-bold text-slate-400 uppercase tracking-wider">{{ t('batchUpdate.playerResultsDivider') }}</span>
            <div class="flex-1 h-px bg-slate-800"></div>
          </div>

          <!-- ELO Info badge -->
          <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-400 font-semibold">
            <span class="flex items-center space-x-1.5">
              <span class="inline-block w-2.5 h-2.5 rounded-full bg-lime-500"></span>
              <span>{{ t('batchUpdate.winLossRule') }}</span>
            </span>
            <span class="text-slate-600">·</span>
            <span class="flex items-center space-x-1.5">
              <span class="inline-block w-2.5 h-2.5 rounded-full bg-red-400"></span>
              <span>{{ t('batchUpdate.offlineRule') }}</span>
            </span>
          </div>

          <!-- Player Entries Grid -->
          <div class="space-y-2.5">
            <div v-for="entry in batchEntries" :key="entry.player_id" :class="[
              'border rounded-2xl p-3.5 transition-all',
              entry.offline
                ? 'bg-slate-950/60 border-slate-700/50 opacity-75'
                : 'bg-slate-950 border-slate-800',
            ]">
              <div class="flex items-center justify-between gap-2">
                <!-- Player info -->
                <div class="flex items-center space-x-2.5 min-w-0">
                  <PlayerAvatar
                    :name="players.find((p) => p._id === entry.player_id)?.name || ''"
                    :avatar-url="players.find((p) => p._id === entry.player_id)?.avatar_url"
                    single-char
                    :class="[
                      'w-9 h-9 rounded-full text-xs text-white transition-all',
                      entry.offline ? 'grayscale opacity-50' : '',
                    ]" />
                  <div class="min-w-0">
                    <p class="text-sm font-bold text-slate-100 truncate">
                      {{ players.find((p) => p._id === entry.player_id)?.name.split(' ').pop() }}
                    </p>
                    <p class="text-xs font-mono mt-0.5">
                      <span class="text-slate-400">
                        {{ players.find((p) => p._id === entry.player_id)?.current_score.toFixed(2) }}</span>
                      <span :class="[
                        'ml-1.5 font-bold transition-all',
                        getBatchEloPreview(entry) > 0
                          ? 'text-emerald-400'
                          : getBatchEloPreview(entry) < 0
                            ? 'text-red-400'
                            : 'text-slate-500',
                      ]">
                        {{ getBatchEloPreview(entry) >= 0 ? '+' : '' }}{{ getBatchEloPreview(entry).toFixed(2) }}
                      </span>
                    </p>
                  </div>
                </div>

                <!-- Read-only stats + offline toggle -->
                <div class="flex items-center space-x-3 shrink-0">
                  <!-- Trận / Thắng / Thua (read-only, derived from recorded matches) -->
                  <div v-if="!entry.offline" class="flex items-center space-x-2.5">
                    <div class="flex flex-col items-center">
                      <span class="text-xs font-semibold text-slate-500">{{ t('batchUpdate.matchesHeader') }}</span>
                      <span class="text-sm font-black text-slate-200">{{ entry.games_played }}</span>
                    </div>
                    <div class="flex flex-col items-center">
                      <span class="text-xs font-semibold text-slate-500">{{ t('common.winShort') }}</span>
                      <span class="text-sm font-black text-emerald-400">{{ entry.wins }}</span>
                    </div>
                    <div class="flex flex-col items-center">
                      <span class="text-xs font-semibold text-slate-500">{{ t('common.lossShort') }}</span>
                      <span class="text-sm font-black text-red-400">{{
                        entry.games_played - entry.wins }}</span>
                    </div>
                  </div>

                  <!-- Offline penalty label -->
                  <div v-else
                    class="text-xs font-bold text-red-400 bg-red-500/10 border border-red-500/25 px-2.5 py-1 rounded-lg">
                    −0.25
                  </div>

                  <!-- Offline toggle button (large touch target) -->
                  <button type="button" @click="toggleBatchOffline(entry.player_id)"
                    class="flex items-center space-x-2 min-h-11 pl-1 cursor-pointer group focus:outline-none"
                    :aria-pressed="entry.offline"
                    :aria-label="entry.offline ? t('batchUpdate.unmarkOffline') : t('batchUpdate.markOffline')">
                    <span
                      class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors font-bold uppercase">{{ t('common.offShort') }}</span>
                    <span :class="[
                      'w-12 h-7 rounded-full border transition-all relative inline-flex items-center',
                      entry.offline ? 'bg-red-500/25 border-red-500/50' : 'bg-slate-800 border-slate-600',
                    ]">
                      <span :class="[
                        'w-5 h-5 rounded-full transition-all transform',
                        entry.offline ? 'translate-x-6 bg-red-400' : 'translate-x-1 bg-slate-400',
                      ]"></span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Error Box -->
          <div v-if="batchError"
            class="bg-red-950/50 border border-red-500/30 text-red-300 text-sm font-semibold px-4 py-3 rounded-xl flex items-center space-x-2.5">
            <svg class="w-5 h-5 shrink-0 fill-current text-red-400" viewBox="0 0 24 24">
              <path
                d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
            </svg>
            <span>{{ batchError }}</span>
          </div>

          <!-- Submit Button -->
          <button type="button" @click="submitBatchUpdate" :disabled="batchSubmitLoading"
            class="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-base py-3.5 min-h-[52px] rounded-xl hover:opacity-95 active:scale-[0.98] transition-all shadow-lg shadow-lime-500/15 focus:outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100">
            <svg v-if="batchSubmitLoading" class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
            <span>{{ batchSubmitLoading ? t('batchUpdate.updating') : t('batchUpdate.submitButton') }}</span>
          </button>
        </div>
      </div>

      <!-- App Bottom Tab Bar -->
      <nav
        class="min-h-[72px] bg-slate-900/95 border-t border-slate-800 backdrop-blur-md flex justify-around items-center px-4 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] z-30 shrink-0">
        <button @click="router.push({ path: '/', query: { tab: 'leaderboard' } })"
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

        <button @click="router.push('/seasons')"
          class="flex flex-col items-center justify-center gap-1 min-w-[84px] min-h-[52px] rounded-xl transition-all focus:outline-none text-slate-400 hover:text-slate-200 cursor-pointer active:scale-95">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
          </svg>
          <span class="text-xs font-bold tracking-wide">{{ t('nav.seasons') }}</span>
        </button>
      </nav>
    </div>
  </div>
</template>
