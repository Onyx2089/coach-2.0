"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { neonMapStyle } from "@/lib/map-style";

type Props = {
  /** Tracé [lat, lon]. */
  coords: [number, number][];
  /** Affiché si la carte ne peut pas se charger (pas de WebGL, réseau…). */
  fallback: ReactNode;
};

/** Carte néon (MapLibre + OpenFreeMap) avec le tracé de la séance en surbrillance. */
export function NeonMap({ coords, fallback }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ref.current || coords.length < 2) return;
    let map: import("maplibre-gl").Map | undefined;
    let cancelled = false;

    (async () => {
      try {
        // Chargée à la demande : MapLibre (~200 Ko) ne pèse que sur les pages avec une carte.
        const maplibre = await import("maplibre-gl");
        if (cancelled || !ref.current) return;
        // Worker copié dans public/ (scripts/copy-maplibre-worker.mjs).
        maplibre.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
        const lngLat = coords.map(([lat, lon]) => [lon, lat] as [number, number]);
        const bounds = lngLat.reduce(
          (b, p) => b.extend(p),
          new maplibre.LngLatBounds(lngLat[0], lngLat[0]),
        );

        map = new maplibre.Map({
          container: ref.current,
          style: neonMapStyle,
          bounds,
          fitBoundsOptions: { padding: 36 },
          attributionControl: { compact: true },
          cooperativeGestures: true,
          locale: {
            "CooperativeGesturesHandler.WindowsHelpText": "Ctrl + molette pour zoomer",
            "CooperativeGesturesHandler.MacHelpText": "⌘ + molette pour zoomer",
            "CooperativeGesturesHandler.MobileHelpText": "Deux doigts pour déplacer la carte",
            "NavigationControl.ZoomIn": "Zoomer",
            "NavigationControl.ZoomOut": "Dézoomer",
            "NavigationControl.ResetBearing": "Réorienter vers le nord",
          },
        });
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
        map.on("error", (e) => console.warn("[carte]", e.error?.message ?? e));

        map.on("load", () => {
          if (!map) return;
          map.addSource("track", {
            type: "geojson",
            data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: lngLat } },
          });
          map.addSource("ends", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: [
                { type: "Feature", properties: { kind: "end" }, geometry: { type: "Point", coordinates: lngLat[lngLat.length - 1] } },
                { type: "Feature", properties: { kind: "start" }, geometry: { type: "Point", coordinates: lngLat[0] } },
              ],
            },
          });
          const join = { "line-cap": "round", "line-join": "round" } as const;
          map.addLayer({
            id: "track-glow",
            type: "line",
            source: "track",
            layout: join,
            paint: { "line-color": "#22E4FF", "line-width": 14, "line-blur": 10, "line-opacity": 0.45 },
          });
          map.addLayer({
            id: "track",
            type: "line",
            source: "track",
            layout: join,
            paint: { "line-color": "#22E4FF", "line-width": 3 },
          });
          map.addLayer({
            id: "track-core",
            type: "line",
            source: "track",
            layout: join,
            paint: { "line-color": "#E9FCFF", "line-width": 1 },
          });
          map.addLayer({
            id: "ends",
            type: "circle",
            source: "ends",
            paint: {
              "circle-radius": 7,
              "circle-color": ["match", ["get", "kind"], "start", "#4ADE80", "#FF2E97"],
              "circle-stroke-color": "#0A0820",
              "circle-stroke-width": 2,
              "circle-blur": 0.1,
            },
          });
        });
      } catch (e) {
        console.warn("[carte] indisponible :", e);
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [coords]);

  if (failed) return <>{fallback}</>;
  return (
    <div
      ref={ref}
      role="region"
      aria-label="Carte du parcours (Ctrl + molette pour zoomer)"
      className="neon-map h-[340px] w-full bg-night"
    />
  );
}
