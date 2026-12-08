<template>
  <v-list lines="two">
    <v-list-subheader>Deine Pläne</v-list-subheader>
    <v-expand-transition group>
      <div v-for="plan in plans.customSchedules" :key="plan.label">
        <v-list-item
          :to="customTimetableToRoute(plan)"
          :active="plan.label === $route.query.name"
          :title="plan.label"
          :subtitle="`Eigener Plan · ${courseCount(plan.whitelist.length)}`"
        />
      </div>
      <div v-for="timetable in plans.favoriteSchedules" :key="timetable.id">
        <timetable-list-item :timetable="timetable" subtitle />
      </div>
    </v-expand-transition>
    <div class="px-4 py-2">
      <v-btn
        block
        variant="tonal"
        color="primary"
        :prepend-icon="mdiPlus"
        @click="planDialogOpen = true"
      >
        Plan zusammenstellen
      </v-btn>
    </div>
    <plan-dialog v-model="planDialogOpen" />
  </v-list>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { mdiPlus } from '@mdi/js';
import { usePlansStore } from '../stores/plans';
import { courseCount, customTimetableToRoute } from '../lib/util';
import TimetableListItem from './timetable-list-item.vue';
import PlanDialog from './plan-dialog.vue';

const plans = usePlansStore();
const planDialogOpen = ref(false);
</script>
