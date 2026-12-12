<template>
  <v-container max-width="1440">
    <h1 class="text-title-large">Abfahrten</h1>

    <v-fade-transition mode="out-in">
      <empty-hint v-if="stops?.length === 0" :icon="mdiBusAlert" class="py-4">
        Aktuell sind keine Abfahrten verfügbar.
      </empty-hint>

      <div v-else-if="stops">
        <div v-if="!mdAndUp" class="mt-3">
          <div
            id="departure-stop"
            class="text-label-medium text-medium-emphasis"
          >
            Abfahrt ab
          </div>
          <v-btn-toggle
            v-model="shownStop"
            aria-labelledby="departure-stop"
            mandatory
            rounded="lg"
            variant="flat"
            base-color="transparent"
            color="surface"
            selected-class="text-primary"
            class="d-flex bg-surface-light pa-1 mt-1"
          >
            <v-btn
              v-for="(stop, index) in stops"
              :key="stop.name"
              :value="index"
              rounded="md"
              class="flex-1-1 px-2 text-none"
            >
              {{ stop.name }}
            </v-btn>
          </v-btn-toggle>
        </div>

        <v-row class="mt-2">
          <v-col
            v-for="stop in visibleStops"
            :key="stop.name"
            cols="12"
            md="6"
            :lg="stops.length > 2 ? 4 : 6"
          >
            <v-card>
              <template v-if="mdAndUp">
                <div class="d-flex align-baseline ga-2 px-4 pt-3 pb-2">
                  <span class="text-body-small text-medium-emphasis">
                    Abfahrt ab
                  </span>
                  <span class="text-title-medium">{{ stop.name }}</span>
                </div>
                <v-divider />
              </template>

              <v-list class="py-0">
                <template
                  v-for="(departure, index) in upcoming(stop.departures)"
                  :key="departure.date + departure.line + departure.to + index"
                >
                  <v-divider v-if="index > 0" />
                  <v-list-item lines="two">
                    <template #prepend>
                      <v-chip
                        size="small"
                        color="secondary"
                        variant="flat"
                        class="line me-3"
                        :prepend-icon="
                          departure.mode === 'train' ? mdiTrain : mdiBus
                        "
                      >
                        {{ departure.line }}
                      </v-chip>
                    </template>
                    <v-list-item-title class="text-wrap">
                      <span class="text-medium-emphasis me-1">nach</span>
                      <span class="font-weight-medium">{{ departure.to }}</span>
                    </v-list-item-title>
                    <div class="text-body-small text-medium-emphasis">
                      {{ details(departure) }}
                    </div>
                    <template #append>
                      <div class="d-flex flex-column align-end ga-1 ms-3">
                        <span
                          class="text-body-large font-weight-medium tabular-nums"
                        >
                          <span :class="timeColor(departure)">
                            {{ plannedTime(departure) }}
                          </span>
                          <span
                            v-if="(departure.delay ?? 0) > 0"
                            class="text-error"
                          >
                            +{{ departure.delay }}
                          </span>
                        </span>
                        <span
                          v-if="departure.delay === null"
                          class="text-body-small text-medium-emphasis"
                        >
                          Fahrplan
                        </span>
                        <v-chip
                          v-if="minutesUntilDate(departure.date) < 60"
                          v-bind="departsSoon(departure.date) ? SOON_CHIP : {}"
                          :label="false"
                          size="small"
                        >
                          {{ departureLabel(departure.date) }}
                        </v-chip>
                      </div>
                    </template>
                  </v-list-item>
                </template>
                <v-list-item v-if="upcoming(stop.departures).length === 0">
                  <empty-hint :icon="mdiBusClock">
                    Aktuell keine Abfahrten.
                  </empty-hint>
                </v-list-item>
              </v-list>
            </v-card>
          </v-col>
        </v-row>
      </div>

      <empty-hint
        v-else-if="bus.failed"
        :icon="mdiCloudOffOutline"
        class="py-4"
      >
        Abfahrten konnten nicht geladen werden.
      </empty-hint>

      <v-row v-else class="mt-2">
        <v-col v-for="n in mdAndUp ? 2 : 1" :key="n" cols="12" md="6">
          <v-skeleton-loader
            type="subtitle, divider, list-item-two-line@3"
            class="border"
          />
        </v-col>
      </v-row>
    </v-fade-transition>

    <div class="pt-4 d-flex ga-2 text-body-small text-medium-emphasis">
      <span
        v-if="bus.departures"
        class="d-flex align-center ga-1 font-weight-medium"
        :class="live ? 'text-success' : 'text-warning'"
      >
        <v-icon :icon="mdiCircle" size="8" />
        {{ live ? 'Live' : `Stand vor ${age} min` }}
      </span>
      <span class="ms-auto">
        Quelle:
        <a href="https://transitous.org/" class="text-decoration-none"
          >Transitous</a
        >
      </span>
    </div>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useDisplay } from 'vuetify';
