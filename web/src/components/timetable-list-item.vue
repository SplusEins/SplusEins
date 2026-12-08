<template>
  <v-list-item
    :to="picker ? undefined : timetablePlan(timetable).route"
    :title="timetable.label"
    :subtitle="subtitle ? timetableSubtitle(timetable) : undefined"
    :disabled="selected"
    @click="picker?.add(timetable)"
  >
    <template #append>
      <v-chip
        v-if="subtitle && otherLocation"
        :prepend-icon="mdiMapMarkerOutline"
        :aria-label="`Standort ${otherLocation.name}`"
        size="small"
        label
      >
        {{ otherLocation.short }}
      </v-chip>
      <v-btn
        v-if="!picker"
        :icon="isFavorite ? mdiHeart : mdiHeartOutline"
        :color="isFavorite ? 'primary' : undefined"
        :aria-label="`${name} merken`"
        :aria-pressed="isFavorite"
        variant="text"
        size="small"
        @click.prevent.stop="plans.toggleFavoriteSchedule(timetable)"
      />
      <v-icon v-else-if="selected" :icon="mdiCheck" aria-label="Hinzugefügt" />
    </template>
  </v-list-item>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue';
import {
  mdiCheck,
  mdiHeart,
  mdiHeartOutline,
  mdiMapMarkerOutline,
} from '@mdi/js';
import { usePlansStore } from '../stores/plans';
import { useUiStore } from '../stores/ui';
import { locationByKey, locationOfFaculty } from '../lib/locations';
import {
  timetableDisplayName,
  timetablePlan,
  timetableSubtitle,
} from '../lib/util';
import { TIMETABLE_PICKER } from '../lib/timetablePicker';
import type { TimetableEntry } from '../types';

const props = defineProps<{ timetable: TimetableEntry; subtitle?: boolean }>();

const picker = inject(TIMETABLE_PICKER, undefined);

const plans = usePlansStore();

const selected = computed(
  () => !!picker?.selectedIds.value.includes(props.timetable.id),
);
const isFavorite = computed(() => plans.isFavoriteSchedule(props.timetable));
const name = computed(() => timetableDisplayName(props.timetable));

const ui = useUiStore();
/* the location of the timetable if it is not the user's */
const otherLocation = computed(() => {
  const key = locationOfFaculty(props.timetable.faculty);
  return key !== ui.location ? locationByKey(key) : undefined;
});
</script>
