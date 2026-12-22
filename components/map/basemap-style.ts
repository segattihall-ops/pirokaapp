import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

/**
 * The App v2 prototype defaults to Esri Canvas World Dark Gray Base. The labels
 * layer is CARTO's labels only (place and road names, nothing else): Esri's baked
 * Reference layer painted every POI, business and transit label it ships at
 * near-full opacity, which made the map read as clutter (owner ruling,
 * Dec 17, 2026: the map must be clean and lean). CARTO labels carry no POI
 * icons and no business or transit labels, and they sit subdued so the people
 * on the map stay the content.
 *
 * Dec 20, 2026: CARTO put its raster basemap endpoints (basemaps.cartocdn.com
 * dark_only_labels and friends) behind an API key. Without a key they now serve
 * a single diagonal "API KEY REQUIRED" watermark tile, which painted itself
 * across the whole map. The labels therefore come from CARTO's keyless vector
 * CDN instead (tiles.basemaps.cartocdn.com, the same carto.streets source that
 * powers CARTO's own dark matter GL style), using that style's own label layers
 * verbatim, minus the POI and house-number layers the declutter ruling excludes.
 * Two adaptations to this base: the low-zoom city dot layers lose their sprite
 * icon (the keyless sprite endpoint does not serve it) and keep their text, and
 * motorway names take the primary-road gray, because dark matter paints them
 * dark on top of its own wide light motorway casings, which the Esri base does
 * not have.
 *
 * Source of truth: design_handoff/design/Piroka App v2.dc.html
 */
const ESRI_CANVAS = 'https://services.arcgisonline.com/arcgis/rest/services/Canvas';

