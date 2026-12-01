<!-- Badge with the user's location in the header, opens the choice of the location. -->
<template>
  <v-menu v-if="location" location="bottom end" :offset="8">
    <template #activator="{ props }">
      <v-btn
        v-bind="props"
        :prepend-icon="mdiMapMarkerOutline"
        :aria-label="`Standort: ${location.name}, ändern`"
        variant="tonal"
        rounded="pill"
        class="text-none px-3"
      >
        {{ mobile ? location.short : location.name }}
      </v-btn>
    </template>

    <!-- the app bar is dark, the choice follows the app theme -->
    <v-list :theme="isDark ? 'dark' : 'light'" nav min-width="240">
      <v-list-subheader>Dein Standort</v-list-subheader>
      <v-list-item
        v-for="item in LOCATIONS"
        :key="item.key"
        :title="item.name"
        :active="item.key === ui.location"
        color="primary"
        @click="ui.setLocation(item.key)"
      >
        <template #prepend>
          <v-avatar
            variant="tonal"
            rounded="lg"
            class="text-label-large font-weight-bold"
          >
            {{ item.short }}
          </v-avatar>
        </template>
        <template v-if="item.key === ui.location" #append>
          <v-icon :icon="mdiCheck" />
        </template>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useDisplay } from 'vuetify';
import { mdiCheck, mdiMapMarkerOutline } from '@mdi/js';
import { useUiStore } from '../stores/ui';
import { LOCATIONS, locationByKey } from '../lib/locations';

const ui = useUiStore();
const { isDark } = storeToRefs(ui);
const { mobile } = useDisplay();

const location = computed(() => locationByKey(ui.location));
</script>
