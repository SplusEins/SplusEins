import express from 'express';
import { BROWSER_CACHE } from '../lib/browserCache.ts';
import ical, { ICalEventStatus } from 'ical-generator';
import { createHash } from 'crypto';

import { config } from '../config.ts';
import { upcomingIsoWeeks } from '../lib/dayjs.ts';
import type { Event } from '@spluseins/shared/api.ts';
import { eventKey, getEvents } from '../lib/SplusApi.ts';
import { stripHtml } from '../lib/sanitize.ts';
import { roomsToText } from '../lib/Room/RoomLocationApi.ts';
import { findTimetables, splitList } from '../lib/timetables.ts';

const router = express.Router();
const sha256 = (x: string) =>
  createHash('sha256').update(x, 'utf8').digest('hex');

/**
 * @param lecture lecture
 * @returns ical event
 */
function eventToICSEvent(lecture: Event) {
  return {
    uid: sha256(eventKey(lecture)).slice(0, 16),
    start: lecture.start,
    end: lecture.end,
    timestamp: new Date(),
    summary:
      (lecture.change === 'cancelled' ? 'Entfällt: ' : '') + lecture.title,
    status:
      lecture.change === 'cancelled' ? ICalEventStatus.CANCELLED : undefined,
    description:
      lecture.meta.organiserName +
      (lecture.meta.description !== '' ? ' - ' : '') +
      stripHtml(lecture.meta.description),
    location: roomsToText(lecture.rooms),
  };
}

/**
 * Get all lectures for the given timetables in the
 * upcoming weeks, then filter for the given titles.
 *
 * @param version Reserved for later use, should be 'v1'
 * @param timetables Comma-separated list of timetable IDs
 * @param lectures Comma-separated list of lecture title IDs
 * @return An ICS calendar
 */
router.get('/:version/:timetables{/:lectures}', async (req, res, next) => {
  const timetables = findTimetables(req.params.timetables);

  if (timetables.length === 0) {
    res.set('Cache-Control', BROWSER_CACHE);
    res.sendStatus(404);
    return;
  }

  // the timetables cover one semester, so a week number is never ambiguous
  const weeks = upcomingIsoWeeks(config.icsPreloadWeeks);

  try {
    const { events } = await getEvents(
      timetables,
      weeks,
      splitList(req.params.lectures),
    );
    const cal = ical({ events: events.map(eventToICSEvent) });

    res.set('Content-Type', 'text/plain');
    res.set('Content-Disposition', 'attachment;filename="spluseins.ics"');
    res.set('Cache-Control', BROWSER_CACHE);
    res.send(cal.toString());
  } catch (error) {
    next(error);
  }
});

export default router;
