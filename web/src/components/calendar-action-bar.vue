<template>
  <div class="d-flex align-center">
    <responsive-icon-button
      v-if="regularSchedule"
      :breakpoint="$vuetify.display.lgAndUp"
      :icon="isFavorite ? mdiHeart : mdiHeartOutline"
      :text="isFavorite ? 'Gemerkt' : 'Merken'"
      :color="isFavorite ? 'primary' : undefined"
      aria-label="Merken"
      :aria-pressed="isFavorite"
      @click="splus.toggleFavoriteSchedule(regularSchedule)"
    />
    <responsive-icon-button
      :breakpoint="$vuetify.display.lgAndUp"
      :icon="mdiPencilOutline"
      :text="isCustomSchedule ? 'Bearbeiten' : 'Kurse auswählen'"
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
          v-if="isCustomSchedule"
          :prepend-icon="mdiDeleteOutline"
          title="Löschen"
          @click="deleteTimetableDialogOpen = true"
        />
      </v-list>
    </v-menu>

    <!-- desktop action bar -->
    <template v-else>
      <responsive-icon-button
        :breakpoint="$vuetify.display.lgAndUp"
        :icon="mdiShareVariantOutline"
        text="Teilen"
        @click="share()"
      />
      <responsive-icon-button
        v-if="isCustomSchedule"
        :breakpoint="$vuetify.display.lgAndUp"
        :icon="mdiDeleteOutline"
        text="Löschen"
        @click="deleteTimetableDialogOpen = true"
      />
      <v-menu location="bottom end">
        <template #activator="{ props }">
          <responsive-icon-button
            v-bind="props"
            :breakpoint="$vuetify.display.lgAndUp"
            :icon="mdiCalendarSyncOutline"
            text="Kalender abonnieren"
          />
        </template>
        <v-card>
          <calendar-subscribe-list
            :timetable-ids="timetableIds"
            :title-ids="titleIds"
            @copy="copyLink"
          />
        </v-card>
      </v-menu>
    </template>

    <custom-timetable-delete-dialog
      v-if="customSchedule"
      v-model="deleteTimetableDialogOpen"
      :custom-schedule="customSchedule"
      @on-delete="routeToRoot()"
    />
    <custom-timetable-dialog
      v-model="editTimetableDialogOpen"
      :custom-schedule="currentAsCustomSchedule"
    />
    <v-snackbar v-model="linkCopied" :timeout="3000">
      Link in die Zwischenablage kopiert
    </v-snackbar>
    <v-bottom-sheet v-if="isMobile" v-model="subscribeSheetOpen" inset>
      <calendar-subscribe-list
        :timetable-ids="timetableIds"
        :title-ids="titleIds"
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
import { isCustomTimetable } from '../lib/util';
import CalendarSubscribeList from './calendar-subscribe-list.vue';
import ResponsiveIconButton from './responsive-icon-button.vue';
import CustomTimetableDeleteDialog from './custom-timetable-delete-dialog.vue';
import CustomTimetableDialog from './custom-timetable-dialog.vue';

const router = useRouter();
const splus = useSplusStore();
const { schedule: currentSchedule, isCustomTimetable: isCustomSchedule } =
  storeToRefs(splus);
const customSchedule = computed(() =>
  isCustomTimetable(currentSchedule.value) ? currentSchedule.value : undefined,
);
const regularSchedule = computed(() =>
  isCustomTimetable(currentSchedule.value) ? undefined : currentSchedule.value,
);
const { mobile: isMobile } = useDisplay();

const editTimetableDialogOpen = ref(false);
const subscribeSheetOpen = ref(false);
const deleteTimetableDialogOpen = ref(false);
const linkCopied = ref(false);

const isFavorite = computed(
  () =>
    !!regularSchedule.value && splus.isFavoriteSchedule(regularSchedule.value),
);
const timetableIds = computed(
  () =>
    customSchedule.value?.id ??
    (regularSchedule.value ? [regularSchedule.value.id] : []),
);
const titleIds = computed(() => customSchedule.value?.whitelist ?? []);
const currentAsCustomSchedule = computed(
  () =>
    customSchedule.value ??
    // new custom schedule with the regular as its base
    (regularSchedule.value && {
      label: '',
      id: [regularSchedule.value.id],
      whitelist: [],
    }),
);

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
