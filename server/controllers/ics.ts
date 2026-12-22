import express from 'express';
import { BROWSER_CACHE } from '../lib/browserCache.ts';
import ical, { ICalEventStatus } from 'ical-generator';
import { createHash } from 'crypto';

import type { Event } from '@spluseins/shared/api.ts';
import { eventKey, getEvents } from '../lib/events.ts';
import { stripHtml } from '../lib/sanitize.ts';
import { roomsToText } from '../lib/Room/RoomLocationApi.ts';
import { parseSources } from '../lib/timetables.ts';

const router = express.Router();
const sha256 = (x: string) =>
  createHash('sha256').update(x, 'utf8').digest('hex');

function eventToICSEvent(event: Event) {
  return {
    uid: sha256(eventKey(event)).slice(0, 16),
    start: event.start,
    end: event.end,
    timestamp: new Date(),
    summary: (event.change === 'cancelled' ? 'Entfällt: ' : '') + event.title,
    status:
      event.change === 'cancelled' ? ICalEventStatus.CANCELLED : undefined,
    description:
      event.organiserName +
      (event.description !== '' ? ' - ' : '') +
      stripHtml(event.description),
    location: roomsToText(event.rooms),
  };
}

/**
 * Get the events of the semester of the given timetables
 *
 * @param version Reserved for later use, should be 'v1'
 * @param sources Timetables and courses like in GET /events/:sources
 * @return An ICS calendar
 */
router.get('/:version/:sources', async (req, res, next) => {
  const sources = parseSources(req.params.sources);

  if (sources.length === 0) {
    res.set('Cache-Control', BROWSER_CACHE);
    res.sendStatus(404);
    return;
  }

  try {
    const { events } = await getEvents(sources);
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
