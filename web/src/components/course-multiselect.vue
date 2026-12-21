<template>
  <v-list v-model:opened="opened">
    <v-list-group
      v-for="timetable in timetables"
      :key="timetable.id"
      :value="timetable.id"
    >
      <template #activator="{ props: activator }">
        <v-list-item
          v-bind="activator"
          :title="timetableDisplayName(timetable)"
          :subtitle="`${selectedCount(timetable.id)} von ${coursesOf(timetable.id).length} ausgewählt`"
        >
          <template #prepend>
            <v-checkbox-btn
              :model-value="
                selectedCount(timetable.id) === coursesOf(timetable.id).length
              "
              :indeterminate="
                selectedCount(timetable.id) > 0 &&
                selectedCount(timetable.id) < coursesOf(timetable.id).length
              "
              :aria-label="`Alle Kurse von ${timetableDisplayName(timetable)}`"
              @click.stop
              @update:model-value="toggleAll(timetable, $event)"
            />
          </template>
          <template #append>
            <v-btn
              :icon="mdiDeleteOutline"
              :aria-label="`${timetableDisplayName(timetable)} entfernen`"
              variant="text"
              size="small"
              @click.stop="emit('remove', timetable)"
            />
            <!-- the expand icon of the group -->
            <v-icon />
          </template>
        </v-list-item>
      </template>

      <v-list-item
        v-for="course in coursesOf(timetable.id)"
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
        <div class="text-body-medium text-medium-emphasis">
          {{ courseTimes(course) }}
          <template v-if="overlapping.has(course.id)">
            ·
            <span class="text-warning">
              überschneidet sich mit {{ overlapping.get(course.id) }}
            </span>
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
import type { Course } from '../lib/courses';
import type { TimetableEntry } from '../types';

const { timetables = [], courses = {} } = defineProps<{
  timetables?: TimetableEntry[];
  /* { timetable id: [course] }, sorted by title */
  courses?: Partial<Record<string, Course[]>>;
}>();
const emit = defineEmits<{ remove: [timetable: TimetableEntry] }>();
/* v-model: ids of the selected courses */
const selected = defineModel<string[]>({ default: () => [] });
/* v-model:opened: ids of the timetables whose courses are shown */
const opened = defineModel<string[]>('opened', { default: () => [] });

const coursesOf = (id: string) => courses[id] ?? [];

/* e.g. 'Mo 10:00, 11:45 · Do 08:15', the first event for a block course */
function courseTimes({ start, slots }: Course) {
  if (slots.length === 0) return dayjs(start).format('dd HH:mm');
  const sorted = slots.toSorted(
    (a, b) => a.day - b.day || a.start.localeCompare(b.start),
  );
  const byDay = Map.groupBy(sorted, ({ day }) => day);
  return [...byDay]
    .map(
      ([day, times]) =>
        `${dayjs().isoWeekday(day).format('dd')} ${times.map((time) => time.start).join(', ')}`,
    )
    .join(' · ');
}

const overlapping = computed(() =>
  overlappingCourses(
    Object.values(courses).flatMap((list) => list ?? []),
    selected.value,
  ),
);

const selectedSet = computed(() => new Set(selected.value));
const isSelected = (course: Course) => selectedSet.value.has(course.id);
const selectedCounts = computed(
  () =>
    new Map(
      timetables.map(({ id }) => [id, coursesOf(id).filter(isSelected).length]),
    ),
);
const selectedCount = (id: string) => selectedCounts.value.get(id) ?? 0;

function toggle(course: Course) {
  selected.value = isSelected(course)
    ? selected.value.filter((id) => id !== course.id)
    : [...selected.value, course.id];
}

function toggleAll(timetable: TimetableEntry, select: boolean | null) {
  const ids = coursesOf(timetable.id).map(({ id }) => id);
  selected.value = select
    ? uniq([...selected.value, ...ids])
    : selected.value.filter((id) => !ids.includes(id));
}
</script>
