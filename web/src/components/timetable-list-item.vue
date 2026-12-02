<template>
  <v-list-item
    :to="picker ? undefined : timetable.route"
    :subtitle="subtitle ? timetableSubtitle(timetable) : undefined"
    :disabled="selected"
    @click="picker?.add(timetable)"
  >
    <template #title>
      <span class="text-wrap">{{ timetable.label }}</span>
    </template>
    <template #append>
      <v-btn
        v-if="!picker"
        :icon="isFavorite ? mdiHeart : mdiHeartOutline"
        :color="isFavorite ? 'primary' : undefined"
        :aria-label="`${name} merken`"
        :aria-pressed="isFavorite"
        variant="text"
        size="small"
        @click.prevent.stop="splus.toggleFavoriteSchedule(timetable)"
      />
      <v-icon v-else-if="selected" :icon="mdiCheck" aria-label="Hinzugefügt" />
    </template>
  </v-list-item>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue';
import { mdiCheck, mdiHeart, mdiHeartOutline } from '@mdi/js';
import { useSplusStore } from '../stores/splus';
import { timetableDisplayName, timetableSubtitle } from '../lib/util';
import { TIMETABLE_PICKER } from '../lib/timetablePicker';
import type { Schedule } from '../types';

const props = defineProps<{ timetable: Schedule; subtitle?: boolean }>();

const picker = inject(TIMETABLE_PICKER, undefined);

const splus = useSplusStore();

const selected = computed(
  () => !!picker?.selectedIds.value.includes(props.timetable.id),
);
const isFavorite = computed(() => splus.isFavoriteSchedule(props.timetable));
const name = computed(() => timetableDisplayName(props.timetable));
</script>
