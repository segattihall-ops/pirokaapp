import type { StyleSpecification } from 'maplibre-gl';

/**
 * The App v2 prototype defaults to Esri Canvas World Dark Gray Base with its
 * Reference tiles above the basemap. Keep the layers separate so labels stay
 * readable and map markers remain in full semantic colour.
 *
 * Source of truth: design_handoff/design/Piroka App v2.dc.html
 */
const ESRI_CANVAS = 'https://services.arcgisonline.com/arcgis/rest/services/Canvas';

export const PIROKA_BASEMAP_STYLE: StyleSpecification = {
  version: 8,
  name: 'Piroka Esri Dark Gray',
  sources: {
    'esri-dark-base': {
      type: 'raster',
      tiles: [`${ESRI_CANVAS}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
      attribution: 'Esri, HERE, Garmin',
    },
    'esri-dark-reference': {
      type: 'raster',
      tiles: [`${ESRI_CANVAS}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
    },
  },
  layers: [
    {
      id: 'esri-dark-base',
      type: 'raster',
      source: 'esri-dark-base',
      paint: {
        // Owner mockup direction: a deep near-black city, not a flat grayscale canvas. Partial saturation
        // keeps a hint of the source colour, contrast lifts the street network, and the neon grid overlay
        // (map-screen) supplies the green street emphasis on top.
        'raster-saturation': -0.55,
        'raster-contrast': 0.16,
        'raster-brightness-max': 0.94,
      },
    },
    {
      id: 'esri-dark-reference',
      type: 'raster',
      source: 'esri-dark-reference',
      paint: {
        'raster-saturation': -0.55,
        'raster-contrast': 0.1,
        'raster-opacity': 0.92,
      },
    },
  ],
};

/** Explicit fallback available to operators without changing UI tokens. */
export const CARTO_FALLBACK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
