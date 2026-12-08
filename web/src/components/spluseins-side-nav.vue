<template>
  <v-navigation-drawer v-model="drawer" width="350">
    <basic-utilities-list />
    <v-divider />
    <my-timetables-list />
    <v-divider />
    <v-list-subheader class="px-4" :title="`Alle Pläne · ${CURRENT_TERM}`" />
    <timetable-search>
      <general-timetables-list />
    </timetable-search>
    <template #append>
      <install-button-list />
      <v-divider />
      <spluseins-footer />
    </template>
  </v-navigation-drawer>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useUiStore } from '../stores/ui';
import { CURRENT_TERM } from '../lib/timetables';
import TimetableSearch from './timetable-search.vue';
import MyTimetablesList from './my-timetables-list.vue';
import GeneralTimetablesList from './general-timetables-list.vue';
import InstallButtonList from './install-button-list.vue';
import BasicUtilitiesList from './basic-utilities-list.vue';
import SpluseinsFooter from './spluseins-footer.vue';

const { sidenavIsOpen: drawer } = storeToRefs(useUiStore());
</script>
