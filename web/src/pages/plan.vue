<template>
  <spluseins-calendar v-if="currentPlan" />
  <not-found-page v-else message="Dieser Plan existiert nicht (mehr)" />
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useCalendarStore } from '../stores/calendar';
import { setPageTitle } from '../router';
import SpluseinsCalendar from '../components/spluseins-calendar.vue';
import NotFoundPage from './not-found.vue';

const calendar = useCalendarStore();
const { currentPlan } = storeToRefs(calendar);

// The timetable is described by the URL:
// /plan/<id> for a regular one or /plan?id=...&course=...&name=... for a personalized one
calendar.importSchedule(useRoute());
setPageTitle(calendar.currentPlanName());
</script>
