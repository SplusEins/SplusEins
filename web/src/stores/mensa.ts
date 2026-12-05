import { defineStore } from 'pinia';
import dayjs from '../lib/dayjs';
import { apiGet } from '../lib/api';
import { relativeDay } from '../lib/util';
import { useAppStore } from './app';
import { useSplusStore } from './splus';
import type { Diet } from '../lib/mensa';
import type { Mensa, MensaDayPlan, MensaMeal } from '../types';

/* a day plan, or no meals if there is none */
type NextPlan = Partial<MensaDayPlan> & { meals: MensaMeal[] };

export const useMensaStore = defineStore('mensa', {
  state: () => ({
    /**
     * List of Mensa objects, null until loaded
     */
    plans: null as Mensa[] | null,
    /**
     * key of the mensa chosen by the user, e.g. 'wf', or null to choose by faculty
     */
    chosenLocation: null as string | null,
    /**
     * meals to show: 'all', 'vegetarian' or 'vegan'
     */
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- Pinia infers the state type from it
    diet: 'all' as Diet,
  }),
  getters: {
    /**
     * The chosen mensa, else the one of the first saved faculty, else the first one.
     */
    selectedPlan(state): Mensa | undefined {
      const faculty = useSplusStore().savedFaculties[0];
      return (
        state.plans?.find((plan) => plan.key === state.chosenLocation) ??
        state.plans?.find(
          (plan) => faculty !== undefined && plan.faculties.includes(faculty),
        ) ??
        state.plans?.[0]
      );
    },
    getNextAvailablePlan(): NextPlan {
      const plan = this.selectedPlan;
      if (!plan || plan.dayPlans.length === 0) {
        return { meals: [] };
      }

      const today = dayjs().format('YYYY-MM-DD');
      const todayIdx = plan.dayPlans.findIndex((dp) => dp.date === today);
      let dayPlan = plan.dayPlans[todayIdx];

      // A plan is old if today is not friday, the mensa was open today and it's after 15 o'clock
      const now = dayjs();
      const isOld =
        todayIdx !== -1 &&
        now.day() !== 5 && // 5 = friday
        now.hour() > 14;

      // show the next day's plan, IF the current is old and there is another dayPlan
      if (isOld && plan.dayPlans.length > todayIdx + 1) {
        dayPlan = plan.dayPlans[todayIdx + 1];
      }

      // if no plan for today or tomorrow is available, show the next available plan
      dayPlan ??= plan.dayPlans[0];

      return dayPlan ?? { meals: [] };
    },
    /**
     * e.g. 'Heute', 'Morgen' or 'Montag, 07.12.', undefined without a plan
     */
    nextPlanDay(): string | undefined {
      const date = this.getNextAvailablePlan.date;
      if (!date) return undefined;
      return (
        relativeDay(dayjs(date), Date.now()) ??
        dayjs(date).format('dddd, DD.MM.')
      );
    },
  },
  actions: {
    setLocation(location: string) {
      this.chosenLocation = location;
    },
    async load() {
      try {
        this.plans = await apiGet<Mensa[]>('/api/mensa');
      } catch (error) {
        useAppStore().reportLoadError('Mensaplan', error);
        this.plans ??= [];
      }
    },
  },
});