import {
  mdiBus,
  mdiBusAlert,
  mdiBusClock,
  mdiCircle,
  mdiCloudOffOutline,
  mdiTrain,
} from '@mdi/js';
import dayjs from '../lib/dayjs';
import { useBusStore } from '../stores/bus';
import EmptyHint from '../components/empty-hint.vue';
import type { BusDeparture } from '../types';

const bus = useBusStore();
const { mdAndUp } = useDisplay();

// load now and then every minute, but only while the page is visible
const now = ref(Date.now());
function refresh() {
  if (document.visibilityState !== 'visible') return;
  void bus.load().then(() => (now.value = Date.now()));
}
let refreshTimer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  refresh();
  refreshTimer = setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
});
onUnmounted(() => {
  clearInterval(refreshTimer);
  document.removeEventListener('visibilitychange', refresh);
});
const stops = computed(() => bus.departures?.stops);

// on small screens only one stop is shown, by default the campus
const shownStop = ref(0);
const visibleStops = computed(() =>
  mdAndUp.value
    ? (stops.value ?? [])
    : (stops.value ?? []).slice(shownStop.value, shownStop.value + 1),
);

watch(
  () => bus.location,
  () => {
    bus.$reset();
    shownStop.value = 0;
    refresh();
  },
);

// with the refresh every minute and the server cache, data is up to 2 min old
const age = computed(() =>
  Math.floor((now.value - (bus.departures?.lastUpdated ?? 0)) / 60000),
);
const live = computed(() => age.value < 2);

const absoluteDate = (date: string) => dayjs(date).format('HH:mm');
const plannedTime = ({ date, delay }: BusDeparture) =>
  dayjs(date)
    .subtract(delay ?? 0, 'minutes')
    .format('HH:mm');
// green only for a confirmed time which is on time
const timeColor = ({ delay }: BusDeparture) =>
  delay === null
    ? 'text-medium-emphasis'
    : delay === 0 && live.value
      ? 'text-success'
      : undefined;
const minutesUntilDate = (date: string) => dayjs(date).diff(dayjs(), 'minutes');
const SOON_CHIP = { color: 'accent', variant: 'flat' } as const;
const departsSoon = (date: string) => minutesUntilDate(date) <= 5;
const departureLabel = (date: string) => {
  const minutes = minutesUntilDate(date);
  return minutes === 0 ? 'jetzt' : `in ${minutes} min`;
};

function details({ arrival, stop, exitStop }: BusDeparture) {
  return [
    stop && `ab ${stop}`,
    `an\u00a0${absoluteDate(arrival)}`,
    exitStop && `Ausstieg ${exitStop}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

// departures which have left are no longer shown
const upcoming = (departures: BusDeparture[]) =>
  departures.filter(({ date }) => minutesUntilDate(date) >= 0);
</script>

<style scoped>
.line {
  min-width: 64px;
  justify-content: center;
}
</style>
