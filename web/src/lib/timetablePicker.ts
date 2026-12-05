import type { InjectionKey, Ref } from 'vue';
import type { TimetableEntry } from '../types';

/* provided by the custom timetable dialog: list rows add the timetable instead of opening it */
export interface TimetablePicker {
  selectedIds: Ref<string[]>;
  add: (schedule: TimetableEntry) => Promise<void>;
}

export const TIMETABLE_PICKER: InjectionKey<TimetablePicker> =
  Symbol('timetablePicker');
