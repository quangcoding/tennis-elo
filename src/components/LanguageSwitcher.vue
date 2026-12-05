<script setup lang="ts">
import { useI18n } from '@/i18n'

withDefaults(
  defineProps<{
    variant?: 'compact' | 'segmented'
    size?: 'md' | 'sm'
  }>(),
  {
    variant: 'compact',
    size: 'md',
  },
)

const { locale, setLocale, toggleLocale, t } = useI18n()
</script>

<template>
  <!-- Segmented two-option toggle (for sidebars & login cards) -->
  <div
    v-if="variant === 'segmented'"
    class="grid grid-cols-2 p-1 rounded-xl bg-slate-950 border border-slate-800 gap-1"
    role="group"
    :aria-label="t('common.switchLanguage')">
    <button
      type="button"
      @click="setLocale('vi')"
      class="py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
      :class="
        locale === 'vi'
          ? 'bg-lime-500/20 text-lime-300 border border-lime-500/35 shadow-sm'
          : 'text-slate-400 hover:text-slate-200 border border-transparent'
      "
      :aria-pressed="locale === 'vi'">
      <span>VI</span>
      <span class="font-semibold opacity-80">Tiếng Việt</span>
    </button>
    <button
      type="button"
      @click="setLocale('en')"
      class="py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
      :class="
        locale === 'en'
          ? 'bg-lime-500/20 text-lime-300 border border-lime-500/35 shadow-sm'
          : 'text-slate-400 hover:text-slate-200 border border-transparent'
      "
      :aria-pressed="locale === 'en'">
      <span>EN</span>
      <span class="font-semibold opacity-80">English</span>
    </button>
  </div>

  <!-- Compact single-button toggle (for mobile & top headers) -->
  <button
    v-else
    type="button"
    @click="toggleLocale"
    :class="[
      'rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 text-slate-200 hover:text-lime-400 transition-all border border-slate-700/70 flex items-center justify-center gap-1 font-extrabold cursor-pointer shrink-0',
      size === 'sm' ? 'px-2.5 py-1.5 text-xs rounded-lg' : 'min-w-11 min-h-11 px-2.5 text-xs',
    ]"
    :title="t('common.switchLanguage')"
    :aria-label="t('common.switchLanguage')">
    <svg class="w-3.5 h-3.5 text-lime-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418" />
    </svg>
    <span>{{ locale === 'vi' ? 'VI' : 'EN' }}</span>
  </button>
</template>
