import type { StyleSpecification } from 'maplibre-gl';

/**
 * The App v2 prototype defaults to Esri Canvas World Dark Gray Base. The labels
 * layer is CARTO's labels-only raster (place and road names, nothing else):
 * Esri's baked Reference layer painted every POI, business and transit label it
 * ships at near-full opacity, which made the map read as clutter (owner ruling,
 * Dec 17, 2026: the map must be clean and lean). CARTO labels carry no POI
 * icons and no business or transit labels, and they sit at low opacity so the
 * people on the map stay the content.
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
    'carto-dark-labels': {
      type: 'raster',
      tiles: ['https://basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors © CARTO',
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
      id: 'carto-dark-labels',
      type: 'raster',
      source: 'carto-dark-labels',
      paint: {
        'raster-opacity': 0.55,
      },
    },
  ],
};

/** Explicit fallback available to operators without changing UI tokens. */
export const CARTO_FALLBACK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
