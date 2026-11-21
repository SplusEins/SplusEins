<template>
  <v-list lines="two">
    <v-list-subheader>Deine Pläne</v-list-subheader>
    <v-expand-transition group>
      <v-list-item
        v-for="plan in splus.plans"
        :key="planKey(plan)"
        :to="planRoute(plan)"
        :active="$route.name === 'plan' && splus.savedSchedule === plan"
        :subtitle="planSubtitle(plan)"
      >
        <template #title>
          <span class="text-wrap">{{ planTitle(plan) }}</span>
        </template>
        <template v-if="!plan.name" #append>
          <v-btn
            :icon="mdiHeart"
            color="primary"
            :aria-label="`${planDisplayName(plan)} merken`"
            aria-pressed="true"
            variant="text"
            size="small"
            @click.prevent.stop="splus.deletePlan(planKey(plan))"
          />
        </template>
      </v-list-item>
    </v-expand-transition>
    <div class="px-4 py-2">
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
import { mdiHeart, mdiPlus } from '@mdi/js';
import { useSplusStore } from '../stores/splus';
import {
  planDisplayName,
  planKey,
  planRoute,
  planSubtitle,
  planTitle,
} from '../lib/plans';
import CustomTimetableDialog from './custom-timetable-dialog.vue';

const splus = useSplusStore();
const customTimetableDialogOpen = ref(false);
</script>
