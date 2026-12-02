<template>
  <v-list v-model:opened="opened">
    <v-list-group
      v-for="schedule in schedules"
      :key="schedule.id"
      :value="schedule.id"
    >
      <template #activator="{ props: activator }">
        <v-list-item
          v-bind="activator"
          :title="timetableDisplayName(schedule)"
          :subtitle="`${selectedCount(schedule.id)} von ${coursesOf(schedule.id).length} ausgewählt`"
        >
          <template #prepend>
            <v-checkbox-btn
              :model-value="
                selectedCount(schedule.id) === coursesOf(schedule.id).length
              "
              :indeterminate="
                selectedCount(schedule.id) > 0 &&
                selectedCount(schedule.id) < coursesOf(schedule.id).length
              "
              :aria-label="`Alle Kurse von ${timetableDisplayName(schedule)}`"
              @click.stop
              @update:model-value="toggleAll(schedule, $event)"
            />
          </template>
          <template #append>
            <v-btn
              :icon="mdiDeleteOutline"
              :aria-label="`${timetableDisplayName(schedule)} entfernen`"
              variant="text"
              size="small"
              @click.stop="emit('remove', schedule)"
            />
            <!-- the expand icon of the group -->
            <v-icon />
          </template>
        </v-list-item>
      </template>

      <v-list-item
        v-for="course in coursesOf(schedule.id)"
        :key="course.id"
        @click="toggle(course)"
      >
        <template #prepend>
          <v-checkbox-btn
            :model-value="isSelected(course)"
            :aria-label="course.title"
            @click.stop
            @update:model-value="toggle(course)"
          />
        </template>
        <v-list-item-title class="text-wrap">{{
          course.title
        }}</v-list-item-title>
        <div
          class="text-body-medium"
          :class="
            overlapping.has(course.id) ? 'text-warning' : 'text-medium-emphasis'
          "
        >
          {{ dayjs(course.start).format('dd HH:mm') }}
          <template v-if="overlapping.has(course.id)">
            · überschneidet sich mit {{ overlapping.get(course.id) }}
          </template>
        </div>
      </v-list-item>
    </v-list-group>
  </v-list>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { mdiDeleteOutline } from '@mdi/js';
import dayjs from '../lib/dayjs';
import { overlappingCourses } from '../lib/overlaps';
import { timetableDisplayName, uniq } from '../lib/util';
import type { Lecture, Schedule } from '../types';

const { schedules = [], lectures = {} } = defineProps<{
  schedules?: Schedule[];
  /* { timetable id: [lecture] }, sorted by title, each course once */
  lectures?: Partial<Record<string, Lecture[]>>;
}>();
const emit = defineEmits<{ remove: [schedule: Schedule] }>();
/* v-model: ids of the selected courses */
const selected = defineModel<string[]>({ default: () => [] });
/* v-model:opened: ids of the timetables whose courses are shown */
const opened = defineModel<string[]>('opened', { default: () => [] });

const coursesOf = (id: string) => lectures[id] ?? [];

const overlapping = computed(() =>
  overlappingCourses(
    Object.values(lectures).flatMap((list) => list ?? []),
    selected.value,
  ),
);

const selectedSet = computed(() => new Set(selected.value));
const isSelected = (course: Lecture) => selectedSet.value.has(course.id);
const selectedCounts = computed(
  () =>
    new Map(
      schedules.map(({ id }) => [id, coursesOf(id).filter(isSelected).length]),
    ),
);
const selectedCount = (id: string) => selectedCounts.value.get(id) ?? 0;

function toggle(course: Lecture) {
  selected.value = isSelected(course)
    ? selected.value.filter((id) => id !== course.id)
    : [...selected.value, course.id];
}

function toggleAll(schedule: Schedule, select: boolean | null) {
  const ids = coursesOf(schedule.id).map(({ id }) => id);
  selected.value = select
    ? uniq([...selected.value, ...ids])
    : selected.value.filter((id) => !ids.includes(id));
}
</script>
