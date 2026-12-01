<template>
  <v-dialog :model-value="dialogOpen" persistent width="500">
    <v-card title="Willkommen bei SplusEins">
      <v-card-text class="pb-0">
        <p class="mb-4">
          SplusEins ist ein inoffizielles Projekt, erstellt von Studis.
        </p>
        <p class="mb-4">
          Manchmal fehlen Stundenpläne ganz oder es gibt Fehler. Nutze dann
          stattdessen den offiziellen
          <a href="http://stundenplan.ostfalia.de/"> stundenplan.ostfalia.de</a
          >.
        </p>

        <v-divider class="mb-4" />
        <div id="location-label" class="text-title-medium">Dein Standort</div>
        <p class="mb-3 text-body-small text-medium-emphasis">
          Für die Mensa und die Planliste.
        </p>
        <v-row
          dense
          class="mb-4"
          role="radiogroup"
          aria-labelledby="location-label"
        >
          <v-col v-for="item in LOCATIONS" :key="item.key" cols="6">
            <v-btn
              role="radio"
              :aria-checked="item.key === selected"
              :color="item.key === selected ? 'primary' : undefined"
              :variant="item.key === selected ? 'tonal' : 'outlined'"
              :append-icon="item.key === selected ? mdiCheck : undefined"
              size="large"
              block
              class="text-none justify-space-between"
              @click="selected = item.key"
            >
              {{ item.name }}
            </v-btn>
          </v-col>
        </v-row>
      </v-card-text>

      <v-card-actions>
        <span class="ms-2 text-body-small text-medium-emphasis">
          Oben rechts jederzeit änderbar.
        </span>
        <v-spacer />
        <v-btn
          color="primary"
          variant="flat"
          :disabled="!selected"
          @click="confirm()"
        >
          Weiter
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { mdiCheck } from '@mdi/js';
import { useUiStore } from '../stores/ui';
import { LOCATIONS, type LocationKey } from '../lib/locations';

const ui = useUiStore();

// everybody sees the disclaimer once, and everybody needs a location
const dialogOpen = computed(() => !ui.hasSeenDisclaimer || !ui.location);

const selected = ref<LocationKey | null>(ui.location);

function confirm() {
  if (!selected.value) return;
  ui.setLocation(selected.value);
  ui.dismissDisclaimer();
}
</script>
