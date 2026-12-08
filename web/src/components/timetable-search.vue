<template>
  <div>
    <div class="px-4 py-2">
      <v-text-field
        v-model="query"
        :prepend-inner-icon="mdiMagnify"
        :placeholder="`Pläne im ${CURRENT_TERM} suchen`"
        aria-label="Plan suchen"
        density="comfortable"
        clearable
        hide-details
      />
    </div>

    <v-list v-if="query?.trim()">
      <timetable-list-item
        v-for="timetable in hits"
        :key="timetable.id"
        :timetable="timetable"
        subtitle
      />
      <empty-hint v-if="hits.length === 0" :icon="mdiMagnifyClose" class="px-4">
        Kein Plan gefunden. Fehlt deiner, hilft
        <a
          href="https://stundenplan.ostfalia.de/"
          target="_blank"
          rel="noopener"
        >
          stundenplan.ostfalia.de</a
        >.
      </empty-hint>
    </v-list>
    <!-- shown while nothing is searched -->
    <slot v-else />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { mdiMagnify, mdiMagnifyClose } from '@mdi/js';
import { CURRENT_TERM, searchTimetables } from '../lib/timetables';
import { useUiStore } from '../stores/ui';
import TimetableListItem from './timetable-list-item.vue';
import EmptyHint from './empty-hint.vue';

/* v-model: the search input */
const query = defineModel<string>({ default: '' });

const ui = useUiStore();

const hits = computed(() => searchTimetables(query.value, ui.location));
</script>
