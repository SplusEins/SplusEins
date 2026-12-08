<template>
  <v-container
    v-touch="{
      right: () => calendar.moveWeek(-1),
      left: () => calendar.moveWeek(1),
    }"
    max-width="none"
    class="px-0 py-2 pa-md-3 position-relative"
    :class="{ 'bg-surface': mobile }"
  >
    <plan-save-bar />
    <plan-dialog v-model="planDialogOpen" :plan="currentPlan" />
    <v-toolbar flat density="compact" color="transparent" class="mb-2">
      <v-btn
        v-tooltip:bottom="'Vorherige Woche'"
        :icon="mdiChevronLeft"
        aria-label="Vorherige Woche"
        @click="calendar.moveWeek(-1)"
      />
      <v-btn
        v-tooltip:bottom="'Nächste Woche'"
        :icon="mdiChevronRight"
        aria-label="Nächste Woche"
        @click="calendar.moveWeek(1)"
      />
      <template v-if="!calendar.showsCurrentWeek">
        <v-btn
          v-if="mobile"
          :icon="mdiCalendarTodayOutline"
          aria-label="Heute"
          @click="calendar.showWeek()"
        />
        <v-btn
          v-else
          variant="outlined"
          class="mx-2"
          @click="calendar.showWeek()"
        >
          Heute
        </v-btn>
      </template>

      <v-toolbar-title
        class="ml-2 flex-0-1"
        :class="{ 'text-title-medium': mobile }"
      >
        {{ monthSummary }}
      </v-toolbar-title>
      <v-spacer />

      <calendar-action-bar />
    </v-toolbar>
    <div v-if="chips.length" class="px-4 pb-2 d-flex flex-wrap ga-2">
      <v-chip
        v-for="chip in chips"
        :key="chip.id"
        :prepend-icon="chip.hidden ? mdiEyeOffOutline : undefined"
        size="small"
        @click="planDialogOpen = true"
      >
        {{ chip.text }}
      </v-chip>
    </div>

    <!-- the hours must not wrap like the text of cards does -->
    <v-card :border="!mobile" :rounded="mobile ? 0 : 'lg'">
      <v-calendar
        class="text-no-wrap"
        type="custom-daily"
        :events="events"
        :start="week"
        :end="calendarEndDate"
        :interval-width="$vuetify.display.mobile ? 25 : 50"
        :interval-format="formatInterval"
        first-time="07:00"
        interval-count="15"
        interval-height="50"
        event-overlap-mode="column"
        event-color="transparent"
        @click:event="showEvent"
      >
        <template #day-label-header="{ day, present }">
          <span
            :class="['text-headline-small', present ? 'font-weight-bold' : '']"
          >
            {{ day }}
          </span>
        </template>
        <template #event="{ event }">
          <transition :name="weekTransition" appear>
            <div
              :key="week"
              class="custom-event"
              :class="{ cancelled: event.cancelled }"
              :style="{ '--course': event.courseColor }"
            >
              <v-avatar
                v-if="event.change"
                :color="event.cancelled ? 'error' : 'accent'"
                :aria-label="changeLabels[event.change as Change]"
                size="20"
                class="change-badge"
              >
                <v-icon
                  :icon="event.cancelled ? mdiCancel : mdiUpdate"
                  size="14"
                />
              </v-avatar>
              <div
                class="font-weight-bold"
                :class="{ 'text-decoration-line-through': event.cancelled }"
              >
                {{ event.name }}
              </div>
              <div
                v-if="!$vuetify.display.mobile"
                class="pt-1 tabular-nums"
                :class="{ 'text-decoration-line-through': event.cancelled }"
              >
                {{ event.start.slice(-5) }} - {{ event.end.slice(-5) }}
              </div>
            </div>
          </transition>
        </template>
      </v-calendar>
    </v-card>

    <v-overlay
      :model-value="
        events.length === 0 && calendar.planHasLectures !== undefined
      "
      contained
      persistent
      no-click-animation
      :transition="false"
      :scrim="false"
      scroll-strategy="none"
      style="z-index: 1"
      class="align-center justify-center"
    >
      <v-card
        class="pa-6 text-center"
        width="300"
        max-width="calc(100vw - 32px)"
        elevation="6"
        :flat="false"
        :border="false"
      >
        <template v-if="nextLecture">
          <div class="text-title-medium font-weight-bold">
            Keine Vorlesungen für diese Woche gefunden
          </div>
          <div class="text-body-medium text-medium-emphasis mt-2">
            Die nächste ist am
            <span class="text-primary font-weight-bold">
              {{ nextLecture.format('dddd, DD.MM.') }}
            </span>
          </div>
        </template>
        <div v-else class="text-title-medium font-weight-bold">
          Der Plan enthält keine weiteren Vorlesungen
        </div>
        <div class="text-body-medium text-medium-emphasis mt-2">
          Prüfe im Zweifel den
          <a
            :href="original ?? 'https://stundenplan.ostfalia.de/'"
            class="text-medium-emphasis"
            target="_blank"
            rel="nofollow noopener"
            >offiziellen Stundenplan</a
          >.
        </div>
        <v-btn
          v-if="nextLecture"
          class="mt-4"
          color="primary"
          variant="flat"
          :append-icon="mdiArrowRight"
          text="Zur nächsten Vorlesung"
          @click="
            calendar.showWeek(
              nextLecture.startOf('isoWeek').format('YYYY-MM-DD'),
            )
          "
        />
      </v-card>
    </v-overlay>

    <calendar-event-popover v-model="selectedOpen" :event="selectedEvent" />

    <div
      v-if="calendar.skippedEntries > 0"
      class="pt-1 d-flex flex-wrap justify-end ga-1 text-body-small text-warning"
    >
      {{ skippedText }}
      <a
        v-if="original"
        :href="original"
        target="_blank"
        rel="nofollow noopener"
      >
        Originalen Stundenplan anzeigen
      </a>
    </div>
    <a
      v-else-if="original"
      :href="original"
      class="pt-1 d-flex justify-end text-body-small text-medium-emphasis"
      target="_blank"
      rel="nofollow noopener"
    >
      Originalen Stundenplan anzeigen
    </a>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useDisplay } from 'vuetify';
