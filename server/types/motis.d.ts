// The motis client has no types, these cover the parts which are used.
declare module '@motis-project/motis-fptf-client' {
  export interface Leg {
    origin?: { name?: string };
    destination?: { name?: string };
    // null if cancelled
    departure?: string | null;
    arrival?: string | null;
    // in seconds, null without real-time data
    departureDelay?: number | null;
    cancelled?: boolean;
    walking?: boolean;
    // walking has no line
    line?: { name: string; mode?: string } | null;
  }
  export interface Journey {
    legs: Leg[];
  }
  export function createClient(
    profile: unknown,
    userAgent: string,
    options?: object,
  ): {
    journeys(
      from: string,
      to: string,
      options?: object,
    ): Promise<{ journeys: Journey[] }>;
  };
}

declare module '@motis-project/motis-fptf-client/p/transitous/index.js' {
  export const profile: unknown;
}
