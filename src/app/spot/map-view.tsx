"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { LatLng } from "@/lib/spotfinder/geo";

/*
 * Leaflet map (OpenStreetMap tiles). Loaded client-only via next/dynamic because Leaflet needs `window`.
 * Markers are plain HTML (divIcon), so no image assets are needed.
 */

export interface MapTower {
  id: string;
  position: LatLng;
  label: string;
  best?: boolean;
  nearest?: boolean;
}

const homeIcon = L.divIcon({
  className: "",
  html: `<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:linear-gradient(135deg,#7a1268,#e1195b);box-shadow:0 4px 12px rgb(74 18 64/.35);display:grid;place-items:center;border:3px solid #fff"><div style="transform:rotate(45deg);color:#fff;font:700 14px system-ui">⌂</div></div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

// "You are here": the phone's own location, a blue dot with a soft halo (like a maps app)
const meIcon = L.divIcon({
  className: "",
  html: `<div style="width:44px;height:44px;border-radius:50%;background:rgb(37 99 235/.18);display:grid;place-items:center"><div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 2px 6px rgb(0 0 0/.3)"></div></div>`,
  iconSize: [44, 44],
  iconAnchor: [22, 22],
});

const towerIcon = (best: boolean) =>
  L.divIcon({
    className: "",
    html: `<div style="width:${best ? 30 : 24}px;height:${best ? 30 : 24}px;border-radius:9px;background:${best ? "#6d1b5f" : "#fff"};color:${best ? "#fff" : "#6d1b5f"};border:2px solid #6d1b5f;display:grid;place-items:center;font:700 ${best ? 15 : 12}px system-ui;box-shadow:0 2px 8px rgb(42 10 68/.25)">⏶</div>`,
    iconSize: [best ? 30 : 24, best ? 30 : 24],
    iconAnchor: [best ? 15 : 12, best ? 15 : 12],
  });

function ClickToMove({ onMove }: { onMove?: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onMove?.({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FitTo({ points, home }: { points: LatLng[]; home: LatLng }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) map.setView([home.lat, home.lng], map.getZoom());
    else map.fitBounds(L.latLngBounds([home, ...points].map((p) => [p.lat, p.lng])), { padding: [36, 36] });
  }, [map, points, home]);
  return null;
}

export default function MapView({
  home,
  onHomeChange,
  towers = [],
  height = 300,
  me = false,
}: {
  home: LatLng;
  onHomeChange?: (p: LatLng) => void;
  towers?: MapTower[];
  height?: number;
  /** Show the pin as "you are here" (the phone's location) rather than a home. */
  me?: boolean;
}) {
  const best = towers.find((t) => t.best);
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-border" style={{ height }}>
      <MapContainer center={[home.lat, home.lng]} zoom={17} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }} attributionControl>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Marker
          position={[home.lat, home.lng]}
          icon={me ? meIcon : homeIcon}
          draggable={Boolean(onHomeChange)}
          eventHandlers={{
            dragend: (e) => {
              const p = (e.target as L.Marker).getLatLng();
              onHomeChange?.({ lat: p.lat, lng: p.lng });
            },
          }}
        >
          {me && (
            <Tooltip direction="bottom" offset={[0, 18]} permanent>
              You
            </Tooltip>
          )}
        </Marker>
        {towers.map((t) => (
          <Marker key={t.id} position={[t.position.lat, t.position.lng]} icon={towerIcon(Boolean(t.best))}>
            <Tooltip direction="top" offset={[0, -12]} permanent={Boolean(t.best || t.nearest)}>
              {t.label}
              {t.best ? " · best" : t.nearest ? " · nearest" : ""}
            </Tooltip>
          </Marker>
        ))}
        {best && (
          <Polyline
            positions={[
              [home.lat, home.lng],
              [best.position.lat, best.position.lng],
            ]}
            pathOptions={{ color: "#6d1b5f", weight: 3, dashArray: "6 8" }}
          />
        )}
        <ClickToMove onMove={onHomeChange} />
        <FitTo points={towers.map((t) => t.position)} home={home} />
      </MapContainer>
    </div>
  );
}
