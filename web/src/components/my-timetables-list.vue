<template>
  <v-list lines="two">
    <v-list-subheader>Deine Pläne</v-list-subheader>
    <v-list-item
      v-for="schedule in splus.customSchedules"
      :key="schedule.label"
      :to="customTimetableToRoute(schedule)"
      :active="schedule.label === $route.query.name"
      :title="schedule.label"
      :subtitle="`Eigener Plan · ${courseCount(schedule.whitelist.length)}`"
    />
    <timetable-list-item
      v-for="schedule in splus.favoriteSchedules"
      :key="schedule.id"
      :timetable="schedule"
      subtitle
    />
    <v-list-item
      :prepend-icon="mdiPlus"
      base-color="primary"
      title="Eigenen Plan zusammenstellen"
      @click="customTimetableDialogOpen = true"
    />
    <custom-timetable-dialog v-model="customTimetableDialogOpen" />
  </v-list>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { mdiPlus } from '@mdi/js';
import { useSplusStore } from '../stores/splus';
import { courseCount, customTimetableToRoute } from '../lib/util';
import TimetableListItem from './timetable-list-item.vue';
import CustomTimetableDialog from './custom-timetable-dialog.vue';

const splus = useSplusStore();
const customTimetableDialogOpen = ref(false);
</script>
