<template>
  <v-list>
    <v-list-subheader v-if="subheader">{{ subheader }}</v-list-subheader>
    <v-list-item
      :href="webcalLink"
      :prepend-icon="mdiCalendarSyncOutline"
      title="In Kalender-App abonnieren"
      subtitle="Aktualisiert sich automatisch"
      @click="emit('done')"
    />
    <v-list-item
      :prepend-icon="mdiContentCopy"
      title="Abo-Link kopieren"
      subtitle="Zum Einfügen, z. B. in Google Kalender"
      @click="emit('copy', httpLink)"
    />
    <v-list-item
      :href="httpLink"
      :prepend-icon="mdiDownload"
      title="Einmalig herunterladen"
      subtitle=".ics-Datei ohne spätere Änderungen"
      @click="emit('done')"
    />
  </v-list>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { mdiCalendarSyncOutline, mdiContentCopy, mdiDownload } from '@mdi/js';

const props = defineProps<{
  timetableIds: string[];
  titleIds: string[];
  subheader?: string;
}>();
const emit = defineEmits<{ done: []; copy: [link: string] }>();

const httpLink = computed(() => {
  const path =
    '/api/ics/v1/' +
    props.timetableIds.join(',') +
    '/' +
    props.titleIds.join(',');
  return window.location.origin + path;
});
const webcalLink = computed(() => httpLink.value.replace(/^https?/i, 'webcal'));
</script>
