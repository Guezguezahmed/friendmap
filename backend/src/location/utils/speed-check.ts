export interface GeoPoint {
  latitude: number;
  longitude: number;
  timestamp: Date;
}

export interface SpeedCheckResult {
  isValid: boolean;
  reason?: string;
  speedKmh?: number;
  distanceKm?: number;
  timeDeltaSeconds?: number;
}

const MAX_SPEED_KMH = 500.0;
const EARTH_RADIUS_KM = 6371.0;
const MAX_FUTURE_DRIFT_MS = 5 * 60 * 1000; // 5 minutes clock drift tolerance
const MAX_STALE_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle distance between two points using the Haversine formula.
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Validates whether a new location update satisfies speed and ordering constraints.
 */
export function validateLocationUpdate(
  newPoint: GeoPoint,
  lastPoint: GeoPoint | null,
  serverTime: Date = new Date(),
): SpeedCheckResult {
  const newTime = newPoint.timestamp.getTime();
  const now = serverTime.getTime();

  // 1. Check for extreme future timestamps
  if (newTime > now + MAX_FUTURE_DRIFT_MS) {
    return {
      isValid: false,
      reason: 'Timestamp is too far in the future',
    };
  }

  // 2. Check for expired/ancient timestamps (>24 hours old)
  if (newTime < now - MAX_STALE_AGE_MS) {
    return {
      isValid: false,
      reason: 'Timestamp is older than 24 hours',
    };
  }

  // If there is no previous point, the point is accepted
  if (!lastPoint) {
    return { isValid: true, speedKmh: 0, distanceKm: 0, timeDeltaSeconds: 0 };
  }

  const lastTime = lastPoint.timestamp.getTime();
  const timeDeltaMs = newTime - lastTime;

  // 3. Check for out-of-order or duplicate timestamp
  if (timeDeltaMs <= 0) {
    return {
      isValid: false,
      reason: 'Out-of-order or duplicate timestamp received',
    };
  }

  const timeDeltaSeconds = timeDeltaMs / 1000;
  const timeDeltaHours = timeDeltaMs / (1000 * 60 * 60);

  // 4. Calculate distance and speed
  const distanceKm = calculateHaversineDistanceKm(
    lastPoint.latitude,
    lastPoint.longitude,
    newPoint.latitude,
    newPoint.longitude,
  );

  const speedKmh = distanceKm / timeDeltaHours;

  // 5. Enforce 500 km/h speed threshold
  if (speedKmh > MAX_SPEED_KMH) {
    return {
      isValid: false,
      reason: `Implausible ground speed of ${Math.round(speedKmh)} km/h exceeds maximum limit of 500 km/h (Anti-spoofing)`,
      speedKmh,
      distanceKm,
      timeDeltaSeconds,
    };
  }

  return {
    isValid: true,
    speedKmh,
    distanceKm,
    timeDeltaSeconds,
  };
}
