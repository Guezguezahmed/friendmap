import {
  calculateHaversineDistanceKm,
  validateLocationUpdate,
  GeoPoint,
} from './speed-check';

describe('SpeedCheck & Anti-Spoofing Utils', () => {
  describe('calculateHaversineDistanceKm', () => {
    it('should return 0 for identical coordinates', () => {
      const distance = calculateHaversineDistanceKm(37.7749, -122.4194, 37.7749, -122.4194);
      expect(distance).toBeCloseTo(0, 4);
    });

    it('should accurately calculate distance between London and Paris (~343 km)', () => {
      const london = { lat: 51.5074, lon: -0.1278 };
      const paris = { lat: 48.8566, lon: 2.3522 };
      const distance = calculateHaversineDistanceKm(
        london.lat,
        london.lon,
        paris.lat,
        paris.lon,
      );
      expect(distance).toBeGreaterThan(330);
      expect(distance).toBeLessThan(360);
    });
  });

  describe('validateLocationUpdate', () => {
    const now = new Date('2026-09-02T12:00:00Z');

    it('should accept initial point when no previous point exists', () => {
      const point: GeoPoint = {
        latitude: 37.7749,
        longitude: -122.4194,
        timestamp: new Date('2026-09-02T12:00:00Z'),
      };
      const result = validateLocationUpdate(point, null, now);
      expect(result.isValid).toBe(true);
    });

    it('should accept plausible movement (e.g. driving at 60 km/h)', () => {
      const p1: GeoPoint = {
        latitude: 37.7749,
        longitude: -122.4194,
        timestamp: new Date('2026-09-02T11:59:00Z'),
      };
      // Moving ~1 km north in 1 minute = 60 km/h
      const p2: GeoPoint = {
        latitude: 37.7839,
        longitude: -122.4194,
        timestamp: new Date('2026-09-02T12:00:00Z'),
      };

      const result = validateLocationUpdate(p2, p1, now);
      expect(result.isValid).toBe(true);
      expect(result.speedKmh).toBeLessThan(100);
    });

    it('should reject out-of-order or duplicate timestamp', () => {
      const p1: GeoPoint = {
        latitude: 37.7749,
        longitude: -122.4194,
        timestamp: new Date('2026-09-02T12:00:00Z'),
      };
      const p2: GeoPoint = {
        latitude: 37.7800,
        longitude: -122.4194,
        timestamp: new Date('2026-09-02T11:59:59Z'), // earlier than p1
      };

      const result = validateLocationUpdate(p2, p1, now);
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain('Out-of-order');
    });

    it('should reject teleportation (>500 km/h) spoofing', () => {
      const p1: GeoPoint = {
        latitude: 37.7749, // San Francisco
        longitude: -122.4194,
        timestamp: new Date('2026-09-02T11:59:50Z'),
      };
      const p2: GeoPoint = {
        latitude: 40.7128, // New York (~4100 km away)
        longitude: -74.006,
        timestamp: new Date('2026-09-02T12:00:00Z'), // 10 seconds later
      };

      const result = validateLocationUpdate(p2, p1, now);
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain('500 km/h');
    });

    it('should reject timestamp too far in future', () => {
      const p1: GeoPoint = {
        latitude: 37.7749,
        longitude: -122.4194,
        timestamp: new Date('2026-09-02T12:15:00Z'), // 15 mins ahead of server now
      };

      const result = validateLocationUpdate(p1, null, now);
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain('future');
    });
  });
});