import {
  mdiArrowRight,
  mdiCalendarTodayOutline,
  mdiCancel,
  mdiChevronLeft,
  mdiChevronRight,
  mdiEyeOffOutline,
  mdiUpdate,
} from '@mdi/js';
import dayjs from '../lib/dayjs';
import { useCalendarStore } from '../stores/calendar';
import { TIMETABLES_BY_ID } from '../lib/timetables';
import { changeLabels } from '../lib/events';
import { sourceCoursesHint } from '../lib/plans';
import { timetableDisplayName } from '../lib/util';
import type { CalendarEvent, Change } from '../types';
import CalendarActionBar from './calendar-action-bar.vue';
import PlanSaveBar from './plan-save-bar.vue';
import PlanDialog from './plan-dialog.vue';
import CalendarEventPopover from './calendar-event-popover.vue';

const calendar = useCalendarStore();
const { currentPlan, week, getCalendarEvents: events } = storeToRefs(calendar);
const { mobile } = useDisplay();

const planDialogOpen = ref(false);
/**
 * The timetables of a combined plan, or the hidden courses of a single
 * timetable, whose name is already in the header
 */
const chips = computed(() => {
  const sources = currentPlan.value?.sources ?? [];
  const [single] = sources;
  if (sources.length === 1 && single) {
    const hint = sourceCoursesHint(single);
    return hint
      ? [
          {
            id: single.id,
            hidden: true,
            text: hint.charAt(0).toUpperCase() + hint.slice(1),
          },
        ]
      : [];
  }
  return sources.map((source) => {
    const timetable = TIMETABLES_BY_ID.get(source.id);
    const name = timetable ? timetableDisplayName(timetable) : source.id;
    const hint = sourceCoursesHint(source);
    return {
      id: source.id,
      hidden: !!hint,
      text: hint ? `${name} · ${hint}` : name,
    };
  });
});

