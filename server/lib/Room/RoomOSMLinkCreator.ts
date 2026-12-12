import OSM_ROOMS_DATA_WF from '../../assets/overpass_osm/WF.json' with { type: 'json' };
import OSM_ROOMS_DATA_SZ from '../../assets/overpass_osm/SZ.json' with { type: 'json' };
import OSM_ROOMS_DATA_WOB from '../../assets/overpass_osm/WOB.json' with { type: 'json' };
import OSM_ROOMS_DATA_SUD from '../../assets/overpass_osm/SUD.json' with { type: 'json' };
import ROOM_ALIASES_JSON from '../../assets/roomAliases.json' with { type: 'json' };

import type { FacultyLocation } from './RoomLocationApi.ts';
import { isRecord } from '../isRecord.ts';

interface OSMRoomEntry {
  id: number;
  level: string;
  bounds: {
    minlat: number;
    minlon: number;
    maxlat: number;
    maxlon: number;
  };
}

const ROOM_ALIASES: Record<string, string> = ROOM_ALIASES_JSON;
const OSM_ROOMS: Record<FacultyLocation, Record<string, unknown>> = {
  WF: OSM_ROOMS_DATA_WF,
  SZ: OSM_ROOMS_DATA_SZ,
  WOB: OSM_ROOMS_DATA_WOB,
  SUD: OSM_ROOMS_DATA_SUD,
};

/**
 * Type guard to check if data has the correct OSM room structure
 */
function isOSMRoomData(data: unknown): data is OSMRoomEntry {
  return (
    isRecord(data) &&
    typeof data.id === 'number' &&
    typeof data.level === 'string' &&
    isRecord(data.bounds)
  );
}

/**
 * Creates an OSM link for the given room if available.
 * @param room name
 * @param facultyLocation location of the faculty the room belongs to
 * @returns OSM link for the room or null if not available
 */
export function createOSMLink(
  room: string,
  facultyLocation: FacultyLocation,
): string | null {
  room = ROOM_ALIASES[room] ?? room; // Use alias if available, otherwise use the original room name

  const osmData = OSM_ROOMS[facultyLocation][room];

  /**
   * Check if we have OSM data for this room in the selected location
   *
   * Only necessary, because the json gets pulled automatically from overpass and we want to make sure invalid data doesn't break the system.
   *
   * If we do, create the OSM link using the ID
   * Example: Link: https://indoorequal.org/#map=19.54/52.1766869/10.5484767&level=0&poi=way:1445466532
   *
   * IndoorEqual currently does not support links to specific rooms, so we will center the map on the room's location.
   * This will not show a maker for the room, but it will at least show the correct area of the building.
   */
  if (isOSMRoomData(osmData)) {
    const level = osmData.level;
    // Calculate the average latitude and longitude for the room's bounding box
    // This will center the map on the room when the link is opened
    const avgLat = (osmData.bounds.minlat + osmData.bounds.maxlat) / 2;
    const avgLon = (osmData.bounds.minlon + osmData.bounds.maxlon) / 2;

    // Construct the OSM link using the calculated values { 20: zoom level, avgLat: average latitude, avgLon: average longitude, level: room level }
    return `https://indoorequal.org/#map=20/${avgLat}/${avgLon}&level=${level}`;
  }

  return null;
}
