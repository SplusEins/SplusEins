<template>
  <v-alert
    v-if="calendar.unsavedState"
    color="primary"
    variant="tonal"
    class="mb-2"
  >
    <div class="d-flex flex-wrap align-center ga-2">
      <span class="flex-grow-1 d-flex align-center ga-4 font-weight-medium">
        <v-icon :icon="mdiContentSaveAlertOutline" size="large" />
        {{
          calendar.unsavedState === 'changed'
            ? 'Geändert, aber noch nicht gespeichert'
            : 'Dieser Plan ist nicht gespeichert'
        }}
      </span>
      <v-btn
        v-if="calendar.unsavedState === 'changed'"
        variant="text"
        @click="discard()"
      >
        Verwerfen
      </v-btn>
      <v-btn color="primary" variant="flat" @click="save()">Speichern</v-btn>
    </div>
  </v-alert>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { mdiContentSaveAlertOutline } from '@mdi/js';
import { useCalendarStore } from '../stores/calendar';
import { usePlansStore } from '../stores/plans';
import { planKey, planRoute } from '../lib/plans';

const calendar = useCalendarStore();
const plans = usePlansStore();
const router = useRouter();

function save() {
  if (calendar.currentPlan) {
    plans.savePlan(planKey(calendar.currentPlan), { ...calendar.currentPlan });
  }
}

function discard() {
  if (calendar.savedPlan) void router.replace(planRoute(calendar.savedPlan));
}
</script>
