// Saves a part of the stores in the browser (localStorage), so that
// timetables and settings are still there on the next visit.
import { watch } from 'vue';
import type { Pinia } from 'pinia';
import { useUiStore } from './ui';
import { useSplusStore } from './splus';
import { useMensaStore } from './mensa';
import type { Plan } from '../lib/plans';

interface SavedSplus {
  plans?: Plan[];
}

/* the saved data may be of any older version, or broken */
interface SavedState {
  version?: number;
  ui?: { isDark?: boolean; hasSeenDisclaimer?: boolean };
  splus?: SavedSplus;
  mensa?: { location?: string; chosenLocation?: string };
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : error;

const STORAGE_KEY = 'spluseins-state';

/**
 * Format of the saved data. Saved plans of older formats are deleted.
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
  const splus = useSplusStore(pinia);
  const mensa = useMensaStore(pinia);

  // restore
  const saved = readSavedState();
  ui.$patch(saved.ui ?? {});
  // older versions saved 'wf' even if nothing was chosen, other locations were chosen
  const { location, ...savedMensa } = saved.mensa ?? {};
  if (location && location !== 'wf') savedMensa.chosenLocation ??= location;
  mensa.$patch(savedMensa);
  // broken saved plans must not break the app
  try {
    if (saved.version !== undefined && saved.version < VERSION) {
      delete saved.splus;
    }
    splus.$patch(saved.splus ?? {});
    splus.forgetPastSemesters();
  } catch (error) {
    console.error('could not restore saved timetables', errorMessage(error));
    splus.$reset();
  }

  // save when one of the saved values changes
  const savedState = () => ({
    version: VERSION,
    /* select items to be saved - must not change the structure! */
    ui: {
      isDark: ui.isDark,
      hasSeenDisclaimer: ui.hasSeenDisclaimer,
    },
    splus: {
      plans: splus.plans,
    },
    mensa: {
      chosenLocation: mensa.chosenLocation,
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
    { deep: true },
  );
}
