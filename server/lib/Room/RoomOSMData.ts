import OSM_ROOMS_DATA_WF from '../../assets/overpass_osm/WF.json' with { type: 'json' };
import OSM_ROOMS_DATA_SZ from '../../assets/overpass_osm/SZ.json' with { type: 'json' };
import OSM_ROOMS_DATA_WOB from '../../assets/overpass_osm/WOB.json' with { type: 'json' };
import OSM_ROOMS_DATA_SUD from '../../assets/overpass_osm/SUD.json' with { type: 'json' };
import ROOM_ALIASES_JSON from '../../assets/roomAliases.json' with { type: 'json' };

import type { FacultyLocation } from './RoomLocationApi.ts';
import { isRecord } from '../isRecord.ts';

export interface OSMRoomEntry {
  id: number;
  level: string;
  'building:name'?: string | null;
  'building:addr'?: string | null;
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
 * Type guard: the json gets pulled automatically from overpass,
 * so make sure invalid data doesn't break the system.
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
 * Returns the validated OSM entry for a room (aliases are resolved) or null.
 */
export function getOSMRoom(
  room: string,
  facultyLocation: FacultyLocation,
): OSMRoomEntry | null {
  room = ROOM_ALIASES[room] ?? room;
  const osmData = OSM_ROOMS[facultyLocation][room];
  return isOSMRoomData(osmData) ? osmData : null;
}
