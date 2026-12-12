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
            {{ event.plan?.name ?? calendar.currentPlanName() }}
            <template v-if="event.origins.length > 0">
              ·
              <template
                v-for="(timetable, i) in event.origins"
                :key="timetable.id"
                >{{ i > 0 ? ', ' : ''
                }}<router-link
                  :to="timetablePlan(timetable).route"
                  class="text-medium-emphasis"
                  @click="open = false"
                  >{{ timetableDisplayName(timetable) }}</router-link
                ></template
              >
            </template>
            <template v-else-if="ostfaliaUrl">
              ·
              <a
                :href="ostfaliaUrl"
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
          v-if="event.changedAt"
          :prepend-icon="event.cancelled ? mdiCancel : mdiUpdate"
          :title="event.cancelled ? 'Entfällt' : 'Geändert'"
          :subtitle="
            event.cancelled ? 'Steht nicht mehr im Plan' : 'Zeit oder Raum neu'
          "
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

      <template v-if="event.plan || customPlan || addTargets.length > 0">
        <v-divider />
        <v-card-actions class="justify-start flex-wrap px-4">
          <v-btn
            v-if="customPlan"
            :prepend-icon="mdiEyeOffOutline"
            :disabled="customPlan.whitelist.length === 1"
            variant="outlined"
            @click="hideFromPlan()"
          >
            Kurs ausblenden
          </v-btn>
          <v-btn
            v-if="onlyTarget"
            :prepend-icon="has(onlyTarget) ? mdiCheck : mdiPlus"
            :disabled="has(onlyTarget)"
            variant="outlined"
            @click="addTo(onlyTarget)"
          >
            {{
              has(onlyTarget)
                ? `Schon in ${onlyTarget.label}`
                : `Zu ${onlyTarget.label} hinzufügen`
            }}
          </v-btn>
          <v-menu v-else-if="addTargets.length > 1">
            <template #activator="{ props: menu }">
              <v-btn v-bind="menu" :prepend-icon="mdiPlus" variant="outlined">
                Zu Plan hinzufügen
              </v-btn>
            </template>
            <v-list>
              <v-list-subheader>Kurs hinzufügen zu</v-list-subheader>
              <v-list-item
                v-for="plan in addTargets"
                :key="plan.label"
                :title="plan.label"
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
  mdiCheck,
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
import {
  customTimetableToRoute,
  isCustomTimetable,
  relativeDay,
  timetableDisplayName,
  timetablePlan,
} from '../lib/util';
import { timetablesOf } from '../lib/timetables';
import { useNow } from '../lib/now';
import type { AgendaEvent, CalendarEvent, CustomTimetable } from '../types';

const props = defineProps<{
  /* see getCalendarEvents in stores/plans.ts, plan is only set in the agenda */
  event?: CalendarEvent & Partial<AgendaEvent>;
}>();
const open = defineModel<boolean>();

const calendar = useCalendarStore();
const plans = usePlansStore();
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

/* the timetable on the website of the Ostfalia, if the plan has only one */
const ostfaliaUrl = computed(() =>
  props.event?.origins.length
    ? undefined
    : timetablesOf(props.event?.sources)[0]?.timetablePath,
);

/* the open plan, the agenda has none */
const openPlan = computed(() =>
  props.event?.plan ? undefined : calendar.currentPlan,
);
const customPlan = computed(() =>
  isCustomTimetable(openPlan.value)
    ? plans.customSchedules[openPlan.value.label]
    : undefined,
);
/* the normal plan that is open */
const regularPlan = computed(() =>
  isCustomTimetable(openPlan.value) ? undefined : openPlan.value,
);
/* custom plans the course of a normal plan can be added to */
const addTargets = computed(() =>
  regularPlan.value ? Object.values(plans.customSchedules) : [],
);
const onlyTarget = computed(() =>
  addTargets.value.length === 1 ? addTargets.value[0] : undefined,
);
const has = (plan: CustomTimetable) =>
  !!props.event && plan.whitelist.includes(props.event.id);

function addTo(plan: CustomTimetable) {
  if (!regularPlan.value || !props.event) return;
  plans.addCourseToCustomSchedule(
    plan.label,
    regularPlan.value.id,
    props.event.id,
  );
}

/* removes the course with all its lectures from the custom plan */
function hideFromPlan() {
  if (!customPlan.value || !props.event) return;
  const updated = plans.removeCourseFromCustomSchedule(
    customPlan.value.label,
    props.event.id,
  );
  open.value = false;
  // the new URL re-creates the plan page
  if (updated) void router.replace(customTimetableToRoute(updated));
}
</script>
