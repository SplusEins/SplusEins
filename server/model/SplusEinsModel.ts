import type { ParsedLecture } from './SplusModel.ts';
import { shortHash } from '../lib/shortHash.ts';
import type { Event, MensaAddress, MensaOpening, MensaPrice } from './api.ts';

export interface StwLocation {
  id: number;
  name: string;
  address: MensaAddress;
  opening_hours: MensaOpening[];
}

export interface StwMensaTags {
  categories: { name: string }[];
  allergens: { name: string }[];
}

export interface StwMensaMeal {
  id: number;
  date: string;
  name: string;
  price: MensaPrice;
  time: string;
  lane: { name: string };
  tags: StwMensaTags;
}

export interface TimetableRequest {
  id: string;
  timetablePath: string;
  faculty: string;
  type: string;
}

export function createEvent(lecture: ParsedLecture): Omit<Event, 'rooms'> {
  return {
    // the id is part of the url, so it must not contain /, + or =
    id: shortHash(lecture.title, 5),
    title: lecture.title,
    start: lecture.start.toISOString(),
    end: lecture.end.toISOString(),
    duration: lecture.duration,
    location: lecture.room,
    meta: {
      description: lecture.info,
    },
  };
}
