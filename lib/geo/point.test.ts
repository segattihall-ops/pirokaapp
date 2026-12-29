import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parseStoredPoint } from './point';

// Dallas center as the three shapes PostgREST returns for a geography column.
const GEOJSON = { type: 'Point', coordinates: [-96.797, 32.7767] };
const WKT = 'POINT(-96.797 32.7767)';

function ewkbHex(lon: number, lat: number, withSrid: boolean): string {
  // Little endian EWKB: order byte, type 1 (Point) with the SRID flag when set,
  // optional SRID 4326, then the X and Y doubles.
  const parts: Buffer[] = [Buffer.from([1])];
  const type = Buffer.alloc(4);
  type.writeUInt32LE(withSrid ? 0x20000001 : 1, 0);
  parts.push(type);
  if (withSrid) {
    const srid = Buffer.alloc(4);
    srid.writeUInt32LE(4326, 0);
    parts.push(srid);
  }
  const x = Buffer.alloc(8);
  x.writeDoubleLE(lon, 0);
  const y = Buffer.alloc(8);
  y.writeDoubleLE(lat, 0);
  parts.push(x, y);
  return Buffer.concat(parts).toString('hex');
}

describe('stored point parsing', () => {
  test('reads a GeoJSON point as lon, lat', () => {
    assert.deepEqual(parseStoredPoint(GEOJSON), { lat: 32.7767, lon: -96.797 });
  });

  test('reads a WKT point', () => {
    assert.deepEqual(parseStoredPoint(WKT), { lat: 32.7767, lon: -96.797 });
  });

  test('reads an EWKB hex point with and without an SRID', () => {
    assert.deepEqual(parseStoredPoint(ewkbHex(-96.797, 32.7767, true)), { lat: 32.7767, lon: -96.797 });
    assert.deepEqual(parseStoredPoint(ewkbHex(-96.797, 32.7767, false)), { lat: 32.7767, lon: -96.797 });
  });

  test('rejects unusable values', () => {
    assert.equal(parseStoredPoint(null), null);
    assert.equal(parseStoredPoint(undefined), null);
    assert.equal(parseStoredPoint('not a point'), null);
    assert.equal(parseStoredPoint({ coordinates: ['x', 'y'] }), null);
    assert.equal(parseStoredPoint({ type: 'Point', coordinates: [-200, 95] }), null);
    assert.equal(parseStoredPoint('POINT(-96.797 132.7767)'), null);
  });
});
