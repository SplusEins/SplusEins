import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import App from '../App.ts';
import type { Event, Mensa, MensaDayPlan } from '../model/api.ts';
import {
  fixture,
  FIXTURE_WEEK,
  graphicalTimetables,
  mockFetch,
} from './helpers.ts';

const app = new App('/api').app;
const [timetable, otherTimetable] = graphicalTimetables;

beforeEach(() => {
  // a day in the week of the lectures in the fixtures
  // only the date is fixed, timers are needed by the server
  vi.useFakeTimers({ now: new Date('2026-11-10T12:00:00Z'), toFake: ['Date'] });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('splus', () => {
  const titleIdOf = async (title: string) => {
    const response = await request(app).get(
      `/api/splus/${timetable.id}/lectures`,
    );
    return response.body.find((event: Event) => event.title === title).id;
  };

  beforeEach(() => {
    mockFetch(async () => new Response(fixture('graphical.html')));
  });

  it('should return the timetable of a week', async () => {
    const response = await request(app)
      .get(`/api/splus/${timetable.id}/${FIXTURE_WEEK}`)
      .expect(200);
    expect(response.body.events).toHaveLength(6);
    expect(response.body.weeksWithLectures).toEqual([
      '2026-11-09',
      '2027-03-29',
    ]);
    expect(response.body.skippedEntries).toBe(0);
  });

  it('should let the browser keep a timetable for 5 minutes', async () => {
    const url = `/api/splus/${timetable.id}/${FIXTURE_WEEK}`;
    const response = await request(app).get(url).expect(200);
    expect(response.headers['cache-control']).toBe('public, max-age=300');
    await request(app)
      .get(url)
      .set('If-None-Match', String(response.headers.etag))
      .expect(304);
  });

  it('should return the lectures of a timetable', async () => {
    const response = await request(app)
      .get(`/api/splus/${timetable.id}/lectures`)
      .expect(200);
    expect(response.body.map(({ title }: Event) => title)).toContain(
      'Mathematik 1',
    );
    // the fixture has only one week, so no course takes place weekly
    expect(response.body[0].slots).toEqual([]);
  });

  it('should return selected lectures of several timetables', async () => {
    const math = await titleIdOf('Mathematik 1');
    const response = await request(app)
      .get(
        `/api/splus/${timetable.id}:${math},${otherTimetable.id}!${math}.x/${FIXTURE_WEEK}`,
      )
      .expect(200);
    const { events } = response.body;
    const titles = events.map(({ title }: Event) => title);
    expect(titles).toHaveLength(6);
    expect(events[titles.indexOf('Mathematik 1')].sources).toEqual([
      timetable.id,
    ]);
  });

  it('should return all lectures of several timetables only once', async () => {
    const response = await request(app)
      .get(`/api/splus/${timetable.id},${otherTimetable.id}/${FIXTURE_WEEK}`)
      .expect(200);
    expect(response.body.events).toHaveLength(6);
  });

  it('should answer 404 for unknown timetables', async () => {
    await request(app).get(`/api/splus/unknown/${FIXTURE_WEEK}`).expect(404);
  });

  it('should answer 404 if the Ostfalia does not have the timetable', async () => {
    mockFetch(async () => new Response('', { status: 404 }));
    await request(app)
      .get(`/api/splus/${timetable.id}/${FIXTURE_WEEK}`)
      .expect(404);
  });

  it('should answer 502 if the Ostfalia server does not answer', async () => {
    mockFetch(async () => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    await request(app)
      .get(`/api/splus/${timetable.id}/${FIXTURE_WEEK}`)
      .expect(502);
  });

  it('should answer 502 if the Ostfalia server sends the plan too slowly', async () => {
    const error = vi.spyOn(console, 'error');
    mockFetch(
      async () =>
        new Response(
          new ReadableStream({
            start: (controller) =>
              controller.error(new DOMException('timed out', 'TimeoutError')),
          }),
        ),
    );
    await request(app)
      .get(`/api/splus/${timetable.id}/${FIXTURE_WEEK}`)
      .expect(502);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('timed out'));
  });

  it('should not send internal error details', async () => {
    mockFetch(async () => {
      throw new Error('internal detail');
    });
    const response = await request(app)
      .get(`/api/splus/${timetable.id}/${FIXTURE_WEEK}`)
      .expect(500);
    expect(response.text).not.toContain('internal detail');
  });

  describe('ics', () => {
    it('should return a calendar of the next weeks', async () => {
      const response = await request(app)
        .get(`/api/ics/v1/${timetable.id}`)
        .expect(200);
      expect(response.text).toContain('BEGIN:VCALENDAR');
      expect(response.text).toContain('SUMMARY:Mathematik 1');
      expect(response.text).toContain('SUMMARY:Nur Titel');
      expect(response.headers['cache-control']).toBe('public, max-age=300');
    });

    it('should return a calendar of selected lectures', async () => {
      const titleId = await titleIdOf('Mathematik 1');
      const response = await request(app)
        .get(`/api/ics/v1/${timetable.id}:${titleId},${otherTimetable.id}:`)
        .expect(200);
      expect(response.text).toContain('SUMMARY:Mathematik 1');
      expect(response.text).not.toContain('SUMMARY:Nur Titel');
    });

    it('should show links as text', async () => {
      mockFetch(
        async () =>
          new Response(
            fixture('graphical.html').replace(
              'Zeile E',
              '<a href="https://moodle.ostfalia.de/1">moodle</a>',
            ),
          ),
      );
      const response = await request(app)
        .get(`/api/ics/v1/${timetable.id}`)
        .expect(200);
      expect(response.text).toContain('moodle');
      expect(response.text).not.toContain('<a');
    });

    it('should answer 404 for unknown timetables', async () => {
      await request(app).get('/api/ics/v1/unknown').expect(404);
    });

    it('should answer 502 if the Ostfalia server has problems', async () => {
      mockFetch(async () => new Response('', { status: 503 }));
      await request(app).get(`/api/ics/v1/${timetable.id}`).expect(502);
    });
  });
});

describe('mensa', () => {
  const STW_API = 'https://sls.api.stw-on.de/v1/location/';

  const location = (id: number) => ({
    id,
    name: `Mensa ${id}`,
    address: { city: 'Wolfenbüttel', line1: '', line2: '', street: '', zip: 1 },
    opening_hours: [
      {
        time: 'noon',
        start_day: 1,
        end_day: 5,
        start_time: '11:00:00',
        end_time: '14:00:00',
      },
    ],
  });
  const menu = {
    meals: [
      {
        date: '2026-11-11',
        name: 'Nudeln',
        price: { student: '2', employee: '3', guest: '4' },
        lane: { name: 'Essen 1' },
        tags: { categories: [{ name: 'Vegan' }] },
      },
      {
        date: '2026-11-10',
        name: 'Reis',
        price: { student: '2', employee: '3', guest: '4' },
        lane: { name: 'Essen 2' },
        tags: { categories: [] },
      },
      {
        date: '2026-11-12',
        name: 'Ohne Preis',
        price: {},
        lane: { name: 'Essen 1' },
        tags: { categories: [] },
      },
    ],
  };

  const stwApi = (fail: (id: number) => Error | Response | undefined) =>
    mockFetch(async (url) => {
      const [id, isMenu] = url.replace(STW_API, '').split('/');
      const failure = fail(Number(id));
      if (failure instanceof Error) throw failure;
      if (failure) return failure;
      return Response.json(isMenu ? menu : location(Number(id)));
    });

  it('should return all mensas with their meals per day', async () => {
    stwApi(() => undefined);
    const response = await request(app).get('/api/mensa').expect(200);
    expect(response.body.map(({ key }: Mensa) => key)).toEqual([
      'wf',
      'wob',
      'sz',
      'sud',
    ]);
    expect(response.body[0].url).toBe(
      'https://www.stw-on.de/wolfenbüttel/essen/mensa',
    );
    expect(response.body[2].faculties).toEqual([
      'Verkehr-Sport-Tourismus-Medien',
    ]);
    expect(
      response.body[0].dayPlans.map(({ date }: MensaDayPlan) => date),
    ).toEqual(['2026-11-10', '2026-11-11']);
    expect(response.headers['cache-control']).toBe('public, max-age=300');
  });

  it('should leave out mensas which could not be loaded', async () => {
    stwApi((id) =>
      id === 130 ? new Response('', { status: 500 }) : undefined,
    );
    const response = await request(app).get('/api/mensa').expect(200);
    expect(response.body.map(({ id }: Mensa) => id)).toEqual([112, 200, 134]);
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('should answer 504 if the STW-ON API times out', async () => {
    // like the error of AbortSignal.timeout()
    stwApi(() => Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
    await request(app).get('/api/mensa').expect(504);
  });

  it('should answer 500 if no mensa could be loaded', async () => {
    stwApi(() => new Error('fetch failed'));
    await request(app).get('/api/mensa').expect(500);
  });
});

it('should answer 404 for unknown paths', async () => {
  const response = await request(app).get('/api/unknown').expect(404);
  expect(response.text).toBe('Invalid API called');
});

it('should answer 400 without logging for malformed paths', async () => {
  const log = vi.spyOn(console, 'error');
  await request(app).get('/api/news/%c0').expect(400);
  expect(log).not.toHaveBeenCalled();
});
