<!-- The timetables of one faculty and degree, grouped by semester. -->
<template>
  <v-list-group :value="path">
    <template #activator="{ props }">
      <v-list-item v-bind="props" :title="path" />
    </template>

    <!-- there are many timetables, so only render groups once opened -->
    <template v-if="open">
      <template v-for="(schedules, semester) in semesters">
        <v-list-group
          v-if="schedules[0] && semesterLabel(schedules[0].semester)"
          :key="path + semester"
          :value="path + semester"
        >
          <template #activator="{ props }">
            <v-list-item v-bind="props" :title="semester + '. Semester'" />
          </template>

          <timetable-list-item
            v-for="schedule in schedules"
            :key="schedule.id"
            :timetable="schedule"
          />
        </v-list-group>

        <template v-else>
          <timetable-list-item
            v-for="schedule in schedules"
            :key="schedule.id"
            :timetable="schedule"
          />
        </template>
      </template>
    </template>
  </v-list-group>
</template>

<script setup lang="ts">
import { semesterLabel } from '../lib/util';
import TimetableListItem from './timetable-list-item.vue';
import type { Schedule } from '../types';

defineProps<{
  path: string;
  semesters: Record<string, Schedule[]>;
  open: boolean;
}>();
</script>