/** CARTO dark matter label layers (see the header note), in the style's own order. */
const CARTO_LABEL_LAYERS =   [
    {
      "id": "waterway_label",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "water",
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat Regular Italic",
          "Open Sans Italic",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "symbol-placement": "line",
        "symbol-spacing": 300,
        "symbol-avoid-edges": false,
        "text-size": {
          "stops": [
            [
              9,
              8
            ],
            [
              10,
              9
            ]
          ]
        },
        "text-padding": 2,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-offset": {
          "stops": [
            [
              6,
              [
                0,
                -0.2
              ]
            ],
            [
              11,
              [
                0,
                -0.4
              ]
            ],
            [
              12,
              [
                0,
                -0.6
              ]
            ]
          ]
        },
        "text-letter-spacing": 0,
        "text-keep-upright": true
      },
      "paint": {
        "text-color": "rgba(164, 164, 164, 1)",
        "text-halo-color": "#181818",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "geometry-type"
          ],
          "LineString"
        ],
        [
          "has",
          "name"
        ],
        [
          "==",
          [
            "get",
            "kind"
          ],
          "river"
        ]
      ]
    },
    {
      "id": "watername_ocean",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "water",
      "minzoom": 0,
      "maxzoom": 5,
      "layout": {
        "text-field": [
          "case",
          [
            "has",
            "name3"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ],
            " ",
            [
              "get",
              "name3"
            ]
          ],
          [
            "has",
            "name2"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ]
          ],
          [
            "get",
            "name"
          ]
        ],
        "symbol-placement": "point",
        "text-size": {
          "stops": [
            [
              0,
              13
            ],
            [
              2,
              14
            ],
            [
              4,
              18
            ]
          ]
        },
        "text-font": [
          "Montserrat SemiBold Italic",
          "Open Sans Italic",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-line-height": 1.2,
        "text-padding": 2,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-max-width": 6,
        "text-letter-spacing": 0.1
      },
      "paint": {
        "text-color": "rgba(109, 123, 129, 1)",
        "text-halo-color": "rgba(0,0,0,0.7)",
        "text-halo-width": 1,
        "text-halo-blur": 0
      },
      "filter": [
        "all",
        [
          "==",
          [
            "geometry-type"
          ],
          "Point"
        ],
        [
          "has",
          "name"
        ],
        [
          "==",
          [
            "get",
            "kind"
          ],
          "ocean"
        ]
      ]
    },
    {
      "id": "watername_sea",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "water",
      "minzoom": 5,
      "layout": {
        "text-field": [
          "case",
          [
            "has",
            "name3"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ],
            " ",
            [
              "get",
              "name3"
            ]
          ],
          [
            "has",
            "name2"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ]
          ],
          [
            "get",
            "name"
          ]
        ],
        "symbol-placement": "point",
        "text-size": 12,
        "text-font": [
          "Montserrat SemiBold Italic",
          "Open Sans Italic",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-line-height": 1.2,
        "text-padding": 2,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-max-width": 6,
        "text-letter-spacing": 0.1
      },
      "paint": {
        "text-color": "#3c3c3c",
        "text-halo-color": "rgba(0,0,0,0.7)",
        "text-halo-width": 1,
        "text-halo-blur": 0
      },
      "filter": [
        "all",
        [
          "==",
          [
            "geometry-type"
          ],
          "Point"
        ],
        [
          "has",
          "name"
        ],
        [
          "==",
          [
            "get",
            "kind"
          ],
          "sea"
        ]
      ]
    },
    {
      "id": "watername_lake",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "water",
      "minzoom": 4,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "symbol-placement": "point",
        "text-size": {
          "stops": [
            [
              13,
              9
            ],
            [
              14,
              10
            ],
            [
              15,
              11
            ],
            [
              16,
              12
            ],
            [
              17,
              13
            ]
          ]
        },
        "text-font": [
          "Montserrat Regular Italic",
          "Open Sans Italic",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-line-height": 1.2,
        "text-padding": 2,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto"
      },
      "paint": {
        "text-color": "rgba(155, 155, 155, 1)",
        "text-halo-color": "#181818",
        "text-halo-width": 1,
        "text-halo-blur": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "geometry-type"
          ],
          "Point"
        ],
        [
          "has",
          "name"
        ],
        [
          "in",
          [
            "get",
            "kind"
          ],
          [
            "literal",
            [
              "lake",
              "water",
              "fountain",
              "basin",
              "reservoir"
            ]
          ]
        ]
      ]
    },
    {
      "id": "watername_lake_pois",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "pois",
      "minzoom": 4,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "symbol-placement": "point",
        "text-size": {
          "stops": [
            [
              13,
              9
            ],
            [
              14,
              10
            ],
            [
              15,
              11
            ],
            [
              16,
              12
            ],
            [
              17,
              13
            ]
          ]
        },
        "text-font": [
          "Montserrat Regular Italic",
          "Open Sans Italic",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-line-height": 1.2,
        "text-padding": 2,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto"
      },
      "paint": {
        "text-color": "rgba(155, 155, 155, 1)",
        "text-halo-color": "#181818",
        "text-halo-width": 1,
        "text-halo-blur": 1
      },
      "filter": [
        "all",
        [
          "has",
          "name"
        ],
        [
          "==",
          [
            "get",
            "kind"
          ],
          "water"
        ],
        [
          ">=",
          [
            "zoom"
          ],
          15
        ]
      ]
    },
    {
      "id": "watername_lake_line",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "water",
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "symbol-placement": "line",
        "text-size": {
          "stops": [
            [
              13,
              9
            ],
            [
              14,
              10
            ],
            [
              15,
              11
            ],
            [
              16,
              12
            ],
            [
              17,
              13
            ]
          ]
        },
        "text-font": [
          "Montserrat Regular Italic",
          "Open Sans Italic",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "symbol-spacing": 350,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-line-height": 1.2
      },
      "paint": {
        "text-color": "#444",
        "text-halo-color": "#181818",
        "text-halo-width": 1,
        "text-halo-blur": 1
      },
      "filter": [
        "==",
        [
          "get",
          "kind"
        ],
        "__none__"
      ]
    },
    {
      "id": "place_hamlet",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 12,
      "maxzoom": 16,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          14,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat Medium",
          "Open Sans Regular",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              13,
              8
            ],
            [
              14,
              10
            ],
            [
              16,
              11
            ]
          ]
        },
        "icon-image": "",
        "icon-offset": [
          16,
          0
        ],
        "text-anchor": "center",
        "icon-size": 1,
        "text-max-width": 10,
        "text-keep-upright": true,
        "text-offset": [
          0.2,
          0.2
        ],
        "text-transform": {
          "stops": [
            [
              12,
              "none"
            ],
            [
              14,
              "uppercase"
            ]
          ]
        },
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(182, 180, 180, 1)",
        "icon-color": "#78847F",
        "icon-translate-anchor": "map",
        "text-halo-color": "rgba(53, 52, 52, 1)",
        "text-halo-width": 1
      },
      "filter": [
        "any",
        [
          "all",
          [
            "all",
            [
              "==",
              [
                "get",
                "kind"
              ],
              "neighbourhood"
            ],
            [
              "==",
              [
                "get",
                "kind_detail"
              ],
              "neighbourhood"
            ]
          ],
          [
            ">=",
            [
              "zoom"
            ],
            14
          ]
        ],
        [
          "all",
          [
            "==",
            [
              "get",
              "kind"
            ],
            "locality"
          ],
          [
            "==",
            [
              "get",
              "kind_detail"
            ],
            "hamlet"
          ]
        ]
      ]
    },
    {
      "id": "place_suburbs",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 12,
      "maxzoom": 16,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat Medium",
          "Open Sans Regular",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              12,
              9
            ],
            [
              13,
              10
            ],
            [
              14,
              11
            ],
            [
              15,
              12
            ],
            [
              16,
              13
            ]
          ]
        },
        "icon-image": "",
        "icon-offset": [
          16,
          0
        ],
        "text-anchor": "center",
        "icon-size": 1,
        "text-max-width": 10,
        "text-keep-upright": true,
        "text-offset": [
          0.2,
          0.2
        ],
        "text-transform": {
          "stops": [
            [
              8,
              "none"
            ],
            [
              12,
              "uppercase"
            ]
          ]
        },
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "#78847F",
        "icon-color": "#78847F",
        "icon-translate-anchor": "map",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "get",
            "kind"
          ],
          "neighbourhood"
        ],
        [
          "==",
          [
            "get",
            "kind_detail"
          ],
          "suburb"
        ]
      ]
    },
    {
      "id": "place_villages",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 10,
      "maxzoom": 16,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              10,
              9
            ],
            [
              12,
              10
            ],
            [
              13,
              11
            ],
            [
              14,
              12
            ],
            [
              16,
              13
            ]
          ]
        },
        "icon-image": "",
        "icon-offset": [
          16,
          0
        ],
        "text-anchor": "center",
        "icon-size": 1,
        "text-max-width": 10,
        "text-keep-upright": true,
        "text-offset": [
          0.2,
          0.2
        ],
        "text-transform": "none",
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(154, 153, 153, 1)",
        "icon-color": "#78847F",
        "icon-translate-anchor": "map",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "get",
            "kind"
          ],
          "locality"
        ],
        [
          "==",
          [
            "get",
            "kind_detail"
          ],
          "village"
        ]
      ]
    },
    {
      "id": "place_town",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 8,
      "maxzoom": 14,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              8,
              10
            ],
            [
              9,
              10
            ],
            [
              10,
              11
            ],
            [
              13,
              14
            ],
            [
              14,
              15
            ]
          ]
        },
        "icon-image": "",
        "icon-offset": [
          16,
          0
        ],
        "text-anchor": "center",
        "icon-size": 1,
        "text-max-width": 10,
        "text-keep-upright": true,
        "text-offset": [
          0.2,
          0.2
        ],
        "text-transform": "none",
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(204, 208, 228, 1)",
        "icon-color": "#78847F",
        "icon-translate-anchor": "map",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "get",
            "kind"
          ],
          "locality"
        ],
        [
          "==",
          [
            "get",
            "kind_detail"
          ],
          "town"
        ]
      ]
    },
    {
      "id": "place_country_2",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 3,
      "maxzoom": 10,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              3,
              10
            ],
            [
              5,
              11
            ],
            [
              6,
              12
            ],
            [
              7,
              13
            ],
            [
              8,
              14
            ]
          ]
        },
        "text-transform": "uppercase",
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": {
          "stops": [
            [
              3,
              "rgba(157, 157, 157, 1)"
            ],
            [
              5,
              "rgba(114, 114, 114, 1)"
            ],
            [
              6,
              "rgba(112, 112, 112, 1)"
            ]
          ]
        },
        "text-halo-color": "#111",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "get",
            "kind"
          ],
          "country"
        ],
        [
          ">=",
          [
            "coalesce",
            [
              "get",
              "min_zoom"
            ],
            0
          ],
          4
        ]
      ]
    },
    {
      "id": "place_country_1",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 2,
      "maxzoom": 7,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              3,
              11
            ],
            [
              4,
              12
            ],
            [
              5,
              13
            ],
            [
              6,
              14
            ]
          ]
        },
        "text-transform": "uppercase",
        "text-max-width": {
          "stops": [
            [
              2,
              6
            ],
            [
              3,
              6
            ],
            [
              4,
              9
            ],
            [
              5,
              12
            ]
          ]
        },
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": {
          "stops": [
            [
              3,
              "rgba(158, 182, 189, 1)"
            ],
            [
              5,
              "rgba(118, 126, 137, 1)"
            ],
            [
              6,
              "rgba(120, 141, 147, 1)"
            ]
          ]
        },
        "text-halo-color": "#111",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "get",
            "kind"
          ],
          "country"
        ],
        [
          "<=",
          [
            "coalesce",
            [
              "get",
              "min_zoom"
            ],
            0
          ],
          3
        ]
      ]
    },
    {
      "id": "place_state",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 5,
      "maxzoom": 10,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              5,
              12
            ],
            [
              7,
              14
            ]
          ]
        },
        "text-transform": "uppercase",
        "text-max-width": 9,
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(203, 230, 230, 1)",
        "text-halo-color": "#111",
        "text-halo-width": 0
      },
      "filter": [
        "==",
        [
          "get",
          "kind"
        ],
        "region"
      ]
    },
    {
      "id": "place_continent",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 0,
      "maxzoom": 2,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-transform": "uppercase",
        "text-size": 14,
        "text-letter-spacing": 0.1,
        "text-max-width": 9,
        "text-justify": "center",
        "text-keep-upright": false,
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(135, 164, 179, 1)",
        "text-halo-color": "#111",
        "text-halo-width": 1
      },
      "filter": [
        "==",
        [
          "get",
          "kind"
        ],
        "continent"
      ]
    },
    {
      "id": "place_city_r6",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 8,
      "maxzoom": 15,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              8,
              12
            ],
            [
              9,
              13
            ],
            [
              10,
              14
            ],
            [
              13,
              17
            ],
            [
              14,
              20
            ]
          ]
        },
        "icon-image": "",
        "icon-offset": [
          16,
          0
        ],
        "text-anchor": "center",
        "icon-size": 1,
        "text-max-width": 10,
        "text-keep-upright": true,
        "text-offset": [
          0.2,
          0.2
        ],
        "text-transform": "uppercase",
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(168, 176, 180, 1)",
        "icon-color": "#78847F",
        "icon-translate-anchor": "map",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "all",
          [
            "==",
            [
              "get",
              "kind"
            ],
            "locality"
          ],
          [
            "==",
            [
              "get",
              "kind_detail"
            ],
            "city"
          ]
        ],
        [
          ">=",
          [
            "coalesce",
            [
              "get",
              "min_zoom"
            ],
            0
          ],
          7
        ]
      ]
    },
    {
      "id": "place_city_r5",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 8,
      "maxzoom": 15,
      "layout": {
        "text-field": [
          "step",
          [
            "zoom"
          ],
          [
            "coalesce",
            [
              "get",
              "name:en"
            ],
            [
              "case",
              [
                "has",
                "name3"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ],
                " ",
                [
                  "get",
                  "name3"
                ]
              ],
              [
                "has",
                "name2"
              ],
              [
                "concat",
                [
                  "get",
                  "name"
                ],
                " ",
                [
                  "get",
                  "name2"
                ]
              ],
              [
                "get",
                "name"
              ]
            ]
          ],
          13,
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              8,
              14
            ],
            [
              10,
              16
            ],
            [
              13,
              19
            ],
            [
              14,
              22
            ]
          ]
        },
        "icon-image": "",
        "icon-offset": [
          16,
          0
        ],
        "text-anchor": "center",
        "icon-size": 1,
        "text-max-width": 10,
        "text-keep-upright": true,
        "text-offset": [
          0.2,
          0.2
        ],
        "text-transform": "uppercase",
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(211, 228, 236, 1)",
        "icon-color": "#78847F",
        "icon-translate-anchor": "map",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "all",
          [
            "==",
            [
              "get",
              "kind"
            ],
            "locality"
          ],
          [
            "==",
            [
              "get",
              "kind_detail"
            ],
            "city"
          ]
        ],
        [
          "<=",
          [
            "coalesce",
            [
              "get",
              "min_zoom"
            ],
            0
          ],
          6
        ]
      ]
    },
    {
      "id": "place_city_dot_r7",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 6,
      "maxzoom": 7,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": 12,
        "text-anchor": "right",
        "text-max-width": 8,
        "text-keep-upright": true,
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(174, 191, 207, 1)",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "all",
          [
            "==",
            [
              "get",
              "kind"
            ],
            "locality"
          ],
          [
            "==",
            [
              "get",
              "kind_detail"
            ],
            "city"
          ]
        ],
        [
          "<=",
          [
            "coalesce",
            [
              "get",
              "min_zoom"
            ],
            0
          ],
          7
        ]
      ]
    },
    {
      "id": "place_city_dot_r4",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 5,
      "maxzoom": 7,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": 12,
        "text-anchor": "right",
        "text-max-width": 8,
        "text-keep-upright": true,
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(233, 239, 246, 1)",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "all",
          [
            "==",
            [
              "get",
              "kind"
            ],
            "locality"
          ],
          [
            "==",
            [
              "get",
              "kind_detail"
            ],
            "city"
          ]
        ],
        [
          "<=",
          [
            "coalesce",
            [
              "get",
              "min_zoom"
            ],
            0
          ],
          5
        ]
      ]
    },
    {
      "id": "place_city_dot_r2",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 4,
      "maxzoom": 7,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": 12,
        "text-anchor": "right",
        "text-max-width": 8,
        "text-keep-upright": true,
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(175, 194, 217, 1)",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "all",
          [
            "==",
            [
              "get",
              "kind"
            ],
            "locality"
          ],
          [
            "==",
            [
              "get",
              "kind_detail"
            ],
            "city"
          ]
        ],
        [
          "<=",
          [
            "coalesce",
            [
              "get",
              "min_zoom"
            ],
            0
          ],
          3
        ]
      ]
    },
    {
      "id": "place_city_dot_z7",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 7,
      "maxzoom": 8,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": 12,
        "text-anchor": "right",
        "text-max-width": 8,
        "text-keep-upright": true,
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(160, 179, 191, 1)",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "get",
            "kind"
          ],
          "locality"
        ],
        [
          "!",
          [
            "in",
            [
              "get",
              "capital"
            ],
            [
              "literal",
              [
                "yes",
                "2",
                "3",
                "4",
                "5",
                "6"
              ]
            ]
          ]
        ],
        [
          "any",
          [
            "<=",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              0
            ],
            7
          ],
          [
            ">=",
            [
              "coalesce",
              [
                "get",
                "population_rank"
              ],
              0
            ],
            9
          ]
        ]
      ]
    },
    {
      "id": "place_capital_dot_z7",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "places",
      "minzoom": 7,
      "maxzoom": 8,
      "layout": {
        "text-field": [
          "coalesce",
          [
            "get",
            "name:en"
          ],
          [
            "case",
            [
              "has",
              "name3"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ],
              " ",
              [
                "get",
                "name3"
              ]
            ],
            [
              "has",
              "name2"
            ],
            [
              "concat",
              [
                "get",
                "name"
              ],
              " ",
              [
                "get",
                "name2"
              ]
            ],
            [
              "get",
              "name"
            ]
          ]
        ],
        "text-font": [
          "Montserrat SemiBold",
          "Open Sans Bold",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": 12,
        "text-anchor": "right",
        "text-max-width": 8,
        "text-keep-upright": true,
        "text-transform": "uppercase",
        "symbol-sort-key": [
          "-",
          [
            "*",
            [
              "coalesce",
              [
                "get",
                "min_zoom"
              ],
              20
            ],
            100
          ],
          [
            "coalesce",
            [
              "get",
              "population_rank"
            ],
            0
          ]
        ]
      },
      "paint": {
        "text-color": "rgba(177, 201, 214, 1)",
        "text-halo-color": "#222",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "==",
          [
            "get",
            "kind"
          ],
          "locality"
        ],
        [
          "in",
          [
            "get",
            "capital"
          ],
          [
            "literal",
            [
              "yes",
              "2",
              "3",
              "4",
              "5",
              "6"
            ]
          ]
        ]
      ]
    },
    {
      "id": "roadname_minor",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "roads",
      "minzoom": 16,
      "layout": {
        "symbol-placement": "line",
        "text-font": [
          "Montserrat Medium",
          "Open Sans Regular",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": 9,
        "text-field": [
          "case",
          [
            "has",
            "name3"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ],
            " ",
            [
              "get",
              "name3"
            ]
          ],
          [
            "has",
            "name2"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ]
          ],
          [
            "get",
            "name"
          ]
        ],
        "symbol-avoid-edges": false,
        "symbol-spacing": 200,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-justify": "center"
      },
      "paint": {
        "text-color": "rgba(181, 180, 180, 1)",
        "text-halo-color": "#111",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "has",
          "name"
        ],
        [
          "any",
          [
            "all",
            [
              "!",
              [
                "in",
                [
                  "get",
                  "kind"
                ],
                [
                  "literal",
                  [
                    "path",
                    "highway",
                    "major_road"
                  ]
                ]
              ]
            ],
            [
              "in",
              [
                "get",
                "kind_detail"
              ],
              [
                "literal",
                [
                  "residential",
                  "unclassified",
                  "living_street",
                  "road",
                  "alley",
                  "driveway",
                  "parking_aisle"
                ]
              ]
            ]
          ],
          [
            "==",
            [
              "get",
              "kind_detail"
            ],
            "service"
          ]
        ]
      ]
    },
    {
      "id": "roadname_sec",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "roads",
      "minzoom": 15,
      "layout": {
        "symbol-placement": "line",
        "text-font": [
          "Montserrat Medium",
          "Open Sans Regular",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              15,
              9
            ],
            [
              16,
              11
            ],
            [
              18,
              12
            ]
          ]
        },
        "text-field": [
          "case",
          [
            "has",
            "name3"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ],
            " ",
            [
              "get",
              "name3"
            ]
          ],
          [
            "has",
            "name2"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ]
          ],
          [
            "get",
            "name"
          ]
        ],
        "symbol-avoid-edges": false,
        "symbol-spacing": 200,
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-justify": "center"
      },
      "paint": {
        "text-color": "rgba(146, 146, 146, 1)",
        "text-halo-color": "rgba(34, 34, 34, 1)",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "has",
          "name"
        ],
        [
          "any",
          [
            "in",
            [
              "get",
              "kind_detail"
            ],
            [
              "literal",
              [
                "secondary",
                "tertiary",
                "secondary_link",
                "tertiary_link"
              ]
            ]
          ],
          [
            "all",
            [
              "all",
              [
                "in",
                [
                  "get",
                  "kind"
                ],
                [
                  "literal",
                  [
                    "highway",
                    "major_road"
                  ]
                ]
              ],
              [
                "!",
                [
                  "in",
                  [
                    "get",
                    "kind_detail"
                  ],
                  [
                    "literal",
                    [
                      "motorway",
                      "motorway_link",
                      "trunk",
                      "trunk_link",
                      "primary",
                      "primary_link",
                      "secondary",
                      "secondary_link",
                      "tertiary",
                      "tertiary_link"
                    ]
                  ]
                ]
              ]
            ],
            [
              "==",
              [
                "get",
                "kind"
              ],
              "major_road"
            ],
            [
              ">=",
              [
                "coalesce",
                [
                  "get",
                  "min_zoom"
                ],
                0
              ],
              9
            ]
          ]
        ]
      ]
    },
    {
      "id": "roadname_pri",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "roads",
      "minzoom": 14,
      "layout": {
        "symbol-placement": "line",
        "text-font": [
          "Montserrat Medium",
          "Open Sans Regular",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              14,
              10
            ],
            [
              15,
              10
            ],
            [
              16,
              11
            ],
            [
              18,
              12
            ]
          ]
        },
        "text-field": [
          "case",
          [
            "has",
            "name3"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ],
            " ",
            [
              "get",
              "name3"
            ]
          ],
          [
            "has",
            "name2"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ]
          ],
          [
            "get",
            "name"
          ]
        ],
        "symbol-avoid-edges": false,
        "symbol-spacing": {
          "stops": [
            [
              6,
              200
            ],
            [
              16,
              250
            ]
          ]
        },
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-justify": "center",
        "text-letter-spacing": {
          "stops": [
            [
              14,
              0
            ],
            [
              16,
              0.2
            ]
          ]
        }
      },
      "paint": {
        "text-color": "rgba(189, 189, 189, 1)",
        "text-halo-color": "#111",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "has",
          "name"
        ],
        [
          "in",
          [
            "get",
            "kind_detail"
          ],
          [
            "literal",
            [
              "primary",
              "primary_link"
            ]
          ]
        ]
      ]
    },
    {
      "id": "roadname_major",
      "type": "symbol",
      "source": "carto-vector-labels",
      "source-layer": "roads",
      "minzoom": 13,
      "layout": {
        "symbol-placement": "line",
        "text-font": [
          "Montserrat Medium",
          "Open Sans Regular",
          "Noto Sans Regular",
          "Noto Sans CJK JP Regular"
        ],
        "text-size": {
          "stops": [
            [
              14,
              10
            ],
            [
              15,
              10
            ],
            [
              16,
              11
            ],
            [
              18,
              12
            ]
          ]
        },
        "text-field": [
          "case",
          [
            "has",
            "name3"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ],
            " ",
            [
              "get",
              "name3"
            ]
          ],
          [
            "has",
            "name2"
          ],
          [
            "concat",
            [
              "get",
              "name"
            ],
            " ",
            [
              "get",
              "name2"
            ]
          ],
          [
            "get",
            "name"
          ]
        ],
        "symbol-avoid-edges": false,
        "symbol-spacing": {
          "stops": [
            [
              6,
              200
            ],
            [
              16,
              250
            ]
          ]
        },
        "text-pitch-alignment": "auto",
        "text-rotation-alignment": "auto",
        "text-justify": "center",
        "text-letter-spacing": {
          "stops": [
            [
              13,
              0
            ],
            [
              16,
              0.2
            ]
          ]
        }
      },
      "paint": {
        "text-color": "rgba(189, 189, 189, 1)",
        "text-halo-color": "#111",
        "text-halo-width": 1
      },
      "filter": [
        "all",
        [
          "has",
          "name"
        ],
        [
          "in",
          [
            "get",
            "kind_detail"
          ],
          [
            "literal",
            [
              "motorway",
              "trunk",
              "motorway_link",
              "trunk_link"
            ]
          ]
        ]
      ]
    }
  ] as unknown as LayerSpecification[];

export const PIROKA_BASEMAP_STYLE: StyleSpecification = {
  version: 8,
  name: 'Piroka Esri Dark Gray',
  glyphs: 'https://tiles.basemaps.cartocdn.com/fonts/{fontstack}/{range}.pbf',
  sources: {
    'esri-dark-base': {
      type: 'raster',
      tiles: [`${ESRI_CANVAS}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
      attribution: 'Esri, HERE, Garmin',
    },
    'carto-vector-labels': {
      type: 'vector',
      tiles: ['https://tiles.basemaps.cartocdn.com/vectortiles/carto.streets/v2/{z}/{x}/{y}.mvt'],
      minzoom: 0,
      maxzoom: 15,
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
    ...CARTO_LABEL_LAYERS,
  ],
};

/** Explicit fallback available to operators without changing UI tokens. */
export const CARTO_FALLBACK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
