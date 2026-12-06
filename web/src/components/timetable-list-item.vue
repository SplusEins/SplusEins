<template>
  <v-list-item
    :to="picker ? undefined : route"
    :title="timetable.label"
    :subtitle="subtitle ? timetableSubtitle(timetable) : undefined"
    :disabled="selected"
    @click="picker?.add(timetable)"
  >
    <template #append>
      <v-btn
        v-if="!picker"
        :icon="isFavorite ? mdiHeart : mdiHeartOutline"
        :color="isFavorite ? 'primary' : undefined"
        :aria-label="`${name} merken`"
        :aria-pressed="isFavorite"
        variant="text"
        size="small"
        @click.prevent.stop="splus.toggleRemembered({ id: timetable.id })"
      />
      <v-icon v-else-if="selected" :icon="mdiCheck" aria-label="Hinzugefügt" />
    </template>
  </v-list-item>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue';
import { mdiCheck, mdiHeart, mdiHeartOutline } from '@mdi/js';
import { useSplusStore } from '../stores/splus';
import { planRoute } from '../lib/plans';
import { timetableDisplayName, timetableSubtitle } from '../lib/util';
import { TIMETABLE_PICKER } from '../lib/timetablePicker';
import type { TimetableEntry } from '../types';

const props = defineProps<{ timetable: TimetableEntry; subtitle?: boolean }>();

const picker = inject(TIMETABLE_PICKER, undefined);

const splus = useSplusStore();

const selected = computed(
  () => !!picker?.selectedIds.value.includes(props.timetable.id),
);
const isFavorite = computed(() => splus.isRemembered(props.timetable.id));
// the saved plan keeps its identity, so only the item whose plan changed renders again
const saved = computed(() => splus.planByKey(props.timetable.id));
const route = computed(() =>
  planRoute(saved.value ?? { sources: [{ id: props.timetable.id }] }),
);
const name = computed(() => timetableDisplayName(props.timetable));
</script>
