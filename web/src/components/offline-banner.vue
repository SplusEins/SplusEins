<template>
  <v-banner
    v-if="isOffline || outdated"
    bg-color="surface-light"
    lines="one"
    role="status"
  >
    <v-banner-text>
      <v-icon :icon="mdiWifiOff" color="warning" class="me-2" />
      <strong v-if="isOffline">Offline.</strong> {{ stand }}
    </v-banner-text>
  </v-banner>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { mdiWifiOff } from '@mdi/js';
import dayjs from '../lib/dayjs';
import { answeredAt } from '../lib/api';

const isOffline = ref(!navigator.onLine);
window.addEventListener('offline', () => (isOffline.value = true));
window.addEventListener('online', () => (isOffline.value = false));

// e.g. bad reception while the browser thinks it is online
const outdated = computed(
  () => !!answeredAt.value && dayjs().diff(answeredAt.value, 'day') >= 1,
);

const stand = computed(() => {
  if (!answeredAt.value) return '';
  const date = dayjs(answeredAt.value);
  if (date.isSame(dayjs(), 'day')) return `Stand ${date.format('HH:mm')}`;
  if (date.isAfter(dayjs().subtract(6, 'day'))) {
    return `Stand ${date.format('dd HH:mm')}`;
  }
  return `Stand ${date.format('DD.MM.')}`;
});
</script>
