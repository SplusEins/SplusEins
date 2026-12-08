import type { InjectionKey, Ref } from 'vue';
import type { TimetableEntry } from '../types';

/* provided by the plan dialog: list rows add the timetable instead of opening it */
export interface TimetablePicker {
  selectedIds: Ref<string[]>;
  add: (timetable: TimetableEntry) => Promise<void>;
}

export const TIMETABLE_PICKER: InjectionKey<TimetablePicker> =
  Symbol('timetablePicker');
