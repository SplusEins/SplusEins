import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createPinia, type Pinia } from 'pinia';
import { persistStores } from '../../src/stores/persist';
import { useUiStore } from '../../src/stores/ui';
import { usePlansStore } from '../../src/stores/plans';
import { useCalendarStore } from '../../src/stores/calendar';
import { useAppStore } from '../../src/stores/app';
import { before, nextTimetable, stub, timetable } from '../helpers';
import type { PlanEvent } from '../../src/types';

const plan = { name: 'Plan', sources: [{ id: timetable.id, only: ['x'] }] };

const STORAGE_KEY = 'spluseins-state';

function stubLocalStorage(items: Record<string, string> = {}) {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items[key] ?? null,
    setItem: (key: string, value: string) => (items[key] = value),
  });
  return items;
}

const saved = (items: Record<string, string>): unknown =>
  JSON.parse(items[STORAGE_KEY] ?? 'null');

describe('persistStores', () => {
  let pinia: Pinia;

  beforeEach(() => {
    vi.unstubAllGlobals();
    pinia = createPinia();
  });

  it('restores the saved settings and plans', () => {
    stubLocalStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 20,
        ui: { isDark: true },
        plans: [plan],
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
        plans: 'broken',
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
        plans: [{ sources: [{ id: 'old_ss25' }] }, plan],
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
        splus: { favoriteIds: [timetable.id] },
        plans: [plan],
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
        splus: { favoriteIds: [before(nextTimetable), 'old_ss25'] },
      }),
    });
    persistStores(pinia);
    expect(usePlansStore(pinia).plans).toEqual([
      { sources: [{ id: nextTimetable.id }] },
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
    expect(saved(items)).toMatchObject({
      version: 20,
      ui: { isDark: true, hasSeenDisclaimer: false, location: null },
      plans: [{ sources: [{ id: timetable.id }] }],
    });
  });

  it('does not save other changes', async () => {
    const items = stubLocalStorage();
    persistStores(pinia);
    useUiStore(pinia).toggleDark();
    await nextTick();
    const before = items[STORAGE_KEY];
    expect(before).toBeDefined();
    useCalendarStore(pinia).events = [stub<PlanEvent>({ title: 'Vorlesung' })];
    await nextTick();
    expect(items[STORAGE_KEY]).toBe(before);
  });
});
