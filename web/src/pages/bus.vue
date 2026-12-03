<template>
  <v-container>
    <v-row justify="center">
      <v-col v-for="direction in directions" :key="direction" cols="12" md="6">
        <v-card>
          <v-card-title>
            {{ directionLabel[direction] }}
          </v-card-title>

          <v-fade-transition mode="out-in">
            <v-skeleton-loader
              v-if="!departures && !failed"
              type="list-item@3"
            />
            <v-list v-else>
              <v-list-item v-if="!departures">
                <empty-hint :icon="mdiCloudOffOutline">
                  Abfahrten konnten nicht geladen werden.
                </empty-hint>
              </v-list-item>
              <v-list-item
                v-else-if="
                  removePastDepartures(departures[direction]).length === 0
                "
              >
                <empty-hint :icon="mdiBusClock">
                  Gerade keine direkte Verbindung.
                </empty-hint>
              </v-list-item>
              <!-- use composite key to ensure we have only unique keys (date only won't be unique if a bus is late) -->
              <v-list-item
                v-for="(departure, index) in removePastDepartures(
                  departures?.[direction],
                )"
                :key="departure.date + '-' + departure.line + '-' + index"
              >
                <div class="d-flex align-center ga-2 tabular-nums">
                  <v-chip size="small" color="primary" variant="flat">
                    Linie {{ departure.line }}
                  </v-chip>
                  {{ absoluteDate(departure.date) }} Uhr
                  <v-chip
                    v-if="minutesUntilDate(departure.date) < 60"
                    v-bind="departsSoon(departure.date) ? SOON_CHIP : {}"
                    :label="false"
                    size="small"
                  >
                    {{ departureLabel(departure.date) }}
                  </v-chip>
                </div>
              </v-list-item>
            </v-list>
          </v-fade-transition>
        </v-card>
      </v-col>
    </v-row>
    <span class="pt-4 d-flex justify-end text-body-small text-medium-emphasis">
      Quelle:&nbsp;
      <a href="https://transitous.org/" class="text-decoration-none">
        Transitous
      </a>
    </span>
    <span
      v-if="lastUpdated"
      class="d-flex justify-end text-body-small text-medium-emphasis"
    >
      Zuletzt aktualisiert:
      {{ formatTime(lastUpdated) }} Uhr
    </span>
  </v-container>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { storeToRefs } from 'pinia';
import dayjs from '../lib/dayjs';
import { mdiBusClock, mdiCloudOffOutline } from '@mdi/js';
import { useBusStore } from '../stores/bus';
import EmptyHint from '../components/empty-hint.vue';
import type { BusDeparture } from '../types';

const bus = useBusStore();
const { departures, lastUpdated, failed } = storeToRefs(bus);

const directions = ['exerToFh', 'fhToExer'] as const;
const directionLabel = {
  exerToFh: 'Exer zu Fachhochschule',
  fhToExer: 'Fachhochschule zu Exer',
};

// load now and then every minute, but only while the page is visible
function refresh() {
  if (document.visibilityState === 'visible') void bus.load();
}
let refreshTimer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void bus.load();
  refreshTimer = setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
});
onUnmounted(() => {
  clearInterval(refreshTimer);
  document.removeEventListener('visibilitychange', refresh);
});

const relativeDate = (date: string) => dayjs(date).fromNow();
const absoluteDate = (date: string) => dayjs(date).format('HH:mm');
const formatTime = (time: number) => dayjs(time).format('HH:mm');
const minutesUntilDate = (date: string) => dayjs(date).diff(dayjs(), 'minutes');
const SOON_CHIP = { color: 'accent', variant: 'flat' } as const;
const departsSoon = (date: string) => {
  const minutes = minutesUntilDate(date);
  return minutes >= 0 && minutes <= 5;
};

function departureLabel(date: string) {
  const minutes = minutesUntilDate(date);
  if (minutes < 0) return relativeDate(date);
  return minutes === 0 ? 'jetzt' : `in ${minutes} min`;
}

function removePastDepartures(departures: BusDeparture[] | undefined) {
  // remove all departures older than 10 minutes ago
  return departures
    ? departures.filter((dep) => minutesUntilDate(dep.date) > -10)
    : [];
}
</script>
