<template>
  <component
    :is="mobile ? VBottomSheet : VDialog"
    v-model="open"
    :max-width="mobile ? undefined : 440"
  >
    <v-card v-if="event" :class="{ 'rounded-t-xl': mobile }">
      <div class="d-flex align-start pt-4 px-4">
        <div class="flex-grow-1">
          <div class="text-label-medium text-medium-emphasis">
            <v-icon
              v-if="event.plan"
              :icon="mdiCircle"
              :color="event.color"
              size="10"
              class="mr-1 mb-1"
            />
            {{ planName }}
            <template v-if="event.origins.length > 0">
              ·
              <template
                v-for="(timetable, i) in event.origins"
                :key="timetable.id"
                >{{ i > 0 ? ', ' : ''
                }}<router-link
                  :to="planRoute({ sources: [{ id: timetable.id }] })"
                  class="text-medium-emphasis"
                  @click="open = false"
                  >{{ timetableDisplayName(timetable) }}</router-link
                ></template
              >
            </template>
            <template v-else-if="event.ostfaliaUrl">
              ·
              <a
                :href="event.ostfaliaUrl"
                target="_blank"
                rel="nofollow noopener"
                class="text-medium-emphasis"
                >bei der Ostfalia<v-icon
                  :icon="mdiOpenInNew"
                  size="x-small"
                  class="ml-1"
              /></a>
            </template>
          </div>
          <div class="text-title-large text-wrap">{{ event.name }}</div>
        </div>
        <v-btn
          :icon="mdiClose"
          variant="text"
          density="comfortable"
          aria-label="Schließen"
          @click="open = false"
        />
      </div>

      <div
        v-if="running"
        class="text-label-medium font-weight-bold text-primary px-4 pt-2"
      >
        Jetzt · noch {{ end.diff(now, 'minute') }} min
      </div>

      <v-list>
        <v-list-item
          v-if="event.change"
          :prepend-icon="event.cancelled ? mdiCancel : mdiUpdate"
          :title="changeLabels[event.change]"
          :subtitle="event.cancelled ? 'Steht nicht mehr im Plan' : undefined"
          :base-color="event.cancelled ? 'error' : 'warning'"
        />

        <v-list-item
          :prepend-icon="mdiClockOutline"
          :title="timeframe"
          :subtitle="day"
        />

        <v-list-item
          v-for="(room, i) in event.rooms"
          :key="i"
          :title="room.name"
          :subtitle="room.address"
        >
          <template #prepend>
            <v-icon :icon="mdiMapMarkerOutline" :class="{ 'opacity-0': i }" />
          </template>
          <template v-if="room.url" #append>
            <v-btn
              :href="room.url"
              target="_blank"
              :append-icon="mdiOpenInNew"
              color="primary"
              variant="tonal"
              size="small"
            >
              Karte
            </v-btn>
          </template>
        </v-list-item>

        <v-list-item
          v-if="event.lecturer"
          :prepend-icon="mdiAccountOutline"
          :title="event.lecturer"
        />

        <v-list-item v-if="event.info" :prepend-icon="mdiInformationOutline">
          <!-- eslint-disable-next-line vue/no-v-html -- the API sanitizes the description -->
          <div v-html="event.info" />
        </v-list-item>
      </v-list>

      <template v-if="event.plan || openPlan">
        <v-divider />
        <v-card-actions class="justify-start flex-wrap px-4">
          <v-btn
            v-if="openPlan"
            :prepend-icon="mdiEyeOffOutline"
            :disabled="!withoutThisCourse?.sources.length"
            variant="outlined"
            @click="hideFromPlan()"
          >
            Kurs ausblenden
          </v-btn>
          <v-menu v-if="addTargets.length > 0">
            <template #activator="{ props: menu }">
              <v-btn v-bind="menu" :prepend-icon="mdiPlus" variant="outlined">
                Zu Plan hinzufügen
              </v-btn>
            </template>
            <v-list>
              <v-list-subheader>Kurs hinzufügen zu</v-list-subheader>
              <v-list-item
                v-for="plan in addTargets"
                :key="plan.name"
                :title="plan.name"
                :subtitle="has(plan) ? 'Schon drin' : undefined"
                :disabled="has(plan)"
                @click="addTo(plan)"
              />
            </v-list>
          </v-menu>
          <v-btn
            v-if="event.plan"
            :to="event.plan.route"
            :append-icon="mdiChevronRight"
            color="primary"
          >
            Im Stundenplan öffnen
          </v-btn>
        </v-card-actions>
      </template>
    </v-card>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useDisplay } from 'vuetify';
