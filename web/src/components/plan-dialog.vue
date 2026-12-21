<template>
  <v-dialog
    v-model="dialogOpen"
    :fullscreen="$vuetify.display.mobile"
    max-width="720px"
    scrollable
    transition="dialog-bottom-transition"
  >
    <v-card>
      <v-toolbar color="surface">
        <v-btn
          v-if="addingPlan"
          :icon="mdiArrowLeft"
          aria-label="Zurück"
          @click="addingPlan = false"
        />
        <v-btn
          v-else
          :icon="mdiClose"
          aria-label="Schließen"
          @click="dialogOpen = false"
        />
        <v-toolbar-title>{{ title }}</v-toolbar-title>
      </v-toolbar>

      <v-card-text class="px-0 pt-2">
        <template v-if="adding">
          <p v-if="selectedTimetables.length === 0" class="px-4 mb-2">
            Such deinen Plan und wähle Kurse aus, auch aus mehreren Plänen.
          </p>
          <timetable-search v-model="query" />
        </template>

        <v-form v-else v-model="valid" @submit.prevent>
          <v-progress-linear v-if="loading" indeterminate />
          <course-multiselect
            v-model="selectedCourses"
            v-model:opened="openedTimetables"
            :timetables="selectedTimetables"
            :courses="courses"
            @remove="removeTimetable"
          />
          <div class="px-4 pb-4">
            <v-btn
              v-if="selectedTimetables.length < maxTimetables"
              :prepend-icon="mdiPlus"
              variant="tonal"
              color="primary"
              @click="addingPlan = true"
            >
              Weiteren Stundenplan hinzufügen
            </v-btn>
            <span v-else class="text-body-medium text-medium-emphasis">
              Du kannst höchstens {{ maxTimetables }} Pläne kombinieren
            </span>
          </div>
          <div class="px-4">
            <v-text-field
              v-model="selectedName"
              :rules="[
                rules.required,
                rules.uniqueScheduleLabel,
                rules.uniqueCustomScheduleLabel,
              ]"
              label="Name des Plans"
              required
            />
          </div>
        </v-form>
      </v-card-text>

      <v-divider />
      <v-card-actions>
        <span
          v-if="selectedTimetables.length > 0"
          class="text-body-medium text-medium-emphasis"
        >
          {{ courseCount(selectedCourses.length) }}
        </span>
        <v-spacer />
        <v-btn
          :disabled="!saveable"
          color="primary"
          variant="flat"
          @click="save()"
        >
          Speichern
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, provide, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { mdiArrowLeft, mdiClose, mdiPlus } from '@mdi/js';
import { courseCount, customTimetableToRoute, uniq } from '../lib/util';
import { usePlansStore } from '../stores/plans';
import { TIMETABLES_BY_ID } from '../lib/timetables';
import { loadEvents } from '../lib/events';
import { coursesOf } from '../lib/courses';
import type { Course } from '../lib/courses';
import { useAppStore } from '../stores/app';
import { TIMETABLE_PICKER } from '../lib/timetablePicker';
import TimetableSearch from './timetable-search.vue';
import type { CustomTimetable, TimetableEntry } from '../types';

// loaded when the dialog is opened for the first time
// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- ESLint has no types for .vue imports
const CourseMultiselect = defineAsyncComponent(
  () => import('./course-multiselect.vue'),
);

const props = defineProps<{
  /* custom timetable to edit, or one without label to start a new one from - leave empty to start empty */
  customSchedule?: CustomTimetable;
}>();
/* v-model: whether the dialog is open */
const dialogOpen = defineModel<boolean>({ default: false });

const router = useRouter();
const plans = usePlansStore();

// keeps the requests and the list manageable
const maxTimetables = 8;

/* user data */
const selectedName = ref('');
const selectedTimetables = ref<TimetableEntry[]>([]);
const selectedCourses = ref<string[]>([]);
const query = ref('');
const addingPlan = ref(false);
const openedTimetables = ref<string[]>([]);
/* courses of the selected timetables: { timetable id: [course] } */
const courses = ref<Partial<Record<string, Course[]>>>({});
const valid = ref(false);

