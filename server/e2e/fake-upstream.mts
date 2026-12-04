// Preloaded by the e2e tests (`node --import`): answers the server's requests
// to Ostfalia, STW-ON, campus38 and Transitous with fixtures, so the real
// parsers run offline.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, '../tests/fixtures', name), 'utf8');

const mensa = (id: number) => ({
  id,
  name: `Mensa ${String(id)}`,
  address: { city: 'Wolfenbüttel', line1: '', line2: '', street: '', zip: 1 },
  opening_hours: [
    {
      time: 'noon',
      start_day: 1,
      end_day: 7,
      start_time: '11:00:00',
      end_time: '14:00:00',
    },
  ],
});

const menu = (date: string) => ({
  meals: [
    {
      date,
      name: 'Gemüsecurry',
      price: { student: '2.50', employee: '4.00', guest: '5.00' },
      lane: { name: 'Essen 1' },
      tags: { categories: [{ name: 'Vegan' }] },
    },
  ],
});

function stwOn(url: URL): Response {
  const [id = '', , startDate] = url.pathname
    .replace('/v1/location/', '')
    .split('/');
  return Response.json(startDate ? menu(startDate) : mensa(Number(id)));
}

globalThis.fetch = async (input) => {
  const url = new URL(input instanceof Request ? input.url : input);
  switch (url.hostname) {
    case 'stundenplan.ostfalia.de':
      return new Response(fixture('graphical.html'));
    case 'www.ostfalia.de':
      return new Response(fixture('ostfalia-news.html'));
    case 'campus38.de':
      return new Response(fixture('campus38-news.json'));
    case 'sls.api.stw-on.de':
      return stwOn(url);
    case 'api.transitous.org':
      return Response.json({ itineraries: [], direct: [] });
  }
  throw new Error(`e2e: no fake for ${url.href}`);
};
