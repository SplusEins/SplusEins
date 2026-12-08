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
          <div class="text-title-large text-wrap">{{ event.title }}</div>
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
          :prepend-icon="cancelled ? mdiCancel : mdiUpdate"
          :title="changeLabels[event.change]"
          :subtitle="cancelled ? 'Steht nicht mehr im Plan' : undefined"
          :base-color="cancelled ? 'error' : 'warning'"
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
          v-if="event.organiserName"
          :prepend-icon="mdiAccountOutline"
          :title="event.organiserName"
        />

        <v-list-item
          v-if="event.description"
          :prepend-icon="mdiInformationOutline"
        >
          <!-- eslint-disable-next-line vue/no-v-html -- the API sanitizes the description -->
          <div v-html="event.description" />
        </v-list-item>
      </v-list>

      <template v-if="event.plan || namedPlan || addTargets.length > 0">
        <v-divider />
        <v-card-actions class="justify-start flex-wrap px-4">
          <v-btn
            v-if="namedPlan"
            :prepend-icon="mdiEyeOffOutline"
            :disabled="!withoutThisCourse?.sources.length"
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
                ? `Schon in ${onlyTarget.name}`
                : `Zu ${onlyTarget.name} hinzufügen`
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
import type { CalendarEvent } from '../types';

const props = defineProps<{
  event?: CalendarEvent;
}>();
const open = defineModel<boolean>();

const calendar = useCalendarStore();
const plans = usePlansStore();
const router = useRouter();
const { mobile } = useDisplay();

const now = useNow();

const start = computed(() => dayjs(props.event?.start));
const end = computed(() => dayjs(props.event?.end));
const cancelled = computed(() => props.event?.change === 'cancelled');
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
/* the saved plan with a name that is open */
const namedPlan = computed(() =>
  openPlan.value?.name ? calendar.savedPlan : undefined,
);
const withoutThisCourse = computed(
  () =>
    namedPlan.value &&
    props.event &&
    withoutCourse(namedPlan.value, props.event.id, props.event.sources),
);
/* plans with a name the course of an open plan without name can be added to */
const addTargets = computed(() =>
  openPlan.value && !openPlan.value.name
    ? plans.plans.filter((plan): plan is Plan & { name: string } => !!plan.name)
    : [],
);
const onlyTarget = computed(() =>
  addTargets.value.length === 1 ? addTargets.value[0] : undefined,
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

/* removes the course with all its events from the plan */
function hideFromPlan() {
  const plan = namedPlan.value;
  const changed = withoutThisCourse.value;
  if (!plan || !changed) return;
  open.value = false;
  plans.savePlan(planKey(plan), changed);
  // the new URL re-creates the plan page
  void router.replace(planRoute(changed));
}
</script>
