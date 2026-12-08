// Saves a part of the stores in the browser (localStorage), so that
// timetables and settings are still there on the next visit.
import { watch } from 'vue';
import type { Pinia } from 'pinia';
import { useUiStore } from './ui';
import { usePlansStore } from './plans';
import { useMensaStore } from './mensa';
import { useAppStore } from './app';
import { locationByKey } from '../lib/locations';
import type { CustomTimetable, TimetableEntry } from '../types';
import type { Diet } from '../lib/mensa';

interface SavedSplus {
  customSchedules?: Record<string, CustomTimetable>;
  favoriteIds?: string[];
}

/* what version 18 saved */
interface SavedSplus18 {
  customSchedules?: Record<string, CustomTimetable>;
  favoriteSchedules?: TimetableEntry | TimetableEntry[] | null;
}

/* the saved data may be of any older version, or broken */
interface SavedState {
  version?: number;
  ui?: { isDark?: boolean; hasSeenDisclaimer?: boolean; location?: string };
  splus?: SavedSplus;
  mensa?: { diet?: Diet };
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : error;

const STORAGE_KEY = 'spluseins-state';
// Up to version 18 the data was saved here. It is only read, so that an older
// app version in another tab or after a rollback still finds its own data.
const LEGACY_STORAGE_KEY = 'spluseins';

/**
 * Format of the saved data. Saved timetables of older, unknown formats are
 * deleted. Timetables of past semesters do not need a new version, they are
 * dropped by forgetPastSemesters because their ids contain the semester.
 */
const VERSION = 19;

function readSavedState(): SavedState {
  try {
    const saved =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    return (saved && (JSON.parse(saved) as SavedState | null)) || {};
  } catch (error) {
    // e.g. localStorage is blocked by the browser
    console.error('could not read saved state', errorMessage(error));
    return {};
  }
}

// version 18 saved copies of the timetables instead of their ids,
// anything broken is dropped by forgetPastSemesters
function migrateFrom18({
  customSchedules,
  favoriteSchedules,
}: SavedSplus18): SavedSplus {
  return {
    customSchedules,
    favoriteIds: ([] as (TimetableEntry | null | undefined)[])
      .concat(favoriteSchedules ?? [])
      .map((t) => t?.id)
      .filter((id) => id !== undefined),
  };
}

export function persistStores(pinia: Pinia) {
  const ui = useUiStore(pinia);
  const plans = usePlansStore(pinia);
  const mensa = useMensaStore(pinia);

  // restore
  const saved = readSavedState();
  const { location, ...savedUi } = saved.ui ?? {};
  ui.$patch(savedUi);
  ui.location = locationByKey(location)?.key ?? null;
  const { diet } = saved.mensa ?? {};
  if (diet) mensa.$patch({ diet });
  // broken saved timetables must not break the app
  try {
    if (saved.version === 18 && saved.splus) {
      saved.splus = migrateFrom18(saved.splus);
    } else if (saved.version !== undefined && saved.version < VERSION) {
      delete saved.splus;
    }
    const { customSchedules, favoriteIds } = saved.splus ?? {};
    plans.$patch({ customSchedules, favoriteIds });
    const result = plans.forgetPastSemesters();
    if (result === 'moved') {
      useAppStore(pinia).enqueueMessage(
        'Willkommen zurück! Deine gemerkten Pläne zeigen jetzt das nächste Semester.',
      );
    } else if (result === 'removed') {
      useAppStore(pinia).enqueueMessage(
        'Willkommen zurück! Deine Pläne vom letzten Semester wurden entfernt.',
      );
    }
  } catch (error) {
    console.error('could not restore saved timetables', errorMessage(error));
    plans.$reset();
  }

  // save when one of the saved values changes
  const savedState = () => ({
    version: VERSION,
    /* select items to be saved - must not change the structure! */
    ui: {
      isDark: ui.isDark,
      hasSeenDisclaimer: ui.hasSeenDisclaimer,
      location: ui.location,
    },
    splus: {
      customSchedules: plans.customSchedules,
      favoriteIds: plans.favoriteIds,
    },
    mensa: {
      diet: mensa.diet,
    },
  });
  watch(
    savedState,
    (state) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        console.error('could not save state', errorMessage(error));
      }
    },
    // also save right away, so that converted or dropped timetables are stored
    { deep: true, immediate: true },
  );
}
