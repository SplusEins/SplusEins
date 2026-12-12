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
const plan = { name: 'Plan', sources: [{ id: timetable.id, only: ['x'] }] };

const STORAGE_KEY = 'spluseins-state';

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

  it('restores the saved settings and plans', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 20,
        ui: { isDark: true },
        splus: { plans: [plan] },
      }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(usePlansStore(pinia).plans).toEqual([plan]);
  });

  it('starts without plans if the saved ones cannot be read', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 20,
        ui: { isDark: true },
        splus: { plans: 'broken' },
      }),
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    persistStores(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(usePlansStore(pinia).plans).toEqual([]);
  });

  it('forgets timetables of past semesters', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 20,
        splus: { plans: [{ sources: [{ id: 'old_ss25' }] }, plan] },
      }),
    });
    persistStores(pinia);
    expect(usePlansStore(pinia).plans).toEqual([plan]);
  });

  it('deletes the plans of older versions but keeps the settings', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 18,
        ui: { isDark: true },
        splus: { favoriteIds: [timetable.id], plans: [plan] },
      }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).isDark).toBe(true);
    expect(usePlansStore(pinia).plans).toEqual([]);
  });

  it('moves the remembered timetables of version 19 to the next semester', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 19,
        splus: { favoriteIds: [before(nextTimetables[0]), 'old_ss25'] },
      }),
    });
    persistStores(pinia);
    expect(usePlansStore(pinia).plans).toEqual([
      { sources: [{ id: nextTimetables[0].id }] },
    ]);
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
      [STORAGE_KEY]: JSON.stringify({ version: 20, ui: { location: 'sz' } }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).location).toBe('sz');

    pinia = createPinia();
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 20, ui: { location: 'xy' } }),
    });
    persistStores(pinia);
    expect(useUiStore(pinia).location).toBeNull();
  });

  it('saves changes of the selected values', async () => {
    const items = stubLocalStorage();
    persistStores(pinia);
    useUiStore(pinia).toggleDark();
    usePlansStore(pinia).toggleRemembered({ id: timetable.id });
    await nextTick();
    expect(saved(items)).toEqual(
      expect.objectContaining({
        version: 20,
        ui: { isDark: true, hasSeenDisclaimer: false, location: null },
        splus: { plans: [{ sources: [{ id: timetable.id }] }] },
      }),
    );
  });

  it('does not save other changes', async () => {
    const items = stubLocalStorage();
    persistStores(pinia);
    useUiStore(pinia).toggleDark();
    await nextTick();
    const before = items[STORAGE_KEY];
    expect(before).toBeDefined();
    useCalendarStore(pinia).events = [{ title: 'Vorlesung' }];
    await nextTick();
    expect(items[STORAGE_KEY]).toBe(before);
  });
});
