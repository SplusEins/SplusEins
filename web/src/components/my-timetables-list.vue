<template>
  <v-list lines="two">
    <v-list-subheader>Deine Pläne</v-list-subheader>
    <v-expand-transition group>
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
    </v-expand-transition>
    <div v-if="splus.customTimetableLabels.length === 0" class="px-4 py-2">
      <v-btn
        block
        variant="tonal"
        color="primary"
        :prepend-icon="mdiPlus"
        @click="customTimetableDialogOpen = true"
      >
        Plan zusammenstellen
      </v-btn>
    </div>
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