const weekTransition = ref('slide-x-reverse-transition');
watch(week, (now, before) => {
  weekTransition.value =
    now > before ? 'slide-x-reverse-transition' : 'slide-x-transition';
});

/* sked page of a plan from one timetable */
const original = computed(() => {
  const [source, ...others] = currentPlan.value?.sources ?? [];
  return source && others.length === 0
    ? TIMETABLES_BY_ID.get(source.id)?.timetablePath
    : undefined;
});

const calendarEndDate = computed(() =>
  dayjs(week.value)
    .add(calendar.lastWeekday - 1, 'days')
    .format('YYYY-MM-DD'),
);
const nextLecture = computed(
  () => calendar.nextLectureDay && dayjs(calendar.nextLectureDay),
);
const monthSummary = computed(() => {
  const startDate = dayjs(week.value);
  const endDate = dayjs(calendarEndDate.value);
  if (startDate.isSame(endDate, 'month')) {
    return startDate.format('MMMM');
  }
  return startDate.format('MMM') + '/' + endDate.format('MMM');
});

const skippedText = computed(() =>
  calendar.skippedEntries === 1
    ? '1 Eintrag konnte nicht gelesen werden.'
    : `${calendar.skippedEntries} Einträge konnten nicht gelesen werden.`,
);

onMounted(() => calendar.showWeek(calendar.week));

function formatInterval(interval: { hour: number; time: string }) {
  if (mobile.value) {
    return interval.hour.toString().padStart(2, '0');
  } else {
    return interval.time;
  }
}

/* event whose details are shown in the dialog */
const selectedEvent = ref<CalendarEvent>();
const selectedOpen = ref(false);

// Vuetify passes the event as an untyped object
function showEvent(_: Event, { event }: { event: object }) {
  selectedEvent.value = events.value.find((e) => e === event);
  selectedOpen.value = true;
}
</script>

<style>
/* grey out the days before today */
.v-calendar .v-calendar-daily_head-day.v-past > * {
  opacity: 0.38;
}
/* the day labels look clickable, but they are not */
.v-calendar .v-calendar-daily_head-day-label {
  cursor: auto;
}
/* all hours without an inner scrollbar or an outer border, and no sideways
   scrolling that would swallow the week swipe */
.v-calendar .v-calendar-daily__scroll-area,
.v-calendar .v-calendar-daily__pane {
  overflow: hidden;
}
.v-calendar.v-calendar-daily {
  border-left: none;
  border-top: none;
}
/* events fill the whole day column */
.v-calendar .v-event-timed-container {
  margin-right: -1px;
}
.custom-event {
  position: relative;
  height: 100%;
  overflow: hidden;
  padding: 2px;
  white-space: normal;
  overflow-wrap: break-word;
  line-height: normal;
  border-top: 3px solid var(--course);
  background: oklch(from var(--course) 0.95 0.03 h);
  color: oklch(from var(--course) 0.4 c h);
}
.v-theme--dark .custom-event {
  background: oklch(from var(--course) 0.32 0.05 h);
  color: oklch(from var(--course) 0.9 0.05 h);
}
.change-badge {
  position: absolute;
  right: 2px;
  bottom: 2px;
  box-shadow: 0 0 0 1.5px rgb(var(--v-theme-surface));
}
.custom-event.cancelled {
  background: repeating-linear-gradient(
    135deg,
    oklch(from var(--course) 0.95 0.03 h) 0 6px,
    rgb(var(--v-theme-surface)) 6px 12px
  );
}
.v-theme--dark .custom-event.cancelled {
  background: repeating-linear-gradient(
    135deg,
    oklch(from var(--course) 0.32 0.05 h) 0 6px,
    rgb(var(--v-theme-surface)) 6px 12px
  );
}
</style>
