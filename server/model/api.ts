// Shapes of the JSON the API sends. The web app imports them with
// `import type`, so this file must not import anything.

export interface NewsElement {
  title: string;
  link: string;
  text: string;
  /* ISO date, e.g. '2026-11-20T09:00:00.000Z' */
  date?: string;
  source?: string;
  /* who published the news, e.g. 'Fakultät Recht' or 'Sprachenzentrum' */
  departments?: string[];
}

export interface MensaPrice {
  student: string;
  employee: string;
  guest: string;
}

export interface MensaMeal {
  name: string;
  date: string;
  price: MensaPrice;
  lane: string;
  categories: string[];
}

export interface MensaDayPlan {
  date: string;
  meals: MensaMeal[];
}

export interface MensaAddress {
  line1: string;
  line2: string;
  street: string;
  zip: number;
  city: string;
}

export interface MensaOpening {
  time: 'morning' | 'noon' | 'evening';
  start_day: number;
  end_day: number;
  start_time: string;
  end_time: string;
}

export interface Mensa {
  name: string;
  id: number;
  key: string;
  opening_hours: MensaOpening[];
  address: MensaAddress;
  dayPlans: MensaDayPlan[];
  url: string;
  /* faculties on the campus of the mensa */
  faculties: string[];
}

export interface EventMetadata {
  organiserShortname: string;
  organiserName: string;
  description: string;
}

export interface TimetableMetadata {
  id: string | string[];
  faculty: string | string[];
  degree: string | string[];
  specialisation: string | string[];
  semester: number | number[];
}

export interface Timetable {
  name?: string;
  events: Event[];
  /* day of the first lecture of each week of the semester with lectures, e.g. '2026-09-21' */
  weeksWithLectures: string[];
  /* number of entries of the timetables that could not be read */
  skippedEntries: number;
  meta: TimetableMetadata;
}

export interface Room {
  name: string;
  address?: string;
  /* a map centered on the room */
  url?: string;
}

export interface Event {
  id: string;
  title: string;
  /* ISO dates, e.g. '2026-11-20T07:15:00.000Z' */
  start: string;
  end: string;
  duration: number;
  /* the rooms as in the timetable, e.g. 'A209, B107' */
  location: string;
  rooms: Room[];
  meta: EventMetadata;
  colorIndex?: number;
  /* ids of the requested timetables which contain the event */
  sources?: string[];
  /* set until the event starts if it changed in the last version of the plan */
  change?: Change;
}

export type Change = 'new' | 'time' | 'room' | 'cancelled';

/* a weekly time: ISO weekday (1 is monday) and times like '08:00' */
export interface Slot {
  day: number;
  start: string;
  end: string;
}

/* the first event of a course, with the weekly times of all its events */
export interface Lecture extends Event {
  slots: Slot[];
}

export interface BusDeparture {
  /* ISO date, including the delay */
  date: string;
  /* minutes, null without real-time data */
  delay: number | null;
  /* ISO date of the arrival at the destination */
  arrival: string;
  /* e.g. '420' or 'RE2' */
  line: string;
  /* e.g. 'bus' or 'train' */
  mode: string;
  /* name of the destination */
  to: string;
  /* name of the stop if the ride starts at one nearby */
  stop?: string;
  /* name of the stop to get off if the ride ends at one nearby */
  exitStop?: string;
}

/* departures from one stop to every destination */
export interface BusStop {
  name: string;
  departures: BusDeparture[];
}

export interface BusDepartures {
  /* the campus first */
  stops: BusStop[];
  /* timestamp in milliseconds */
  lastUpdated: number;
}
