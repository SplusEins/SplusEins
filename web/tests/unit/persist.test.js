import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createPinia } from 'pinia';
import { persistStores } from '../../src/stores/persist';
import { useUiStore } from '../../src/stores/ui';
import { usePlansStore } from '../../src/stores/plans';
import { useCalendarStore } from '../../src/stores/calendar';
import { useAppStore } from '../../src/stores/app';
import TIMETABLES from '../../src/assets/timetables.json';

const [timetable] = TIMETABLES;
// a current timetable and its id in the semester before, e.g. 'inf_2_ws26' and 'inf_1_ss00'
const nextTimetables = TIMETABLES.filter(({ id }) => /_[2-9]_[^_]+$/.test(id));
const before = ({ id }) =>
  id.replace(/_(\d)_[^_]+$/, (_, n) => `_${Number(n) - 1}_ss00`);
const custom = { id: [timetable.id], label: 'Plan', whitelist: ['x'] };

const STORAGE_KEY = 'spluseins-state';
const LEGACY_STORAGE_KEY = 'spluseins';

function stubLocalStorage(items = {}) {
  const storage = {
    getItem: (key) => items[key] ?? null,
    setItem: (key, value) => (items[key] = value),
  };
  vi.stubGlobal('localStorage', storage);
  return items;
}

const saved = (items) => JSON.parse(items[STORAGE_KEY]);

describe('persistStores', () => {
  let pinia;

  beforeEach(() => {
    vi.unstubAllGlobals();
    pinia = createPinia();
  });

  it('restores the saved settings and timetables', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 19,
        ui: { isDark: true },
        splus: { favoriteIds: [timetable.id] },
      }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(usePlansStore(pinia).favoriteIds).toEqual([timetable.id]);
  });

  it('converts the timetables saved by version 18', () => {
    const items = stubLocalStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        version: 18,
        splus: {
          customSchedules: { Plan: custom },
          favoriteSchedules: [timetable],
        },
      }),
    });
    persistStores(pinia);
    const plans = usePlansStore(pinia);
    expect(plans.favoriteIds).toEqual([timetable.id]);
    expect(saved(items).splus).toEqual({
      customSchedules: { Plan: custom },
      favoriteIds: [timetable.id],
    });
  });

  it('converts incomplete data of version 18', () => {
    stubLocalStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        version: 18,
        ui: { isDark: true },
        splus: {
          customSchedules: null,
          favoriteSchedules: [null, timetable],
        },
      }),
    });
    persistStores(pinia);
    const plans = usePlansStore(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(plans.favoriteIds).toEqual([timetable.id]);
  });

  it('starts without timetables if the saved ones cannot be read', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 19,
        ui: { isDark: true },
        splus: { favoriteIds: 'broken', customSchedules: { Plan: custom } },
      }),
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    persistStores(pinia);
    const plans = usePlansStore(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(plans.favoriteIds).toEqual([]);
    expect(plans.customSchedules).toEqual({});
  });

  it('drops broken timetables of version 18 but keeps the settings', () => {
    stubLocalStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        version: 18,
        ui: { isDark: true },
        splus: { customSchedules: 'broken', favoriteSchedules: 'broken' },
      }),
    });
    persistStores(pinia);
    const plans = usePlansStore(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(plans.favoriteIds).toEqual([]);
    expect(plans.customSchedules).toEqual({});
  });

  it('leaves the data of version 18 for older app versions', async () => {
    const legacy = JSON.stringify({
      version: 18,
      splus: { favoriteSchedules: [timetable] },
    });
    const items = stubLocalStorage({ [LEGACY_STORAGE_KEY]: legacy });
    persistStores(pinia);
    useUiStore(pinia).toggleDark();
    await nextTick();
    expect(items[LEGACY_STORAGE_KEY]).toBe(legacy);
  });

  it('prefers the data of the current version', () => {
    stubLocalStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        version: 18,
        splus: { favoriteSchedules: [] },
      }),
      [STORAGE_KEY]: JSON.stringify({
        version: 19,
        splus: { favoriteIds: [timetable.id] },
      }),
    });
    persistStores(pinia);
    expect(usePlansStore(pinia).favoriteIds).toEqual([timetable.id]);
  });

  it('forgets timetables of past semesters', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 19,
        splus: { favoriteIds: ['old_ss25', timetable.id] },
      }),
    });
    persistStores(pinia);
    expect(usePlansStore(pinia).favoriteIds).toEqual([timetable.id]);
  });

  it('deletes the timetables of an unknown older version but keeps the settings', () => {
    stubLocalStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        version: 17,
        ui: { isDark: true },
        splus: { favoriteIds: [timetable.id] },
      }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(usePlansStore(pinia).favoriteIds).toEqual([]);
  });

  it('moves favorites to the next semester and tells so', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 19,
        splus: { favoriteIds: [before(nextTimetables[0]), 'old_ss25'] },
      }),
    });
    persistStores(pinia);
    expect(usePlansStore(pinia).favoriteIds).toEqual([nextTimetables[0].id]);
    expect(useAppStore(pinia).messageQueue).toEqual([
      'Willkommen zurück! Deine gemerkten Pläne zeigen jetzt das nächste Semester.',
    ]);
  });

  it('starts empty if the saved data is broken', () => {
    stubLocalStorage({ [STORAGE_KEY]: '{broken' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    persistStores(pinia);
    expect(useUiStore(pinia).isDark).toBe(false);
  });

  it('restores the location and drops unknown ones', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 19, ui: { location: 'sz' } }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).location).toBe('sz');

    pinia = createPinia();
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 19, ui: { location: 'xy' } }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).location).toBeNull();
  });

  it('saves changes of the selected values', async () => {
    const items = stubLocalStorage();
    persistStores(pinia);
    useUiStore(pinia).toggleDark();
    usePlansStore(pinia).toggleFavoriteSchedule(timetable);
    await nextTick();
    expect(saved(items)).toEqual(
      expect.objectContaining({
        version: 19,
        ui: { isDark: true, hasSeenDisclaimer: false, location: null },
        splus: expect.objectContaining({
          favoriteIds: [timetable.id],
        }),
      }),
    );
  });

  it('does not save other changes', async () => {
    const items = stubLocalStorage();
    persistStores(pinia);
    const before = items[STORAGE_KEY];
    useCalendarStore(pinia).events = [{ title: 'Vorlesung' }];
    await nextTick();
    expect(items[STORAGE_KEY]).toBe(before);
  });
});