const isNew = computed(() => !props.customSchedule?.label);
const saveable = computed(
  () => valid.value && selectedCourses.value.length > 0,
);
const allCourses = computed(() =>
  Object.values(courses.value).flatMap((list) => list ?? []),
);
const loading = computed(() =>
  selectedTimetables.value.some(({ id }) => !courses.value[id]),
);
const adding = computed(
  () => addingPlan.value || selectedTimetables.value.length === 0,
);
const title = computed(() => {
  if (addingPlan.value) return 'Stundenplan suchen';
  return props.customSchedule?.label || 'Plan zusammenstellen';
});
const selectedIds = computed(() =>
  selectedTimetables.value.map(({ id }) => id),
);

const rules = {
  required: (value: string) => !!value || 'Pflichtfeld',
  uniqueScheduleLabel: (value: string) =>
    !TIMETABLES_BY_ID.has(value) || 'Name schon vergeben',
  uniqueCustomScheduleLabel: (value: string) =>
    value === props.customSchedule?.label ||
    !plans.customTimetableLabels.includes(value) ||
    'Name schon vergeben',
};

/* "Mein Plan", or "Mein Plan 2" etc. if that is taken */
function defaultName() {
  const taken = (name: string) =>
    plans.customTimetableLabels.includes(name) || TIMETABLES_BY_ID.has(name);
  let name = 'Mein Plan';
  for (let i = 2; taken(name); i++) name = `Mein Plan ${i}`;
  return name;
}

/* adds the timetable and loads its courses */
async function addTimetable(timetable: TimetableEntry) {
  selectedTimetables.value.push(timetable);
  let loaded: Course[] = [];
  try {
    loaded = coursesOf((await loadEvents(timetable)).events);
  } catch (error) {
    useAppStore().reportLoadError('Stundenplan', error);
  }
  // the timetable may have been removed in the meantime
  if (selectedTimetables.value.includes(timetable)) {
    courses.value[timetable.id] = loaded;
  }
}

/* chosen in the search: adds it with all its courses and shows them */
async function pickTimetable(timetable: TimetableEntry) {
  query.value = '';
  addingPlan.value = false;
  if (selectedTimetables.value.includes(timetable)) return;

  openedTimetables.value = [timetable.id];
  await addTimetable(timetable);
  const ids = (courses.value[timetable.id] ?? []).map(({ id }) => id);
  selectedCourses.value = uniq([...selectedCourses.value, ...ids]);
}
provide(TIMETABLE_PICKER, { selectedIds, add: pickTimetable });

function removeTimetable(timetable: TimetableEntry) {
  selectedTimetables.value = selectedTimetables.value.filter(
    (selected) => selected !== timetable,
  );
  delete courses.value[timetable.id];
  // courses which are also in another timetable stay selected
  selectedCourses.value = selectedCourses.value.filter((id) =>
    allCourses.value.some((course) => course.id === id),
  );
}

/**
 * Store the edited timetable.
 */
function save() {
  dialogOpen.value = false;

  const customSchedule: CustomTimetable = {
    id: selectedIds.value,
    label: selectedName.value,
    whitelist: uniq(selectedCourses.value),
  };
  const route = customTimetableToRoute(customSchedule);

  if (isNew.value || !props.customSchedule) {
    void router.push(route);
  } else {
    plans.replaceCustomSchedule(props.customSchedule, customSchedule);
    void router.replace(route);
  }
}

/**
 * Load the state from the passed timetable.
 */
async function load(customSchedule: CustomTimetable) {
  selectedName.value = customSchedule.label || defaultName();

  await Promise.all(
    customSchedule.id
      .map((id) => TIMETABLES_BY_ID.get(id))
      // timetables which do not exist anymore
      .filter((timetable) => timetable !== undefined)
      .map(addTimetable),
  );

  const loadedIds = allCourses.value.map(({ id }) => id);
  if (isNew.value) {
    // started from a plan: all of its courses, shown
    selectedCourses.value = uniq(loadedIds);
    openedTimetables.value = selectedIds.value;
  } else {
    // without courses which do not exist anymore
    selectedCourses.value = customSchedule.whitelist.filter((id) =>
      loadedIds.includes(id),
    );
  }
}

/**
 * Forget the input, so that the dialog starts empty next time.
 */
function reset() {
  selectedName.value = '';
  selectedTimetables.value = [];
  selectedCourses.value = [];
  courses.value = {};
  query.value = '';
  addingPlan.value = false;
  openedTimetables.value = [];
}

watch(dialogOpen, () => {
  if (!dialogOpen.value) {
    reset();
  } else if (props.customSchedule) {
    void load(props.customSchedule);
  } else {
    selectedName.value = defaultName();
  }
});
</script>