import { VBottomSheet } from 'vuetify/components/VBottomSheet';
import { VDialog } from 'vuetify/components/VDialog';
import {
  mdiAccountOutline,
  mdiCancel,
  mdiUpdate,
  mdiChevronRight,
  mdiCircle,
  mdiClockOutline,
  mdiClose,
  mdiEyeOffOutline,
  mdiInformationOutline,
  mdiMapMarkerOutline,
  mdiOpenInNew,
  mdiPlus,
} from '@mdi/js';
import dayjs from '../lib/dayjs';
import { useCalendarStore } from '../stores/calendar';
import { usePlansStore } from '../stores/plans';
import { useAppStore } from '../stores/app';
import { relativeDay, timetableDisplayName } from '../lib/util';
import {
  includesCourse,
  planDisplayName,
  planKey,
  planRoute,
  withoutCourse,
} from '../lib/plans';
import { useNow } from '../lib/now';
import { changeLabels } from '../lib/events';
import type { Plan } from '../lib/plans';
import type { AgendaEvent, CalendarEvent } from '../types';

const props = defineProps<{
  /* see getCalendarEvents in stores/calendar.ts, plan is only set in the agenda */
  event?: CalendarEvent & Partial<AgendaEvent>;
}>();
const open = defineModel<boolean>();

const calendar = useCalendarStore();
const plans = usePlansStore();
const app = useAppStore();
const router = useRouter();
const { mobile } = useDisplay();

const now = useNow();

const start = computed(() => dayjs(props.event?.start));
const end = computed(() => dayjs(props.event?.end));
const running = computed(
  () => start.value.valueOf() <= now.value && now.value < end.value.valueOf(),
);

const timeframe = computed(
  () => `${start.value.format('HH:mm')} bis ${end.value.format('HH:mm')} Uhr`,
);
const day = computed(() =>
  [relativeDay(start.value, now.value), start.value.format('dddd DD.MM.')]
    .filter(Boolean)
    .join(', '),
);

const planName = computed(
  () => props.event?.plan?.name ?? planDisplayName(calendar.currentPlan),
);

/* the open plan, the agenda has none */
const openPlan = computed(() =>
  props.event?.plan ? undefined : calendar.currentPlan,
);
const withoutThisCourse = computed(
  () =>
    openPlan.value &&
    props.event &&
    withoutCourse(openPlan.value, props.event.id, props.event.sources),
);
/* plans with a name the course can be added to */
const addTargets = computed(() =>
  openPlan.value
    ? plans.plans.filter(
        (plan): plan is Plan & { name: string } =>
          !!plan.name && plan !== calendar.savedPlan,
      )
    : [],
);
function has(plan: Plan) {
  const event = props.event;
  return (
    !!event &&
    plan.sources.some(
      (source) =>
        event.sources.includes(source.id) && includesCourse(source, event.id),
    )
  );
}

function addTo(plan: Plan) {
  const [sourceId] = props.event?.sources ?? [];
  if (!props.event || sourceId === undefined) return;
  plans.addCourse(planKey(plan), sourceId, props.event.id);
}

/**
 * Removes the course with all its lectures from the open plan. A saved plan
 * is saved right away, otherwise the bar on the page offers to save it.
 */
function hideFromPlan() {
  const before = calendar.currentPlan;
  const changed = withoutThisCourse.value;
  if (!changed || !before) return;
  open.value = false;
  showPlan(before, changed);
  app.undoable = {
    text: 'Kurs ausgeblendet',
    undo: () => showPlan(changed, before),
  };
}

function showPlan(from: Plan, to: Plan) {
  if (calendar.savedPlan && !calendar.unsavedState) {
    plans.savePlan(planKey(from), to);
  }
  // the new URL re-creates the plan page
  void router.replace(planRoute(to));
}
</script>
