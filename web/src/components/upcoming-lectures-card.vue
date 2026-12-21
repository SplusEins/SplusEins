<template>
  <v-card>
    <v-card-title>Als Nächstes</v-card-title>

    <template v-if="!plans.hasSavedTimetables">
      <v-card-text class="pb-0">
        Such deinen Stundenplan und merke ihn dir mit
        <v-icon :icon="mdiHeartOutline" size="small" aria-label="Herz" />, dann
        stehen hier deine nächsten Vorlesungen.
      </v-card-text>
      <timetable-search class="pb-2" />
    </template>

    <v-fade-transition v-else mode="out-in">
      <v-skeleton-loader v-if="loading" type="list-item-two-line@3" />

      <v-card-text v-else-if="events.length === 0 && plans.agendaFailed">
        <empty-hint :icon="mdiCloudOffOutline">
          Vorlesungen konnten nicht geladen werden.
        </empty-hint>
      </v-card-text>

      <v-card-text v-else-if="events.length === 0">
        <empty-hint :icon="mdiCalendarCheckOutline">
          Keine Vorlesungen in den nächsten zwei Wochen.
        </empty-hint>
      </v-card-text>

      <v-list v-else class="agenda pt-0">
        <template v-for="(event, i) in events" :key="event.key">
          <template v-if="i === 0 || event.day !== events[i - 1]?.day">
            <v-divider v-if="i > 0" class="mx-4 my-3" />
            <div class="text-body-large font-weight-semibold px-4 py-1">
              {{ event.day }}
            </div>
          </template>
          <v-list-item
            :class="{ 'opacity-60': event.cancelled }"
            @click="showEvent(event.agendaEvent)"
          >
            <div class="d-flex align-start">
              <div
                class="d-flex flex-column mr-4 text-body-medium tabular-nums"
                :class="{ 'text-decoration-line-through': event.cancelled }"
              >
                <span class="font-weight-medium">
                  {{ event.start.format('HH:mm') }}
                </span>
                <span class="text-medium-emphasis">
                  {{ event.end.format('HH:mm') }}
                </span>
              </div>
              <div
                class="rounded-pill align-self-stretch mr-3"
                :style="{ width: '3px', background: event.color }"
              />
              <div>
                <v-chip
                  v-if="event.running"
                  color="accent"
                  variant="flat"
                  size="small"
                  :label="false"
                  class="tabular-nums font-weight-bold my-1"
                >
                  Jetzt · noch {{ event.end.diff(now, 'minute') }} min
                </v-chip>
                <v-list-item-title
                  class="text-wrap text-body-large font-weight-medium"
                  :class="{ 'text-decoration-line-through': event.cancelled }"
                >
                  {{ event.title }}
                </v-list-item-title>
                <div
                  v-if="event.change"
                  class="text-label-medium font-weight-bold"
                  :class="event.cancelled ? 'text-error' : 'text-warning'"
                >
                  {{ changeLabels[event.change] }}
                </div>
                <v-list-item-subtitle v-if="event.location">
                  <v-icon :icon="mdiMapMarkerOutline" size="14" class="mb-1" />
                  {{ event.location }}
                </v-list-item-subtitle>
                <v-list-item-subtitle v-if="event.origin">
                  {{ event.origin }}
                </v-list-item-subtitle>
              </div>
            </div>
          </v-list-item>
        </template>
      </v-list>
    </v-fade-transition>

    <calendar-event-popover v-model="selectedOpen" :event="selected" />

    <v-card-actions
      v-if="mobile && plans.hasSavedTimetables"
      class="flex-wrap ga-2 px-4"
    >
      <v-btn
        v-for="plan in chips"
        :key="plan.name"
        :to="plan.route"
        :append-icon="mdiChevronRight"
        variant="tonal"
        color="primary"
      >
        <template #prepend>
          <v-icon :icon="mdiCircle" :color="plan.color" size="10" />
        </template>
        {{ plan.name }}
      </v-btn>
    </v-card-actions>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDisplay } from 'vuetify';
import {
  mdiCalendarCheckOutline,
  mdiChevronRight,
  mdiCircle,
  mdiCloudOffOutline,
  mdiHeartOutline,
  mdiMapMarkerOutline,
} from '@mdi/js';
import dayjs from '../lib/dayjs';
import { changeLabels, planColor } from '../lib/events';
import { usePlansStore } from '../stores/plans';
import { relativeDay, timetableDisplayName, timetablePlan } from '../lib/util';
import { useNow } from '../lib/now';
import CalendarEventPopover from './calendar-event-popover.vue';
import TimetableSearch from './timetable-search.vue';
import EmptyHint from './empty-hint.vue';
import type { CalendarEvent } from '../types';

const MAX_EVENTS = 5;
const MAX_DAYS = 2;
const CHIP_LABEL_LENGTH = 24;

const plans = usePlansStore();
const { mobile } = useDisplay();
const loading = ref(plans.agendaEvents.length === 0);
const selected = ref<CalendarEvent>();
const selectedOpen = ref(false);

function showEvent(event: CalendarEvent) {
  selected.value = event;
  selectedOpen.value = true;
}
const chips = computed(() =>
  plans.savedTimetables.map((timetable, i) => ({
    ...timetablePlan(timetable),
    name: timetableDisplayName(timetable, CHIP_LABEL_LENGTH),
    color: planColor(i),
  })),
);

const now = useNow();

const events = computed(() => {
  const seen = new Set();
  const upcoming = plans.agendaEvents
    .map((event) => {
      const start = dayjs(event.start);
      const end = dayjs(event.end);
      const cancelled = event.change === 'cancelled';
      return {
        ...event,
        agendaEvent: event,
        origin: event.origins.map((t) => timetableDisplayName(t)).join(', '),
        key: `${event.title}|${event.start}|${event.location}`,
        day: relativeDay(start, now.value) ?? start.format('dddd, DD.MM.'),
        start,
        end,
        cancelled,
        running: !cancelled && start.valueOf() <= now.value,
      };
    })
    .filter((event) => event.end.valueOf() > now.value)
    .sort(
      (a, b) =>
        a.start.valueOf() - b.start.valueOf() ||
        Number(a.cancelled) - Number(b.cancelled),
    )
    .filter((event) => !seen.has(event.key) && seen.add(event.key));
  const days = [...new Set(upcoming.map((event) => event.day))].slice(
    0,
    MAX_DAYS,
  );
  return upcoming
    .filter((event) => days.includes(event.day))
    .slice(0, MAX_EVENTS);
});

async function load() {
  if (!plans.hasSavedTimetables) return;
  loading.value = plans.agendaEvents.length === 0;
  await plans.loadAgendaEvents();
  loading.value = false;
}
onMounted(load);
watch(() => plans.savedTimetables, load);
</script>
