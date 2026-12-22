<template>
  <v-container class="pa-0 bg-surface" max-width="none">
    <timetable-search>
      <my-plans-list />
      <v-list-subheader class="px-4" :title="`Alle Pläne · ${CURRENT_TERM}`" />
      <general-timetables-list />
    </timetable-search>
  </v-container>
</template>

<script setup lang="ts">
import TimetableSearch from '../components/timetable-search.vue';
import MyPlansList from '../components/my-plans-list.vue';
import GeneralTimetablesList from '../components/general-timetables-list.vue';
import { CURRENT_TERM } from '../lib/timetables';
</script>
