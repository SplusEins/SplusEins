// Stops shown on the bus page. The id of a stop can be found with
// https://api.transitous.org/api/v1/geocode?text=NAME&type=STOP
export interface Stop {
  name: string;
  id: string;
}

interface BusLocation {
  /* same keys as the locations of the web client */
  key: string;
  campus: Stop;
  /* departures are shown from the campus to each and back */
  destinations: Stop[];
}

export const BUS_LOCATIONS: BusLocation[] = [
  {
    key: 'wf',
    campus: { name: 'Fachhochschule', id: 'de-DELFI_de:03158:598:0:1' },
    destinations: [{ name: 'Exer', id: 'de-DELFI_de:03158:599:0:1' }],
  },
  {
    key: 'wob',
    campus: { name: 'Campus', id: 'de-DELFI_de:03103:567:0:1' },
    destinations: [{ name: 'Hauptbahnhof', id: 'de-DELFI_de:03103:2015' }],
  },
  {
    key: 'sz',
    campus: { name: 'Campus', id: 'de-DELFI_de:03102:2000:0:1' },
    destinations: [
      // the bus stop, the train station is a separate stop with another name
      { name: 'Lebenstedt Bahnhof', id: 'de-VBN_000123137004' },
    ],
  },
  {
    key: 'sud',
    // the train station, the bus stop 'Suderburg Bahnhof' is a few minutes away
    campus: { name: 'Suderburg', id: 'de-DELFI_de:03360:88937' },
    destinations: [
      { name: 'Uelzen', id: 'de-DELFI_de:03360:92160' },
      { name: 'Hannover Hbf', id: 'de-DELFI_de:03241:31' },
    ],
  },
];
