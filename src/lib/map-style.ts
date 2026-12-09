import type { StyleSpecification } from "maplibre-gl";

// Style de carte « cyberpunk néon » sur les tuiles vectorielles OpenFreeMap (schéma OpenMapTiles).
// Gratuit, sans clé. Attribution OpenStreetMap obligatoire (affichée par la carte).

const C = {
  night: "#0A0820",
  land: "#0D0A26",
  residential: "#110D30",
  park: "#0E1A2E",
  water: "#1A0F45",
  waterLine: "#3B1F8F",
  building: "#16123A",
  buildingLine: "#2A2366",
  minor: "#2C2670",
  path: "#3A3470",
  major: "#7A3FC4",
  motorway: "#FF2E97",
  rail: "#4B3FA0",
  label: "#B7B2E0",
  labelHalo: "#0A0820",
};

const roadWidth = (base: number) =>
  ["interpolate", ["exponential", 1.5], ["zoom"], 12, base * 0.5, 16, base * 2, 19, base * 6] as unknown as number;

export const neonMapStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    openmaptiles: {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
      attribution:
        '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": C.land } },
    {
      id: "residential",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landuse",
      filter: ["in", ["get", "class"], ["literal", ["residential", "suburb", "neighbourhood"]]],
      paint: { "fill-color": C.residential },
    },
    {
      id: "park",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "park",
      paint: { "fill-color": C.park },
    },
    {
      id: "wood",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["wood", "grass"]]],
      paint: { "fill-color": C.park, "fill-opacity": 0.8 },
    },
    {
      id: "water",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "water",
      paint: { "fill-color": C.water, "fill-outline-color": C.waterLine },
    },
    {
      id: "waterway",
      type: "line",
      source: "openmaptiles",
      "source-layer": "waterway",
      paint: { "line-color": C.waterLine, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.5, 16, 3] },
    },
    {
      id: "building",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 14,
      paint: { "fill-color": C.building, "fill-outline-color": C.buildingLine, "fill-opacity": 0.9 },
    },
    {
      id: "path",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", ["get", "class"], ["literal", ["path", "track"]]],
      minzoom: 13,
      paint: { "line-color": C.path, "line-width": 1, "line-dasharray": [2, 2] },
    },
    {
      id: "rail",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", ["get", "class"], ["literal", ["rail", "transit"]]],
      paint: { "line-color": C.rail, "line-width": 1.2, "line-dasharray": [3, 3] },
    },
    {
      id: "road-minor",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", ["get", "class"], ["literal", ["minor", "service"]]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C.minor, "line-width": roadWidth(1.2) },
    },
    // Grands axes : halo flou + trait fin, pour l'effet néon.
    {
      id: "road-major-glow",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk"]]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C.major, "line-width": roadWidth(4), "line-blur": 6, "line-opacity": 0.35 },
    },
    {
      id: "road-major",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk"]]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C.major, "line-width": roadWidth(1.6) },
    },
    {
      id: "road-motorway-glow",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["==", ["get", "class"], "motorway"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C.motorway, "line-width": roadWidth(5), "line-blur": 8, "line-opacity": 0.3 },
    },
    {
      id: "road-motorway",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["==", ["get", "class"], "motorway"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C.motorway, "line-width": roadWidth(1.8), "line-opacity": 0.8 },
    },
    {
      id: "road-name",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "transportation_name",
      minzoom: 14,
      layout: {
        "symbol-placement": "line",
        "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-letter-spacing": 0.1,
      },
      paint: { "text-color": C.label, "text-opacity": 0.75, "text-halo-color": C.labelHalo, "text-halo-width": 1.5 },
    },
    {
      id: "place",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "place",
      filter: ["in", ["get", "class"], ["literal", ["city", "town", "village", "suburb", "neighbourhood"]]],
      layout: {
        "text-field": ["upcase", ["coalesce", ["get", "name:fr"], ["get", "name"]]],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 10, 11, 15, 14],
        "text-letter-spacing": 0.25,
      },
      paint: { "text-color": "#22E4FF", "text-opacity": 0.7, "text-halo-color": C.labelHalo, "text-halo-width": 2 },
    },
  ],
};
