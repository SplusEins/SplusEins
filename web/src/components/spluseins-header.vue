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
    <div class="header-title">
      <img
        src="../assets/img/headerLogo.png"
        alt=""
        height="35"
        class="bg-white rounded-lg pa-1 mr-4"
      />
      <a v-if="staging" :href="commitUrl"> STAGING </a>
      <router-link
        v-else
        to="/"
        class="text-truncate"
        :class="showPlanTitle ? 'text-title-large' : 'header-text'"
      >
        {{ showPlanTitle ? planTitle : 'SPLUSEINS' }}
      </router-link>
    </div>
    <template #append>
      <v-btn
        v-show="isOffline"
        color="warning"
        :icon="mdiWifiOff"
        aria-label="Offline"
        @click="app.enqueueError('Internetverbindung: Nicht verfügbar')"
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
import { useAppStore } from '../stores/app';
import { useUiStore } from '../stores/ui';
import { useSplusStore } from '../stores/splus';
import { pendingRequests } from '../lib/api';
import { staging, version } from '../lib/config';
import InstallButtonList from './install-button-list.vue';
import SpluseinsFooter from './spluseins-footer.vue';

const route = useRoute();
const splus = useSplusStore();
const ui = useUiStore();
const { isDark } = storeToRefs(ui);
const { mobile } = useDisplay();
const app = useAppStore();

const commitUrl = 'https://github.com/SplusEins/SplusEins/commit/' + version;

const planTitle = computed(() => splus.scheduleDisplayName(40));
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
@font-face {
  font-family: Schluber;
  src: url(../assets/fonts/Schluber.otf);
}
.header-title {
  /* use the space between the buttons and center the content */
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.header-title a {
  color: inherit;
  text-decoration: none;
}
.header-text {
  font-family: Schluber;
  font-size: 24px;
  transform: translateY(13%);
}
</style>
