# Räume in OpenStreetMap

Termine verlinken ihre Räume auf [IndoorEqual](https://indoorequal.org), wenn der Raum in OpenStreetMap (OSM) gemappt ist.

## Daten

Eine tägliche GitHub Action (`pull-osm-changes.yml`) fragt mit `server/scripts/getRoomIds.sh` über die Overpass API alle Räume je Standort ab (WF, WOB, SZ, SUD) und öffnet bei Änderungen einen PR für `server/assets/overpass_osm/*.json`. Neu gemappte oder gelöschte Räume erscheinen also nach bis zu einem Tag.

Ein Raum wird über sein OSM-Tag `ref` gefunden, das deshalb genau dem Raumnamen in den Stundenplänen der Ostfalia entsprechen muss (z.B. `WF-EX-2/252` oder `A026`). Wie man Räume mappt und wie weit das Mapping ist, steht in [diesem Pad](https://pad.gwdg.de/LUdInNDiRjOgSfNIaERUhg#).

## Links

IndoorEqual kann keine Räume markieren. `server/lib/Room/` zentriert die Karte deshalb auf die Mitte des Raums: `https://indoorequal.org/#map=20/LAT/LON&level=ETAGE`. Die API liefert je Termin `rooms: [{ name, address?, url? }]`.

## Lizenz

OSM-Daten stehen unter der [ODbL](https://www.openstreetmap.org/copyright). Weil wir sie in `server/assets/overpass_osm/` weiterverwenden, muss OpenStreetMap sichtbar genannt werden. Das passiert im Über-Dialog (`web/src/components/spluseins-about.vue`) und darf beim Umbau nicht verloren gehen.
