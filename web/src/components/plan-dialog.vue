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

        <v-form v-else ref="form" v-model="valid" @submit.prevent>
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
              :rules="[rules.required, rules.notATimetable, rules.unique]"
              :label="
                nameRequired ? 'Name des Plans' : 'Name des Plans (optional)'
              "
              :required="nameRequired"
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
import { courseCount, uniq } from '../lib/util';
import {
  includesCourse,
  planDisplayName,
  planKey,
  planRoute,
} from '../lib/plans';
import { usePlansStore } from '../stores/plans';
import { TIMETABLES_BY_ID } from '../lib/timetables';
import { loadEvents } from '../lib/events';
import { coursesOf } from '../lib/courses';
import type { Course } from '../lib/courses';
import { useAppStore } from '../stores/app';
import { TIMETABLE_PICKER } from '../lib/timetablePicker';
import TimetableSearch from './timetable-search.vue';
import type { VForm } from 'vuetify/components';
import type { Plan, Source } from '../lib/plans';
import type { TimetableEntry } from '../types';

// loaded when the dialog is opened for the first time
// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- ESLint has no types for .vue imports
const CourseMultiselect = defineAsyncComponent(
  () => import('./course-multiselect.vue'),
);

const props = defineProps<{
  /* plan to edit, leave empty to start a new one */
  plan?: Plan;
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
const form = ref<VForm>();

const isNew = computed(() => !props.plan);
const nameRequired = computed(() => selectedTimetables.value.length >= 2);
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
  return props.plan ? planDisplayName(props.plan) : 'Plan zusammenstellen';
});
const selectedIds = computed(() =>
  selectedTimetables.value.map(({ id }) => id),
);

const isPlanName = (name: string) =>
  plans.plans.some((plan) => plan.name === name);

const rules = {
  required: (value: string) =>
    !!value || !nameRequired.value || 'Pflichtfeld bei mehreren Plänen',
  notATimetable: (value: string) =>
    !TIMETABLES_BY_ID.has(value) || 'Name schon vergeben',
  unique: (value: string) =>
    !value ||
    value === props.plan?.name ||
    !isPlanName(value) ||
    'Name schon vergeben',
};

/* "Mein Plan", or "Mein Plan 2" etc. if that is taken */
function defaultName() {
  const taken = (name: string) =>
    isPlanName(name) || TIMETABLES_BY_ID.has(name);
  let name = 'Mein Plan';
  for (let i = 2; taken(name); i++) name = `Mein Plan ${i}`;
  return name;
}

/* adds the timetable and loads its courses */
async function addTimetable(timetable: TimetableEntry) {
  selectedTimetables.value.push(timetable);
  let loaded: Course[] = [];
  try {
    loaded = coursesOf(
      (await loadEvents({ sources: [{ id: timetable.id }] })).events,
    );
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
 * Per timetable all courses, all except the unchecked ones, or only the checked
 * ones if less than a quarter is checked. Timetables without checked courses are left out.
 */
function selectedSources(): Source[] {
  const selected = new Set(selectedCourses.value);
  return selectedTimetables.value.flatMap(({ id }): Source[] => {
    const ids = (courses.value[id] ?? []).map((course) => course.id);
    // the courses could not be loaded
    if (ids.length === 0) {
      return props.plan?.sources.filter((source) => source.id === id) ?? [];
    }
    const checked = ids.filter((course) => selected.has(course));
    const unchecked = ids.filter((course) => !selected.has(course));
    if (checked.length === 0) return [];
    if (unchecked.length === 0) return [{ id }];
    return checked.length * 4 < ids.length
      ? [{ id, only: checked }]
      : [{ id, except: unchecked }];
  });
}

function save() {
  dialogOpen.value = false;
  const sources = selectedSources();
  const plan: Plan = selectedName.value
    ? { name: selectedName.value, sources }
    : { sources };
  plans.savePlan(props.plan && planKey(props.plan), plan);
  void router[isNew.value ? 'push' : 'replace'](planRoute(plan));
}

/**
 * Load the courses of the plan.
 */
async function load(plan: Plan) {
  selectedName.value = plan.name ?? '';

  await Promise.all(
    plan.sources
      .map(({ id }) => TIMETABLES_BY_ID.get(id))
      // timetables which do not exist anymore
      .filter((timetable) => timetable !== undefined)
      .map(addTimetable),
  );

  selectedCourses.value = uniq(
    plan.sources.flatMap((source) =>
      (courses.value[source.id] ?? [])
        .map(({ id }) => id)
        .filter((id) => includesCourse(source, id)),
    ),
  );
  if (selectedIds.value.length === 1)
    openedTimetables.value = selectedIds.value;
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
  } else if (props.plan) {
    void load(props.plan);
  }
});

// several timetables need a name
watch(nameRequired, () => {
  if (nameRequired.value && !selectedName.value) {
    selectedName.value = defaultName();
  }
  void form.value?.validate();
});
</script>
