// Saves a part of the stores in the browser (localStorage), so that
// timetables and settings are still there on the next visit.
import { watch } from 'vue';
import type { Pinia } from 'pinia';
import { useUiStore } from './ui';
import { usePlansStore } from './plans';
import { useMensaStore } from './mensa';
import { useAppStore } from './app';
import { locationByKey } from '../lib/locations';
import type { Diet } from '../lib/mensa';
import type { Plan } from '../lib/plans';

interface SavedSplus {
  plans?: Plan[];
  /* version 19 */
  favoriteIds?: string[];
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

/**
 * Format of the saved data. Saved plans of older formats are deleted,
 * except the remembered timetables of version 19.
 * Timetables of past semesters do not need a new version, they are dropped
 * by forgetPastSemesters because their ids contain the semester.
 */
const VERSION = 20;

function readSavedState(): SavedState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return (saved && (JSON.parse(saved) as SavedState | null)) || {};
  } catch (error) {
    // e.g. localStorage is blocked by the browser
    console.error('could not read saved state', errorMessage(error));
    return {};
  }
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
  // broken saved plans must not break the app
  try {
    if (saved.version === 19) {
      const ids = saved.splus?.favoriteIds ?? [];
      saved.splus = { plans: ids.map((id) => ({ sources: [{ id }] })) };
    } else if (saved.version !== undefined && saved.version < VERSION) {
      delete saved.splus;
    }
    plans.$patch({ plans: saved.splus?.plans ?? [] });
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
      plans: plans.plans,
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
    // also save right away, so that moved or forgotten plans are stored
    { deep: true, immediate: true },
  );
}
