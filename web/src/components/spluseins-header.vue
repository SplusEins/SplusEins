<template>
  <v-app-bar
    theme="dark"
    color="secondary"
    :height="$vuetify.display.mobile ? 56 : 64"
  >
    <template v-if="!mobile" #prepend>
      <v-app-bar-nav-icon
        aria-label="Navigation"
        @click.stop="ui.toggleSidenav()"
      />
    </template>
    <div
      class="header-title d-flex align-center flex-1-1 overflow-hidden"
      :class="{ 'position-absolute header-title--center': !mobile }"
    >
      <img
        src="../assets/img/headerLogo.png"
        alt=""
        height="35"
        class="bg-white rounded-lg pa-1 mx-4"
      />
      <a v-if="staging" :href="commitUrl"> STAGING </a>
      <router-link
        v-else-if="showPlanTitle"
        to="/"
        class="text-truncate text-title-large"
      >
        {{ planTitle }}
      </router-link>
      <router-link v-else to="/" class="d-flex">
        <img src="../assets/img/wordmark.svg" alt="SplusEins" height="18" />
      </router-link>
    </div>
    <template #append>
      <location-picker />
      <v-icon
        v-show="isOffline"
        v-tooltip:bottom="'Keine Internetverbindung'"
        color="warning"
        :icon="mdiWifiOff"
        aria-label="Keine Internetverbindung"
        class="mx-3"
      />
      <v-btn
        v-if="!mobile"
        :icon="mdiThemeLightDark"
        aria-label="Dunkles Design umschalten"
        @click="ui.toggleDark()"
      />
      <v-menu v-else location="bottom end">
        <template #activator="{ props }">
          <v-btn v-bind="props" :icon="mdiDotsVertical" aria-label="Menü" />
        </template>
        <!-- the app bar is dark, the menu follows the app theme -->
        <v-card :theme="isDark ? 'dark' : 'light'">
          <v-list>
            <v-list-item
              :prepend-icon="mdiThemeLightDark"
              :title="isDark ? 'Heller Modus' : 'Dunkelmodus'"
              @click="ui.toggleDark()"
            />
          </v-list>
          <install-button-list />
          <v-divider />
          <spluseins-footer />
        </v-card>
      </v-menu>
    </template>
    <v-progress-linear
      :active="pendingRequests > 0"
      indeterminate
      absolute
      location="bottom"
      color="primary"
    />
  </v-app-bar>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useDisplay } from 'vuetify';
import { mdiWifiOff, mdiThemeLightDark, mdiDotsVertical } from '@mdi/js';
import { useUiStore } from '../stores/ui';
import { useCalendarStore } from '../stores/calendar';
import { pendingRequests } from '../lib/api';
import { staging, version } from '../lib/config';
import InstallButtonList from './install-button-list.vue';
import LocationPicker from './location-picker.vue';
import SpluseinsFooter from './spluseins-footer.vue';

const route = useRoute();
const calendar = useCalendarStore();
const ui = useUiStore();
const { isDark } = storeToRefs(ui);
const { mobile } = useDisplay();

const commitUrl = 'https://github.com/SplusEins/SplusEins/commit/' + version;

const planTitle = computed(() => calendar.scheduleDisplayName(40));
const showPlanTitle = computed(
  () => route.name === 'plan-timetable' && !!planTitle.value,
);

const isOffline = ref(!navigator.onLine);
window.addEventListener('offline', () => {
  isOffline.value = true;
});
window.addEventListener('online', () => {
  isOffline.value = false;
});
</script>

<style scoped>
.header-title--center {
  left: 50%;
  transform: translateX(-50%);
  max-width: 50%;
}
.header-title a {
  color: inherit;
  text-decoration: none;
}
</style>
