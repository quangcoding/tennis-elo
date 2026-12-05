<script setup lang="ts">
import { computed } from 'vue'
import { getAvatarGradient, getInitials } from '@/services/format'

const props = withDefaults(
  defineProps<{
    name: string
    avatarUrl?: string | null
    singleChar?: boolean
  }>(),
  {
    avatarUrl: null,
    singleChar: false,
  },
)

const initials = computed(() => {
  const full = getInitials(props.name)
  return props.singleChar ? full.slice(0, 1) : full
})
</script>

<template>
  <div
    :class="[
      'overflow-hidden flex items-center justify-center font-black text-slate-100 uppercase shrink-0',
      avatarUrl ? 'bg-slate-800' : ['bg-gradient-to-br', getAvatarGradient(name)],
    ]">
    <img
      v-if="avatarUrl"
      :src="avatarUrl"
      :alt="name"
      loading="lazy"
      decoding="async"
      class="w-full h-full object-cover" />
    <span v-else>{{ initials }}</span>
  </div>
</template>
