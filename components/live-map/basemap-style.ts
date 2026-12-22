import type { StyleSpecification } from 'maplibre-gl';

/**
 * The immersive map's dark vector style: MapLibre on the free OpenFreeMap
 * planet source (no key, attribution shown by the map control), ported from
 * the Framer immersive build (piroka-finish/immersive/src/framer/piroka-style.ts).
 * Building heights come only from the source render_height field. Where the
 * source has no height the extrusion stays flat. Heights are never invented.
 */
export const OPENFREEMAP_TILEJSON = 'https://tiles.openfreemap.org/planet';

export function pirokaStyle(buildings3d: boolean): StyleSpecification {
  const style = {
    version: 8,
    name: 'Piroka OpenFreeMap Dark',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      ofm: { type: 'vector', url: OPENFREEMAP_TILEJSON },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': '#07110D' },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'ofm',
        'source-layer': 'water',
        paint: { 'fill-color': '#0a1410', 'fill-opacity': 0.9 },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'ofm',
        'source-layer': 'waterway',
        paint: { 'line-color': '#0e1f18', 'line-width': 1 },
      },
      {
        id: 'boundary',
        type: 'line',
        source: 'ofm',
        'source-layer': 'boundary',
        filter: ['==', ['get', 'admin_level'], 2],
        paint: { 'line-color': 'rgba(255,255,255,0.08)', 'line-width': 1 },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'ofm',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track', 'path']]],
        paint: {
          'line-color': '#161616',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 16, 2],
        },
      },
      {
        id: 'road-secondary',
        type: 'line',
        source: 'ofm',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
        paint: {
          'line-color': '#1d1d1d',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, 4],
        },
      },
      {
        id: 'road-primary',
        type: 'line',
        source: 'ofm',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
        paint: {
          'line-color': 'rgba(0,214,143,0.16)',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.5, 16, 6],
        },
      },
      {
        id: 'road-motorway',
        type: 'line',
        source: 'ofm',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'motorway'],
        paint: {
          'line-color': 'rgba(0,214,143,0.28)',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2, 16, 8],
        },
      },
      {
        id: 'place-label',
        type: 'symbol',
        source: 'ofm',
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'suburb', 'neighbourhood']]],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10, 14, 13],
          'text-letter-spacing': 0.08,
        },
        paint: {
          'text-color': 'rgba(242,247,244,0.55)',
          'text-halo-color': 'rgba(7,17,13,0.85)',
          'text-halo-width': 1.2,
        },
      },
      buildings3d
        ? {
            id: 'buildings-3d',
            type: 'fill-extrusion',
            source: 'ofm',
            'source-layer': 'building',
            minzoom: 14,
            filter: ['!=', ['get', 'hide_3d'], true],
            paint: {
              'fill-extrusion-color': '#101511',
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 0],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.85,
              'fill-extrusion-vertical-gradient': true,
            },
          }
        : {
            id: 'buildings-flat',
            type: 'fill',
            source: 'ofm',
            'source-layer': 'building',
            minzoom: 14,
            paint: { 'fill-color': '#101511', 'fill-opacity': 0.8 },
          },
    ],
  };
  return style as unknown as StyleSpecification;
}
