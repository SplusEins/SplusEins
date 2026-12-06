<template>
  <div v-if="currentSchedule" class="d-flex align-center">
    <responsive-icon-button
      v-if="rememberable"
      :breakpoint="lgAndUp"
      :icon="isFavorite ? mdiHeart : mdiHeartOutline"
      :text="isFavorite ? 'Gemerkt' : 'Merken'"
      :color="isFavorite ? 'primary' : undefined"
      aria-label="Merken"
      :aria-pressed="isFavorite"
      @click="toggleRemembered()"
    />
    <responsive-icon-button
      :breakpoint="lgAndUp"
      :icon="mdiPencilOutline"
      :text="currentSchedule.name ? 'Bearbeiten' : 'Kurse auswählen'"
      color="primary"
      variant="flat"
      @click="editTimetableDialogOpen = true"
    />

    <!-- mobile action bar -->
    <v-menu v-if="isMobile" location="bottom end">
      <template #activator="{ props }">
        <v-btn v-bind="props" :icon="mdiDotsVertical" aria-label="Mehr" />
      </template>

      <v-list>
        <v-list-item
          :prepend-icon="mdiShareVariantOutline"
          title="Teilen"
          @click="share()"
        />
        <v-list-item
          :prepend-icon="mdiCalendarSyncOutline"
          title="Kalender abonnieren"
          @click="subscribeSheetOpen = true"
        />
        <v-list-item
          v-if="deletable"
          :prepend-icon="mdiDeleteOutline"
          title="Löschen"
          @click="deleteTimetableDialogOpen = true"
        />
      </v-list>
    </v-menu>

    <!-- desktop action bar -->
    <template v-else>
      <responsive-icon-button
        :breakpoint="xlAndUp"
        :icon="mdiShareVariantOutline"
        text="Teilen"
        @click="share()"
      />
      <responsive-icon-button
        v-if="deletable"
        :breakpoint="xlAndUp"
        :icon="mdiDeleteOutline"
        text="Löschen"
        @click="deleteTimetableDialogOpen = true"
      />
      <v-menu location="bottom end">
        <template #activator="{ props }">
          <responsive-icon-button
            v-bind="props"
            :breakpoint="xlAndUp"
            :icon="mdiCalendarSyncOutline"
            text="Kalender abonnieren"
          />
        </template>
        <v-card>
          <calendar-subscribe-list
            :sources="sourcesToString(currentSchedule.sources)"
            @copy="copyLink"
          />
        </v-card>
      </v-menu>
    </template>

    <custom-timetable-delete-dialog
      v-if="deletable"
      v-model="deleteTimetableDialogOpen"
      :plan="currentSchedule"
      @on-delete="routeToRoot()"
    />
    <custom-timetable-dialog
      v-model="editTimetableDialogOpen"
      :plan="currentSchedule"
    />
    <v-snackbar v-model="linkCopied" :timeout="3000">
      Link in die Zwischenablage kopiert
    </v-snackbar>
    <v-bottom-sheet v-if="isMobile" v-model="subscribeSheetOpen" inset>
      <calendar-subscribe-list
        class="rounded-t-xl"
        :sources="sourcesToString(currentSchedule.sources)"
        subheader="Kalender abonnieren"
        @done="subscribeSheetOpen = false"
        @copy="copyFromSheet"
      />
    </v-bottom-sheet>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useDisplay } from 'vuetify';
import {
  mdiHeart,
  mdiHeartOutline,
  mdiDotsVertical,
  mdiShareVariantOutline,
  mdiDeleteOutline,
  mdiPencilOutline,
  mdiCalendarSyncOutline,
} from '@mdi/js';
import { useSplusStore } from '../stores/splus';
import { useAppStore } from '../stores/app';
import { sourcesToString } from '../lib/plans';
import CalendarSubscribeList from './calendar-subscribe-list.vue';
import ResponsiveIconButton from './responsive-icon-button.vue';
import CustomTimetableDeleteDialog from './custom-timetable-delete-dialog.vue';
import CustomTimetableDialog from './custom-timetable-dialog.vue';

const router = useRouter();
const splus = useSplusStore();
const { schedule: currentSchedule, savedSchedule } = storeToRefs(splus);
const { mobile: isMobile, lgAndUp, xlAndUp } = useDisplay();

const editTimetableDialogOpen = ref(false);
const subscribeSheetOpen = ref(false);
const deleteTimetableDialogOpen = ref(false);
const linkCopied = ref(false);

/* the single timetable of a plan without name, which the heart saves */
const rememberable = computed(() => {
  const [source, ...others] = currentSchedule.value?.sources ?? [];
  return currentSchedule.value?.name || others.length > 0 ? undefined : source;
});
const isFavorite = computed(
  () => !!rememberable.value && splus.isRemembered(rememberable.value.id),
);
const deletable = computed(() => !!savedSchedule.value?.name);

function toggleRemembered() {
  if (rememberable.value) splus.toggleRemembered(rememberable.value);
}

function routeToRoot() {
  void router.replace('/');
}
function currentUrl() {
  return window.location.href;
}
async function share() {
  // https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share
  if ('share' in navigator) {
    try {
      await navigator.share({
        url: currentUrl(),
        title: splus.scheduleDisplayName(),
      });
    } catch (error) {
      // AbortError: the user closed the share dialog
      if (!(error instanceof Error && error.name === 'AbortError')) throw error;
    }
  } else {
    copyLink(currentUrl());
  }
}
function copyLink(link: string) {
  navigator.clipboard.writeText(link).then(
    () => (linkCopied.value = true),
    () => {
      useAppStore().enqueueError('Link konnte nicht kopiert werden.');
    },
  );
}
function copyFromSheet(link: string) {
  subscribeSheetOpen.value = false;
  copyLink(link);
}
</script>
