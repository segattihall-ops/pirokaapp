import 'server-only';

/**
 * Reading a stored geography point back from PostgREST. Supabase hands a geography
 * column back in one of three shapes depending on the path it travelled: a GeoJSON
 * object, a WKT string, or an EWKB hex string. This is the same defensive parse the
 * member location route performs inline (app/api/me/location), shared so server
 * readers that only need a point (never the raw stored value) agree on one reading.
 * Server use only: a parsed point is a member's published position and must never
 * be returned to a client.
 */
export type StoredPoint = { lat: number; lon: number };

const valid = (lat: number, lon: number) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

export function parseStoredPoint(geo: unknown): StoredPoint | null {
  let lat: number | null = null;
  let lon: number | null = null;

  if (geo && typeof geo === 'object' && Array.isArray((geo as { coordinates?: unknown }).coordinates)) {
    const [x, y] = (geo as { coordinates: number[] }).coordinates;
    lon = Number(x);
    lat = Number(y);
  } else if (typeof geo === 'string') {
    const m = geo.match(/POINT\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (m) {
      lon = Number(m[1]);
      lat = Number(m[2]);
    } else if (/^[0-9a-fA-F]{42,}$/.test(geo)) {
      // EWKB hex: byte order byte, uint32 type (0x20000000 flag = SRID follows),
      // then the X (lon) and Y (lat) doubles in the declared byte order.
      try {
        const buf = Buffer.from(geo, 'hex');
        const le = buf[0] === 1;
        const type = le ? buf.readUInt32LE(1) : buf.readUInt32BE(1);
        let off = 5;
        if (type & 0x20000000) off += 4;
        if (buf.length >= off + 16) {
          lon = le ? buf.readDoubleLE(off) : buf.readDoubleBE(off);
          lat = le ? buf.readDoubleLE(off + 8) : buf.readDoubleBE(off + 8);
        }
      } catch {
        return null;
      }
    }
  }

  if (lat === null || lon === null || !valid(lat, lon)) return null;
  return { lat, lon };
}
