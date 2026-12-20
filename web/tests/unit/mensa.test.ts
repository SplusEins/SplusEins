import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useMensaStore } from '../../src/stores/mensa';
import { useUiStore } from '../../src/stores/ui';
import { matchesDiet, sortMeals, splitMealName } from '../../src/lib/mensa';
import { stub, stubFetch } from '../helpers';
import type { Mensa, MensaMeal } from '../../src/types';

const dayPlan = (date: string) => ({
  date,
  meals: [stub<MensaMeal>({ name: `Essen am ${date}` })],
});
const plans = [
  {
    key: 'wf',
    name: 'Mensa Wolfenbüttel',
    faculties: [],
    dayPlans: [dayPlan('2026-11-10'), dayPlan('2026-11-11')],
  },
  {
    key: 'sz',
    name: 'Mensa Salzgitter',
    faculties: ['Verkehr-Sport-Tourismus-Medien'],
    dayPlans: [dayPlan('2026-11-12')],
  },
].map((plan) => stub<Mensa>(plan));

describe('mensa store', () => {
  let mensa: ReturnType<typeof useMensaStore>;

  beforeEach(() => {
    setActivePinia(createPinia());
    mensa = useMensaStore();
    mensa.plans = plans;
  });

  afterEach(() => vi.useRealTimers());

  it("shows today's plan before 15:00", () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 10, 12) });
    expect(mensa.getNextAvailablePlan.date).toBe('2026-11-10');
  });

  it("shows tomorrow's plan after 15:00", () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 10, 15) });
    expect(mensa.getNextAvailablePlan.date).toBe('2026-11-11');
  });

  it('shows the next available plan if there is none for today', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 9, 12) });
    expect(mensa.getNextAvailablePlan.date).toBe('2026-11-10');
  });

  it('uses the mensa of the location', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 10, 12) });
    useUiStore().setLocation('sz');
    expect(mensa.selectedPlan?.key).toBe('sz');
    expect(mensa.getNextAvailablePlan.date).toBe('2026-11-12');
  });

  it('uses the first mensa if the one of the location is missing', () => {
    useUiStore().setLocation('sud');
    expect(mensa.selectedPlan?.key).toBe('wf');
  });

  it('names the day of a plan of today', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 10, 12) });
    expect(mensa.nextPlanDay).toBe('Heute');
  });

  it('names the day of a plan of tomorrow', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 10, 15) });
    expect(mensa.nextPlanDay).toBe('Morgen');
  });

  it('names the weekday and date of a later plan', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 1, 12) });
    expect(mensa.nextPlanDay).toBe('Dienstag, 10.11.');
  });

  it('has no meals without plans', () => {
    mensa.plans = null;
    expect(mensa.getNextAvailablePlan).toEqual({ meals: [] });
  });

  it('keeps plans empty if the API has no data', async () => {
    stubFetch(() => new Response(null, { status: 204 }));
    await mensa.load();
    expect(mensa.plans).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('mensa meals', () => {
  it('splits a meal name into dish and sides', () => {
    expect(splitMealName('Ofenkartoffel | Kräuterquark | Feldsalat |')).toEqual(
      {
        title: 'Ofenkartoffel',
        sides: 'mit Kräuterquark, Feldsalat',
      },
    );
    expect(splitMealName('Sauerkraut')).toEqual({
      title: 'Sauerkraut',
      sides: '',
    });
  });

  it('filters meals by diet', () => {
    expect(matchesDiet('all', ['Schwein'])).toBe(true);
    expect(matchesDiet('vegetarian', ['Vegan'])).toBe(true);
    expect(matchesDiet('vegetarian', ['Fisch'])).toBe(false);
    expect(matchesDiet('vegan', ['Vegetarisch'])).toBe(false);
  });
});

describe('sortMeals', () => {
  it('keeps the order but puts the sides last', () => {
    const lanes = ['Essen 1', 'Gemüse', 'Beilage', 'Aktion', 'Dessert'];
    const sorted = sortMeals(lanes.map((lane) => stub<MensaMeal>({ lane })));
    expect(sorted.map((meal) => meal.lane)).toEqual([
      'Essen 1',
      'Aktion',
      'Dessert',
      'Gemüse',
      'Beilage',
    ]);
  });
});
