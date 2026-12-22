<template>
  <v-list lines="two">
    <v-list-subheader>Deine Pläne</v-list-subheader>
    <v-expand-transition group>
      <div v-for="plan in plans.plans" :key="planKey(plan)">
        <v-list-item
          :to="planRoute(plan)"
          :active="$route.name === 'plan' && calendar.savedPlan === plan"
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
              @click.prevent.stop="plans.deletePlan(planKey(plan))"
            />
          </template>
        </v-list-item>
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
import { mdiHeart, mdiPlus } from '@mdi/js';
import { useCalendarStore } from '../stores/calendar';
import { usePlansStore } from '../stores/plans';
import {
  planDisplayName,
  planKey,
  planRoute,
  planSubtitle,
  planTitle,
} from '../lib/plans';
import PlanDialog from './plan-dialog.vue';

const calendar = useCalendarStore();
const plans = usePlansStore();
const planDialogOpen = ref(false);
</script>
